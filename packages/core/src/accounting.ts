/**
 * FinanceFlow V3 — Motor Contable y Definiciones Financieras (Sección 5 y 9)
 *
 * - Fuente única de verdad para saldos, liquidez, disponible para gastar,
 *   ahorro mensual, patrimonio neto, variación mensual (días 1..N) y "¿Puedo permitírmelo?".
 */

import { assertSafeMinor, isZeroSum, pesosToMinor } from './money';
import { addCivilDays, parseCivilDate } from './regions/co/date';

export type AccountType =
  | 'bank'
  | 'wallet'
  | 'cash'
  | 'pocket'
  | 'investment'
  | 'credit_card'
  | 'loan';

export type TransactionKind =
  | 'income'
  | 'expense'
  | 'transfer'
  | 'adjustment'
  | 'opening_balance';

export interface CoreAccount {
  id: string;
  name: string;
  type: AccountType;
  parentAccountId?: string | null;
  openingBalanceMinor: number;
  isReserved?: boolean;
  isGmfExempt?: boolean;
  includeInNetWorth?: boolean;
  deletedAt?: string | null;
}

export interface CoreEntry {
  id: string;
  transactionId: string;
  accountId: string;
  amountMinor: number; // firmado
}

/**
 * Lugar donde se generó un movimiento (metadato opcional; no afecta saldos).
 * - `device`: coordenadas del iPhone al recibir el aviso (atajo con «Obtener ubicación actual»).
 * - `merchant_search`: punto aproximado del comercio buscado por nombre y ciudad (estimación).
 * - `bank_text`: ciudad leída del texto del aviso bancario (sin coordenadas).
 */
export interface TransactionLocation {
  source: 'device' | 'merchant_search' | 'bank_text';
  lat?: number | null;
  lon?: number | null;
  accuracyM?: number | null;
  /** Texto para mostrar, p. ej. «Cra. 43A, El Poblado, Medellín». */
  label: string;
  neighborhood?: string | null;
  city?: string | null;
}

export interface CoreTransaction {
  id: string;
  kind: TransactionKind;
  bookedOn: string; // 'YYYY-MM-DD'
  description: string;
  categoryId?: string | null;
  merchantNormalized?: string | null;
  deletedAt?: string | null;
  location?: TransactionLocation | null;
  entries: CoreEntry[];
}

export const LIQUID_ACCOUNT_TYPES: ReadonlySet<AccountType> = new Set([
  'bank',
  'wallet',
  'cash',
  'pocket',
]);

export const LIABILITY_ACCOUNT_TYPES: ReadonlySet<AccountType> = new Set([
  'credit_card',
  'loan',
]);

/**
 * Construye los dos asientos opuestos de una transferencia entre cuentas propias o hacia un bolsillo.
 */
export function buildTransferEntries(params: {
  transactionId: string;
  fromAccountId: string;
  toAccountId: string;
  amountMinor: number;
}): [CoreEntry, CoreEntry] {
  if (params.fromAccountId === params.toAccountId) {
    throw new Error('Las cuentas de origen y destino deben ser distintas');
  }
  assertSafeMinor(params.amountMinor, 'transfer amountMinor');
  const absAmount = Math.abs(params.amountMinor);
  if (absAmount <= 0) {
    throw new Error('El monto de la transferencia debe ser mayor que cero');
  }

  return [
    {
      id: `${params.transactionId}-out`,
      transactionId: params.transactionId,
      accountId: params.fromAccountId,
      amountMinor: -absAmount,
    },
    {
      id: `${params.transactionId}-in`,
      transactionId: params.transactionId,
      accountId: params.toAccountId,
      amountMinor: absAmount,
    },
  ];
}

/**
 * Verifica que una transacción cumpla las invariantes de partida doble ligera (ADR-05).
 */
export function validateTransactionInvariant(txn: CoreTransaction): boolean {
  if (txn.entries.length === 0) {
    return false;
  }
  for (const e of txn.entries) {
    assertSafeMinor(e.amountMinor);
    if (e.amountMinor === 0) {
      return false;
    }
  }
  if (txn.kind === 'transfer') {
    return txn.entries.length === 2 && isZeroSum(txn.entries.map((e) => e.amountMinor));
  }
  return true;
}

/**
 * Saldo de una cuenta = Saldo inicial + suma de sus asientos en transacciones no borradas.
 */
