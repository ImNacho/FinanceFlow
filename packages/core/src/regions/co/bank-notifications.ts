/**
 * Lectura de avisos bancarios colombianos (SMS, notificaciones de apps, correos, capturas y Apple Pay).
 *
 * Todo devuelve montos en unidades menores (centavos) como enteros seguros; nunca se usa parseFloat.
 */
import { assertSafeMinor } from '../../money';
import { detectColombianCity } from './cities';

export type NotificationKind = 'expense' | 'income' | 'transfer';

export interface BankIdentity {
  name: string;
  shortName: string;
}

export interface ParsedBankNotification {
  amountMinor: number;
  kind: NotificationKind;
  bank: BankIdentity;
  merchant: string;
  city: string | null;
}

interface BankEntry extends BankIdentity {
  keywords: string[];
  /** Dominios de correo desde los que el banco envía alertas. */
  emailDomains: string[];
}

const BANKS: BankEntry[] = [
  { name: 'Bancolombia', shortName: 'Bancolombia', keywords: ['bancolombia', 'app personas', 'clave dinamica'], emailDomains: ['bancolombia.com.co', 'bancolombia.com'] },
  { name: 'Nequi', shortName: 'Nequi', keywords: ['nequi'], emailDomains: ['nequi.com.co', 'nequi.com'] },
  { name: 'Nu Colombia', shortName: 'Nu', keywords: ['nu colombia', 'tarjeta nu', 'moradita', 'cuenta nu', 'nubank'], emailDomains: ['nu.com.co', 'nubank.com.br'] },
  { name: 'DaviPlata', shortName: 'DaviPlata', keywords: ['daviplata'], emailDomains: ['daviplata.com'] },
  { name: 'Davivienda', shortName: 'Davivienda', keywords: ['davivienda'], emailDomains: ['davivienda.com'] },
  { name: 'Lulo Bank', shortName: 'Lulo Bank', keywords: ['lulo bank', 'lulo'], emailDomains: ['lulobank.com'] },
  { name: 'RappiPay / RappiCard', shortName: 'RappiPay', keywords: ['rappipay', 'rappicard', 'rappi pay'], emailDomains: ['rappipay.co', 'rappi.com'] },
  { name: 'Banco de Bogotá', shortName: 'Banco de Bogotá', keywords: ['banco de bogota'], emailDomains: ['bancodebogota.com.co', 'bancodebogota.com'] },
  { name: 'BBVA Colombia', shortName: 'BBVA', keywords: ['bbva'], emailDomains: ['bbva.com.co', 'bbva.com'] },
  { name: 'Scotiabank Colpatria', shortName: 'Scotiabank', keywords: ['scotiabank', 'colpatria'], emailDomains: ['scotiabankcolpatria.com'] },
  { name: 'Banco de Occidente', shortName: 'Occidente', keywords: ['banco de occidente', 'occidente'], emailDomains: ['bancodeoccidente.com.co'] },
  { name: 'Banco Popular', shortName: 'Popular', keywords: ['banco popular'], emailDomains: ['bancopopular.com.co'] },
  { name: 'Banco Caja Social', shortName: 'Caja Social', keywords: ['caja social'], emailDomains: ['bancocajasocial.com'] },
  { name: 'Banco Falabella', shortName: 'Falabella', keywords: ['falabella', 'cmr'], emailDomains: ['bancofalabella.com.co'] },
  { name: 'Ualá Colombia', shortName: 'Ualá', keywords: ['uala'], emailDomains: ['uala.com.co'] },
  { name: 'Bre-B', shortName: 'Bre-B', keywords: ['bre-b', 'bre b', 'llave bre'], emailDomains: [] },
  { name: 'Apple Pay', shortName: 'Apple Pay', keywords: ['apple pay', 'apple wallet'], emailDomains: [] },
];

export const UNKNOWN_BANK: BankIdentity = { name: 'Banco no identificado', shortName: 'Tu banco' };

function fold(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();
}

/** Identifica el banco por palabras clave en el texto y, si se da, por el dominio del remitente del correo. */
export function identifyBank(text: string, senderEmail?: string): BankIdentity {
  const domain = senderEmail?.toLowerCase().split('@')[1]?.replace(/>$/, '').trim();
  if (domain) {
    const byDomain = BANKS.find((b) => b.emailDomains.some((d) => domain === d || domain.endsWith(`.${d}`)));
    if (byDomain) return { name: byDomain.name, shortName: byDomain.shortName };
  }
  const haystack = ` ${fold(text)} `;
  const found = BANKS.find((b) => b.keywords.some((kw) => new RegExp(`[^a-z]${kw}[^a-z]`).test(haystack)));
  if (found) return { name: found.name, shortName: found.shortName };

  // Notificaciones de apps: el nombre corto va al inicio como encabezado («Nu», «Nequi: …»)
  const leading = fold(text).trim().split(/[\s:]+/)[0] ?? '';
  const byLeading = BANKS.find((b) => fold(b.shortName) === leading);
  return byLeading ? { name: byLeading.name, shortName: byLeading.shortName } : UNKNOWN_BANK;
}

