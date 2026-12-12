/**
 * FinanceFlow V3 — Módulo de Dinero (ADR-03 y Regla 5)
 *
 * - Todo monto se almacena en unidades menores (centavos) como entero seguro (`amount_minor`).
 * - Para COP: 1 peso = 100 unidades menores (`MINOR_UNITS_PER_COP = 100`).
 * - Prohibido usar `parseFloat` sobre montos financieros.
 */

export const MINOR_UNITS_PER_COP = 100;
export const DEFAULT_CURRENCY = 'COP' as const;

const copFormatter = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 0,
  minimumFractionDigits: 0,
});

/**
 * Verifica que un monto en unidades menores sea un entero seguro de JavaScript.
 */
export function assertSafeMinor(amountMinor: number, label = 'amountMinor'): number {
  if (typeof amountMinor !== 'number' || !Number.isSafeInteger(amountMinor)) {
    throw new TypeError(`${label} debe ser un entero seguro (Number.isSafeInteger), recibido: ${String(amountMinor)}`);
  }
  return amountMinor;
}

/**
 * Convierte un monto entero en pesos colombianos (COP) a unidades menores (centavos).
 */
export function pesosToMinor(pesos: number): number {
  if (typeof pesos !== 'number' || !Number.isSafeInteger(pesos)) {
    throw new TypeError(`Los pesos deben ser un entero seguro, recibido: ${String(pesos)}`);
  }
  const minor = pesos * MINOR_UNITS_PER_COP;
  return assertSafeMinor(minor, 'pesosToMinor');
}

/**
 * Convierte unidades menores (centavos) a pesos enteros redondeando hacia el entero más cercano
 * usando aritmética entera.
 */
export function minorToPesos(amountMinor: number): number {
  assertSafeMinor(amountMinor);
  const sign = amountMinor < 0 ? -1 : 1;
  const absMinor = Math.abs(amountMinor);
  const wholePesos = Math.floor((absMinor + 50) / MINOR_UNITS_PER_COP);
  const result = sign * wholePesos;
  return result === 0 ? 0 : result;
}

/**
 * Parsea una cadena de texto en formato colombiano (ej. "$ 1.250.000", "42.500", "-15.000,50", "1250000")
 * directamente a unidades menores (centavos) sin usar parseFloat.
 */
export function parseCOPInput(rawInput: string): number {
  if (typeof rawInput !== 'string') {
    throw new TypeError('La entrada de monto debe ser texto');
  }

  const trimmed = rawInput.trim();
  if (!trimmed) {
    throw new Error('El monto no puede estar vacío');
  }

  // Detectar signo (+ o - o paréntesis contables)
  let isNegative = false;
  let cleaned = trimmed;

  if (cleaned.startsWith('(') && cleaned.endsWith(')')) {
    isNegative = true;
    cleaned = cleaned.slice(1, -1).trim();
  }

  // Quitar símbolo de moneda, letras COP y espacios
  cleaned = cleaned.replace(/^(?:COP|\$|\s)+/i, '').replace(/(?:COP|\$|\s)+$/i, '').trim();

  if (cleaned.startsWith('-')) {
    isNegative = true;
    cleaned = cleaned.slice(1).trim();
  } else if (cleaned.startsWith('+')) {
    cleaned = cleaned.slice(1).trim();
  }

  cleaned = cleaned.replace(/\$/g, '').replace(/\s+/g, '');

  if (!cleaned) {
    throw new Error(`Monto inválido: "${rawInput}"`);
  }

  // En formato colombiano el punto (.) es separador de miles y la coma (,) es separador decimal
  // Si viene de un CSV anglosajón con un solo punto y 1-2 dígitos al final sin comas (ej. "42500.50"), lo soportamos.
  let integerPartStr = '';
  let decimalPartStr = '';

  if (cleaned.includes(',')) {
    const parts = cleaned.split(',');
    if (parts.length > 2) {
      throw new Error(`Formato decimal inválido: "${rawInput}"`);
    }
    integerPartStr = (parts[0] ?? '').replace(/\./g, '');
    decimalPartStr = parts[1] ?? '';
  } else {
    const dotParts = cleaned.split('.');
    if (
      dotParts.length === 2 &&
      (dotParts[0]?.length ?? 0) > 0 &&
      ((dotParts[1]?.length ?? 0) === 1 || (dotParts[1]?.length ?? 0) === 2)
    ) {
      // Ej: "1250.50" o "1250.5"
      integerPartStr = dotParts[0] ?? '';
      decimalPartStr = dotParts[1] ?? '';
    } else {
      // Puntos como separadores de miles: "1.250.000" o "42.500"
      integerPartStr = cleaned.replace(/\./g, '');
    }
  }

  if (!/^\d+$/.test(integerPartStr)) {
    throw new Error(`Dígitos inválidos en el monto: "${rawInput}"`);
  }

  if (decimalPartStr && !/^\d+$/.test(decimalPartStr)) {
    throw new Error(`Decimales inválidos en el monto: "${rawInput}"`);
  }

  const paddedDecimals = (decimalPartStr + '00').slice(0, 2);
  const pesosBig = BigInt(integerPartStr);
  const centsBig = BigInt(paddedDecimals);
  const totalMinorBig = pesosBig * 100n + centsBig;
  const signedBig = isNegative ? -totalMinorBig : totalMinorBig;

  const asNumber = Number(signedBig);
  if (!Number.isSafeInteger(asNumber)) {
    throw new RangeError(`El monto excede el rango de entero seguro: "${rawInput}"`);
  }

  return asNumber === 0 ? 0 : asNumber;
}

/**
 * Formatea un monto en unidades menores (centavos) a formato COP colombiano.
 * Por accesibilidad (Sección 12), permite incluir siempre el signo explícito (+ / -).
 */
export function formatCOP(
  amountMinor: number,
  options?: { showPlusSign?: boolean; explicitSign?: boolean },
): string {
  assertSafeMinor(amountMinor);
  const pesos = minorToPesos(amountMinor);
  const absFormatted = copFormatter.format(Math.abs(pesos)).replace(/\u00a0/g, ' ');

  if (pesos < 0) {
    return `- ${absFormatted}`;
  }
  if (pesos > 0 && (options?.showPlusSign || options?.explicitSign)) {
    return `+ ${absFormatted}`;
  }
  return absFormatted;
}

/**
 * Suma segura de dos o más montos en unidades menores.
 */
export function sumMinor(amounts: readonly number[]): number {
  let total = 0;
  for (const amount of amounts) {
    assertSafeMinor(amount);
    total += amount;
    assertSafeMinor(total, 'sumMinor accumulator');
  }
  return total === 0 ? 0 : total;
}

/**
 * Verifica que un conjunto de asientos sume exactamente cero (invariante de transferencia).
 */
export function isZeroSum(amounts: readonly number[]): boolean {
  return sumMinor(amounts) === 0;
}