export function calculateAccountBalance(
  account: Pick<CoreAccount, 'id' | 'openingBalanceMinor'>,
  transactions: readonly CoreTransaction[],
): number {
  assertSafeMinor(account.openingBalanceMinor);
  let total = account.openingBalanceMinor;

  for (const txn of transactions) {
    if (txn.deletedAt) continue;
    for (const entry of txn.entries) {
      if (entry.accountId === account.id) {
        assertSafeMinor(entry.amountMinor);
        total += entry.amountMinor;
      }
    }
  }
  return total === 0 ? 0 : total;
}

/**
 * Liquidez total = Suma de saldos de cuentas `bank`, `wallet`, `cash` y `pocket`.
 */
export function calculateTotalLiquidity(
  accounts: readonly CoreAccount[],
  transactions: readonly CoreTransaction[],
): number {
  let total = 0;
  for (const account of accounts) {
    if (account.deletedAt) continue;
    if (LIQUID_ACCOUNT_TYPES.has(account.type)) {
      total += calculateAccountBalance(account, transactions);
    }
  }
  return total === 0 ? 0 : total;
}

/**
 * Disponible para gastar = Liquidez total − bolsillos marcados como reservados (`isReserved = true`).
 */
export function calculateAvailableToSpend(
  accounts: readonly CoreAccount[],
  transactions: readonly CoreTransaction[],
): number {
  const liquidity = calculateTotalLiquidity(accounts, transactions);
  let reserved = 0;
  for (const account of accounts) {
    if (account.deletedAt) continue;
    if (account.type === 'pocket' && account.isReserved) {
      reserved += Math.max(0, calculateAccountBalance(account, transactions));
    }
  }
  const available = liquidity - reserved;
  return available === 0 ? 0 : available;
}

/**
 * Suma de transacciones `income` o `expense` dentro de un rango inclusivo de fechas civiles `[startDate, endDate]`.
 * Las transferencias (`transfer`) y ajustes (`adjustment`) NUNCA cuentan como ingreso ni gasto.
 */
export function calculatePeriodTotals(
  transactions: readonly CoreTransaction[],
  startDate: string,
  endDate: string,
): {
  incomeMinor: number;
  expenseMinor: number;
  savingsMinor: number;
  savingsRatePct: number | null; // null cuando el ingreso es 0 ("No disponible", Regla 11)
} {
  let incomeMinor = 0;
  let expenseMinor = 0;

  for (const txn of transactions) {
    if (txn.deletedAt) continue;
    if (txn.bookedOn < startDate || txn.bookedOn > endDate) continue;

    if (txn.kind === 'income') {
      for (const entry of txn.entries) {
        if (entry.amountMinor > 0) {
          incomeMinor += entry.amountMinor;
        }
      }
    } else if (txn.kind === 'expense') {
      for (const entry of txn.entries) {
        expenseMinor += Math.abs(entry.amountMinor);
      }
    }
  }

  const savingsMinor = incomeMinor - expenseMinor;
  const savingsRatePct =
    incomeMinor > 0 ? Math.round(((savingsMinor / incomeMinor) * 100) * 10) / 10 : null;

  return {
    incomeMinor,
    expenseMinor,
    savingsMinor,
    savingsRatePct,
  };
}

/**
 * Patrimonio neto = Activos − Pasivos de cuentas con `includeInNetWorth !== false`.
 */
export function calculateNetWorth(
  accounts: readonly CoreAccount[],
  transactions: readonly CoreTransaction[],
): {
  assetsMinor: number;
  liabilitiesMinor: number;
  netWorthMinor: number;
} {
  let assetsMinor = 0;
  let liabilitiesMinor = 0;

  for (const account of accounts) {
    if (account.deletedAt || account.includeInNetWorth === false) continue;
    const balance = calculateAccountBalance(account, transactions);
    if (LIABILITY_ACCOUNT_TYPES.has(account.type)) {
      // En una tarjeta o préstamo, el saldo negativo representa deuda pendiente
      liabilitiesMinor += balance < 0 ? Math.abs(balance) : balance;
    } else {
      assetsMinor += balance;
    }
  }

  return {
    assetsMinor,
    liabilitiesMinor,
    netWorthMinor: assetsMinor - liabilitiesMinor,
  };
}

/**
 * Variación mensual justa (Sección 5):
 * Compara los días 1 a N del mes actual contra los días 1 a N del mes anterior,
 * nunca un mes parcial contra un mes completo.
 */
