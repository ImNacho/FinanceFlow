/**
 * FinanceFlow V3 — Clasificación Determinista y Gastos Inusuales (Sección 9)
 *
 * 1. Normalización de comercios ("PAGO RAPPI 8841 MEDELLIN" -> "rappi").
 * 2. Cascada de clasificación:
 *    - Reglas del usuario (por prioridad)
 *    - Historial del usuario
 *    - Diccionario del sistema de comercios colombianos
 *    - Sugerencia opcional de IA (solo con consentimiento)
 *    - Sin categoría
 * 3. Detección de gastos inusuales: Mediana + 3 * MAD y mínimo $50.000 COP.
 */

import { assertSafeMinor, pesosToMinor } from './money';

export interface ClassificationRule {
  id: string;
  pattern: string;
  matchType: 'contains' | 'exact' | 'starts_with' | 'regex';
  categoryId: string;
  priority: number;
  origin: 'system' | 'user' | 'ai';
  hits?: number;
}

export interface ClassificationResult {
  categoryId: string | null;
  merchantNormalized: string;
  matchedBy: 'user_rule' | 'user_history' | 'system_dictionary' | 'ai_suggestion' | 'uncategorized';
  ruleId?: string;
}

export const SYSTEM_CATEGORY_IDS = {
  SALARIO: '10000000-0000-0000-0000-000000000001',
  PRESTACIONES: '10000000-0000-0000-0000-000000000002',
  HONORARIOS: '10000000-0000-0000-0000-000000000003',
  OTROS_INGRESOS: '10000000-0000-0000-0000-000000000004',
  ALIMENTACION: '20000000-0000-0000-0000-000000000001',
  SUPERMERCADO: '20000000-0000-0000-0000-000000000002',
  RESTAURANTES: '20000000-0000-0000-0000-000000000003',
  DOMICILIOS: '20000000-0000-0000-0000-000000000004', // Subcategoría de Alimentación (Sección 9)
  VIVIENDA: '20000000-0000-0000-0000-000000000005',
  SERVICIOS_PUBLICOS: '20000000-0000-0000-0000-000000000006',
  TRANSPORTE: '20000000-0000-0000-0000-000000000007',
  ENTRETENIMIENTO: '20000000-0000-0000-0000-000000000008',
  SALUD: '20000000-0000-0000-0000-000000000009',
  GASTOS_FINANCIEROS: '20000000-0000-0000-0000-000000000010',
  IMPUESTOS_GMF: '20000000-0000-0000-0000-000000000011',
  OTROS_GASTOS: '20000000-0000-0000-0000-000000000012',
} as const;

