/**
 * FinanceFlow V3 — Persistencia Directa en Tablas Contables de Supabase (RLS por auth.uid())
 *
 * Lee y escribe directamente en las tablas normalizadas de Postgres:
 *   - public.accounts
 *   - public.transactions + public.entries (vía RPCs atómicas create_transaction / create_transfer)
 *   - public.goals + public.goal_accounts
 *   - public.budgets
 *   - public.recurring_rules
 *   - public.debts
 */

import { getSupabaseBrowserClient } from './client';
import {
  mapDbRowsToAccountingState,
  safeMinor,
  toDeterministicUuid,
  UUID_REGEX,
  VALID_ACCOUNT_TYPES,
  type AccountingSnapshot,
} from './accounting-mapper';

export {
  mapDbRowsToAccountingState,
  safeMinor,
  toDeterministicUuid,
  type AccountingSnapshot,
};

export interface AccountingSyncResult {
  synced: boolean;
  reason?: 'no_client' | 'no_session' | 'error';
  counts?: {
    accounts: number;
    transactions: number;
    goals: number;
    budgets: number;
    recurring: number;
    debts: number;
  };
}

/**
 * Carga el estado contable del usuario autenticado directamente desde las tablas de Supabase
 * protegidas por RLS (`auth.uid()`). Devuelve `null` si no hay sesión o si la cuenta aún está vacía.
 */
export async function loadAccountingFromSupabase(
  categoriesById?: Map<string, string>,
): Promise<AccountingSnapshot | null> {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return null;

  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData.session?.user?.id;
    if (!userId) return null;

    const [
      accountsRes,
      txnsRes,
      entriesRes,
      goalsRes,
      goalAccountsRes,
      budgetsRes,
      recurringRes,
      debtsRes,
    ] = await Promise.all([
      supabase
        .from('accounts')
        .select(
          'id, name, type, parent_account_id, opening_balance_minor, is_reserved, is_gmf_exempt, include_in_net_worth',
        )
        .is('deleted_at', null)
        .order('created_at', { ascending: true }),
      supabase
        .from('transactions')
        .select('id, kind, booked_on, description, merchant_normalized, category_id')
        .is('deleted_at', null)
        .order('booked_on', { ascending: false })
        .limit(1000),
      supabase.from('entries').select('id, transaction_id, account_id, amount_minor').limit(2500),
      supabase
        .from('goals')
        .select('id, name, target_minor, target_date, status')
        .is('deleted_at', null),
      supabase.from('goal_accounts').select('goal_id, account_id'),
      supabase.from('budgets').select('id, category_id, amount_minor, period').is('deleted_at', null),
      supabase
        .from('recurring_rules')
        .select(
          'id, name, kind, account_id, category_id, schedule, amount_minor, reminder_offset_days, is_active',
        )
        .is('deleted_at', null),
      supabase
        .from('debts')
        .select(
          'id, direction, counterparty, description, principal_minor, paid_minor, monthly_payment_minor, due_day, metadata',
        )
        .is('deleted_at', null),
    ]);

    if (accountsRes.error) return null;

    const accountRows = (accountsRes.data ?? []) as Array<Record<string, unknown>>;
    const txnRows = (txnsRes.data ?? []) as Array<Record<string, unknown>>;

    if (accountRows.length === 0 && txnRows.length === 0) {
      return null;
    }

    return mapDbRowsToAccountingState({
      accounts: accountRows,
      transactions: txnRows,
      entries: (entriesRes.data ?? []) as Array<Record<string, unknown>>,
      goals: (goalsRes.data ?? []) as Array<Record<string, unknown>>,
      goalAccounts: (goalAccountsRes.data ?? []) as Array<Record<string, unknown>>,
      budgets: (budgetsRes.data ?? []) as Array<Record<string, unknown>>,
      recurringRules: (recurringRes.data ?? []) as Array<Record<string, unknown>>,
      debts: (debtsRes.data ?? []) as Array<Record<string, unknown>>,
      categoriesById,
    });
  } catch {
    return null;
  }
}

/**
 * Sincroniza el estado contable actual directamente a las tablas de Supabase respetando RLS (`auth.uid()`),
 * orden de claves foráneas e invariantes de partida doble ligera.
 */
