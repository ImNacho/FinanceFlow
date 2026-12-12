/**
 * FinanceFlow V3 — Configuración Tributaria y Laboral de Colombia (Sección 7)
 *
 * - UVT por año (en unidades menores: centavos). En 2026: UVT = $52.374 COP -> 5_237_400 minor.
 * - Exención mensual GMF (4x1000): 350 UVT = $18.330.900 COP en 2026 -> 1_833_090_000 minor.
 * - Plantillas de prestaciones sociales para empleados (Prima de junio y diciembre, Intereses de cesantías en enero).
 */

import { assertSafeMinor, pesosToMinor } from '../../money';

export interface ColombianTaxYearConfig {
  year: number;
  uvtMinor: number;
  gmfExemptUvt: number;
  gmfRateBps: number; // 40 bps = 0.4% = 4 por mil
}

export const COLOMBIA_TAX_CONFIG_BY_YEAR: Record<number, ColombianTaxYearConfig> = {
  2025: {
    year: 2025,
    uvtMinor: pesosToMinor(49_799),
    gmfExemptUvt: 350,
    gmfRateBps: 40,
  },
  2026: {
    year: 2026,
    uvtMinor: pesosToMinor(52_374), // $52.374 COP
    gmfExemptUvt: 350,              // 350 UVT = $18.330.900 COP
    gmfRateBps: 40,
  },
  2027: {
    year: 2027,
    uvtMinor: pesosToMinor(55_000), // Estimación configurable
    gmfExemptUvt: 350,
    gmfRateBps: 40,
  },
};

export function getTaxConfigForYear(year: number): ColombianTaxYearConfig {
  return COLOMBIA_TAX_CONFIG_BY_YEAR[year] ?? COLOMBIA_TAX_CONFIG_BY_YEAR[2026]!;
}

/**
 * Tope mensual exento de GMF (4x1000) en unidades menores (350 UVT).
 * En 2026: 350 * $52.374 = $18.330.900 COP (1_833_090_000 minor).
 */
export function getGmfMonthlyExemptionLimitMinor(year = 2026): number {
  const cfg = getTaxConfigForYear(year);
  return cfg.uvtMinor * cfg.gmfExemptUvt;
}

/**
 * Calcula el GMF (4x1000) para un monto gravado en unidades menores.
 */
export function calculateGmfMinor(taxableOutflowMinor: number): number {
  assertSafeMinor(taxableOutflowMinor);
  const absAmount = Math.abs(taxableOutflowMinor);
  return Math.round((absAmount * 4) / 1000);
}

/**
 * Evalúa el estado de retiros mensuales de una cuenta marcada como exenta de 4x1000 frente al tope de 350 UVT.
 */
export function checkGmfExemptionStatus(
  monthlyOutflowsMinor: number,
  year = 2026,
): {
  limitMinor: number;
  usedMinor: number;
  remainingMinor: number;
  usageRatio: number;
  exceededMinor: number;
  estimatedGmfMinor: number;
  alertLevel: 'ok' | 'warning' | 'exceeded';
} {
  assertSafeMinor(monthlyOutflowsMinor);
  const usedMinor = Math.max(0, monthlyOutflowsMinor);
  const limitMinor = getGmfMonthlyExemptionLimitMinor(year);
  const remainingMinor = Math.max(0, limitMinor - usedMinor);
  const exceededMinor = Math.max(0, usedMinor - limitMinor);
  const estimatedGmfMinor = exceededMinor > 0 ? calculateGmfMinor(exceededMinor) : 0;
  const usageRatio = limitMinor > 0 ? usedMinor / limitMinor : 0;

  let alertLevel: 'ok' | 'warning' | 'exceeded' = 'ok';
  if (usedMinor > limitMinor) {
    alertLevel = 'exceeded';
  } else if (usageRatio >= 0.8) {
    alertLevel = 'warning';
  }

  return {
    limitMinor,
    usedMinor,
    remainingMinor,
    usageRatio,
    exceededMinor,
    estimatedGmfMinor,
    alertLevel,
  };
}

export interface PrestacionSocialTemplate {
  id: 'prima_junio' | 'prima_diciembre' | 'intereses_cesantias';
  name: string;
  month: number;
  maxLegalDay: number;
  expectedAmountMinor: number;
  description: string;
}

/**
 * Genera plantillas de reglas recurrentes para las prestaciones sociales de un asalariado en Colombia
 * según el Código Sustantivo del Trabajo (Sección 7).
 * - Prima primer semestre: máximo 30 de junio (50% de un salario mensual).
 * - Prima segundo semestre: máximo 20 de diciembre (50% de un salario mensual).
 * - Intereses sobre cesantías: máximo 31 de enero (12% anual sobre un salario mensual).
 */
export function buildPrestacionesSocialesTemplates(
  monthlySalaryMinor: number,
): PrestacionSocialTemplate[] {
  assertSafeMinor(monthlySalaryMinor);
  const halfSalary = Math.round(monthlySalaryMinor / 2);
  const cesantiasInterest = Math.round((monthlySalaryMinor * 12) / 100);

  return [
    {
      id: 'prima_junio',
      name: 'Prima de junio',
      month: 6,
      maxLegalDay: 30,
      expectedAmountMinor: halfSalary,
      description: 'Medio salario, a más tardar el 30 de junio',
    },
    {
      id: 'prima_diciembre',
      name: 'Prima de diciembre',
      month: 12,
      maxLegalDay: 20,
      expectedAmountMinor: halfSalary,
      description: 'Medio salario, a más tardar el 20 de diciembre',
    },
    {
      id: 'intereses_cesantias',
      name: 'Intereses de las cesantías',
      month: 1,
      maxLegalDay: 31,
      expectedAmountMinor: cesantiasInterest,
      description: 'Te llegan a tu cuenta a más tardar el 31 de enero',
    },
  ];
}