export const COLOMBIA_SYSTEM_DICTIONARY: readonly ClassificationRule[] = [
  {
    id: 'sys-gmf-1',
    pattern: 'gmf',
    matchType: 'contains',
    categoryId: SYSTEM_CATEGORY_IDS.IMPUESTOS_GMF,
    priority: 100,
    origin: 'system',
  },
  {
    id: 'sys-gmf-2',
    pattern: '4x1000',
    matchType: 'contains',
    categoryId: SYSTEM_CATEGORY_IDS.IMPUESTOS_GMF,
    priority: 100,
    origin: 'system',
  },
  {
    id: 'sys-gmf-3',
    pattern: 'gravamen',
    matchType: 'contains',
    categoryId: SYSTEM_CATEGORY_IDS.IMPUESTOS_GMF,
    priority: 100,
    origin: 'system',
  },
  {
    id: 'sys-rappi',
    pattern: 'rappi',
    matchType: 'contains',
    categoryId: SYSTEM_CATEGORY_IDS.DOMICILIOS,
    priority: 80,
    origin: 'system',
  },
  {
    id: 'sys-didifood',
    pattern: 'didi food',
    matchType: 'contains',
    categoryId: SYSTEM_CATEGORY_IDS.DOMICILIOS,
    priority: 85,
    origin: 'system',
  },
  {
    id: 'sys-exito',
    pattern: 'exito',
    matchType: 'contains',
    categoryId: SYSTEM_CATEGORY_IDS.SUPERMERCADO,
    priority: 75,
    origin: 'system',
  },
  {
    id: 'sys-carulla',
    pattern: 'carulla',
    matchType: 'contains',
    categoryId: SYSTEM_CATEGORY_IDS.SUPERMERCADO,
    priority: 75,
    origin: 'system',
  },
  {
    id: 'sys-d1',
    pattern: 'd1',
    matchType: 'contains',
    categoryId: SYSTEM_CATEGORY_IDS.SUPERMERCADO,
    priority: 75,
    origin: 'system',
  },
  {
    id: 'sys-ara',
    pattern: 'ara',
    matchType: 'exact',
    categoryId: SYSTEM_CATEGORY_IDS.SUPERMERCADO,
    priority: 75,
    origin: 'system',
  },
  {
    id: 'sys-juanvaldez',
    pattern: 'juan valdez',
    matchType: 'contains',
    categoryId: SYSTEM_CATEGORY_IDS.RESTAURANTES,
    priority: 75,
    origin: 'system',
  },
  {
    id: 'sys-uber',
    pattern: 'uber',
    matchType: 'contains',
    categoryId: SYSTEM_CATEGORY_IDS.TRANSPORTE,
    priority: 75,
    origin: 'system',
  },
  {
    id: 'sys-didi',
    pattern: 'didi',
    matchType: 'contains',
    categoryId: SYSTEM_CATEGORY_IDS.TRANSPORTE,
    priority: 70,
    origin: 'system',
  },
  {
    id: 'sys-netflix',
    pattern: 'netflix',
    matchType: 'contains',
    categoryId: SYSTEM_CATEGORY_IDS.ENTRETENIMIENTO,
    priority: 75,
    origin: 'system',
  },
  {
    id: 'sys-spotify',
    pattern: 'spotify',
    matchType: 'contains',
    categoryId: SYSTEM_CATEGORY_IDS.ENTRETENIMIENTO,
    priority: 75,
    origin: 'system',
  },
  {
    id: 'sys-epm',
    pattern: 'epm',
    matchType: 'contains',
    categoryId: SYSTEM_CATEGORY_IDS.SERVICIOS_PUBLICOS,
    priority: 75,
    origin: 'system',
  },
  {
    id: 'sys-claro',
    pattern: 'claro',
    matchType: 'contains',
    categoryId: SYSTEM_CATEGORY_IDS.SERVICIOS_PUBLICOS,
    priority: 75,
    origin: 'system',
  },
  {
    id: 'sys-movistar',
    pattern: 'movistar',
    matchType: 'contains',
    categoryId: SYSTEM_CATEGORY_IDS.SERVICIOS_PUBLICOS,
    priority: 75,
    origin: 'system',
  },
  {
    id: 'sys-cuota-manejo',
    pattern: 'cuota de manejo',
    matchType: 'contains',
    categoryId: SYSTEM_CATEGORY_IDS.GASTOS_FINANCIEROS,
    priority: 85,
    origin: 'system',
  },
  {
    id: 'sys-nomina',
    pattern: 'nomina',
    matchType: 'contains',
    categoryId: SYSTEM_CATEGORY_IDS.SALARIO,
    priority: 80,
    origin: 'system',
  },
];

const BANK_PREFIXES_REGEX =
  /^(?:compra\s+en|compra\s+intl|compra|pago\s+pse|pago\s+tc|pago\s+en|pago|transf\s+a|transferencia\s+a|transferencia|transf|abono|retiro\s+cajero|debito\s+automatico|qr\s+)\s+/i;

const COLOMBIAN_CITIES_REGEX =
  /\b(?:medellin|bogota(?:\s+d\.?c\.?)?|cali|barranquilla|cartagena|bucaramanga|pereira|manizales|envigado|sabaneta|itagui|chia|cucuta|ibague|santa\s+marta|villavicencio|pasto|monteria|armenia|neiva|popayan|valledupar|colombia|col)\b/gi;

/**
 * Normaliza la descripción de un extracto o registro manual (Sección 9):
 * Quita tildes, prefijos bancarios ("COMPRA EN", "PAGO PSE", "TRANSF"), números de referencia
 * de 3+ dígitos y nombres de ciudades.
 * Ejemplo: "PAGO RAPPI 8841 MEDELLIN" -> "rappi"
 */
