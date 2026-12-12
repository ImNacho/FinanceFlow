/**
 * FinanceFlow V3 — Cliente Oficial de Supabase, Sesión Protegida, RBAC Dinámico Multi-Rol y Bus SSE (ADR-10 y Reglas 3, 16, 17)
 *
 * - Soporta los 5 roles base + creación dinámica de nuevos roles personalizados por el Admin.
 * - Cada rol define a qué módulos de la aplicación tiene acceso (`allowedModules: AppModuleId[]`).
 * - Sincroniza mutaciones en tiempo real mediante Server-Sent Events (`/api/realtime/stream` y `/api/realtime/events`) + Supabase Realtime.
 */

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export type BuiltinRoleCode = 'admin' | 'auditor' | 'support' | 'premium' | 'user';
export type RoleCode = BuiltinRoleCode | string;

export type AppModuleId =
  | 'dashboard'
  | 'quick-entry'
  | 'transactions'
  | 'accounts'
  | 'notifications'
  | 'goals'
  | 'payday'
  | 'import'
  | 'wealth-pro'
  | 'settings'
  | 'admin';

export interface AppModuleDefinition {
  id: AppModuleId;
  name: string;
  shortLabel: string;
  description: string;
  category: 'core' | 'pro' | 'governance';
}

export const APP_MODULES_CATALOG: AppModuleDefinition[] = [
  {
    id: 'dashboard',
    name: 'Dashboard & Pulso Financiero',
    shortLabel: 'Resumen',
    description: 'Vista principal con Disponible para gastar, Anillos de Salud y flujo mensual.',
    category: 'core',
  },
  {
    id: 'quick-entry',
    name: 'Registro Rápido en 3 Toques',
    shortLabel: 'Registro 3 Toques',
    description: 'Creación instantánea de gastos, ingresos y transferencias de suma cero.',
    category: 'core',
  },
  {
    id: 'transactions',
    name: 'Historial de Actividad & Anomalías',
    shortLabel: 'Movimientos',
    description: 'Listado contable con detección de gastos inusuales y deshacer borrado.',
    category: 'core',
  },
  {
    id: 'accounts',
    name: 'Apple Wallet & Bancos Personalizados',
    shortLabel: 'Wallet & Bancos',
    description: 'Tarjetas bancarias, bolsillos y creación de bancos que no estén en la app.',
    category: 'core',
  },
  {
    id: 'notifications',
    name: 'Detector de Pagos (Apple Wallet / Nequi / Nu)',
    shortLabel: 'Detector Pagos',
    description: 'Radar NLP que detecta compras e ingresos desde notificaciones push y SMS.',
    category: 'pro',
  },
  {
    id: 'wealth-pro',
    name: 'Inteligencia Patrimonial Pro & Simulador',
    shortLabel: 'Patrimonio Pro',
    description: 'Cálculo de Runway en meses, rendimiento 11% E.A. y simulador "¿Puedo permitírmelo?".',
    category: 'pro',
  },
  {
    id: 'goals',
    name: 'Metas & Bolsillos Reservados Ilimitados',
    shortLabel: 'Metas Pro',
    description: 'Creación ilimitada de metas de ahorro vinculadas a bolsillos reales.',
    category: 'pro',
  },
  {
    id: 'payday',
    name: 'Quincena, Festivos & Prestaciones Sociales CO',
    shortLabel: 'Quincena & Prima',
    description: 'Calendario de pago colombiano y plantillas de Prima y Cesantías 12% E.A.',
    category: 'pro',
  },
  {
    id: 'import',
    name: 'Importador Bancario CSV SHA-256',
    shortLabel: 'Importar CSV',
    description: 'Conciliación de extractos con deduplicación determinista SHA-256 y ordinal.',
    category: 'pro',
  },
  {
    id: 'settings',
    name: 'Configuración de Usuario & Ley 1581',
    shortLabel: 'Ajustes',
    description: 'Perfil personal, cuenta exenta 4×1000, exportación CSV y Habeas Data.',
    category: 'core',
  },
  {
    id: 'admin',
    name: 'Dashboard de Administración (RBAC & Datos)',
    shortLabel: 'Panel Admin',
    description: 'Gobierno de usuarios, creación de roles, permisos de módulos, SSE y Supabase.',
    category: 'governance',
  },
];

