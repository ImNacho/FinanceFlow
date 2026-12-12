/**
 * Bandeja de avisos del atajo de iPhone: preferencias, historial y avisos ya procesados.
 * La comparten el módulo «iPhone» (configuración) y la página principal (recepción por SSE).
 */
import { getColombiaNow, type TransactionLocation } from '@financeflow/core';

export interface NotificationCustomSettings {
  siriVoiceStyle: 'minimal' | 'detailed' | 'financial' | 'custom';
  customSpeechTemplate: string;
  enableVoiceSpeech: boolean;
  /** Monto mínimo en pesos para avisar y registrar automáticamente (0 = todos). */
  minAmountFilterCOP: number;
  notifyOnlyIncome: boolean;
  highlightUnusual: boolean;
  soundEffect: 'chime' | 'pop' | 'mute';
  bannerDurationSeconds: number;
  /** Cuenta donde se registran los avisos automáticos ('' = primera cuenta activa). */
  targetAccountId: string;
}

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationCustomSettings = {
  siriVoiceStyle: 'detailed',
  customSpeechTemplate: 'Abono detectado de {monto} en {banco}.',
  enableVoiceSpeech: true,
  minAmountFilterCOP: 0,
  notifyOnlyIncome: false,
  highlightUnusual: true,
  soundEffect: 'chime',
  bannerDurationSeconds: 5,
  targetAccountId: '',
};

export interface IngestedNotificationRecord {
  id: string;
  rawText: string;
  receivedAt: string;
  institutionName: string;
  kind: 'expense' | 'income' | 'transfer';
  amountFormatted: string;
  merchant: string;
  speech: string;
  source: string;
  /** Qué pasó con el aviso: registrado, filtrado o solo recibido. */
  outcome?: 'recorded' | 'filtered' | 'received';
  /** Lugar donde se generó el pago, si se conoce. */
  location?: TransactionLocation | null;
}

/** Evento de ventana para refrescar el historial en la misma pestaña (el evento `storage` no se dispara aquí). */
export const SHORTCUT_LOG_EVENT = 'financeflow:shortcut-log';

const SETTINGS_KEY = 'financeflow_notif_custom_settings_';
const LOGS_KEY = 'financeflow_ios_webhook_logs_';
const SEEN_KEY = 'financeflow_ios_seen_ids_';
const AUTO_RECORD_KEY = 'financeflow_ios_auto_record_';
const MAX_LOGS = 30;
const MAX_SEEN = 200;

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Almacenamiento lleno o modo privado: se ignora
  }
}

export function loadNotificationSettings(userId: string): NotificationCustomSettings {
  return { ...DEFAULT_NOTIFICATION_SETTINGS, ...readJson<Partial<NotificationCustomSettings>>(`${SETTINGS_KEY}${userId}`, {}) };
}

export function saveNotificationSettings(userId: string, settings: NotificationCustomSettings): void {
  writeJson(`${SETTINGS_KEY}${userId}`, settings);
}

export function loadShortcutLogs(userId: string): IngestedNotificationRecord[] {
  const logs = readJson<IngestedNotificationRecord[]>(`${LOGS_KEY}${userId}`, []);
  return Array.isArray(logs) ? logs : [];
}

/** Agrega un registro al historial (sin duplicar por id) y avisa a la pantalla abierta. */
export function appendShortcutLog(userId: string, record: IngestedNotificationRecord): IngestedNotificationRecord[] {
  const current = loadShortcutLogs(userId).filter((r) => r.id !== record.id);
  const updated = [record, ...current].slice(0, MAX_LOGS);
  writeJson(`${LOGS_KEY}${userId}`, updated);
  window.dispatchEvent(new CustomEvent(SHORTCUT_LOG_EVENT, { detail: { userId } }));
  return updated;
}

export function clearShortcutLogs(userId: string): void {
  writeJson(`${LOGS_KEY}${userId}`, []);
  window.dispatchEvent(new CustomEvent(SHORTCUT_LOG_EVENT, { detail: { userId } }));
}

/**
 * Marca un aviso como procesado. Devuelve `false` si ya lo estaba (idempotencia: el stream SSE
 * reenvía eventos recientes al reconectar y no deben registrarse dos veces).
 */
export function markNotificationSeen(userId: string, notificationId: string): boolean {
  const seen = readJson<string[]>(`${SEEN_KEY}${userId}`, []);
  if (seen.includes(notificationId)) return false;
  writeJson(`${SEEN_KEY}${userId}`, [notificationId, ...seen].slice(0, MAX_SEEN));
  return true;
}

export function loadAutoRecord(userId: string): boolean {
  return readJson<boolean>(`${AUTO_RECORD_KEY}${userId}`, false) === true;
}

export function saveAutoRecord(userId: string, enabled: boolean): void {
  writeJson(`${AUTO_RECORD_KEY}${userId}`, enabled);
}

/** Hora del aviso en Colombia (HH:MM), calculada con `core`. */
export function formatColombiaTime(isoInstant: string): string {
  const instant = new Date(isoInstant);
  if (Number.isNaN(instant.getTime())) return 'No disponible';
  const { hour, minute } = getColombiaNow(instant);
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

const INBOUND_CODE_KEY = 'financeflow_inbound_code_';

/** Último código de confirmación de reenvío de Gmail recibido (se muestra en la guía de reenvío). */
export function saveInboundVerificationCode(userId: string, code: string): void {
  writeJson(`${INBOUND_CODE_KEY}${userId}`, { code, at: new Date().toISOString() });
  window.dispatchEvent(new CustomEvent(SHORTCUT_LOG_EVENT, { detail: { userId } }));
}

export function loadInboundVerificationCode(userId: string): { code: string; at: string } | null {
  return readJson<{ code: string; at: string } | null>(`${INBOUND_CODE_KEY}${userId}`, null);
}