export function normalizeMerchant(rawDescription: string): string {
  let text = rawDescription
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

  // Quitar caracteres especiales excepto espacios y alfanuméricos
  text = text.replace(/[*#_./\\-]+/g, ' ').replace(/\s+/g, ' ').trim();

  // Quitar prefijos bancarios repetidos (ej. "PAGO PSE COMPRA EN ...")
  let prev = '';
  while (text !== prev) {
    prev = text;
    text = text.replace(BANK_PREFIXES_REGEX, '').trim();
  }

  // Quitar ciudades colombianas frecuentes
  text = text.replace(COLOMBIAN_CITIES_REGEX, ' ').trim();

  // Quitar números de referencia largos (3 o más dígitos aislados) conservando marcas como "d1" o "4x1000"
  text = text
    .split(/\s+/)
    .filter((token) => !/^\d{3,}$/.test(token))
    .join(' ')
    .trim();

  return text || rawDescription.trim().toLowerCase();
}

function matchesRule(normalizedText: string, rawLower: string, rule: ClassificationRule): boolean {
  const pattern = rule.pattern
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

  switch (rule.matchType) {
    case 'exact':
      return normalizedText === pattern || rawLower === pattern;
    case 'starts_with':
      return normalizedText.startsWith(pattern) || rawLower.startsWith(pattern);
    case 'regex':
      try {
        const re = new RegExp(rule.pattern, 'i');
        return re.test(normalizedText) || re.test(rawLower);
      } catch {
        return false;
      }
    case 'contains':
    default:
      return normalizedText.includes(pattern) || rawLower.includes(pattern);
  }
}

/**
 * Ejecuta la cascada de clasificación en 5 pasos (Sección 9).
 */
export function classifyTransaction(params: {
  description: string;
  userRules?: readonly ClassificationRule[];
  userHistoryMap?: ReadonlyMap<string, string>; // merchantNormalized -> categoryId
  systemRules?: readonly ClassificationRule[];
  aiSuggestedCategoryId?: string | null;
  hasAiConsent?: boolean;
}): ClassificationResult {
  const merchantNormalized = normalizeMerchant(params.description);
  const rawLower = params.description
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

  // 1. Reglas del usuario, ordenadas por prioridad descendente
  const sortedUserRules = [...(params.userRules ?? [])].sort((a, b) => b.priority - a.priority);
  for (const rule of sortedUserRules) {
    if (matchesRule(merchantNormalized, rawLower, rule)) {
      return {
        categoryId: rule.categoryId,
        merchantNormalized,
        matchedBy: 'user_rule',
        ruleId: rule.id,
      };
    }
  }

  // 2. Historial del usuario para ese comercio normalizado
  const historicalCategory = params.userHistoryMap?.get(merchantNormalized);
  if (historicalCategory) {
    return {
      categoryId: historicalCategory,
      merchantNormalized,
      matchedBy: 'user_history',
    };
  }

  // 3. Diccionario del sistema de comercios colombianos
  const sortedSystemRules = [...(params.systemRules ?? COLOMBIA_SYSTEM_DICTIONARY)].sort(
    (a, b) => b.priority - a.priority,
  );
  for (const rule of sortedSystemRules) {
    if (matchesRule(merchantNormalized, rawLower, rule)) {
      return {
        categoryId: rule.categoryId,
        merchantNormalized,
        matchedBy: 'system_dictionary',
        ruleId: rule.id,
      };
    }
  }

  // 4. Sugerencia de IA (solo si el usuario otorgó consentimiento explícito `hasAiConsent`)
  if (params.hasAiConsent && params.aiSuggestedCategoryId) {
    return {
      categoryId: params.aiSuggestedCategoryId,
      merchantNormalized,
      matchedBy: 'ai_suggestion',
    };
  }

  // 5. Sin categoría (bandeja para revisar con un toque)
  return {
    categoryId: null,
    merchantNormalized,
    matchedBy: 'uncategorized',
  };
}

/**
 * Calcula la mediana de un arreglo numérico.
 */
export function computeMedian(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) {
    return sorted[mid]!;
  }
  return Math.round((sorted[mid - 1]! + sorted[mid]!) / 2);
}

/**
 * Detector de gastos inusuales (Sección 9):
 * Se marca como `unusual` cuando supera la mediana de su categoría + 3 * MAD
 * y además es de al menos $50.000 COP (5_000_000 unidades menores).
 */
export const MIN_UNUSUAL_EXPENSE_MINOR = pesosToMinor(50_000);

export function isUnusualExpense(
  amountMinor: number,
  categoryHistoricalAmountsMinor: readonly number[],
): {
  isUnusual: boolean;
  medianMinor: number;
  madMinor: number;
  thresholdMinor: number;
} {
  assertSafeMinor(amountMinor);
  const absCandidate = Math.abs(amountMinor);
  const cleanHistory = categoryHistoricalAmountsMinor.map((v) => Math.abs(v)).filter((v) => v > 0);

  if (cleanHistory.length < 3) {
    return {
      isUnusual: false,
      medianMinor: computeMedian(cleanHistory),
      madMinor: 0,
      thresholdMinor: MIN_UNUSUAL_EXPENSE_MINOR,
    };
  }

  const medianMinor = computeMedian(cleanHistory);
  const absoluteDeviations = cleanHistory.map((v) => Math.abs(v - medianMinor));
  const madMinor = computeMedian(absoluteDeviations);
  // Si todos los gastos históricos fueron idénticos (MAD = 0), usamos un margen mínimo del 50% de la mediana
  const effectiveSpread = madMinor > 0 ? 3 * madMinor : Math.round(medianMinor * 0.5);
  const thresholdMinor = Math.max(MIN_UNUSUAL_EXPENSE_MINOR, medianMinor + effectiveSpread);

  return {
    isUnusual: absCandidate > thresholdMinor && absCandidate >= MIN_UNUSUAL_EXPENSE_MINOR,
    medianMinor,
    madMinor,
    thresholdMinor,
  };
}
