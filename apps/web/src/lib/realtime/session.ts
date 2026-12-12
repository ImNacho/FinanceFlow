import type { NextRequest } from 'next/server';
import { readRealtimeStore, type PersistedRealtimeStore } from '@/lib/realtime/sse-hub';
import {
  resolveDefaultRolesForEmail,
  SESSION_COOKIE_NAME,
  type FinanceUser,
  type RoleCode,
} from '@/lib/supabase/client';
import {
  SESSION_SIGNATURE_COOKIE_NAME,
  verifySessionSignature,
} from '@/lib/auth/session-crypto';

/**
 * Sesión resuelta en el servidor para el bus en tiempo real.
 *
 * - La identidad (`id`, `email`) se valida contra la cookie `httpOnly` firmada con HMAC (`ff_session_sig`).
 * - Los roles NO se toman de la cookie (el navegador puede editarla): se leen del directorio de
 *   usuarios del servidor, que solo los administradores modifican.
 */
export interface RealtimeSession {
  id: string;
  email: string;
  userPrefix: string;
  roles: RoleCode[];
  /** Puede ver la consola y recibir eventos administrativos (admin, auditor, soporte o rol con módulo admin). */
  isAdmin: boolean;
  /** Puede modificar usuarios, roles y la configuración (solo rol admin). */
  canManage: boolean;
}

const ADMIN_PANEL_ROLES: RoleCode[] = ['admin', 'auditor', 'support'];

export function resolveRealtimeSession(
  request: NextRequest,
  store: PersistedRealtimeStore = readRealtimeStore(),
): RealtimeSession | null {
  const raw = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!raw) return null;

  let parsed: Partial<FinanceUser>;
  try {
    parsed = JSON.parse(decodeURIComponent(raw)) as Partial<FinanceUser>;
  } catch {
    return null;
  }
  if (typeof parsed.id !== 'string' || !parsed.id || typeof parsed.email !== 'string' || !parsed.email) {
    return null;
  }

  const email = parsed.email.trim().toLowerCase();
  const signature = request.cookies.get(SESSION_SIGNATURE_COOKIE_NAME)?.value;
  const isProd = process.env.NODE_ENV === 'production';

  // En producción la firma HMAC es obligatoria; en desarrollo, si existe firma debe ser válida.
  if (signature) {
    if (!verifySessionSignature(parsed.id, email, signature)) {
      return null;
    }
  } else if (isProd) {
    return null;
  }

  const stored = (store.users as Array<Partial<FinanceUser>>).find(
    (u) => u && (u.id === parsed.id || (typeof u.email === 'string' && u.email.toLowerCase() === email)),
  );
  const roles = resolveDefaultRolesForEmail(email, Array.isArray(stored?.roles) ? stored.roles : undefined);

  const matrix = store.roleModuleMatrix ?? {};
  const isAdmin =
    roles.some((r) => ADMIN_PANEL_ROLES.includes(r)) || roles.some((r) => (matrix[r] ?? []).includes('admin'));

  return {
    id: parsed.id,
    email,
    userPrefix: parsed.id.slice(0, 8),
    roles,
    isAdmin,
    canManage: roles.includes('admin'),
  };
}
