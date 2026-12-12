import { createHmac, timingSafeEqual } from 'node:crypto';

export const SESSION_SIGNATURE_COOKIE_NAME = 'ff_session_sig';

/**
 * Obtiene el secreto para firmar cookies de sesión en servidor.
 * En producción exige `SESSION_SECRET` (o `GOOGLE_CLIENT_SECRET`); en desarrollo usa un fallback local.
 */
function getSessionSecret(): string | null {
  const secret =
    process.env.SESSION_SECRET ||
    process.env.GOOGLE_CLIENT_SECRET ||
    (process.env.NODE_ENV !== 'production' ? 'financeflow-local-dev-session-secret' : '');
  return secret ? secret : null;
}

/** Genera firma HMAC-SHA256 en hex para `id|email` normalizados. */
export function signSessionIdentity(id: string, email: string): string | null {
  const secret = getSessionSecret();
  if (!secret) return null;
  const canonical = `${id.trim()}|${email.trim().toLowerCase()}`;
  return createHmac('sha256', secret).update(canonical).digest('hex');
}

/** Verifica la firma HMAC en tiempo constante. */
export function verifySessionSignature(id: string, email: string, signature: string | undefined): boolean {
  if (!signature || !id || !email) return false;
  const expected = signSessionIdentity(id, email);
  if (!expected) return false;
  const a = Buffer.from(signature, 'utf-8');
  const b = Buffer.from(expected, 'utf-8');
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Evita Open Redirects en callbacks OAuth y middleware:
 * solo acepta rutas internas relativas que comiencen con `/` y no con `//` ni `/\`.
 */
export function sanitizeRedirectPath(next: string | null | undefined, fallback = '/'): string {
  if (!next) return fallback;
  const trimmed = next.trim();
  if (!trimmed.startsWith('/')) return fallback;
  if (trimmed.startsWith('//') || trimmed.startsWith('/\\')) return fallback;
  // Evitar caracteres de control o esquemas embebidos
  if (/[\r\n]/.test(trimmed)) return fallback;
  return trimmed;
}
