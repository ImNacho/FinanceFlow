/**
 * FinanceFlow V3 — Fechas, Quincenas y Días Hábiles en Colombia (ADR-04, Sección 7 y 12)
 *
 * - Zona horaria fuente de verdad: `America/Bogota` (por defecto).
 * - `booked_on` es un día civil `'YYYY-MM-DD'`.
 * - Prohibido usar `new Date()` directamente en la UI para decidir día o mes contable.
 */

import {
  defaultColombianHolidayProvider,
  type HolidayProvider,
} from './holidays';

export const COLOMBIA_TIMEZONE = 'America/Bogota';

export type BusinessDayAdjustment = 'previous_business_day' | 'next_business_day' | 'none';

export interface PaydaySchedule {
  frequency: 'biweekly' | 'monthly';
  /** Para mensual: día del mes (1..31). Para quincenal: por defecto [15, 31] (donde 31 = último día del mes). */
  daysOfMonth?: number[];
  adjustment?: BusinessDayAdjustment;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function parseCivilDate(dateStr: string): { year: number; month: number; day: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) {
    throw new Error(`Fecha civil inválida (esperado YYYY-MM-DD): "${dateStr}"`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  const maxDay = lastDayOfMonth(year, month);
  if (month < 1 || month > 12 || day < 1 || day > maxDay) {
    throw new Error(`Fecha civil inexistente en el calendario: "${dateStr}"`);
  }
  return { year, month, day };
}

export function formatCivilDate(year: number, month: number, day: number): string {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

/**
 * Devuelve el último día real del mes (28, 29, 30 o 31).
 */
export function lastDayOfMonth(year: number, month: number): number {
  if (month < 1 || month > 12 || !Number.isInteger(year) || !Number.isInteger(month)) {
    throw new RangeError(`Año o mes inválido: year=${year}, month=${month}`);
  }
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/**
 * Obtiene la fecha y hora actual en la zona horaria de Colombia como partes estructuradas.
 */
export function getColombiaNow(
  referenceInstant: Date = new Date(),
  timeZone: string = COLOMBIA_TIMEZONE,
): {
  date: string;
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
} {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

  const parts = formatter.formatToParts(referenceInstant);
  const getPart = (type: Intl.DateTimeFormatPartTypes): number => {
    const val = parts.find((p) => p.type === type)?.value ?? '0';
    return Number(val);
  };

  const year = getPart('year');
  const month = getPart('month');
  const day = getPart('day');
  const rawHour = getPart('hour');
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = getPart('minute');
  const second = getPart('second');

  return {
    date: formatCivilDate(year, month, day),
    year,
    month,
    day,
    hour,
    minute,
    second,
  };
}

/**
 * Devuelve el día civil actual ('YYYY-MM-DD') en America/Bogota.
 * Un gasto a las 11:30 p. m. del 31 en Colombia (04:30 a. m. del 1 en UTC) sigue siendo del día 31.
 */
export function getColombiaToday(
  referenceInstant: Date = new Date(),
  timeZone: string = COLOMBIA_TIMEZONE,
): string {
  return getColombiaNow(referenceInstant, timeZone).date;
}

/**
 * Devuelve el primer día del mes ('YYYY-MM-01') para una fecha civil dada.
 */
export function getMonthStart(dateStr: string): string {
  const { year, month } = parseCivilDate(dateStr);
  return formatCivilDate(year, month, 1);
}

/**
 * Devuelve el último día del mes ('YYYY-MM-DD') para una fecha civil dada.
 */
export function getMonthEnd(dateStr: string): string {
  const { year, month } = parseCivilDate(dateStr);
  const endDay = lastDayOfMonth(year, month);
  return formatCivilDate(year, month, endDay);
}

/**
 * Suma o resta días a una fecha civil 'YYYY-MM-DD'.
 */
export function addCivilDays(dateStr: string, offsetDays: number): string {
  const { year, month, day } = parseCivilDate(dateStr);
  const d = new Date(Date.UTC(year, month - 1, day + offsetDays));
  return formatCivilDate(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

/**
 * Calcula la diferencia en días civiles entre dos fechas `a` y `b` (`a - b`).
 */
export function diffCivilDays(dateA: string, dateB: string): number {
  const a = parseCivilDate(dateA);
  const b = parseCivilDate(dateB);
  const utcA = Date.UTC(a.year, a.month - 1, a.day);
  const utcB = Date.UTC(b.year, b.month - 1, b.day);
  return Math.round((utcA - utcB) / 86_400_000);
}

/**
 * Verifica si una fecha civil ('YYYY-MM-DD') es festivo en Colombia.
 */
export function isColombianHoliday(
  dateStr: string,
  provider: HolidayProvider = defaultColombianHolidayProvider,
): boolean {
  parseCivilDate(dateStr);
  return provider.isHoliday(dateStr);
}

/**
 * Verifica si una fecha civil ('YYYY-MM-DD') es día hábil en Colombia (lunes a viernes y no festivo).
 */
export function isBusinessDay(
  dateStr: string,
  provider: HolidayProvider = defaultColombianHolidayProvider,
): boolean {
  const { year, month, day } = parseCivilDate(dateStr);
  const dayOfWeek = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  if (dayOfWeek === 0 || dayOfWeek === 6) {
    return false;
  }
  return !provider.isHoliday(dateStr);
}

/**
 * Ajusta una fecha civil al día hábil anterior, siguiente o ninguno según la regla configurada.
 */
export function adjustToBusinessDay(
  dateStr: string,
  adjustment: BusinessDayAdjustment = 'previous_business_day',
  provider: HolidayProvider = defaultColombianHolidayProvider,
): string {
  parseCivilDate(dateStr);
  if (adjustment === 'none') {
    return dateStr;
  }

  const step = adjustment === 'previous_business_day' ? -1 : 1;
  let current = dateStr;
  while (!isBusinessDay(current, provider)) {
    current = addCivilDays(current, step);
  }
  return current;
}

/**
 * Formatea una fecha civil ('YYYY-MM-DD') en español de Colombia.
 */
export function formatColombiaDate(
  dateStr: string,
  style: 'short' | 'medium' | 'long' = 'medium',
): string {
  const { year, month, day } = parseCivilDate(dateStr);
  const utcDate = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));

  if (style === 'short') {
    return `${pad2(day)}/${pad2(month)}/${year}`;
  }

  return new Intl.DateTimeFormat('es-CO', {
    timeZone: 'UTC',
    day: 'numeric',
    month: style === 'long' ? 'long' : 'short',
    year: 'numeric',
  }).format(utcDate);
}

/**
 * Resuelve el día objetivo de pago dentro de un año y mes dados (recortando 30/31 al último día real del mes)
 * y aplica el ajuste de día hábil.
 */
export function resolvePaydayInMonth(
  year: number,
  month: number,
  targetDay: number,
  adjustment: BusinessDayAdjustment = 'previous_business_day',
  provider: HolidayProvider = defaultColombianHolidayProvider,
): string {
  const maxDay = lastDayOfMonth(year, month);
  const clampedDay = Math.min(Math.max(1, targetDay), maxDay);
  const rawDate = formatCivilDate(year, month, clampedDay);
  return adjustToBusinessDay(rawDate, adjustment, provider);
}

/**
 * Calcula la próxima fecha de pago (quincenal o mensual) a partir de `fromDateStr` (inclusive).
 */
export function getNextPayday(
  fromDateStr: string,
  schedule: PaydaySchedule = { frequency: 'biweekly', adjustment: 'previous_business_day' },
  provider: HolidayProvider = defaultColombianHolidayProvider,
): string {
  const { year, month } = parseCivilDate(fromDateStr);
  const adjustment = schedule.adjustment ?? 'previous_business_day';
  const rawDays =
    schedule.daysOfMonth && schedule.daysOfMonth.length > 0
      ? [...schedule.daysOfMonth].sort((a, b) => a - b)
      : schedule.frequency === 'biweekly'
        ? [15, 31]
        : [30];

  // Buscar en el mes anterior (por si el ajuste al siguiente día hábil cayó en este mes),
  // mes actual y los próximos 2 meses.
  const candidates = new Set<string>();
  for (let mOffset = 0; mOffset <= 3; mOffset++) {
    const d = new Date(Date.UTC(year, month - 1 + mOffset, 1));
    const y = d.getUTCFullYear();
    const m = d.getUTCMonth() + 1;
    for (const dayTarget of rawDays) {
      candidates.add(resolvePaydayInMonth(y, m, dayTarget, adjustment, provider));
    }
  }

  const sorted = Array.from(candidates).sort();
  const next = sorted.find((candidate) => candidate >= fromDateStr);
  return next ?? sorted[0]!;
}

/**
 * Devuelve el día 2 hábil del mes siguiente (Sección 10: recordatorio por defecto de extracto bancario).
 */
export function getSecondBusinessDayOfNextMonth(
  dateStr: string,
  provider: HolidayProvider = defaultColombianHolidayProvider,
): string {
  const { year, month } = parseCivilDate(dateStr);
  const nextMonthDate = new Date(Date.UTC(year, month, 1));
  const nextYear = nextMonthDate.getUTCFullYear();
  const nextMonth = nextMonthDate.getUTCMonth() + 1;

  let current = formatCivilDate(nextYear, nextMonth, 1);
  let businessDaysFound = 0;
  while (true) {
    if (isBusinessDay(current, provider)) {
      businessDaysFound += 1;
      if (businessDaysFound === 2) {
        return current;
      }
    }
    current = addCivilDays(current, 1);
  }
}