export interface RoleDefinition {
  code: RoleCode;
  name: string;
  shortLabel: string;
  description: string;
  badgeBgClass: string;
  badgeTextClass: string;
  badgeBorderClass: string;
  accentHex: string;
  permissions: string[];
  allowedModules?: AppModuleId[];
  isCustom?: boolean;
}

export const DEFAULT_ROLE_MODULE_MATRIX: Record<string, AppModuleId[]> = {
  admin: [
    'dashboard',
    'quick-entry',
    'transactions',
    'accounts',
    'notifications',
    'wealth-pro',
    'goals',
    'payday',
    'import',
    'settings',
    'admin',
  ],
  auditor: [
    'dashboard',
    'transactions',
    'accounts',
    'settings',
    'admin',
  ],
  support: [
    'dashboard',
    'transactions',
    'accounts',
    'import',
    'settings',
    'admin',
  ],
  premium: [
    'dashboard',
    'quick-entry',
    'transactions',
    'accounts',
    'notifications',
    'wealth-pro',
    'goals',
    'payday',
    'import',
    'settings',
  ],
  user: [
    'dashboard',
    'quick-entry',
    'transactions',
    'accounts',
    'notifications',
    'settings',
  ],
};

export const BASE_ROLE_CATALOG: Record<BuiltinRoleCode, RoleDefinition> = {
  admin: {
    code: 'admin',
    name: 'Administrador General',
    shortLabel: 'Admin',
    description:
      'Control total del Dashboard de Administración, gestión de usuarios, creación de roles, permisos de módulos y conexión Supabase + SSE.',
    badgeBgClass: 'bg-rose-500/[0.08] dark:bg-rose-500/[0.12]',
    badgeTextClass: 'text-[#9f1239] dark:text-rose-300',
    badgeBorderClass: 'border-rose-500/20',
    accentHex: '#9f1239',
    permissions: [
      'Crear, editar, suspender y eliminar usuarios',
      'Crear nuevos roles y configurar acceso por módulo',
      'Inspeccionar y purgar datos financieros de cualquier cuenta',
      'Gestionar stream SSE en tiempo real y conexión Supabase',
    ],
    allowedModules: DEFAULT_ROLE_MODULE_MATRIX.admin,
  },
  auditor: {
    code: 'auditor',
    name: 'Auditor & Compliance',
    shortLabel: 'Auditor',
    description:
      'Supervisión de bitácora de auditoría, cumplimiento de Ley 1581 (Habeas Data) e integridad contable de suma cero.',
    badgeBgClass: 'bg-zinc-500/[0.08] dark:bg-white/[0.07]',
    badgeTextClass: 'text-zinc-700 dark:text-zinc-300',
    badgeBorderClass: 'border-zinc-500/20',
    accentHex: '#64748b',
    permissions: [
      'Ver bitácora de auditoría en modo lectura',
      'Supervisar consentimientos Ley 1581',
      'Auditar métricas globales',
    ],
    allowedModules: DEFAULT_ROLE_MODULE_MATRIX.auditor,
  },
  support: {
    code: 'support',
    name: 'Soporte & Operaciones',
    shortLabel: 'Soporte',
    description:
      'Asistencia operativa a usuarios, revisión de estado de importaciones CSV y desbloqueo de perfiles.',
    badgeBgClass: 'bg-slate-500/[0.08] dark:bg-white/[0.07]',
    badgeTextClass: 'text-slate-700 dark:text-slate-300',
    badgeBorderClass: 'border-slate-500/20',
    accentHex: '#475569',
    permissions: [
      'Consultar directorio de usuarios',
      'Reactivar cuentas suspendidas',
      'Diagnóstico de importación CSV',
    ],
    allowedModules: DEFAULT_ROLE_MODULE_MATRIX.support,
  },
  premium: {
    code: 'premium',
    name: 'Usuario Pro / VIP',
    shortLabel: 'Premium',
    description:
      'Desbloquea Inteligencia Patrimonial Pro, Simulador "¿Puedo permitírmelo?", Bolsillos y Metas ilimitadas, Prestaciones Sociales CO, Radar Bre-B/PSE e Importador SHA-256.',
    badgeBgClass: 'bg-zinc-900/[0.07] dark:bg-white/[0.09]',
    badgeTextClass: 'text-zinc-800 dark:text-zinc-200',
    badgeBorderClass: 'border-zinc-500/25',
    accentHex: '#be123c',
    permissions: [
      'Simulador "¿Puedo permitírmelo?" con cálculo de quincena',
      'Inteligencia Patrimonial (Runway + Proyección 11% E.A.)',
      'Metas ilimitadas + Plantillas Prima y Cesantías CO',
      'Radar Anti-Doble Conteo Bre-B / PSE + Importador CSV SHA-256',
    ],
    allowedModules: DEFAULT_ROLE_MODULE_MATRIX.premium,
  },
  user: {
    code: 'user',
    name: 'Usuario Personal',
    shortLabel: 'Usuario',
    description:
      'Acceso estándar a su bóveda financiera personal aislada, registro en 3 toques y exportación CSV.',
    badgeBgClass: 'bg-emerald-500/[0.08] dark:bg-emerald-500/[0.12]',
    badgeTextClass: 'text-emerald-700 dark:text-emerald-300',
    badgeBorderClass: 'border-emerald-500/20',
    accentHex: '#10b981',
    permissions: [
      'Bóveda financiera personal aislada',
      'Registro de ingresos, gastos y transferencias',
      'Exportación propia Ley 1581',
    ],
    allowedModules: DEFAULT_ROLE_MODULE_MATRIX.user,
  },
};

