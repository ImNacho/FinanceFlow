import {
  canAccessAdminPanel,
  canAccessPremiumFeatures,
  canUserAccessModule,
  type AppModuleId,
  type FinanceUser,
} from '@/lib/supabase/client';

/** Siempre accesibles: punto de entrada y perfil/cierre de sesión (evita dejar a alguien bloqueado). */
const ALWAYS_ALLOWED = new Set<AppModuleId>(['dashboard', 'settings']);

/** Módulos Pro: quien no es premium los ve con la invitación a activar Pro en lugar de ocultarlos. */
const PREMIUM_UPSELL = new Set<AppModuleId>(['goals', 'payday', 'import']);

/**
 * ¿Puede el usuario abrir esta sección? Aplica la matriz de «Permisos de Módulos» del panel admin.
 */
export function canAccessAppTab(user: FinanceUser | null | undefined, tab: AppModuleId): boolean {
  if (!user) return false;
  if (ALWAYS_ALLOWED.has(tab)) return true;
  if (tab === 'admin') return canAccessAdminPanel(user);
  if (canUserAccessModule(user, tab)) return true;
  return PREMIUM_UPSELL.has(tab) && !canAccessPremiumFeatures(user);
}
