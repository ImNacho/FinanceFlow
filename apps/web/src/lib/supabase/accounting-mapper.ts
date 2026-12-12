/**
 * FinanceFlow V3 — Mapeo puro entre filas de Postgres (Supabase) y el estado contable del cliente.
 * Libre de dependencias de runtime para pruebas unitarias directas en Node.
 */

import type {
  CategoryBudget,
  CoreAccount,
  CoreTransaction,
  DebtItem,
  DebtPaymentRecord,
  RecurrenceFrequency,
  RecurringPayment,
} from '@financeflow/core';

export interface MappedGoalItem {
  id: string;
  name: string;
  targetMinor: number;
  targetDate: string;
  pocketAccountId: string;
}

export interface AccountingSnapshot {
  accounts: CoreAccount[];
  transactions: CoreTransaction[];
  goals: MappedGoalItem[];
  categoryBudgets: CategoryBudget[];
  recurringPayments: RecurringPayment[];
  debts: DebtItem[];
}

export interface RawDbAccountingRows {
  accounts: Array<Record<string, unknown>>;
  transactions: Array<Record<string, unknown>>;
  entries: Array<Record<string, unknown>>;
  goals: Array<Record<string, unknown>>;
  goalAccounts: Array<Record<string, unknown>>;
  budgets: Array<Record<string, unknown>>;
  recurringRules: Array<Record<string, unknown>>;
  debts: Array<Record<string, unknown>>;
  categoriesById?: Map<string, string>;
}

export const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const VALID_ACCOUNT_TYPES = new Set<CoreAccount['type']>([
  'bank',
  'wallet',
  'cash',
  'pocket',
  'investment',
  'credit_card',
  'loan',
]);

const VALID_FREQUENCIES = new Set<RecurrenceFrequency>([
  'monthly',
  'biweekly',
  'weekly',
  'annual',
]);

/**
 * Convierte cualquier identificador local (ej. `goal-pc`, `rec-123`) en un UUID determinista
 * estable para columnas `uuid` en Postgres. Si ya es un UUID válido, se normaliza a minúsculas.
 */
export function toDeterministicUuid(rawId: string): string {
  const trimmed = String(rawId || '').trim();
  if (UUID_REGEX.test(trimmed)) {
    return trimmed.toLowerCase();
  }

  const seeds = [0x811c9dc5, 0x01000193, 0x9e3779b9, 0x85ebca6b];
  const parts = seeds.map((seed, idx) => {
    let h = seed >>> 0;
    const input = `${idx}:${trimmed}`;
    for (let i = 0; i < input.length; i++) {
      h ^= input.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h.toString(16).padStart(8, '0');
  });

  const hex = parts.join('');
  const variantNibble = (8 + (parseInt(hex[16] ?? '0', 16) % 4)).toString(16);

  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    `5${hex.slice(13, 16)}`,
    `${variantNibble}${hex.slice(17, 20)}`,
    hex.slice(20, 32),
  ].join('-');
}

export function safeMinor(value: unknown, fallback = 0): number {
  const n = typeof value === 'string' ? Number(value) : Number(value);
  if (!Number.isFinite(n)) return fallback;
  const truncated = Math.trunc(n);
  return Number.isSafeInteger(truncated) ? truncated : fallback;
}

/**
 * Función pura que mapea las filas crudas de las tablas de Supabase al estado contable del cliente.
 */
