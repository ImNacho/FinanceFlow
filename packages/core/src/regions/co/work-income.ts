/**
 * FinanceFlow V3 — Gestión y Automatización de Ingresos Laborales en Colombia
 *
 * Permite al usuario registrar exactamente cuánto recibe quincenalmente,
 * mensualmente y en prestaciones de ley (Primas, Cesantías, Intereses, Bonos, etc.),
 * para conciliar y automatizar la detección de ingresos desde notificaciones bancarias.
 */

import { assertSafeMinor, pesosToMinor } from '../../money';
import { SYSTEM_CATEGORY_IDS } from '../../classification';

export interface WorkIncomeProfile {
  // Frecuencia y nómina periódica
  frequency: 'biweekly' | 'monthly';
  monthlyBaseSalaryMinor: number;
  biweeklyFirstAmountMinor: number;
  biweeklySecondAmountMinor: number;
  monthlyNetSalaryMinor: number;

  // Cuenta destino y empleador
  targetAccountId: string;
  employerNameOrKeyword: string;

  // Prestaciones Sociales de Ley (Colombia)
  primaJunioAmountMinor: number;
  primaDiciembreAmountMinor: number;
  cesantiasAmountMinor: number;
  interesesCesantiasAmountMinor: number;

  // Otros ingresos de trabajo
  auxilioTransporteMinor: number;
  bonoPromedioMinor: number;
  bonoFrecuencia: 'monthly' | 'quarterly' | 'semiannual' | 'annual' | 'none';

  // Configuración de automatización por notificaciones bancarias
  autoDetectWorkIncome: boolean;
  tolerancePercent: number; // Porcentaje de tolerancia (default: 5%)
}

/**
 * Perfil por defecto inicial (basado en un salario típico de ejemplo de $4.800.000 COP).
 */
export function createDefaultWorkIncomeProfile(
  baseSalaryPesos = 4_800_000,
  targetAccountId = '',
): WorkIncomeProfile {
  const baseSalaryMinor = pesosToMinor(baseSalaryPesos);
  return calculateDefaultWorkIncomeProfile(baseSalaryMinor, targetAccountId);
}

/**
 * Calcula valores sugeridos según la normativa laboral colombiana:
 * - Aportes obligatorios de empleado: Salud (4%) + Pensión (4%) = 8% de descuento.
 * - Salario neto estimado: 92% del salario base.
 * - Primas de junio y diciembre: 50% de un salario base cada una.
 * - Cesantías: 1 salario base.
 * - Intereses sobre cesantías: 12% anual del valor de las cesantías.
 */
export function calculateDefaultWorkIncomeProfile(
  monthlyBaseSalaryMinor: number,
  targetAccountId = '',
): WorkIncomeProfile {
  assertSafeMinor(monthlyBaseSalaryMinor);

  // Descuento de seguridad social (4% salud + 4% pensión para el empleado)
  const healthPensionDeduction = Math.round((monthlyBaseSalaryMinor * 8) / 100);
  const estimatedNetMonthly = Math.max(0, monthlyBaseSalaryMinor - healthPensionDeduction);
  const halfNetBiweekly = Math.round(estimatedNetMonthly / 2);

  const halfBaseSalary = Math.round(monthlyBaseSalaryMinor / 2);
  const cesantiasInterest = Math.round((monthlyBaseSalaryMinor * 12) / 100);

  // Auxilio de transporte legal 2026 si base <= 2 SMMLV (aprox <= $2.800.000 COP)
  const isEligibleAuxilioTransporte = monthlyBaseSalaryMinor <= pesosToMinor(2_800_000);
  const auxilioTransporte = isEligibleAuxilioTransporte ? pesosToMinor(162_000) : 0;

  return {
    frequency: 'biweekly',
    monthlyBaseSalaryMinor,
    biweeklyFirstAmountMinor: halfNetBiweekly,
    biweeklySecondAmountMinor: halfNetBiweekly,
    monthlyNetSalaryMinor: estimatedNetMonthly,
    targetAccountId,
    employerNameOrKeyword: '',
    primaJunioAmountMinor: halfBaseSalary,
    primaDiciembreAmountMinor: halfBaseSalary,
    cesantiasAmountMinor: monthlyBaseSalaryMinor,
    interesesCesantiasAmountMinor: cesantiasInterest,
    auxilioTransporteMinor: auxilioTransporte,
    bonoPromedioMinor: 0,
    bonoFrecuencia: 'none',
    autoDetectWorkIncome: true,
    tolerancePercent: 5,
  };
}

