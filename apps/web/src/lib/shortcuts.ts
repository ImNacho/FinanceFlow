/**
 * Utilidades del atajo de iPhone (app Atajos de Apple).
 *
 * Por qué no se descarga un archivo `.shortcut`: desde iOS 15, Atajos rechaza los archivos sin
 * firmar ("No se admite importar archivos de atajos sin firmar"), y solo macOS puede firmarlos.
 * Por eso el flujo es:
 *  1. Si existe `NEXT_PUBLIC_IOS_SHORTCUT_ICLOUD_URL` (enlace de iCloud de un atajo con una
 *     pregunta de importación sobre la URL), se copia el enlace personal y se abre iCloud: Atajos
 *     muestra «Añadir atajo» y pide pegar el enlace.
 *  2. Si no existe, se guía la creación manual con una sola acción («Obtener contenido de URL»).
 */

export type SiriVoiceStyle = 'minimal' | 'detailed' | 'financial' | 'custom' | 'off';

export const ICLOUD_SHORTCUT_URL = (process.env.NEXT_PUBLIC_IOS_SHORTCUT_ICLOUD_URL ?? '').trim();

/** Abre la app Atajos con un atajo nuevo en blanco. */
export const SHORTCUTS_CREATE_DEEPLINK = 'shortcuts://create-shortcut';
/** Abre la app Atajos en su pantalla principal. */
export const SHORTCUTS_OPEN_DEEPLINK = 'shortcuts://';

const TOKEN_STORAGE_PREFIX = 'financeflow_ios_webhook_token_';

/** Genera un token criptográficamente aleatorio con el prefijo que el servidor asocia al usuario. */
export function generateShortcutToken(userId: string): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  const random = Array.from(bytes, (b) => b.toString(36).padStart(2, '0')).join('').slice(0, 16);
  return `ff_ios_${userId.slice(0, 8)}_${random}`;
}

function syncTokenHashToServer(token: string): void {
  if (typeof window === 'undefined') return;
  void fetch('/api/notifications/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token }),
    keepalive: true,
  }).catch(() => {
    // offline: se sincronizará en la próxima sesión
  });
}

export function loadOrCreateShortcutToken(userId: string): string {
  const key = `${TOKEN_STORAGE_PREFIX}${userId}`;
  const stored = window.localStorage.getItem(key);
  if (stored) {
    syncTokenHashToServer(stored);
    return stored;
  }
  const generated = generateShortcutToken(userId);
  window.localStorage.setItem(key, generated);
  syncTokenHashToServer(generated);
  return generated;
}

export function rotateShortcutToken(userId: string): string {
  const generated = generateShortcutToken(userId);
  window.localStorage.setItem(`${TOKEN_STORAGE_PREFIX}${userId}`, generated);
  syncTokenHashToServer(generated);
  return generated;
}

/** Extrae el prefijo de usuario (8 caracteres) de un token `ff_ios_<prefijo>_<aleatorio>`. */
export function tokenUserPrefix(token: string): string | null {
  const match = /^ff_ios_([^_]{1,8})_/.exec(token);
  return match?.[1] ?? null;
}

/** Fuente del aviso: cada guía usa su propio enlace para que el servidor sepa cómo leer el cuerpo. */
export type NotificationSourceParam = 'sms' | 'wallet' | 'correo' | 'captura' | 'android';

export function buildWebhookUrl(
  origin: string,
  token: string,
  voice: SiriVoiceStyle = 'detailed',
  fuente: NotificationSourceParam = 'sms',
): string {
  const url = new URL('/api/notifications/ingest', origin);
  url.searchParams.set('token', token);
  if (fuente !== 'sms') url.searchParams.set('fuente', fuente);
  // Solo se agrega cuando difiere del estilo por defecto para mantener el enlace corto.
  if (voice !== 'detailed' && voice !== 'custom') url.searchParams.set('voz', voice);
  return url.toString();
}

/** Página pública pensada para abrirse en el iPhone (por QR o enlace). */
export function buildSetupPageUrl(origin: string, token: string, voice: SiriVoiceStyle = 'detailed'): string {
  const url = new URL('/atajo', origin);
  url.searchParams.set('t', token);
  if (voice !== 'detailed' && voice !== 'custom') url.searchParams.set('voz', voice);
  return url.toString();
}

export function isAppleMobileDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  return /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
}

/** El iPhone no puede alcanzar `localhost` del computador: hay que usar la IP de la red o el dominio. */
export function isLocalOnlyOrigin(origin: string): boolean {
  try {
    const { hostname } = new URL(origin);
    return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1';
  } catch {
    return false;
  }
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Safari antiguo o contexto no seguro (http en red local): recurso con textarea
    try {
      const area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      area.setSelectionRange(0, text.length);
      const ok = document.execCommand('copy');
      document.body.removeChild(area);
      return ok;
    } catch {
      return false;
    }
  }
}

/** Dirección de reenvío de correos (si el administrador configuró el correo entrante). */
export const INBOUND_EMAIL_DOMAIN = (process.env.NEXT_PUBLIC_INBOUND_EMAIL_DOMAIN ?? '').trim();
export const INBOUND_EMAIL_LOCAL = (process.env.NEXT_PUBLIC_INBOUND_EMAIL_LOCAL ?? 'pagos').trim() || 'pagos';

export function buildInboundEmailAddress(token: string): string | null {
  return INBOUND_EMAIL_DOMAIN ? `${INBOUND_EMAIL_LOCAL}+${token}@${INBOUND_EMAIL_DOMAIN}` : null;
}
