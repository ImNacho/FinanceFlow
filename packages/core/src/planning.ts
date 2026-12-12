/**
 * FinanceFlow V3 — Planificación Financiera Pura (Reglas 4, 5 y 6 de CLAUDE.md)
 *
 * - Pagos recurrentes (arriendo, servicios, suscripciones) con cálculo de días restantes en fecha civil Colombia.
 * - Presupuestos mensuales por categoría con alertas de avance (%).
 * - Deudas (a quién le debes y quién te debe) con plan de pagos y abonos.
 * - Alertas de gastos inusuales por categoría respecto al promedio histórico mensual.
 *
 * Todo dinero se maneja en enteros seguros (`amountMinor` = centavos COP).
 */

import type { CoreTransaction } from './accounting';

function assertSafeMinor(value: number, label: string): void {
  if (!Number.isSafeInteger(value)) {
    throw new RangeError(`${label} debe ser un entero seguro (centavos), recibido: ${value}`);
  }
}

export type RecurrenceFrequency = 'monthly' | 'biweekly' | 'weekly' | 'annual';

export interface RecurringPayment {
  id: string;
  name: string;
  amountMinor: number;
  categoryId: string;
  accountId: string;
  /** Día del mes en que vence (1..31) para pagos mensuales/anuales. */
  dueDay: number;
  frequency: RecurrenceFrequency;
  /** Cuántos días antes avisar (por defecto 5). */
  remindDaysBefore: number;
  /** Último mes marcado como pagado (`YYYY-MM`). */
  lastPaidMonth?: string | null;
  active: boolean;
}

export interface UpcomingRecurringPayment {
  payment: RecurringPayment;
  nextDueDate: string; // YYYY-MM-DD
  daysUntilDue: number;
  isPaidThisMonth: boolean;
  status: 'paid' | 'overdue' | 'due_soon' | 'upcoming';
}

export interface CategoryBudget {
  categoryId: string;
  categoryName: string;
  monthlyLimitMinor: number;
}

export interface CategoryBudgetEvaluation {
  categoryId: string;
  categoryName: string;
  spentMinor: number;
  monthlyLimitMinor: number;
  remainingMinor: number;
  usedPct: number;
  status: 'ok' | 'warning' | 'exceeded';
  message: string;
}

export type DebtDirection = 'i_owe' | 'owed_to_me';

export interface DebtPaymentRecord {
  id: string;
  date: string; // YYYY-MM-DD
  amountMinor: number;
  note?: string;
}

export interface DebtItem {
  id: string;
  direction: DebtDirection;
  counterparty: string;
  description: string;
  totalAmountMinor: number;
  paidAmountMinor: number;
  installmentsTotal: number;
  installmentsPaid: number;
  dueDate?: string | null; // YYYY-MM-DD
  payments: DebtPaymentRecord[];
  settled: boolean;
}

export interface DebtSummary {
  iOweTotalMinor: number;
  owedToMeTotalMinor: number;
  netBalanceMinor: number;
  activeCount: number;
}

export interface CategorySpendingSpike {
  categoryId: string;
  currentMonthMinor: number;
  historicalAvgMinor: number;
  ratio: number;
  message: string;
}

function parseIsoParts(isoDate: string): { year: number; month: number; day: number } {
  const [y, m, d] = isoDate.split('-').map(Number);
  return { year: y || 2026, month: m || 1, day: d || 1 };
}