export const CUSTOM_ROLES_STORAGE_KEY = 'financeflow_v3_custom_roles';
export const ROLE_MODULE_MATRIX_STORAGE_KEY = 'financeflow_v3_role_module_matrix';
export const SUPABASE_DYNAMIC_CONFIG_KEY = 'financeflow_v3_supabase_config';

export function loadCustomRoles(): RoleDefinition[] {
  if (typeof window === 'undefined') return [];
  const raw = window.localStorage.getItem(CUSTOM_ROLES_STORAGE_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as RoleDefinition[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCustomRoles(roles: RoleDefinition[]): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(CUSTOM_ROLES_STORAGE_KEY, JSON.stringify(roles));
}

export function loadRoleModuleMatrix(): Record<string, AppModuleId[]> {
  if (typeof window === 'undefined') return { ...DEFAULT_ROLE_MODULE_MATRIX };
  const raw = window.localStorage.getItem(ROLE_MODULE_MATRIX_STORAGE_KEY);
  if (!raw) return { ...DEFAULT_ROLE_MODULE_MATRIX };
  try {
    const parsed = JSON.parse(raw) as Record<string, AppModuleId[]>;
    return {
      ...DEFAULT_ROLE_MODULE_MATRIX,
      ...parsed,
    };
  } catch {
    return { ...DEFAULT_ROLE_MODULE_MATRIX };
  }
}

export function saveRoleModuleMatrix(matrix: Record<string, AppModuleId[]>): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(ROLE_MODULE_MATRIX_STORAGE_KEY, JSON.stringify(matrix));
}

export function getAllRoleDefinitions(): RoleDefinition[] {
  const matrix = loadRoleModuleMatrix();
  const baseList = (Object.keys(BASE_ROLE_CATALOG) as BuiltinRoleCode[]).map((code) => ({
    ...BASE_ROLE_CATALOG[code],
    allowedModules: matrix[code] ?? BASE_ROLE_CATALOG[code].allowedModules ?? [],
  }));
  const customList = loadCustomRoles().map((r) => ({
    ...r,
    isCustom: true,
    allowedModules: matrix[r.code] ?? r.allowedModules ?? DEFAULT_ROLE_MODULE_MATRIX.user,
  }));
  return [...baseList, ...customList];
}

export function getRoleDefinition(code: RoleCode): RoleDefinition {
  if (code in BASE_ROLE_CATALOG) {
    const base = BASE_ROLE_CATALOG[code as BuiltinRoleCode];
    const matrix = loadRoleModuleMatrix();
    return {
      ...base,
      allowedModules: matrix[code] ?? base.allowedModules,
    };
  }
  const custom = loadCustomRoles().find((r) => r.code === code);
  if (custom) {
    const matrix = loadRoleModuleMatrix();
    return {
      ...custom,
      isCustom: true,
      allowedModules: matrix[code] ?? custom.allowedModules ?? DEFAULT_ROLE_MODULE_MATRIX.user,
    };
  }
  return {
    code,
    name: code.toUpperCase(),
    shortLabel: code,
    description: 'Rol personalizado creado por el administrador.',
    badgeBgClass: 'bg-rose-500/15 dark:bg-rose-500/20',
    badgeTextClass: 'text-rose-600 dark:text-rose-400',
    badgeBorderClass: 'border-rose-500/30',
    accentHex: '#e11d48',
    permissions: ['Permisos personalizados por módulo'],
    allowedModules: DEFAULT_ROLE_MODULE_MATRIX.user,
    isCustom: true,
  };
}

/**
 * Proxy seguro para que `ROLE_CATALOG[anyRoleCode]` funcione tanto con roles del sistema
 * como con cualquier rol nuevo creado dinámicamente por el administrador.
 */
export const ROLE_CATALOG: Record<string, RoleDefinition> = new Proxy(
  BASE_ROLE_CATALOG as Record<string, RoleDefinition>,
  {
    get(target, prop: string) {
      if (prop in target) {
        return getRoleDefinition(prop);
      }
      return getRoleDefinition(prop);
    },
  },
);

export const ALL_ROLE_CODES: BuiltinRoleCode[] = [
  'admin',
  'auditor',
  'support',
  'premium',
  'user',
];

export interface FinanceUser {
  id: string;
  email: string;
  fullName: string;
  avatarUrl?: string;
  provider: 'google' | 'email';
  isCloudSynced: boolean;
  roles: RoleCode[];
  status?: 'active' | 'suspended';
  createdAt?: string;
  phone?: string;
  city?: string;
  bio?: string;
  occupationType?: 'employee' | 'independent' | 'mixed';
  monthlyBudgetCOP?: number;
  budgetAlertPct?: number;
  hideBalances?: boolean;
  notificationsEnabled?: boolean;
}

export const ACTIVE_USER_STORAGE_KEY = 'financeflow_v3_active_user';
export const SESSION_COOKIE_NAME = 'ff_session_user';

const ADMIN_EMAILS = new Set([
  'andromixm@gmail.com',
  'sebasmi085@gmail.com',
  'sebas@gmail.com',
  'admin@financeflow.co',
]);

export function resolveDefaultRolesForEmail(
  email: string,
  existingRoles?: RoleCode[],
): RoleCode[] {
  const normalized = email.trim().toLowerCase();
  // Si ya tiene un arreglo de roles asignado (incluso si se le revocó admin), respetar estrictamente los roles definidos
  if (Array.isArray(existingRoles) && existingRoles.length > 0) {
    return Array.from(new Set(existingRoles));
  }

  // Si no tiene ningún rol configurado y es un correo inicial del sistema:
  if (ADMIN_EMAILS.has(normalized)) {
    return ['admin', 'auditor', 'premium', 'user'];
  }

  return ['user'];
}

export function normalizeFinanceUser(
  partial: Partial<FinanceUser> & { id: string; email: string },
): FinanceUser {
  const roles = resolveDefaultRolesForEmail(partial.email, partial.roles);
  return {
    id: partial.id,
    email: partial.email,
    fullName: partial.fullName || partial.email.split('@')[0] || 'Usuario',
    avatarUrl: partial.avatarUrl,
    provider: partial.provider || 'google',
    isCloudSynced: partial.isCloudSynced ?? true,
    roles,
    status: partial.status || 'active',
    createdAt: partial.createdAt || '2026-10-24',
    phone: partial.phone ?? '',
    city: partial.city ?? 'Medellín, CO',
    bio: partial.bio ?? '',
    occupationType: partial.occupationType ?? 'employee',
    monthlyBudgetCOP: partial.monthlyBudgetCOP ?? 3200000,
    budgetAlertPct: partial.budgetAlertPct ?? 85,
    hideBalances: partial.hideBalances ?? false,
    notificationsEnabled: partial.notificationsEnabled ?? true,
  };
}

export function hasRole(user: FinanceUser | null | undefined, role: RoleCode): boolean {
  if (!user || !Array.isArray(user.roles)) return false;
  return user.roles.includes(role);
}

export function isSuperAdminUser(user: FinanceUser | null | undefined): boolean {
  if (!user || !Array.isArray(user.roles)) return false;
  return user.roles.includes('admin');
}

/**
 * Verifica si alguno de los roles asignados al usuario le otorga acceso a un módulo específico.
 */
export function canUserAccessModule(
  user: FinanceUser | null | undefined,
  moduleId: AppModuleId,
): boolean {
  if (!user || !Array.isArray(user.roles)) return false;
  if (user.roles.includes('admin')) return true;
  const matrix = loadRoleModuleMatrix();
  return user.roles.some((roleCode) => {
    const allowed = matrix[roleCode] ?? getRoleDefinition(roleCode).allowedModules ?? [];
    return allowed.includes(moduleId);
  });
}

export function canAccessPremiumFeatures(user: FinanceUser | null | undefined): boolean {
  if (!user || !Array.isArray(user.roles)) return false;
  if (user.roles.includes('premium')) return true;
  // También permite que cualquier rol personalizado con permiso al módulo 'wealth-pro' desbloquee funciones Pro
  const matrix = loadRoleModuleMatrix();
  return user.roles.some((roleCode) => {
    if (roleCode === 'admin' || roleCode === 'user') return false;
    const allowed = matrix[roleCode] ?? [];
    return allowed.includes('wealth-pro');
  });
}

export function canAccessAdminPanel(user: FinanceUser | null | undefined): boolean {
  if (!user || !Array.isArray(user.roles)) return false;
  if (
    user.roles.includes('admin') ||
    user.roles.includes('auditor') ||
    user.roles.includes('support')
  ) {
    return true;
  }
  return canUserAccessModule(user, 'admin');
}

/**
 * Publica una mutación al bus en tiempo real SSE (`/api/realtime/events`) + Supabase.
 */
export async function publishRealtimeEvent(input: {
  type:
    | 'users_updated'
    | 'roles_updated'
    | 'audit_updated'
    | 'vault_updated'
    | 'supabase_config_updated';
  actorEmail?: string;
  summary?: string;
  targetUserId?: string;
  vaultData?: Record<string, unknown>;
  payload?: Record<string, unknown>;
}): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    await fetch('/api/realtime/events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
  } catch {
    // ignore offline error
  }
}