export function calculateMonthOverMonthVariation(
  transactions: readonly CoreTransaction[],
  referenceTodayStr: string,
): {
  currentPeriodExpenseMinor: number;
  previousPeriodExpenseMinor: number;
  differenceMinor: number;
  variationPct: number | null; // null si el mes anterior fue 0 ("No disponible")
} {
  const { year, month, day } = parseCivilDate(referenceTodayStr);
  const pad2 = (n: number) => String(n).padStart(2, '0');

  const currentStart = `${year}-${pad2(month)}-01`;
  const currentEnd = referenceTodayStr;

  const prevMonthDate = new Date(Date.UTC(year, month - 2, 1));
  const prevYear = prevMonthDate.getUTCFullYear();
  const prevMonth = prevMonthDate.getUTCMonth() + 1;
  const prevMaxDay = new Date(Date.UTC(prevYear, prevMonth, 0)).getUTCDate();
  const clampedPrevDay = Math.min(day, prevMaxDay);

  const prevStart = `${prevYear}-${pad2(prevMonth)}-01`;
  const prevEnd = `${prevYear}-${pad2(prevMonth)}-${pad2(clampedPrevDay)}`;

  const current = calculatePeriodTotals(transactions, currentStart, currentEnd);
  const previous = calculatePeriodTotals(transactions, prevStart, prevEnd);

  const differenceMinor = current.expenseMinor - previous.expenseMinor;
  const variationPct =
    previous.expenseMinor > 0
      ? Math.round(((differenceMinor / previous.expenseMinor) * 100) * 10) / 10
      : null;

  return {
    currentPeriodExpenseMinor: current.expenseMinor,
    previousPeriodExpenseMinor: previous.expenseMinor,
    differenceMinor,
    variationPct,
  };
}

export interface ExpectedOccurrence {
  dueOn: string; // 'YYYY-MM-DD'
  expectedMinor: number; // positivo para ingreso esperado, negativo para compromiso/pago esperado
  description: string;
}

export interface CanAffordResult {
  verdict: 'viable' | 'caution' | 'not_recommended';
  lowestProjectedBalanceMinor: number;
  safetyBufferMinor: number;
  delayedGoalNames: string[];
  disclaimer: string;
}

export const FINANCIAL_ESTIMATE_DISCLAIMER =
  'Estimación basada en tus datos; no es asesoría financiera';

/**
 * Motor determinista "¿Puedo permitírmelo?" (Sección 9):
 * Proyecta el saldo disponible desde `todayStr` hasta `nextPaydayStr` considerando las ocurrencias esperadas,
 * resta la compra propuesta y compara el punto más bajo contra el colchón mínimo (por defecto 10% del ingreso mensual).
 */
export function evaluateCanAfford(params: {
  availableToSpendMinor: number;
  purchaseAmountMinor: number;
  monthlyIncomeMinor: number;
  safetyBufferBps?: number; // 1000 bps = 10% por defecto
  todayStr: string;
  nextPaydayStr: string;
  upcomingOccurrences?: readonly ExpectedOccurrence[];
  delayedGoalNames?: readonly string[];
}): CanAffordResult {
  assertSafeMinor(params.availableToSpendMinor);
  assertSafeMinor(params.purchaseAmountMinor);
  assertSafeMinor(params.monthlyIncomeMinor);

  const bufferBps = params.safetyBufferBps ?? 1000;
  const safetyBufferMinor =
    params.monthlyIncomeMinor > 0
      ? Math.round((params.monthlyIncomeMinor * bufferBps) / 10_000)
      : pesosToMinor(100_000);

  const purchaseAbs = Math.abs(params.purchaseAmountMinor);
  let runningBalance = params.availableToSpendMinor - purchaseAbs;
  let lowestProjectedBalanceMinor = runningBalance;

  const sortedOccurrences = [...(params.upcomingOccurrences ?? [])]
    .filter((o) => o.dueOn >= params.todayStr && o.dueOn < params.nextPaydayStr)
    .sort((a, b) => a.dueOn.localeCompare(b.dueOn));

  let cursor = params.todayStr;
  while (cursor < params.nextPaydayStr) {
    for (const occ of sortedOccurrences) {
      if (occ.dueOn === cursor) {
        runningBalance += occ.expectedMinor;
      }
    }
    if (runningBalance < lowestProjectedBalanceMinor) {
      lowestProjectedBalanceMinor = runningBalance;
    }
    cursor = addCivilDays(cursor, 1);
  }

  const delayedGoalNames = [...(params.delayedGoalNames ?? [])];

  let verdict: CanAffordResult['verdict'];
  if (lowestProjectedBalanceMinor < 0) {
    verdict = 'not_recommended';
  } else if (lowestProjectedBalanceMinor < safetyBufferMinor || delayedGoalNames.length > 0) {
    verdict = 'caution';
  } else {
    verdict = 'viable';
  }

  return {
    verdict,
    lowestProjectedBalanceMinor,
    safetyBufferMinor,
    delayedGoalNames,
    disclaimer: FINANCIAL_ESTIMATE_DISCLAIMER,
  };
}