/**
 * Convierte un monto escrito en texto a centavos. Acepta los formatos colombianos y los de Apple Pay:
 * «$18.500», «$ 18.500,50», «COP 18.500,00», «18,500.00», «18500», «$1.234.567».
 * Devuelve `null` si no hay un monto válido.
 */
export function parseCopAmountText(raw: string | number): number | null {
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw <= 0) return null;
    // Los números llegan en pesos (posibles decimales desde Atajos): se redondea a centavos sin parseFloat
    const [intPart, decPart = ''] = String(raw).split('.');
    const pesos = Number(intPart);
    const cents = Number((decPart + '00').slice(0, 2));
    if (!Number.isSafeInteger(pesos)) return null;
    return assertSafeMinor(pesos * 100 + cents, 'parseCopAmountText');
  }

  const match = raw.match(/\d[\d.,\s]*\d|\d/);
  if (!match) return null;
  let digits = match[0].replace(/\s/g, '');

  let cents = 0;
  // Separador decimal: el último , o . seguido de exactamente 1–2 dígitos al final
  const decimal = digits.match(/[.,](\d{1,2})$/);
  if (decimal && !/^\d{1,3}([.,]\d{3})+$/.test(digits)) {
    cents = Number(decimal[1]!.padEnd(2, '0'));
    digits = digits.slice(0, -decimal[0].length);
  }
  const pesosText = digits.replace(/[.,]/g, '');
  if (!/^\d+$/.test(pesosText)) return null;
  const pesos = Number(pesosText);
  if (!Number.isSafeInteger(pesos) || (pesos === 0 && cents === 0)) return null;
  return assertSafeMinor(pesos * 100 + cents, 'parseCopAmountText');
}

/** Monto principal de un aviso: ignora saldos («saldo disponible $…») y cupos. */
const AMOUNT_PATTERN = /(?:\$|cop)\s*\d[\d.,]*|\b(?:por|de|valor)\s+\$?\s*\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?/gi;
const IGNORED_AMOUNT_CONTEXT = /(saldo|disponible|cupo|limite|límite)\s*(?:es|de|:)?\s*$/i;

function findMainAmount(text: string): { minor: number; index: number } | null {
  for (const m of text.matchAll(AMOUNT_PATTERN)) {
    const before = text.slice(Math.max(0, (m.index ?? 0) - 24), m.index ?? 0);
    if (IGNORED_AMOUNT_CONTEXT.test(before)) continue;
    const minor = parseCopAmountText(m[0]);
    if (minor) return { minor, index: m.index ?? 0 };
  }
  return null;
}

const INCOME_PATTERN =
  /\b(recibiste|te llego|te llegó|abono|abonaron|te enviaron|te transfirieron|transferencia recibida|nomina|nómina|salario|prima|cesantias|cesantías|reembolso|devolucion|devolución|cashback|consignacion|consignación|recibio|recibió)\b/i;
const TRANSFER_PATTERN = /\b(entre tus cuentas|a tu bolsillo|desde tu bolsillo|recarga nequi desde|movimiento entre)\b/i;

function cleanMerchant(raw: string): string {
  return raw
    .replace(/\s+/g, ' ')
    .replace(/[.,;:]+$/, '')
    .trim();
}

/**
 * Lee un aviso bancario. Devuelve `null` si no hay un monto (p. ej. promociones o códigos de seguridad).
 */
