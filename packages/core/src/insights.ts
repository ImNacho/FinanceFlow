/**
 * FinanceFlow V3 — Insights, Patrimonio en el Tiempo, Asistente Conversacional,
 * Sugerencia de Categorías con Privacidad, Conciliación de Saldo y Parser de Extractos PDF CO.
 *
 * Todo dinero se calcula en enteros seguros (`amountMinor` = centavos COP, Regla 5 de CLAUDE.md).
 */

import type { CoreAccount, CoreTransaction } from './accounting';
import type { DebtItem, RecurringPayment } from './planning';

const CAT_IDS = {
  SALARIO: '10000000-0000-0000-0000-000000000001',
  SUPERMERCADO: '20000000-0000-0000-0000-000000000002',
  RESTAURANTES: '20000000-0000-0000-0000-000000000003',
  SERVICIOS_PUBLICOS: '20000000-0000-0000-0000-000000000006',
  TRANSPORTE: '20000000-0000-0000-0000-000000000007',
  ENTRETENIMIENTO: '20000000-0000-0000-0000-000000000008',
  SALUD: '20000000-0000-0000-0000-000000000009',
  OTROS_GASTOS: '20000000-0000-0000-0000-000000000012',
} as const;

export interface MonthlyNetWorthPoint {
  monthKey: string; // YYYY-MM
  label: string; // e.g. "Jul", "Ago"
  netWorthMinor: number;
  incomeMinor: number;
  expenseMinor: number;
}

const MONTH_SHORT_ES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

function shiftMonthKey(monthKey: string, deltaMonths: number): string {
  const [yStr, mStr] = monthKey.split('-');
  const baseYear = Number(yStr) || 2026;
  const baseMonth = (Number(mStr) || 1) - 1;
  const total = baseYear * 12 + baseMonth + deltaMonths;
  const nextYear = Math.floor(total / 12);
  const nextMonth = ((total % 12) + 12) % 12;
  return `${String(nextYear).padStart(4, '0')}-${String(nextMonth + 1).padStart(2, '0')}`;
}

/**
 * Reconstruye la evolución del patrimonio neto mes a mes durante los últimos `monthsCount` meses
 * a partir de los saldos iniciales y los movimientos contables reales.
 */
export function buildMonthlyNetWorthHistory(
  accounts: readonly CoreAccount[],
  transactions: readonly CoreTransaction[],
  todayIso: string,
  monthsCount = 6,
): MonthlyNetWorthPoint[] {
  const currentMonth = todayIso.slice(0, 7);
  const includedIds = new Set(
    accounts.filter((a) => !a.deletedAt && a.includeInNetWorth !== false).map((a) => a.id),
  );
  const openingTotal = accounts
    .filter((a) => !a.deletedAt && a.includeInNetWorth !== false)
    .reduce((sum, a) => sum + a.openingBalanceMinor, 0);

  const months: string[] = [];
  for (let i = monthsCount - 1; i >= 0; i--) {
    months.push(shiftMonthKey(currentMonth, -i));
  }

  return months.map((monthKey) => {
    const monthIndex = Math.max(0, Math.min(11, Number(monthKey.slice(5, 7)) - 1));
    let cumulativeDelta = 0;
    let incomeMinor = 0;
    let expenseMinor = 0;

    for (const txn of transactions) {
      if (txn.deletedAt) continue;
      const txnMonth = txn.bookedOn.slice(0, 7);
      if (txnMonth > monthKey) continue;

      for (const entry of txn.entries) {
        if (includedIds.has(entry.accountId)) {
          cumulativeDelta += entry.amountMinor;
        }
      }

      if (txnMonth === monthKey) {
        const amt = Math.abs(txn.entries[0]?.amountMinor ?? 0);
        if (txn.kind === 'income') incomeMinor += amt;
        else if (txn.kind === 'expense') expenseMinor += amt;
      }
    }

    return {
      monthKey,
      label: MONTH_SHORT_ES[monthIndex] ?? monthKey,
      netWorthMinor: openingTotal + cumulativeDelta,
      incomeMinor,
      expenseMinor,
    };
  });
}