export async function syncAccountingToSupabase(
  snapshot: AccountingSnapshot,
): Promise<AccountingSyncResult> {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return { synced: false, reason: 'no_client' };

  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData.session?.user?.id;
    if (!userId) return { synced: false, reason: 'no_session' };

    const accountIdMap = new Map<string, string>();
    for (const acc of snapshot.accounts) {
      accountIdMap.set(acc.id, toDeterministicUuid(acc.id));
    }

    const rootAccounts = snapshot.accounts.filter((a) => a.type !== 'pocket');
    const pocketAccounts = snapshot.accounts.filter((a) => a.type === 'pocket');
    const firstRootId = rootAccounts[0] ? accountIdMap.get(rootAccounts[0].id)! : null;

    if (rootAccounts.length > 0) {
      const rootRows = rootAccounts.map((a) => ({
        id: accountIdMap.get(a.id)!,
        user_id: userId,
        name: a.name.slice(0, 80) || 'Cuenta',
        type: VALID_ACCOUNT_TYPES.has(a.type) ? a.type : 'bank',
        parent_account_id: null,
        opening_balance_minor: safeMinor(a.openingBalanceMinor, 0),
        is_reserved: Boolean(a.isReserved),
        is_gmf_exempt: Boolean(a.isGmfExempt),
        include_in_net_worth: a.includeInNetWorth !== false,
        deleted_at: null,
      }));
      await supabase.from('accounts').upsert(rootRows, { onConflict: 'id' });
    }

    if (pocketAccounts.length > 0 && firstRootId) {
      const pocketRows = pocketAccounts.map((a) => {
        const mappedParent =
          a.parentAccountId && accountIdMap.has(a.parentAccountId)
            ? accountIdMap.get(a.parentAccountId)!
            : firstRootId;
        return {
          id: accountIdMap.get(a.id)!,
          user_id: userId,
          name: a.name.slice(0, 80) || 'Bolsillo',
          type: 'pocket' as const,
          parent_account_id: mappedParent,
          opening_balance_minor: safeMinor(a.openingBalanceMinor, 0),
          is_reserved: a.isReserved !== false,
          is_gmf_exempt: false,
          include_in_net_worth: a.includeInNetWorth !== false,
          deleted_at: null,
        };
      });
      await supabase.from('accounts').upsert(pocketRows, { onConflict: 'id' });
    }

    const { data: existingTxns } = await supabase
      .from('transactions')
      .select('id')
      .is('deleted_at', null);

    const existingTxnIds = new Set(
      ((existingTxns ?? []) as Array<{ id: string }>).map((r) => r.id.toLowerCase()),
    );
    const activeTxnIds = new Set<string>();

    for (const txn of snapshot.transactions) {
      if (!txn.entries || txn.entries.length === 0) continue;
      const txnUuid = toDeterministicUuid(txn.id);
      activeTxnIds.add(txnUuid);

      if (existingTxnIds.has(txnUuid)) continue;

      const bookedOn = /^\d{4}-\d{2}-\d{2}$/.test(txn.bookedOn)
        ? txn.bookedOn
        : new Date().toISOString().slice(0, 10);
      const description = (txn.description || 'Movimiento').slice(0, 200);

      if (txn.kind === 'transfer' && txn.entries.length === 2) {
        const outEntry = txn.entries.find((e) => e.amountMinor < 0);
        const inEntry = txn.entries.find((e) => e.amountMinor > 0);
        const fromId = outEntry ? accountIdMap.get(outEntry.accountId) : null;
        const toId = inEntry ? accountIdMap.get(inEntry.accountId) : null;
        const amount = inEntry ? Math.abs(safeMinor(inEntry.amountMinor, 0)) : 0;

        if (fromId && toId && fromId !== toId && amount > 0) {
          await supabase.rpc('create_transfer', {
            p_id: txnUuid,
            p_from_account_id: fromId,
            p_to_account_id: toId,
            p_amount_minor: amount,
            p_booked_on: bookedOn,
            p_description: description,
          });
        }
      } else {
        const primaryEntry = txn.entries[0]!;
        const accountUuid = accountIdMap.get(primaryEntry.accountId);
        const amount = safeMinor(primaryEntry.amountMinor, 0);
        const validCategoryUuid =
          txn.categoryId && UUID_REGEX.test(txn.categoryId) ? txn.categoryId : null;

        if (accountUuid && amount !== 0) {
          await supabase.rpc('create_transaction', {
            p_id: txnUuid,
            p_kind: txn.kind,
            p_account_id: accountUuid,
            p_amount_minor: amount,
            p_booked_on: bookedOn,
            p_description: description,
            p_category_id: validCategoryUuid,
            p_merchant_normalized: txn.merchantNormalized?.slice(0, 120) ?? null,
          });
        }
      }
    }

    const deletedTxnIds = Array.from(existingTxnIds).filter((id) => !activeTxnIds.has(id));
    if (deletedTxnIds.length > 0) {
      await supabase
        .from('transactions')
        .update({ deleted_at: new Date().toISOString() })
        .in('id', deletedTxnIds);
    }

    if (snapshot.goals.length > 0) {
      const goalRows = snapshot.goals
        .filter((g) => safeMinor(g.targetMinor, 0) > 0)
        .map((g) => ({
          id: toDeterministicUuid(g.id),
          user_id: userId,
          name: (g.name || 'Meta').slice(0, 80),
          target_minor: Math.max(1, safeMinor(g.targetMinor, 1)),
          target_date: /^\d{4}-\d{2}-\d{2}$/.test(g.targetDate) ? g.targetDate : null,
          status: 'active' as const,
          deleted_at: null,
        }));

      if (goalRows.length > 0) {
        await supabase.from('goals').upsert(goalRows, { onConflict: 'id' });
      }

      const goalAccountRows = snapshot.goals
        .filter((g) => g.pocketAccountId && accountIdMap.has(g.pocketAccountId))
        .map((g) => ({
          goal_id: toDeterministicUuid(g.id),
          account_id: accountIdMap.get(g.pocketAccountId)!,
          user_id: userId,
        }));

      if (goalAccountRows.length > 0) {
        await supabase
          .from('goal_accounts')
          .upsert(goalAccountRows, { onConflict: 'goal_id,account_id' });
      }
    }

    const validBudgetRows = snapshot.categoryBudgets
      .filter((b) => UUID_REGEX.test(b.categoryId) && safeMinor(b.monthlyLimitMinor, 0) > 0)
      .map((b) => ({
        id: toDeterministicUuid(`budget:${userId}:${b.categoryId}`),
        user_id: userId,
        category_id: b.categoryId,
        amount_minor: Math.max(1, safeMinor(b.monthlyLimitMinor, 1)),
        period: 'monthly' as const,
        deleted_at: null,
      }));

    if (validBudgetRows.length > 0) {
      await supabase.from('budgets').upsert(validBudgetRows, { onConflict: 'id' });
    }

    if (snapshot.recurringPayments.length > 0) {
      const recurringRows = snapshot.recurringPayments.map((r) => ({
        id: toDeterministicUuid(r.id),
        user_id: userId,
        name: (r.name || 'Pago recurrente').slice(0, 100),
        kind: 'subscription' as const,
        account_id:
          r.accountId && accountIdMap.has(r.accountId) ? accountIdMap.get(r.accountId)! : null,
        category_id: r.categoryId && UUID_REGEX.test(r.categoryId) ? r.categoryId : null,
        schedule: {
          frequency: r.frequency,
          dueDay: r.dueDay,
          lastPaidMonth: r.lastPaidMonth ?? null,
        },
        amount_minor: Math.abs(safeMinor(r.amountMinor, 0)),
        reminder_offset_days: Math.max(0, Math.min(30, safeMinor(r.remindDaysBefore, 5))),
        is_active: r.active !== false,
        deleted_at: null,
      }));
      await supabase.from('recurring_rules').upsert(recurringRows, { onConflict: 'id' });
    }

    if (snapshot.debts.length > 0) {
      const debtRows = snapshot.debts
        .filter((d) => safeMinor(d.totalAmountMinor, 0) > 0)
        .map((d) => {
          const total = Math.max(1, safeMinor(d.totalAmountMinor, 1));
          const installments = Math.max(1, safeMinor(d.installmentsTotal, 1));
          const dueDayFromDate =
            d.dueDate && /^\d{4}-\d{2}-\d{2}$/.test(d.dueDate)
              ? Number(d.dueDate.slice(8, 10))
              : 15;
          return {
            id: toDeterministicUuid(d.id),
            user_id: userId,
            direction: d.direction === 'owed_to_me' ? 'owed_to_me' : 'i_owe',
            counterparty: (d.counterparty || 'Persona').slice(0, 120),
            description: (d.description || '').slice(0, 240),
            principal_minor: total,
            paid_minor: Math.max(0, safeMinor(d.paidAmountMinor, 0)),
            monthly_payment_minor: Math.trunc(total / installments),
            due_day: Math.max(
              1,
              Math.min(31, Number.isFinite(dueDayFromDate) ? dueDayFromDate : 15),
            ),
            metadata: {
              installmentsTotal: installments,
              installmentsPaid: Math.max(0, safeMinor(d.installmentsPaid, 0)),
              dueDate: d.dueDate ?? null,
              payments: d.payments ?? [],
              settled: Boolean(d.settled),
            },
            deleted_at: null,
          };
        });
      if (debtRows.length > 0) {
        await supabase.from('debts').upsert(debtRows, { onConflict: 'id' });
      }
    }

    return {
      synced: true,
      counts: {
        accounts: snapshot.accounts.length,
        transactions: snapshot.transactions.length,
        goals: snapshot.goals.length,
        budgets: validBudgetRows.length,
        recurring: snapshot.recurringPayments.length,
        debts: snapshot.debts.length,
      },
    };
  } catch {
    return { synced: false, reason: 'error' };
  }
}