export function readDynamicSupabaseConfig(): { url: string; anonKey: string } {
  const envUrl =
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
    process.env.NEXT_PUBLIC_SUPABASE_URL !== 'http://127.0.0.1:54321'
      ? process.env.NEXT_PUBLIC_SUPABASE_URL
      : '';
  const envKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY &&
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY !== 'your-anon-key-here'
      ? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
      : '';
  if (typeof window !== 'undefined') {
    const raw = window.localStorage.getItem(SUPABASE_DYNAMIC_CONFIG_KEY);
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as { url?: string; anonKey?: string };
        if (
          parsed.url &&
          parsed.anonKey &&
          parsed.url !== 'http://127.0.0.1:54321' &&
          parsed.anonKey !== 'your-anon-key-here'
        ) {
          return { url: parsed.url, anonKey: parsed.anonKey };
        }
      } catch {
        // ignore
      }
    }
  }
  return { url: envUrl, anonKey: envKey };
}

export function saveDynamicSupabaseConfig(config: { url: string; anonKey: string }): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(SUPABASE_DYNAMIC_CONFIG_KEY, JSON.stringify(config));
  browserClient = null; // Forzar recreación con nuevas credenciales reales
}

let browserClient: SupabaseClient | null = null;

export function isSupabaseConfigured(): boolean {
  const { url, anonKey } = readDynamicSupabaseConfig();
  return Boolean(
    url &&
      anonKey &&
      url !== 'http://127.0.0.1:54321' &&
      anonKey !== 'your-anon-key-here',
  );
}