/** Elimina números de cuenta o tarjeta (4+ dígitos seguidos) antes de sugerir categoría. */
export function stripSensitiveAccountNumbers(text: string): string {
  return text.replace(/\b\d{4,}\b/g, '[redacted]').trim();
}

export interface CategorySuggestionResult {
  categoryId: string;
  categoryName: string;
  confidence: 'high' | 'medium' | 'low';
  sanitizedInput: string;
  reason: string;
}

const KEYWORD_RULES: Array<{ pattern: RegExp; categoryId: string; categoryName: string; reason: string }> = [
  {
    pattern: /rappi|uber\s*eats|restaurante|caf[eé]|juan\s*valdez|crepes|corral|almuerzo|cena|pizza|hamburguesa|panader[ií]a|comida/i,
    categoryId: CAT_IDS.RESTAURANTES,
    categoryName: 'Restaurantes y Café',
    reason: 'Coincide con comercio de comida o café',
  },
  {
    pattern: /d1|ara|exito|[eé]xito|jumbo|carulla|ol[ií]mpica|makro|supermercado|mercado|fruver|justo\s*y\s*bueno/i,
    categoryId: CAT_IDS.SUPERMERCADO,
    categoryName: 'Supermercado',
    reason: 'Coincide con supermercado colombiano',
  },
  {
    pattern: /uber|didi|indrive|cabify|metro|transmilenio|mio|taxi|gasolina|terpel|primax|peaje|parqueadero|transporte/i,
    categoryId: CAT_IDS.TRANSPORTE,
    categoryName: 'Transporte',
    reason: 'Coincide con movilidad o combustible',
  },
  {
    pattern: /epm|enel|vanti|acueducto|claro|movistar|tigo|wom|etb|internet|celular|luz|agua|gas|arriendo|administraci[oó]n/i,
    categoryId: CAT_IDS.SERVICIOS_PUBLICOS,
    categoryName: 'Servicios Públicos',
    reason: 'Coincide con servicios del hogar o telecomunicaciones',
  },
  {
    pattern: /netflix|spotify|disney|hbo|prime|youtube|icloud|apple\s*one|chatgpt|cine|cinecolombia|procinal|boleta/i,
    categoryId: CAT_IDS.ENTRETENIMIENTO,
    categoryName: 'Entretenimiento',
    reason: 'Coincide con suscripción digital o entretenimiento',
  },
  {
    pattern: /farmatodo|cruz\s*verde|droguer[ií]a|eps|sura|sanitas|m[eé]dico|odontolog|cl[ií]nica|salud/i,
    categoryId: CAT_IDS.SALUD,
    categoryName: 'Salud y Farmacia',
    reason: 'Coincide con farmacia o servicios de salud',
  },
  {
    pattern: /n[oó]mina|salario|quincena|pago\s*de\s*empresa/i,
    categoryId: CAT_IDS.SALARIO,
    categoryName: 'Salario / Nómina',
    reason: 'Coincide con abono de nómina',
  },
];

/**
 * Sugiere la categoría de un movimiento únicamente cuando el usuario otorgó permiso explícito,
 * anonimizando siempre cualquier número de cuenta o tarjeta antes de procesar el texto.
 */
export function suggestCategoryWithPrivacy(
  description: string,
  consentGranted: boolean,
): CategorySuggestionResult | null {
  if (!consentGranted || !description.trim()) return null;
  const sanitizedInput = stripSensitiveAccountNumbers(description);
  for (const rule of KEYWORD_RULES) {
    if (rule.pattern.test(sanitizedInput)) {
      return {
        categoryId: rule.categoryId,
        categoryName: rule.categoryName,
        confidence: 'high',
        sanitizedInput,
        reason: rule.reason,
      };
    }
  }
  return {
    categoryId: CAT_IDS.OTROS_GASTOS,
    categoryName: 'Otros gastos',
    confidence: 'low',
    sanitizedInput,
    reason: 'Sin coincidencia directa; puedes ajustarla manualmente',
  };
}