export function parseBankNotification(text: string, hints: { senderEmail?: string; bankHint?: string } = {}): ParsedBankNotification | null {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return null;
  // Códigos de verificación y promociones no son movimientos
  if (/\b(codigo|código|clave)\b.*\b(verificacion|verificación|seguridad|otp|dinamica|dinámica)\b/i.test(clean) && !/\bcompr|pag|abon/i.test(clean)) {
    return null;
  }

  const amount = findMainAmount(clean);
  if (!amount) return null;

  const kind: NotificationKind = TRANSFER_PATTERN.test(clean) ? 'transfer' : INCOME_PATTERN.test(clean) ? 'income' : 'expense';

  let bank = identifyBank(`${hints.bankHint ?? ''} ${clean}`, hints.senderEmail);

  let merchant = '';
  const afterAmount = clean.slice(amount.index);
  const enMatch =
    afterAmount.match(/\b(?:en|comercio|establecimiento)\s+([A-Za-zÁÉÍÓÚÑáéíóúñ0-9&.'\-\s*]{2,40}?)(?=\s+(?:con|el|por|desde|tarjeta|tu|saldo|fecha|a las|el dia|el día)\b|[,;]|\.(?=\s|$)|$)/i) ??
    clean.match(/\b(?:en|comercio|establecimiento)\s+([A-Za-zÁÉÍÓÚÑáéíóúñ0-9&.'\-\s*]{2,40}?)(?=\s+(?:con|el|por|desde|tarjeta|tu|saldo|fecha)\b|[,;]|\.(?=\s|$)|$)/i);
  const deMatch = clean.match(/\b(?:de|remitente|desde)\s+([A-Za-zÁÉÍÓÚÑáéíóúñ0-9&.'\-\s]{3,40}?)(?=\s+(?:en|por|con|a\s+tu|el)\b|[,;]|\.(?=\s|$)|$)/i);
  const aMatch = clean.match(/\b(?:a|para)\s+([A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ0-9&.'\-\s]{2,40}?)(?=\s+(?:en|por|con|desde|el)\b|[,;]|\.(?=\s|$)|$)/);

  if (kind === 'income' && deMatch?.[1] && !/^\$|^\d/.test(deMatch[1])) {
    merchant = `Abono de ${cleanMerchant(deMatch[1])}`;
  } else if (enMatch?.[1]) {
    merchant = cleanMerchant(enMatch[1]);
  } else if (kind !== 'income' && aMatch?.[1]) {
    merchant = `Envío a ${cleanMerchant(aMatch[1])}`;
  }
  if (!merchant || /^(tu|su)\b/i.test(merchant)) {
    merchant = `${kind === 'income' ? 'Ingreso' : kind === 'transfer' ? 'Movimiento' : 'Pago'} ${bank.shortName}`;
  }

  if (bank === UNKNOWN_BANK && hints.bankHint) {
    bank = { name: hints.bankHint, shortName: hints.bankHint };
  }

  return { amountMinor: amount.minor, kind, bank, merchant, city: detectColombianCity(clean) };
}

const HEADER_LINE = /^(ahora|hace\s+\d+\s*(s|seg|min|m|h|hora|horas|d)\b.*|\d{1,2}:\d{2}(\s*[ap]\.?\s*m\.?)?|ayer|hoy)$/i;

/**
 * Separa el texto de una captura del centro de notificaciones (Live Text) en avisos individuales.
 * Cada aviso termina cuando aparece un nuevo encabezado (nombre de app / hora) o un segundo monto.
 */
export function splitCapturedNotifications(text: string): string[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const blocks: string[][] = [];
  let current: string[] = [];
  let currentHasAmount = false;

  const lineHasAmount = (line: string) => findMainAmount(line) !== null;
  // Encabezado de notificación: hora relativa, nombre de un banco o el nombre corto de otra app
  // («WhatsApp», «Mensajes»). Las líneas que continúan un aviso suelen empezar con un conector («en …»).
  const CONTINUATION = /^(en|con|a|de|del|por|para|tu|su|y|el|la|desde|al)\b/i;
  const isHeader = (line: string, next: string | undefined) => {
    if (HEADER_LINE.test(line)) return true;
    if (lineHasAmount(line) || next === undefined) return false;
    const words = line.split(/\s+/).length;
    if (identifyBank(line) !== UNKNOWN_BANK && words <= 4) return true;
    return currentHasAmount && words <= 3 && /^[A-ZÁÉÍÓÚÑ]/.test(line) && !CONTINUATION.test(line) && !/[.:,;]$/.test(line);
  };

  lines.forEach((line, i) => {
    const hasAmount = lineHasAmount(line);
    const header = isHeader(line, lines[i + 1]);
    if ((header && currentHasAmount) || (hasAmount && currentHasAmount)) {
      blocks.push(current);
      current = [];
      currentHasAmount = false;
    }
    current.push(line);
    if (hasAmount) currentHasAmount = true;
  });
  if (current.length) blocks.push(current);

  return blocks.map((b) => b.join(' ')).filter((b) => findMainAmount(b) !== null);
}

/**
 * Huella de un aviso para evitar duplicados: ignora la hora relativa («hace 5 min») y espacios,
 * de modo que el mismo aviso visto en dos capturas produce la misma huella.
 */
export function notificationFingerprint(text: string): string {
  return fold(text)
    .replace(/\bhace\s+\d+\s*\w+/g, ' ')
    .replace(/\b(ahora|ayer|hoy)\b/g, ' ')
    .replace(/\b\d{1,2}:\d{2}\s*([ap]\.?\s*m\.?)?/g, ' ')
    .replace(/[^a-z0-9$.,]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