export type WorkPaymentDetectionType =
  | 'quincena_1'
  | 'quincena_2'
  | 'salario_mensual'
  | 'prima_junio'
  | 'prima_diciembre'
  | 'intereses_cesantias'
  | 'cesantias'
  | 'bono_laboral';

export interface WorkIncomeMatchResult {
  matched: boolean;
  type?: WorkPaymentDetectionType;
  label?: string;
  suggestedDescription?: string;
  categoryId?: string;
  targetAccountId?: string;
  expectedAmountMinor?: number;
  actualAmountMinor: number;
  confidence: 'exact' | 'tolerance' | 'keyword_only';
}

/**
 * Evalúa si una notificación bancaria o abono recibido corresponde a un pago laboral
 * configurado por el usuario, analizando tanto el monto exacto (con tolerancia por deducciones)
 * como las palabras clave de la empresa o términos laborales.
 */
export function matchNotificationWithWorkIncome(
  profile: WorkIncomeProfile,
  rawNotificationText: string,
  amountMinor: number,
): WorkIncomeMatchResult {
  const emptyResult: WorkIncomeMatchResult = {
    matched: false,
    actualAmountMinor: amountMinor,
    confidence: 'keyword_only',
  };

  if (!profile.autoDetectWorkIncome || amountMinor <= 0) {
    return emptyResult;
  }

  const text = rawNotificationText.toLowerCase();
  const employerKw = profile.employerNameOrKeyword.trim().toLowerCase();
  const hasEmployerMatch = employerKw.length >= 2 && text.includes(employerKw);
  const hasLaborKeyword =
    /\b(nomina|nómina|salario|quincena|prima|cesantia|cesantía|cesantias|cesantías|honorario|prestacion|prestación)\b/i.test(
      text,
    );

  const isNear = (expectedMinor: number): { near: boolean; exact: boolean } => {
    if (expectedMinor <= 0) return { near: false, exact: false };
    if (amountMinor === expectedMinor) return { near: true, exact: true };
    const tolerance = Math.round((expectedMinor * (profile.tolerancePercent || 5)) / 100);
    const diff = Math.abs(amountMinor - expectedMinor);
    return { near: diff <= tolerance, exact: false };
  };

  // 1. Quincena 1 (día 15)
  if (profile.frequency === 'biweekly') {
    const q1 = isNear(profile.biweeklyFirstAmountMinor);
    if (q1.near) {
      return {
        matched: true,
        type: 'quincena_1',
        label: 'Quincena (1er Pago)',
        suggestedDescription: `Pago Quincena 1${profile.employerNameOrKeyword ? ` · ${profile.employerNameOrKeyword}` : ''}`,
        categoryId: SYSTEM_CATEGORY_IDS.SALARIO,
        targetAccountId: profile.targetAccountId,
        expectedAmountMinor: profile.biweeklyFirstAmountMinor,
        actualAmountMinor: amountMinor,
        confidence: q1.exact ? 'exact' : 'tolerance',
      };
    }

    // 2. Quincena 2 (fin de mes)
    const q2 = isNear(profile.biweeklySecondAmountMinor);
    if (q2.near) {
      return {
        matched: true,
        type: 'quincena_2',
        label: 'Quincena (2do Pago)',
        suggestedDescription: `Pago Quincena 2${profile.employerNameOrKeyword ? ` · ${profile.employerNameOrKeyword}` : ''}`,
        categoryId: SYSTEM_CATEGORY_IDS.SALARIO,
        targetAccountId: profile.targetAccountId,
        expectedAmountMinor: profile.biweeklySecondAmountMinor,
        actualAmountMinor: amountMinor,
        confidence: q2.exact ? 'exact' : 'tolerance',
      };
    }
  } else {
    // Salario mensual neto
    const m = isNear(profile.monthlyNetSalaryMinor);
    if (m.near) {
      return {
        matched: true,
        type: 'salario_mensual',
        label: 'Salario Mensual',
        suggestedDescription: `Pago Nómina Mensual${profile.employerNameOrKeyword ? ` · ${profile.employerNameOrKeyword}` : ''}`,
        categoryId: SYSTEM_CATEGORY_IDS.SALARIO,
        targetAccountId: profile.targetAccountId,
        expectedAmountMinor: profile.monthlyNetSalaryMinor,
        actualAmountMinor: amountMinor,
        confidence: m.exact ? 'exact' : 'tolerance',
      };
    }
  }

  // 3. Prima de Junio
  const pj = isNear(profile.primaJunioAmountMinor);
  if (pj.near || (hasLaborKeyword && text.includes('prima') && pj.near)) {
    return {
      matched: true,
      type: 'prima_junio',
      label: 'Prima de Servicios (Junio)',
      suggestedDescription: `Prima de Servicios Junio${profile.employerNameOrKeyword ? ` · ${profile.employerNameOrKeyword}` : ''}`,
      categoryId: SYSTEM_CATEGORY_IDS.PRESTACIONES,
      targetAccountId: profile.targetAccountId,
      expectedAmountMinor: profile.primaJunioAmountMinor,
      actualAmountMinor: amountMinor,
      confidence: pj.exact ? 'exact' : 'tolerance',
    };
  }

  // 4. Prima de Diciembre
  const pd = isNear(profile.primaDiciembreAmountMinor);
  if (pd.near || (hasLaborKeyword && text.includes('prima') && pd.near)) {
    return {
      matched: true,
      type: 'prima_diciembre',
      label: 'Prima de Servicios (Diciembre)',
      suggestedDescription: `Prima de Navidad Diciembre${profile.employerNameOrKeyword ? ` · ${profile.employerNameOrKeyword}` : ''}`,
      categoryId: SYSTEM_CATEGORY_IDS.PRESTACIONES,
      targetAccountId: profile.targetAccountId,
      expectedAmountMinor: profile.primaDiciembreAmountMinor,
      actualAmountMinor: amountMinor,
      confidence: pd.exact ? 'exact' : 'tolerance',
    };
  }

  // 5. Intereses sobre Cesantías (12%)
  const ic = isNear(profile.interesesCesantiasAmountMinor);
  if (ic.near || (text.includes('interes') && text.includes('cesant'))) {
    return {
      matched: true,
      type: 'intereses_cesantias',
      label: 'Intereses sobre Cesantías (12%)',
      suggestedDescription: `Intereses sobre Cesantías${profile.employerNameOrKeyword ? ` · ${profile.employerNameOrKeyword}` : ''}`,
      categoryId: SYSTEM_CATEGORY_IDS.PRESTACIONES,
      targetAccountId: profile.targetAccountId,
      expectedAmountMinor: profile.interesesCesantiasAmountMinor,
      actualAmountMinor: amountMinor,
      confidence: ic.exact ? 'exact' : 'tolerance',
    };
  }

  // 6. Cesantías
  const cs = isNear(profile.cesantiasAmountMinor);
  if (cs.near && text.includes('cesant')) {
    return {
      matched: true,
      type: 'cesantias',
      label: 'Cesantías',
      suggestedDescription: `Cesantías Laborales${profile.employerNameOrKeyword ? ` · ${profile.employerNameOrKeyword}` : ''}`,
      categoryId: SYSTEM_CATEGORY_IDS.PRESTACIONES,
      targetAccountId: profile.targetAccountId,
      expectedAmountMinor: profile.cesantiasAmountMinor,
      actualAmountMinor: amountMinor,
      confidence: cs.exact ? 'exact' : 'tolerance',
    };
  }

  // 7. Bono laboral
  if (profile.bonoPromedioMinor > 0) {
    const bn = isNear(profile.bonoPromedioMinor);
    if (bn.near || (text.includes('bono') && bn.near)) {
      return {
        matched: true,
        type: 'bono_laboral',
        label: 'Bono Laboral / Comisión',
        suggestedDescription: `Bono Laboral${profile.employerNameOrKeyword ? ` · ${profile.employerNameOrKeyword}` : ''}`,
        categoryId: SYSTEM_CATEGORY_IDS.SALARIO,
        targetAccountId: profile.targetAccountId,
        expectedAmountMinor: profile.bonoPromedioMinor,
        actualAmountMinor: amountMinor,
        confidence: bn.exact ? 'exact' : 'tolerance',
      };
    }
  }

  // 8. Coincidencia por palabra clave del empleador o "nómina" si el monto no fue exacto
  if (hasEmployerMatch || hasLaborKeyword) {
    return {
      matched: true,
      type: profile.frequency === 'biweekly' ? 'quincena_1' : 'salario_mensual',
      label: 'Nómina / Pago Laboral Detectado',
      suggestedDescription: `Abono Nómina${profile.employerNameOrKeyword ? ` · ${profile.employerNameOrKeyword}` : ''}`,
      categoryId: SYSTEM_CATEGORY_IDS.SALARIO,
      targetAccountId: profile.targetAccountId,
      actualAmountMinor: amountMinor,
      confidence: 'keyword_only',
    };
  }

  return emptyResult;
}
