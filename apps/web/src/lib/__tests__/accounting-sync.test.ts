import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  mapDbRowsToAccountingState,
  safeMinor,
  toDeterministicUuid,
  UUID_REGEX,
} from '../supabase/accounting-mapper.ts';

describe('Supabase accounting mapper & deterministic UUIDs', () => {
  it('preserves valid UUIDs normalized to lowercase and deterministically maps non-UUID local IDs', () => {
    const valid = '11111111-1111-4111-8111-111111111101';
    assert.equal(toDeterministicUuid(valid.toUpperCase()), valid);

    const mappedA = toDeterministicUuid('goal-pc');
    const mappedB = toDeterministicUuid('goal-pc');
    const mappedC = toDeterministicUuid('goal-viaje');

    assert.equal(UUID_REGEX.test(mappedA), true);
    assert.equal(mappedA, mappedB);
    assert.notEqual(mappedA, mappedC);
  });

  it('coerces bigint/string monetary values into safe integers without float precision loss', () => {
    assert.equal(safeMinor('240000000'), 240_000_000);
    assert.equal(safeMinor(-4250000), -4_250_000);
    assert.equal(safeMinor('not-a-number', 0), 0);
    assert.equal(safeMinor(Number.POSITIVE_INFINITY, 0), 0);
  });

  it('maps normalized Postgres rows (accounts, transactions, entries, goals, budgets, recurring, debts) to client state', () => {
    const categoriesById = new Map([['20000000-0000-0000-0000-000000000003', 'Restaurantes y Café']]);

    const mapped = mapDbRowsToAccountingState({
      accounts: [
        {
          id: '11111111-1111-4111-8111-111111111101',
          name: 'Bancolombia Ahorros',
          type: 'bank',
          parent_account_id: null,
          opening_balance_minor: '185000000',
          is_reserved: false,
          is_gmf_exempt: true,
          include_in_net_worth: true,
        },
      ],
      transactions: [
        {
          id: '22222222-2222-4222-8222-222222222201',
          kind: 'expense',
          booked_on: '2026-12-10',
          description: 'Almuerzo',
          merchant_normalized: 'crepes',
          category_id: '20000000-0000-0000-0000-000000000003',
        },
      ],
      entries: [
        {
          id: '33333333-3333-4333-8333-333333333301',
          transaction_id: '22222222-2222-4222-8222-222222222201',
          account_id: '11111111-1111-4111-8111-111111111101',
          amount_minor: '-4500000',
        },
      ],
      goals: [
        {
          id: '44444444-4444-4444-8444-444444444401',
          name: 'Fondo Emergencia',
          target_minor: '500000000',
          target_date: '2027-06-30',
        },
      ],
      goalAccounts: [
        {
          goal_id: '44444444-4444-4444-8444-444444444401',
          account_id: '11111111-1111-4111-8111-111111111101',
        },
      ],
      budgets: [
        {
          id: '55555555-5555-4555-8555-555555555501',
          category_id: '20000000-0000-0000-0000-000000000003',
          amount_minor: '30000000',
        },
      ],
      recurringRules: [
        {
          id: '66666666-6666-4666-8666-666666666601',
          name: 'Arriendo',
          kind: 'subscription',
          account_id: '11111111-1111-4111-8111-111111111101',
          category_id: '20000000-0000-0000-0000-000000000005',
          schedule: { frequency: 'monthly', dueDay: 5, lastPaidMonth: '2026-12' },
          amount_minor: '150000000',
          reminder_offset_days: 3,
          is_active: true,
        },
      ],
      debts: [
        {
          id: '77777777-7777-4777-8777-777777777701',
          direction: 'i_owe',
          counterparty: 'Carlos',
          description: 'Préstamo portátil',
          principal_minor: '100000000',
          paid_minor: '25000000',
          metadata: { installmentsTotal: 4, installmentsPaid: 1, dueDate: '2027-03-15', payments: [] },
        },
      ],
      categoriesById,
    });

    assert.equal(mapped.accounts.length, 1);
    assert.equal(mapped.accounts[0]?.openingBalanceMinor, 185_000_000);
    assert.equal(mapped.transactions.length, 1);
    assert.equal(mapped.transactions[0]?.entries[0]?.amountMinor, -4_500_000);
    assert.equal(mapped.goals[0]?.pocketAccountId, '11111111-1111-4111-8111-111111111101');
    assert.equal(mapped.categoryBudgets[0]?.categoryName, 'Restaurantes y Café');
    assert.equal(mapped.recurringPayments[0]?.dueDay, 5);
    assert.equal(mapped.debts[0]?.totalAmountMinor, 100_000_000);
    assert.equal(mapped.debts[0]?.paidAmountMinor, 25_000_000);
    assert.equal(mapped.debts[0]?.settled, false);
  });
});
