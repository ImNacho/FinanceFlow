/**
 * FinanceFlow V3 — Festivos de Colombia (Sección 7)
 *
 * - Calculados en código detrás de la interfaz `HolidayProvider` (sin tabla de base de datos).
 * - Incluye festivos de fecha fija, festivos trasladados al lunes siguiente (Ley 51 de 1983 / Ley Emiliani)
 *   y festivos móviles calculados a partir del Domingo de Pascua (Semana Santa en marzo o abril).
 */

export interface HolidayInfo {
  date: string; // 'YYYY-MM-DD'
  name: string;
  category: 'fixed' | 'emiliani' | 'easter';
}

export interface HolidayProvider {
  getHolidaysForYear(year: number): HolidayInfo[];
  isHoliday(dateStr: string): boolean;
  getHolidayName(dateStr: string): string | null;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function formatYMD(year: number, month: number, day: number): string {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

function addDaysUTC(year: number, month: number, day: number, offsetDays: number): string {
  const d = new Date(Date.UTC(year, month - 1, day + offsetDays));
  return formatYMD(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

/**
 * Traslada una fecha al lunes siguiente si no cae en lunes (Ley 51 de 1983).
 */
function moveToNextMondayUTC(year: number, month: number, day: number): string {
  const d = new Date(Date.UTC(year, month - 1, day));
  const dayOfWeek = d.getUTCDay(); // 0 = domingo, 1 = lunes, ..., 6 = sábado
  if (dayOfWeek === 1) {
    return formatYMD(year, month, day);
  }
  const daysUntilMonday = dayOfWeek === 0 ? 1 : 8 - dayOfWeek;
  return addDaysUTC(year, month, day, daysUntilMonday);
}

/**
 * Algoritmo de Meeus/Jones/Butcher para calcular el Domingo de Pascua gregoriano.
 */
export function computeEasterSunday(year: number): { year: number; month: number; day: number } {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return { year, month, day };
}

export class ColombianHolidayProvider implements HolidayProvider {
  private readonly cache = new Map<number, Map<string, HolidayInfo>>();

  getHolidaysForYear(year: number): HolidayInfo[] {
    return Array.from(this.getYearMap(year).values()).sort((a, b) => a.date.localeCompare(b.date));
  }

  isHoliday(dateStr: string): boolean {
    const year = Number(dateStr.slice(0, 4));
    if (!Number.isInteger(year)) {
      return false;
    }
    return this.getYearMap(year).has(dateStr);
  }

  getHolidayName(dateStr: string): string | null {
    const year = Number(dateStr.slice(0, 4));
    if (!Number.isInteger(year)) {
      return null;
    }
    return this.getYearMap(year).get(dateStr)?.name ?? null;
  }

  private getYearMap(year: number): Map<string, HolidayInfo> {
    const existing = this.cache.get(year);
    if (existing) {
      return existing;
    }

    const holidays: HolidayInfo[] = [
      // 1. Festivos de fecha fija
      { date: formatYMD(year, 1, 1), name: 'Año Nuevo', category: 'fixed' },
      { date: formatYMD(year, 5, 1), name: 'Día del Trabajo', category: 'fixed' },
      { date: formatYMD(year, 7, 20), name: 'Día de la Independencia', category: 'fixed' },
      { date: formatYMD(year, 8, 7), name: 'Batalla de Boyacá', category: 'fixed' },
      { date: formatYMD(year, 12, 8), name: 'Inmaculada Concepción', category: 'fixed' },
      { date: formatYMD(year, 12, 25), name: 'Navidad', category: 'fixed' },

      // 2. Festivos Ley Emiliani (se trasladan al lunes siguiente)
      { date: moveToNextMondayUTC(year, 1, 6), name: 'Día de los Reyes Magos', category: 'emiliani' },
      { date: moveToNextMondayUTC(year, 3, 19), name: 'Día de San José', category: 'emiliani' },
      { date: moveToNextMondayUTC(year, 6, 29), name: 'San Pedro y San Pablo', category: 'emiliani' },
      { date: moveToNextMondayUTC(year, 8, 15), name: 'Asunción de la Virgen', category: 'emiliani' },
      { date: moveToNextMondayUTC(year, 10, 12), name: 'Día de la Raza', category: 'emiliani' },
      { date: moveToNextMondayUTC(year, 11, 1), name: 'Todos los Santos', category: 'emiliani' },
      { date: moveToNextMondayUTC(year, 11, 11), name: 'Independencia de Cartagena', category: 'emiliani' },
    ];

    // 3. Festivos relativos a la Pascua
    const easter = computeEasterSunday(year);
    holidays.push(
      {
        date: addDaysUTC(easter.year, easter.month, easter.day, -3),
        name: 'Jueves Santo',
        category: 'easter',
      },
      {
        date: addDaysUTC(easter.year, easter.month, easter.day, -2),
        name: 'Viernes Santo',
        category: 'easter',
      },
      {
        date: addDaysUTC(easter.year, easter.month, easter.day, 43),
        name: 'Ascensión del Señor',
        category: 'easter',
      },
      {
        date: addDaysUTC(easter.year, easter.month, easter.day, 64),
        name: 'Corpus Christi',
        category: 'easter',
      },
      {
        date: addDaysUTC(easter.year, easter.month, easter.day, 71),
        name: 'Sagrado Corazón de Jesús',
        category: 'easter',
      },
    );

    const map = new Map<string, HolidayInfo>();
    for (const h of holidays) {
      map.set(h.date, h);
    }
    this.cache.set(year, map);
    return map;
  }
}

export const defaultColombianHolidayProvider: HolidayProvider = new ColombianHolidayProvider();
