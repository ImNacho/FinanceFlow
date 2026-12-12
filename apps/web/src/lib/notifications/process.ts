import { createHash, randomUUID } from 'node:crypto';
import { LRUCache } from 'lru-cache';
import {
  detectColombianCity,
  formatCOP,
  getColombiaToday,
  matchNotificationWithWorkIncome,
  notificationFingerprint,
  parseBankNotification,
  SYSTEM_CATEGORY_IDS,
  type ParsedBankNotification,
  type TransactionLocation,
  type WorkIncomeProfile,
} from '@financeflow/core';
import { isValidCoordinate, reverseGeocode, searchPlace } from '@/lib/geo/reverse-geocode';
import { broadcastSseEvent, readRealtimeStore } from '@/lib/realtime/sse-hub';

/**
 * Procesamiento común de avisos bancarios, sin importar de dónde vengan:
 * SMS, Apple Pay (Wallet), correo (automatización o reenvío), captura de pantalla o Android.
 */

export type IngestSource =
  | 'ios_shortcut'
  | 'apple_wallet'
  | 'email'
  | 'email_forward'
  | 'ocr_capture'
  | 'android'
  | 'ios_simulator_web'
  | 'ios_location_test';

export const SOURCE_LABELS: Record<IngestSource, string> = {
  ios_shortcut: 'SMS',
  apple_wallet: 'Apple Pay',
  email: 'Correo',
  email_forward: 'Correo reenviado',
  ocr_capture: 'Captura',
  android: 'Android',
  ios_simulator_web: 'Prueba',
  ios_location_test: 'Prueba',
};

export interface VoiceSettings {
  siriVoiceStyle?: 'minimal' | 'detailed' | 'financial' | 'custom';
  enableVoiceSpeech?: boolean;
  customSpeechTemplate?: string;
}

export interface IncomingItem {
  text: string;
  /** Ya interpretado (p. ej. Apple Pay entrega comercio y monto por separado). */
  parsed?: ParsedBankNotification;
}

export interface ProcessInput {
  userPrefix: string;
  source: IngestSource;
  items: IncomingItem[];
  device?: { lat: number | null; lon: number | null; accuracy: number | null; address: string };
  settings?: VoiceSettings;
  senderEmail?: string;
  bankHint?: string;
  /**
   * Ids estables: el mismo aviso produce el mismo id (capturas repetidas, correos reenviados dos veces).
   * `idSeed` permite usar un identificador propio, como el Message-ID del correo.
   */
  stableIds?: boolean;
  idSeed?: string;
}

export interface DetectedNotification {
  id: string;
  rawText: string;
  receivedAt: string;
  institution: { name: string; shortName: string };
  kind: 'expense' | 'income' | 'transfer';
  amountMinor: number;
  amountFormatted: string;
  merchant: string;
  suggestedCategoryId: string;
  location: TransactionLocation | null;
  laborMatch: ReturnType<typeof matchNotificationWithWorkIncome> | null;
  source: IngestSource;
  sourceLabel: string;
  targetUserId: string | null;
  tokenUserPrefix: string;
}

export interface ProcessResult {
  detections: DetectedNotification[];
  duplicates: number;
  /** Textos sin monto (promociones, códigos, mensajes personales). */
  skipped: number;
  speech: string;
}

// Avisos ya procesados (ids estables) y ventana corta contra disparos dobles de una automatización
const seenIds = new LRUCache<string, true>({ max: 20_000, ttl: 1000 * 60 * 60 * 36 });
const recentFingerprints = new LRUCache<string, true>({ max: 20_000, ttl: 1000 * 60 * 2 });

