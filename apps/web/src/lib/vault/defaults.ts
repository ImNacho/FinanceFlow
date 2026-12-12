import {
  pesosToMinor,
  SYSTEM_CATEGORY_IDS,
  type BusinessDayAdjustment,
  type CoreAccount,
} from '@financeflow/core';

export interface CategoryItem {
  id: string;
  name: string;
  parentId?: string | null;
  kind: 'income' | 'expense';
  color: string;
}

export interface GoalItem {
  id: string;
  name: string;
  targetMinor: number;
  targetDate: string;
  pocketAccountId: string;
}

export interface PaydayConfig {
  frequency: 'biweekly' | 'monthly';
  daysOfMonth: number[];
  amountMinor: number;
  accountId: string;
  adjustment: BusinessDayAdjustment;
  isEmployee: boolean;
}

export const SYSTEM_CATEGORIES: CategoryItem[] = [
  { id: SYSTEM_CATEGORY_IDS.SALARIO, name: 'Salario y Nómina', kind: 'income', color: '#34c759' },
  {
    id: SYSTEM_CATEGORY_IDS.PRESTACIONES,
    name: 'Prima y Prestaciones',
    kind: 'income',
    color: '#30b0c7',
  },
  {
    id: SYSTEM_CATEGORY_IDS.HONORARIOS,
    name: 'Honorarios Independiente',
    kind: 'income',
    color: '#32ade6',
  },
  {
    id: SYSTEM_CATEGORY_IDS.SUPERMERCADO,
    name: 'Supermercado',
    parentId: SYSTEM_CATEGORY_IDS.ALIMENTACION,
    kind: 'expense',
    color: '#ff9500',
  },
  {
    id: SYSTEM_CATEGORY_IDS.RESTAURANTES,
    name: 'Restaurantes y Café',
    parentId: SYSTEM_CATEGORY_IDS.ALIMENTACION,
    kind: 'expense',
    color: '#ffcc00',
  },
  {
    id: SYSTEM_CATEGORY_IDS.DOMICILIOS,
    name: 'Domicilios',
    parentId: SYSTEM_CATEGORY_IDS.ALIMENTACION,
    kind: 'expense',
    color: '#ff2d55',
  },
  {
    id: SYSTEM_CATEGORY_IDS.ALIMENTACION,
    name: 'Alimentación General',
    kind: 'expense',
    color: '#ff6b22',
  },
  {
    id: SYSTEM_CATEGORY_IDS.VIVIENDA,
    name: 'Vivienda y Arriendo',
    kind: 'expense',
    color: '#007aff',
  },
  {
    id: SYSTEM_CATEGORY_IDS.SERVICIOS_PUBLICOS,
    name: 'Servicios Públicos',
    parentId: SYSTEM_CATEGORY_IDS.VIVIENDA,
    kind: 'expense',
    color: '#5ac8fa',
  },
  {
    id: SYSTEM_CATEGORY_IDS.TRANSPORTE,
    name: 'Transporte y Movilidad',
    kind: 'expense',
    color: '#af52de',
  },
  {
    id: SYSTEM_CATEGORY_IDS.ENTRETENIMIENTO,
    name: 'Suscripciones y Ocio',
    kind: 'expense',
    color: '#ff2d55',
  },
  { id: SYSTEM_CATEGORY_IDS.SALUD, name: 'Salud y Bienestar', kind: 'expense', color: '#ff3b30' },
  {
    id: SYSTEM_CATEGORY_IDS.GASTOS_FINANCIEROS,
    name: 'Gastos Financieros',
    kind: 'expense',
    color: '#8e8e93',
  },
  {
    id: SYSTEM_CATEGORY_IDS.IMPUESTOS_GMF,
    name: 'Impuestos y 4×1000',
    kind: 'expense',
    color: '#5856d6',
  },
  { id: SYSTEM_CATEGORY_IDS.OTROS_GASTOS, name: 'Otros Gastos', kind: 'expense', color: '#8e8e93' },
];

export const SAMPLE_CSV_EXTRACT = `Fecha,Descripción,Valor,Saldo
2026-10-18,PAGO RAPPI 8841 MEDELLIN,-38900,3211100
2026-10-19,COMPRA EN JUAN VALDEZ BOGOTA,-11500,3199600
2026-10-19,COMPRA EN JUAN VALDEZ BOGOTA,-11500,3188100
2026-10-20,COMPRA EN EXITO ENVIGADO,-185000,3003100
2026-10-21,PAGO PSE EPM SERVICIOS,-210000,2793100
2026-10-22,GRAVAMEN 4X1000 GMF,-4200,2788900`;

export const STORAGE_KEY = 'financeflow_v3_state';
export const THEME_STORAGE_KEY = 'financeflow_v3_theme';
export const CURRENT_USER_KEY = 'financeflow_v3_current_user';
export const SAVED_PROFILES_KEY = 'financeflow_v3_saved_profiles';

export const DEMO_ACCOUNTS: CoreAccount[] = [
  {
    id: '11111111-1111-4111-8111-111111111101',
    name: 'Bancolombia Ahorros',
    type: 'bank',
    openingBalanceMinor: pesosToMinor(1_850_000),
    isGmfExempt: true,
    includeInNetWorth: true,
  },
  {
    id: '11111111-1111-4111-8111-111111111102',
    name: 'Nequi',
    type: 'wallet',
    openingBalanceMinor: pesosToMinor(420_000),
    isGmfExempt: false,
    includeInNetWorth: true,
  },
  {
    id: '11111111-1111-4111-8111-111111111103',
    name: 'Bolsillo Nuevo PC',
    type: 'pocket',
    parentAccountId: '11111111-1111-4111-8111-111111111101',
    openingBalanceMinor: pesosToMinor(600_000),
    isReserved: true,
    includeInNetWorth: true,
  },
  {
    id: '11111111-1111-4111-8111-111111111104',
    name: 'Efectivo Billetera',
    type: 'cash',
    openingBalanceMinor: pesosToMinor(120_000),
    includeInNetWorth: true,
  },
  {
    id: '11111111-1111-4111-8111-111111111105',
    name: 'Tarjeta Nu / Visa',
    type: 'credit_card',
    openingBalanceMinor: 0,
    includeInNetWorth: true,
  },
];