export interface AssistantContext {
  todayIso: string;
  availableToSpendMinor: number;
  netWorthMinor: number;
  nextPaydayIso: string;
  transactions: readonly CoreTransaction[];
  categories: ReadonlyArray<{ id: string; name: string }>;
  recurringPayments: readonly RecurringPayment[];
  debts: readonly DebtItem[];
}

export interface AssistantAnswer {
  headline: string;
  detail: string;
  amountMinor?: number;
}

function normalizeText(raw: string): string {
  return raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

const CATEGORY_SYNONYMS: Record<string, string[]> = {
  comida: ['restaurante', 'restaurantes', 'cafe', 'mercado', 'comida', 'almuerzo'],
  restaurantes: ['restaurante', 'restaurantes', 'cafe'],
  mercado: ['mercado', 'supermercado'],
  transporte: ['transporte', 'uber', 'gasolina', 'movilidad'],
  servicios: ['servicios', 'internet', 'luz', 'agua', 'arriendo'],
  entretenimiento: ['entretenimiento', 'cine', 'suscripciones', 'netflix', 'spotify'],
  salud: ['salud', 'farmacia', 'medico'],
};

/**
 * Asistente conversacional local 100% privado (no envía datos bancarios a terceros):
 * responde preguntas cotidianas sobre gastos, ingresos, saldo, quincena, pagos fijos y deudas.
 */
export function answerFinancialQuestion(
  question: string,
  ctx: AssistantContext,
): AssistantAnswer {
  const q = normalizeText(question);
  const currentMonth = ctx.todayIso.slice(0, 7);
  const activeTxns = ctx.transactions.filter((t) => !t.deletedAt);
  const monthTxns = activeTxns.filter((t) => t.bookedOn.startsWith(currentMonth));

  // 1. Preguntas sobre quincena
  if (/quincena|cuando\s+me\s+pagan|proximo\s+pago/.test(q)) {
    return {
      headline: `Tu próxima quincena es el ${ctx.nextPaydayIso}`,
      detail: 'Calculada con días hábiles y festivos de Colombia.',
    };
  }

  // 2. Preguntas sobre deudas
  if (/debo|deuda|me\s+deben|prestamo/.test(q)) {
    const activeDebts = ctx.debts.filter((d) => !d.settled);
    const iOwe = activeDebts
      .filter((d) => d.direction === 'i_owe')
      .reduce((s, d) => s + Math.max(0, d.totalAmountMinor - d.paidAmountMinor), 0);
    const owedToMe = activeDebts
      .filter((d) => d.direction === 'owed_to_me')
      .reduce((s, d) => s + Math.max(0, d.totalAmountMinor - d.paidAmountMinor), 0);
    return {
      headline: `Debes ${Math.round(iOwe / 100).toLocaleString('es-CO')} COP y te deben ${Math.round(owedToMe / 100).toLocaleString('es-CO')} COP`,
      detail: `Tienes ${activeDebts.length} deuda(s) activa(s) en tu plan de pagos.`,
      amountMinor: owedToMe - iOwe,
    };
  }

  // 3. Preguntas sobre pagos fijos pendientes
  if (/pago\s*fijo|recurrente|arriendo|pendiente/.test(q)) {
    const unpaid = ctx.recurringPayments.filter((p) => p.active && p.lastPaidMonth !== currentMonth);
    const total = unpaid.reduce((s, p) => s + p.amountMinor, 0);
    return {
      headline:
        unpaid.length > 0
          ? `Tienes ${unpaid.length} pago(s) fijo(s) pendiente(s) este mes`
          : 'Ya tienes todos tus pagos fijos al día este mes',
      detail:
        unpaid.length > 0
          ? `Incluye: ${unpaid.slice(0, 3).map((p) => p.name).join(', ')}.`
          : 'No hay vencimientos pendientes registrados.',
      amountMinor: total,
    };
  }

  // 4. Preguntas sobre saldo / disponible / patrimonio
  if (/saldo|disponible|puedo\s+gastar|cuanto\s+tengo|patrimonio/.test(q)) {
    return {
      headline: 'Tu saldo disponible para gastar hoy',
      detail: `Patrimonio neto total: $${Math.round(ctx.netWorthMinor / 100).toLocaleString('es-CO')} COP.`,
      amountMinor: ctx.availableToSpendMinor,
    };
  }

  // 5. Preguntas sobre ingresos del mes
  if (/entro|ingres|gane|recibi/.test(q)) {
    const totalIncome = monthTxns
      .filter((t) => t.kind === 'income')
      .reduce((s, t) => s + Math.abs(t.entries[0]?.amountMinor ?? 0), 0);
    return {
      headline: 'Tus ingresos acumulados este mes',
      detail: `Basado en ${monthTxns.filter((t) => t.kind === 'income').length} ingreso(s) registrado(s) en ${currentMonth}.`,
      amountMinor: totalIncome,
    };
  }

  // 6. ¿En qué gasté más?
  if (/en\s+que\s+gaste\s+mas|mayor\s+gasto|categoria\s+mas\s+alta/.test(q)) {
    const byCat = new Map<string, number>();
    for (const t of monthTxns) {
      if (t.kind !== 'expense') continue;
      const cid = t.categoryId ?? 'other';
      byCat.set(cid, (byCat.get(cid) ?? 0) + Math.abs(t.entries[0]?.amountMinor ?? 0));
    }
    const top = Array.from(byCat.entries()).sort((a, b) => b[1] - a[1])[0];
    if (!top) {
      return {
        headline: 'Aún no tienes gastos este mes',
        detail: 'Registra tu primer movimiento para ver en qué categoría gastas más.',
        amountMinor: 0,
      };
    }
    const catName = ctx.categories.find((c) => c.id === top[0])?.name ?? 'Otros gastos';
    return {
      headline: `Tu mayor gasto este mes es ${catName}`,
      detail: `Es la categoría #1 en ${currentMonth}.`,
      amountMinor: top[1],
    };
  }

  // 7. Gasto por categoría específica ("¿cuánto gasté en comida / transporte / salud?")
  for (const [key, synonyms] of Object.entries(CATEGORY_SYNONYMS)) {
    if (synonyms.some((word) => q.includes(word))) {
      const matchingCatIds = new Set(
        ctx.categories
          .filter((c) => {
            const cname = normalizeText(c.name);
            return synonyms.some((w) => cname.includes(w));
          })
          .map((c) => c.id),
      );
      const matched = monthTxns.filter(
        (t) =>
          t.kind === 'expense' &&
          ((t.categoryId && matchingCatIds.has(t.categoryId)) ||
            synonyms.some((w) => normalizeText(t.description).includes(w))),
      );
      const total = matched.reduce((s, t) => s + Math.abs(t.entries[0]?.amountMinor ?? 0), 0);
      return {
        headline: `Gasto en ${key} este mes`,
        detail: `Encontré ${matched.length} movimiento(s) en ${currentMonth}.`,
        amountMinor: total,
      };
    }
  }

  // 8. Respuesta general de gastos del mes
  const totalExpense = monthTxns
    .filter((t) => t.kind === 'expense')
    .reduce((s, t) => s + Math.abs(t.entries[0]?.amountMinor ?? 0), 0);
  return {
    headline: 'Resumen de gastos este mes',
    detail: `Tienes ${monthTxns.filter((t) => t.kind === 'expense').length} gasto(s) registrado(s) en ${currentMonth}. Prueba preguntar por comida, transporte, quincena o deudas.`,
    amountMinor: totalExpense,
  };
}

/**
 * Calcula la diferencia exacta en centavos para cuadrar el saldo de una cuenta con el banco.
 */
export function calculateBalanceReconciliationDelta(
  currentAppBalanceMinor: number,
  realBankBalanceMinor: number,
): { deltaMinor: number; kind: 'income' | 'expense' | 'matched' } {
  const deltaMinor = realBankBalanceMinor - currentAppBalanceMinor;
  if (deltaMinor === 0) return { deltaMinor: 0, kind: 'matched' };
  return {
    deltaMinor,
    kind: deltaMinor > 0 ? 'income' : 'expense',
  };
}

export interface ParsedPdfStatementRow {
  bookedOn: string; // YYYY-MM-DD
  description: string;
  amountMinor: number; // positivo ingreso, negativo gasto
}

/**
 * Extrae líneas de movimientos desde el texto plano de un extracto PDF bancario colombiano
 * (Bancolombia, Davivienda, Nequi, Nu, Banco de Bogotá, BBVA).
 */
export function parseColombianPdfStatementText(
  rawText: string,
  fallbackYear: number,
): ParsedPdfStatementRow[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter((l) => l.length >= 10);

  const rows: ParsedPdfStatementRow[] = [];
  // Patrón común: fecha (YYYY-MM-DD, YYYY/MM/DD, DD/MM/YYYY o DD/MM) + descripción + monto COP
  const lineRegex =
    /^(\d{4}[-/]\d{2}[-/]\d{2}|\d{2}[-/]\d{2}(?:[-/]\d{2,4})?)\s+(.+?)\s+(-?\$?\s?\d{1,3}(?:[.,]\d{3})*(?:[.,]\d{2})?-?)$/;

  for (const line of lines) {
    const match = lineRegex.exec(line);
    if (!match) continue;
    const rawDate = match[1]!;
    const description = match[2]!.trim().slice(0, 120);
    const rawAmount = match[3]!.trim();

    if (/saldo\s+(anterior|final|inicial|total)/i.test(description)) continue;

    // Normalizar fecha a YYYY-MM-DD
    let bookedOn = '';
    if (/^\d{4}[-/]\d{2}[-/]\d{2}$/.test(rawDate)) {
      bookedOn = rawDate.replace(/\//g, '-');
    } else {
      const parts = rawDate.split(/[-/]/);
      const dd = parts[0]!.padStart(2, '0');
      const mm = parts[1]!.padStart(2, '0');
      const yy = parts[2] ? (parts[2].length === 2 ? `20${parts[2]}` : parts[2]) : String(fallbackYear);
      bookedOn = `${yy}-${mm}-${dd}`;
    }

    // Parsear monto COP sin parseFloat (Regla 5 de CLAUDE.md)
    const isNegative = rawAmount.startsWith('-') || rawAmount.endsWith('-');
    const cleanDigits = rawAmount.replace(/[-$\s]/g, '');
    let pesosStr = cleanDigits;
    let centsStr = '00';
    const decMatch = /[.,](\d{2})$/.exec(cleanDigits);
    if (decMatch && cleanDigits.length > 3) {
      centsStr = decMatch[1]!;
      pesosStr = cleanDigits.slice(0, -3).replace(/[.,]/g, '');
    } else {
      pesosStr = cleanDigits.replace(/[.,]/g, '');
    }
    const pesos = Number(pesosStr);
    const cents = Number(centsStr);
    if (!Number.isSafeInteger(pesos) || !Number.isSafeInteger(cents) || pesos === 0) continue;

    const absMinor = pesos * 100 + cents;
    const inferredExpense =
      isNegative || !/abono|consignaci[oó]n|n[oó]mina|rendimiento|inter[eé]s|devoluci[oó]n/i.test(description);
    const amountMinor = isNegative ? -absMinor : inferredExpense ? -absMinor : absMinor;

    rows.push({ bookedOn, description, amountMinor });
  }

  return rows;
}