/** UUID determinístico a partir de un texto (formato v5), para ids estables. */
function stableUuid(seed: string): string {
  const hex = createHash('sha256').update(seed).digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-${((parseInt(hex[16]!, 16) & 0x3) | 0x8).toString(16)}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

async function resolveLocation(
  input: ProcessInput,
  parsed: ParsedBankNotification,
  cachedDevice: { value?: TransactionLocation | null },
): Promise<TransactionLocation | null> {
  const device = input.device;
  if (device && isValidCoordinate(device.lat, device.lon)) {
    // La geocodificación del dispositivo se hace una vez por solicitud (sirve para todos los avisos de una captura)
    if (cachedDevice.value === undefined) {
      const lat = device.lat as number;
      const lon = device.lon as number;
      const geo = await reverseGeocode(lat, lon);
      cachedDevice.value = {
        source: 'device',
        lat,
        lon,
        accuracyM: device.accuracy !== null && device.accuracy >= 0 ? Math.round(device.accuracy) : null,
        label: geo?.label || device.address || `${lat.toFixed(5)}, ${lon.toFixed(5)}`,
        neighborhood: geo?.neighborhood ?? null,
        city: geo?.city ?? null,
      };
    }
    return cachedDevice.value;
  }
  if (device?.address) {
    return { source: 'device', label: device.address, city: detectColombianCity(device.address) };
  }
  if (parsed.city) {
    // Sin GPS: se busca el comercio en esa ciudad (estimación rotulada como tal en la interfaz)
    const place = await searchPlace(parsed.merchant, parsed.city);
    return place
      ? { source: 'merchant_search', lat: place.lat, lon: place.lon, label: place.label, city: place.city }
      : { source: 'bank_text', label: parsed.city, city: parsed.city };
  }
  return null;
}

function speechFor(d: DetectedNotification, settings: VoiceSettings | undefined): string {
  const style = settings?.siriVoiceStyle || 'detailed';
  if (settings?.enableVoiceSpeech === false) return '';
  const amount = formatCOP(d.amountMinor);
  const bank = d.institution.shortName;
  const labor = d.laborMatch?.matched ? d.laborMatch : null;
  if (style === 'custom' && settings?.customSpeechTemplate) {
    return settings.customSpeechTemplate
      .replace(/\{monto\}/gi, amount)
      .replace(/\{banco\}/gi, bank)
      .replace(/\{comercio\}/gi, d.merchant)
      .replace(/\{tipo\}/gi, d.kind === 'income' ? 'Ingreso' : d.kind === 'transfer' ? 'Transferencia' : 'Gasto');
  }
  if (style === 'minimal') return `${amount} en ${bank}.`;
  if (style === 'financial') {
    if (labor) return `FinanceFlow: Abono de ${labor.label} confirmado por ${amount} en ${bank}.`;
    if (d.kind === 'income') return `FinanceFlow: Ingreso de ${amount} acreditado en ${bank}.`;
    return `FinanceFlow: Gasto de ${amount} registrado en ${d.merchant} vía ${bank}.`;
  }
  if (labor) return `¡Listo! FinanceFlow detectó tu ${labor.label} por ${amount} en ${bank}.`;
  if (d.kind === 'income') return `Ingreso detectado: ${amount} en ${bank}.`;
  return `Compra registrada: ${amount} en ${d.merchant}.`;
}

export async function processNotifications(input: ProcessInput): Promise<ProcessResult> {
  const store = readRealtimeStore();
  const owner = (store.users as Array<{ id: string }>).find((u) => u?.id?.slice(0, 8) === input.userPrefix);
  const vault = owner ? (store.vaults[owner.id] as { workIncomeProfile?: WorkIncomeProfile } | undefined) : undefined;
  const today = getColombiaToday();
  const deviceCache: { value?: TransactionLocation | null } = {};

  const detections: DetectedNotification[] = [];
  let duplicates = 0;
  let skipped = 0;

  for (const [index, item] of input.items.entries()) {
    const parsed = item.parsed ?? parseBankNotification(item.text, { senderEmail: input.senderEmail, bankHint: input.bankHint });
    if (!parsed) {
      skipped += 1;
      continue;
    }

    const fingerprint = notificationFingerprint(item.text);
    const id = input.stableIds
      ? stableUuid(`${input.userPrefix}|${today}|${input.idSeed ? `${input.idSeed}#${index}` : fingerprint}`)
      : randomUUID();
    const seenKey = `${input.userPrefix}|${id}`;
    const recentKey = `${input.userPrefix}|${fingerprint}|${parsed.amountMinor}`;
    if (seenIds.has(seenKey) || recentFingerprints.has(recentKey)) {
      duplicates += 1;
      continue;
    }
    seenIds.set(seenKey, true);
    recentFingerprints.set(recentKey, true);

    let kind = parsed.kind;
    let merchant = parsed.merchant;
    const laborMatch = vault?.workIncomeProfile
      ? matchNotificationWithWorkIncome(vault.workIncomeProfile, item.text, parsed.amountMinor)
      : undefined;
    if (laborMatch?.matched) {
      kind = 'income';
      merchant = laborMatch.suggestedDescription || laborMatch.label || 'Pago de nómina';
    }

    const detection: DetectedNotification = {
      id,
      rawText: item.text.slice(0, 600),
      receivedAt: new Date().toISOString(),
      institution: parsed.bank,
      kind,
      amountMinor: parsed.amountMinor,
      amountFormatted: formatCOP(parsed.amountMinor),
      merchant,
      suggestedCategoryId:
        laborMatch?.categoryId ?? (kind === 'income' ? SYSTEM_CATEGORY_IDS.HONORARIOS : SYSTEM_CATEGORY_IDS.OTROS_GASTOS),
      location: await resolveLocation(input, { ...parsed, merchant }, deviceCache),
      laborMatch: laborMatch?.matched ? laborMatch : null,
      source: input.source,
      sourceLabel: SOURCE_LABELS[input.source],
      targetUserId: owner?.id ?? null,
      tokenUserPrefix: input.userPrefix,
    };
    detections.push(detection);

    broadcastSseEvent({
      type: 'notification_ingested',
      summary: `Aviso recibido (${SOURCE_LABELS[input.source]})`,
      payload: detection,
      // Solo las sesiones de este usuario reciben el aviso (incluye montos y ubicación)
      audience: { userPrefix: input.userPrefix },
    });
  }

  let speech = '';
  if (input.settings?.enableVoiceSpeech !== false) {
    if (detections.length === 1) speech = speechFor(detections[0]!, input.settings);
    else if (detections.length > 1) {
      speech = `FinanceFlow registró ${detections.length} movimientos: ${detections
        .map((d) => `${formatCOP(d.amountMinor)} en ${d.merchant}`)
        .join(', ')}.`;
    } else if (duplicates > 0) speech = 'Ese aviso ya estaba registrado.';
    else speech = 'No encontré ningún pago en ese aviso.';
  }

  return { detections, duplicates, skipped, speech };
}