export function getSupabaseBrowserClient(): SupabaseClient | null {
  const { url, anonKey } = readDynamicSupabaseConfig();

  if (!url || !anonKey || anonKey === 'your-anon-key-here') {
    return null;
  }

  if (!browserClient) {
    browserClient = createClient(url, anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
  }

  return browserClient;
}

export function saveActiveUserSession(user: FinanceUser): void {
  if (typeof window === 'undefined') return;
  const normalized = normalizeFinanceUser(user);
  window.localStorage.setItem(ACTIVE_USER_STORAGE_KEY, JSON.stringify(normalized));
  const encoded = encodeURIComponent(JSON.stringify(normalized));
  const secureFlag = window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${SESSION_COOKIE_NAME}=${encoded}; path=/; max-age=2592000; SameSite=Lax${secureFlag}`;
  // Emitir también la cookie httpOnly firmada en servidor para proteger /api/realtime/*
  void fetch('/api/auth/session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ user: normalized }),
    keepalive: true,
  }).catch(() => {
    // offline: la sesión local sigue activa
  });
}

export function clearActiveUserSession(): void {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(ACTIVE_USER_STORAGE_KEY);
  document.cookie = `${SESSION_COOKIE_NAME}=; path=/; max-age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax`;
  void fetch('/api/auth/session', { method: 'DELETE', keepalive: true }).catch(() => {
    // ignore
  });
}

export function readActiveUserSession(): FinanceUser | null {
  if (typeof window === 'undefined') return null;

  const raw = window.localStorage.getItem(ACTIVE_USER_STORAGE_KEY);
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as Partial<FinanceUser>;
      if (parsed && parsed.id && parsed.email) {
        const normalized = normalizeFinanceUser(parsed as FinanceUser);
        saveActiveUserSession(normalized);
        return normalized;
      }
    } catch {
      // continuar a cookie
    }
  }

  const cookies = document.cookie.split(';');
  for (const c of cookies) {
    const [rawName, ...rest] = c.trim().split('=');
    if (rawName === SESSION_COOKIE_NAME && rest.length > 0) {
      try {
        const decoded = decodeURIComponent(rest.join('='));
        const parsedCookie = JSON.parse(decoded) as Partial<FinanceUser>;
        if (parsedCookie && parsedCookie.id && parsedCookie.email) {
          const fullUser = normalizeFinanceUser(parsedCookie as FinanceUser);
          saveActiveUserSession(fullUser);
          return fullUser;
        }
      } catch {
        // ignore
      }
    }
  }

  return null;
}
