import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyDebtPayment,
  calculateDebtSummary,
  computeUpcomingRecurringPayments,
  detectCategorySpendingSpikes,
  evaluateCategoryBudgets,
  sumPendingRecurringBeforeDate,
  type DebtItem,
  type RecurringPayment,
} from '../../../../../packages/core/src/planning.ts';

describe('planning: recurring payments', () => {
  const sample: RecurringPayment[] = [
    {
      id: 'r1',
      name: 'Arriendo',
      amountMinor: 1_200_000_00,
      categoryId: 'cat-vivienda',
      accountId: 'acc-1',
      dueDay: 15,
      frequency: 'monthly',
      remindDaysBefore: 5,
      lastPaidMonth: null,
      active: true,
    },
    {
      id: 'r2',
      name: 'Internet',
      amountMinor: 90_000_00,
      categoryId: 'cat-servicios',
      accountId: 'acc-1',
      dueDay: 10,
      frequency: 'monthly',
      remindDaysBefore: 5,
      lastPaidMonth: '2026-12',
      active: true,
    },
  ];

  it('computes due_soon and paid statuses using Colombia civil dates', () => {
    const res = computeUpcomingRecurringPayments(sample, '2026-12-12');
    assert.equal(res[0]?.payment.id, 'r1');
    assert.equal(res[0]?.status, 'due_soon');
    assert.equal(res[0]?.daysUntilDue, 3);
    assert.equal(res[1]?.payment.id, 'r2');
    assert.equal(res[1]?.status, 'paid');
  });

  it('sums only unpaid recurring bills due on or before payday', () => {
    const pending = sumPendingRecurringBeforeDate(sample, '2026-12-12', '2026-12-15');
    assert.equal(pending, 1_200_000_00);
  });
});

describe('planning: category budgets & unusual spending', () => {
  const txns = [
    {
      id: 't1',
      bookedOn: '2026-12-03',
      kind: 'expense' as const,
      description: 'Restaurante',
      categoryId: 'cat-rest',
      entries: [{ id: 'e1', transactionId: 't1', accountId: 'acc-1', amountMinor: -340_000_00 }],
    },
    {
      id: 't2',
      bookedOn: '2026-11-05',
      kind: 'expense' as const,
      description: 'Restaurante nov',
      categoryId: 'cat-rest',
      entries: [{ id: 'e2', transactionId: 't2', accountId: 'acc-1', amountMinor: -150_000_00 }],
    },
  ];

  it('evaluates category budget percentage and warning status', () => {
    const res = evaluateCategoryBudgets(
      [{ categoryId: 'cat-rest', categoryName: 'Restaurantes', monthlyLimitMinor: 400_000_00 }],
      txns,
      '2026-12',
    );
    assert.equal(res[0]?.usedPct, 85);
    assert.equal(res[0]?.status, 'warning');
    assert.ok(res[0]?.message.includes('85%'));
  });

  it('detects spending spikes >= 1.6x historical monthly average', () => {
    const spikes = detectCategorySpendingSpikes(txns, '2026-12', { 'cat-rest': 'Restaurantes' });
    assert.equal(spikes.length, 1);
    assert.ok(spikes[0]!.ratio >= 2.2);
    assert.ok(spikes[0]!.message.includes('Restaurantes'));
  });
});

describe('planning: debts & installments', () => {
  it('calculates summary and applies partial and final payments', () => {
    const debt: DebtItem = {
      id: 'd1',
      direction: 'i_owe',
      counterparty: 'Carlos',
      description: 'Préstamo',
      totalAmountMinor: 500_000_00,
      paidAmountMinor: 0,
      installmentsTotal: 2,
      installmentsPaid: 0,
      payments: [],
      settled: false,
    };

    const afterFirst = applyDebtPayment(debt, { id: 'p1', date: '2026-12-12', amountMinor: 250_000_00 });
    assert.equal(afterFirst.settled, false);
    assert.equal(calculateDebtSummary([afterFirst]).iOweTotalMinor, 250_000_00);

    const afterSecond = applyDebtPayment(afterFirst, { id: 'p2', date: '2026-12-20', amountMinor: 250_000_00 });
    assert.equal(afterSecond.settled, true);
    assert.equal(calculateDebtSummary([afterSecond]).iOweTotalMinor, 0);
  });
});
