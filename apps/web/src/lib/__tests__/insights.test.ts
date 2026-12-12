import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  answerFinancialQuestion,
  buildMonthlyNetWorthHistory,
  calculateBalanceReconciliationDelta,
  parseColombianPdfStatementText,
  stripSensitiveAccountNumbers,
  suggestCategoryWithPrivacy,
} from '../../../../../packages/core/src/insights.ts';

describe('insights: net worth history', () => {
  it('reconstructs monthly net worth over 6 months in integer minor units', () => {
    const accounts = [
      { id: 'a1', name: 'Bancolombia', type: 'bank' as const, openingBalanceMinor: 1_000_000_00, includeInNetWorth: true },
    ];
    const txns = [
      {
        id: 't1',
        bookedOn: '2026-10-15',
        kind: 'income' as const,
        description: 'Quincena',
        entries: [{ id: 'e1', transactionId: 't1', accountId: 'a1', amountMinor: 500_000_00 }],
      },
      {
        id: 't2',
        bookedOn: '2026-12-05',
        kind: 'expense' as const,
        description: 'Mercado',
        entries: [{ id: 'e2', transactionId: 't2', accountId: 'a1', amountMinor: -200_000_00 }],
      },
    ];

    const history = buildMonthlyNetWorthHistory(accounts, txns, '2026-12-12', 6);
    assert.equal(history.length, 6);
    assert.equal(history[0]?.netWorthMinor, 1_000_000_00); // Jul
    assert.equal(history[3]?.netWorthMinor, 1_500_000_00); // Oct
    assert.equal(history[5]?.netWorthMinor, 1_300_000_00); // Dec
  });
});

describe('insights: privacy-first category suggestion & assistant', () => {
  it('blocks suggestions without explicit consent and redacts account numbers', () => {
    assert.equal(suggestCategoryWithPrivacy('RAPPI 98765432 BOGOTA', false), null);
    const sug = suggestCategoryWithPrivacy('RAPPI 98765432 BOGOTA', true);
    assert.ok(sug);
    assert.equal(sug.categoryName, 'Restaurantes y Café');
    assert.equal(sug.sanitizedInput.includes('98765432'), false);
    assert.equal(stripSensitiveAccountNumbers('Cuenta 1234567890 pago'), 'Cuenta [redacted] pago');
  });

  it('answers natural Spanish questions about food spend and payday', () => {
    const ans = answerFinancialQuestion('¿Cuánto gasté en comida este mes?', {
      todayIso: '2026-12-12',
      availableToSpendMinor: 900_000_00,
      netWorthMinor: 1_500_000_00,
      nextPaydayIso: '2026-12-15',
      categories: [{ id: 'c1', name: 'Restaurantes y Café' }],
      transactions: [
        {
          id: 't1',
          bookedOn: '2026-12-08',
          kind: 'expense',
          description: 'Almuerzo',
          categoryId: 'c1',
          entries: [{ id: 'e1', transactionId: 't1', accountId: 'a1', amountMinor: -45_000_00 }],
        },
      ],
      recurringPayments: [],
      debts: [],
    });
    assert.equal(ans.amountMinor, 45_000_00);
  });
});

describe('insights: balance reconciliation & PDF statement parser', () => {
  it('computes exact balance adjustment delta', () => {
    assert.deepEqual(calculateBalanceReconciliationDelta(500_000_00, 500_000_00), {
      deltaMinor: 0,
      kind: 'matched',
    });
    assert.deepEqual(calculateBalanceReconciliationDelta(500_000_00, 480_000_00), {
      deltaMinor: -20_000_00,
      kind: 'expense',
    });
  });

  it('parses Colombian bank PDF lines without using parseFloat', () => {
    const sample = `
      05/12/2026 COMPRA D1 MEDELLIN -48.500,00
      10/12/2026 ABONO NOMINA EMPRESA 2.400.000,00
      12/12/2026 SALDO FINAL 2.351.500,00
    `;
    const rows = parseColombianPdfStatementText(sample, 2026);
    assert.equal(rows.length, 2);
    assert.equal(rows[0]?.bookedOn, '2026-12-05');
    assert.equal(rows[0]?.amountMinor, -48_500_00);
    assert.equal(rows[1]?.amountMinor, 2_400_000_00);
  });
});