export function mapDbRowsToAccountingState(rows: RawDbAccountingRows): AccountingSnapshot {
  const accounts: CoreAccount[] = rows.accounts.map((row) => {
    const rawType = String(row.type ?? 'bank') as CoreAccount['type'];
    return {
      id: String(row.id),
      name: String(row.name ?? 'Cuenta'),
      type: VALID_ACCOUNT_TYPES.has(rawType) ? rawType : 'bank',
      parentAccountId: row.parent_account_id ? String(row.parent_account_id) : undefined,
      openingBalanceMinor: safeMinor(row.opening_balance_minor, 0),
      isReserved: Boolean(row.is_reserved),
      isGmfExempt: Boolean(row.is_gmf_exempt),
      includeInNetWorth: row.include_in_net_worth !== false,
    };
  });

  const entriesByTxn = new Map<string, CoreTransaction['entries']>();
  for (const e of rows.entries) {
    const txnId = String(e.transaction_id);
    const list = entriesByTxn.get(txnId) ?? [];
    list.push({
      id: String(e.id),
      transactionId: txnId,
      accountId: String(e.account_id),
      amountMinor: safeMinor(e.amount_minor, 0),
    });
    entriesByTxn.set(txnId, list);
  }

  const transactions: CoreTransaction[] = rows.transactions
    .map((t) => {
      const id = String(t.id);
      const entries = entriesByTxn.get(id) ?? [];
      return {
        id,
        kind: String(t.kind ?? 'expense') as CoreTransaction['kind'],
        bookedOn: String(t.booked_on ?? '').slice(0, 10),
        description: String(t.description ?? ''),
        merchantNormalized: t.merchant_normalized ? String(t.merchant_normalized) : undefined,
        categoryId: t.category_id ? String(t.category_id) : undefined,
        entries,
      };
    })
    .filter((t) => t.entries.length > 0);

  const goalAccountMap = new Map<string, string>();
  for (const ga of rows.goalAccounts) {
    if (!goalAccountMap.has(String(ga.goal_id))) {
      goalAccountMap.set(String(ga.goal_id), String(ga.account_id));
    }
  }

  const goals: MappedGoalItem[] = rows.goals.map((g) => ({
    id: String(g.id),
    name: String(g.name ?? 'Meta'),
    targetMinor: safeMinor(g.target_minor, 0),
    targetDate: g.target_date ? String(g.target_date).slice(0, 10) : '',
    pocketAccountId: goalAccountMap.get(String(g.id)) ?? '',
  }));

  const categoryBudgets: CategoryBudget[] = rows.budgets.map((b) => {
    const categoryId = String(b.category_id);
    return {
      categoryId,
      categoryName: rows.categoriesById?.get(categoryId) ?? 'Categoría',
      monthlyLimitMinor: safeMinor(b.amount_minor, 0),
    };
  });

  const recurringPayments: RecurringPayment[] = rows.recurringRules
    .filter((r) => String(r.kind ?? '') !== 'payday')
    .map((r) => {
      const sched = (
        r.schedule && typeof r.schedule === 'object' ? r.schedule : {}
      ) as Record<string, unknown>;
      const rawFreq = String(sched.frequency ?? 'monthly') as RecurrenceFrequency;
      const dueDayNum = Number(sched.dueDay ?? sched.dayOfMonth ?? 1);
      return {
        id: String(r.id),
        name: String(r.name ?? 'Pago recurrente'),
        amountMinor: Math.abs(safeMinor(r.amount_minor, 0)),
        categoryId: r.category_id ? String(r.category_id) : '',
        accountId: r.account_id ? String(r.account_id) : '',
        dueDay: Number.isFinite(dueDayNum) ? Math.max(1, Math.min(31, Math.trunc(dueDayNum))) : 1,
        frequency: VALID_FREQUENCIES.has(rawFreq) ? rawFreq : 'monthly',
        remindDaysBefore: safeMinor(r.reminder_offset_days, 5),
        lastPaidMonth: typeof sched.lastPaidMonth === 'string' ? sched.lastPaidMonth : null,
        active: r.is_active !== false,
      };
    });

  const debts: DebtItem[] = rows.debts.map((d) => {
    const meta = (
      d.metadata && typeof d.metadata === 'object' ? d.metadata : {}
    ) as Record<string, unknown>;
    const payments = Array.isArray(meta.payments) ? (meta.payments as DebtPaymentRecord[]) : [];
    const principalMinor = Math.max(1, safeMinor(d.principal_minor, 1));
    const paidMinor = Math.max(0, safeMinor(d.paid_minor, 0));
    return {
      id: String(d.id),
      direction: d.direction === 'owed_to_me' ? 'owed_to_me' : 'i_owe',
      counterparty: String(d.counterparty ?? ''),
      description: String(d.description ?? ''),
      totalAmountMinor: principalMinor,
      paidAmountMinor: paidMinor,
      installmentsTotal: Math.max(1, safeMinor(meta.installmentsTotal, 1)),
      installmentsPaid: Math.max(0, safeMinor(meta.installmentsPaid, 0)),
      dueDate: typeof meta.dueDate === 'string' ? meta.dueDate : null,
      payments,
      settled: Boolean(meta.settled) || paidMinor >= principalMinor,
    };
  });

  return {
    accounts,
    transactions,
    goals,
    categoryBudgets,
    recurringPayments,
    debts,
  };
}