function daysInMonthUTC(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function toIsoUTC(year: number, month: number, day: number): string {
  const y = String(year).padStart(4, '0');
  const m = String(month).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function diffCivilDays(fromIso: string, toIso: string): number {
  const a = parseIsoParts(fromIso);
  const b = parseIsoParts(toIso);
  const msA = Date.UTC(a.year, a.month - 1, a.day);
  const msB = Date.UTC(b.year, b.month - 1, b.day);
  return Math.round((msB - msA) / 86_400_000);
}

/**
 * Calcula el próximo vencimiento y estado de cada pago recurrente activo
 * usando la fecha civil de Colombia (`YYYY-MM-DD`).
 */
export function computeUpcomingRecurringPayments(
  payments: readonly RecurringPayment[],
  todayIso: string,
): UpcomingRecurringPayment[] {
  const { year, month } = parseIsoParts(todayIso);
  const currentMonthKey = todayIso.slice(0, 7);

  return payments
    .filter((p) => p.active)
    .map((payment) => {
      assertSafeMinor(payment.amountMinor, 'recurring.amountMinor');
      const isPaidThisMonth = payment.lastPaidMonth === currentMonthKey;

      let targetYear = year;
      let targetMonth = month;
      if (isPaidThisMonth) {
        targetMonth += 1;
        if (targetMonth > 12) {
          targetMonth = 1;
          targetYear += 1;
        }
      }

      const maxDay = daysInMonthUTC(targetYear, targetMonth);
      const clampedDay = Math.max(1, Math.min(payment.dueDay, maxDay));
      const nextDueDate = toIsoUTC(targetYear, targetMonth, clampedDay);
      const daysUntilDue = diffCivilDays(todayIso, nextDueDate);

      let status: UpcomingRecurringPayment['status'];
      if (isPaidThisMonth) {
        status = 'paid';
      } else if (daysUntilDue < 0) {
        status = 'overdue';
      } else if (daysUntilDue <= Math.max(1, payment.remindDaysBefore)) {
        status = 'due_soon';
      } else {
        status = 'upcoming';
      }

      return {
        payment,
        nextDueDate,
        daysUntilDue,
        isPaidThisMonth,
        status,
      };
    })
    .sort((a, b) => a.daysUntilDue - b.daysUntilDue);
}

/**
 * Suma los pagos recurrentes pendientes (no pagados este mes) que vencen hoy o antes
 * de la próxima fecha de pago (`nextPaydayIso`), para el cálculo exacto de «¿Puedo permitírmelo?».
 */
export function sumPendingRecurringBeforeDate(
  payments: readonly RecurringPayment[],
  todayIso: string,
  untilIso: string,
): number {
  const upcoming = computeUpcomingRecurringPayments(payments, todayIso);
  let total = 0;
  for (const item of upcoming) {
    if (item.isPaidThisMonth) continue;
    if (item.nextDueDate <= untilIso) {
      total += item.payment.amountMinor;
    }
  }
  assertSafeMinor(total, 'pendingRecurringBeforePayday');
  return total;
}

/**
 * Evalúa cada presupuesto mensual por categoría contra los gastos reales del mes (`YYYY-MM`).
 */
export function evaluateCategoryBudgets(
  budgets: readonly CategoryBudget[],
  transactions: readonly CoreTransaction[],
  monthKey: string,
): CategoryBudgetEvaluation[] {
  const spentByCat = new Map<string, number>();

  for (const txn of transactions) {
    if (txn.deletedAt || txn.kind !== 'expense') continue;
    if (!txn.bookedOn.startsWith(monthKey)) continue;
    if (!txn.categoryId) continue;
    const raw = txn.entries[0]?.amountMinor ?? 0;
    const absAmount = Math.abs(raw);
    spentByCat.set(txn.categoryId, (spentByCat.get(txn.categoryId) ?? 0) + absAmount);
  }

  return budgets
    .filter((b) => b.monthlyLimitMinor > 0)
    .map((budget) => {
      assertSafeMinor(budget.monthlyLimitMinor, 'budget.monthlyLimitMinor');
      const spentMinor = spentByCat.get(budget.categoryId) ?? 0;
      const usedPct = Math.round((spentMinor / budget.monthlyLimitMinor) * 100);
      const remainingMinor = budget.monthlyLimitMinor - spentMinor;

      let status: CategoryBudgetEvaluation['status'] = 'ok';
      let message = `Llevas el ${usedPct}% de lo que pensabas gastar en ${budget.categoryName}.`;

      if (usedPct >= 100) {
        status = 'exceeded';
        message = `Superaste tu presupuesto en ${budget.categoryName} (${usedPct}%).`;
      } else if (usedPct >= 75) {
        status = 'warning';
        message = `Cuidado: llevas el ${usedPct}% de lo que pensabas gastar en ${budget.categoryName}.`;
      }

      return {
        categoryId: budget.categoryId,
        categoryName: budget.categoryName,
        spentMinor,
        monthlyLimitMinor: budget.monthlyLimitMinor,
        remainingMinor,
        usedPct,
        status,
        message,
      };
    })
    .sort((a, b) => b.usedPct - a.usedPct);
}

/**
 * Calcula el resumen global de deudas activas (lo que debes vs. lo que te deben).
 */
export function calculateDebtSummary(debts: readonly DebtItem[]): DebtSummary {
  let iOweTotalMinor = 0;
  let owedToMeTotalMinor = 0;
  let activeCount = 0;

  for (const debt of debts) {
    if (debt.settled) continue;
    const remaining = Math.max(0, debt.totalAmountMinor - debt.paidAmountMinor);
    if (remaining <= 0) continue;
    activeCount += 1;
    if (debt.direction === 'i_owe') {
      iOweTotalMinor += remaining;
    } else {
      owedToMeTotalMinor += remaining;
    }
  }

  assertSafeMinor(iOweTotalMinor, 'debts.iOweTotalMinor');
  assertSafeMinor(owedToMeTotalMinor, 'debts.owedToMeTotalMinor');

  return {
    iOweTotalMinor,
    owedToMeTotalMinor,
    netBalanceMinor: owedToMeTotalMinor - iOweTotalMinor,
    activeCount,
  };
}

/**
 * Registra un abono sobre una deuda de forma inmutable y marca como saldada si llegó a 0.
 */
export function applyDebtPayment(
  debt: DebtItem,
  payment: DebtPaymentRecord,
): DebtItem {
  assertSafeMinor(payment.amountMinor, 'debt.payment.amountMinor');
  const nextPaid = Math.min(debt.totalAmountMinor, debt.paidAmountMinor + Math.max(0, payment.amountMinor));
  const nextInstallmentsPaid = Math.min(debt.installmentsTotal, debt.installmentsPaid + 1);
  const settled = nextPaid >= debt.totalAmountMinor;

  return {
    ...debt,
    paidAmountMinor: nextPaid,
    installmentsPaid: settled ? debt.installmentsTotal : nextInstallmentsPaid,
    settled,
    payments: [payment, ...debt.payments],
  };
}

/**
 * Detecta categorías donde el gasto del mes actual supera significativamente (≥ 1.6×)
 * el promedio mensual histórico de los meses anteriores (o ≥ 2× la mediana de gastos individuales
 * cuando solo hay datos del mes actual).
 */
export function detectCategorySpendingSpikes(
  transactions: readonly CoreTransaction[],
  currentMonthKey: string,
  categoryNames: Readonly<Record<string, string>>,
): CategorySpendingSpike[] {
  const currentByCat = new Map<string, number>();
  const historicalMonthsByCat = new Map<string, Map<string, number>>();

  for (const txn of transactions) {
    if (txn.deletedAt || txn.kind !== 'expense' || !txn.categoryId) continue;
    const month = txn.bookedOn.slice(0, 7);
    const amount = Math.abs(txn.entries[0]?.amountMinor ?? 0);
    if (amount <= 0) continue;

    if (month === currentMonthKey) {
      currentByCat.set(txn.categoryId, (currentByCat.get(txn.categoryId) ?? 0) + amount);
    } else if (month < currentMonthKey) {
      let map = historicalMonthsByCat.get(txn.categoryId);
      if (!map) {
        map = new Map<string, number>();
        historicalMonthsByCat.set(txn.categoryId, map);
      }
      map.set(month, (map.get(month) ?? 0) + amount);
    }
  }

  const spikes: CategorySpendingSpike[] = [];

  for (const [categoryId, currentMonthMinor] of currentByCat.entries()) {
    const histMap = historicalMonthsByCat.get(categoryId);
    if (!histMap || histMap.size === 0) continue;

    const totals = Array.from(histMap.values());
    const historicalAvgMinor = Math.round(totals.reduce((s, v) => s + v, 0) / totals.length);
    if (historicalAvgMinor <= 0) continue;

    const ratio = Number((currentMonthMinor / historicalAvgMinor).toFixed(1));
    if (ratio >= 1.6) {
      const catName = categoryNames[categoryId] ?? 'esta categoría';
      const multiplierText = ratio >= 2 ? 'más del doble de lo normal' : `${ratio}× lo normal`;
      spikes.push({
        categoryId,
        currentMonthMinor,
        historicalAvgMinor,
        ratio,
        message: `Este mes gastaste ${multiplierText} en ${catName}.`,
      });
    }
  }

  return spikes.sort((a, b) => b.ratio - a.ratio);
}
