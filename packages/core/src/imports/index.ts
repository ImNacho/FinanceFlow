/**
 * FinanceFlow V3 — Motor de Importación de Extractos y Exportación CSV (Sección 7, 8 y 11)
 *
 * - Contrato único `StatementAdapter`.
 * - Adaptador genérico CSV con mapeo de columnas.
 * - Deduplicación exacta con `ordinal` (para distinguir dos cafés idénticos el mismo día).
 * - Detección de duplicados contra registros manuales (±2 días).
 * - Detección de transferencias propias (Bre-B / PSE / cuentas propias: signo opuesto, mismo monto, ≤1 día).
 * - Exportación CSV protegida contra inyección de fórmulas (`=`, `+`, `-`, `@`).
 */

import Papa from 'papaparse';
import { assertSafeMinor, parseCOPInput } from '../money';
import { normalizeMerchant } from '../classification';
import { diffCivilDays, parseCivilDate } from '../regions/co/date';

/**
 * Implementación pura de SHA-256 (FIPS 180-4) sin depender de `node:crypto`,
 * para que funcione de forma idéntica en el navegador, en Node.js, en Supabase Edge Functions y en Expo.
 */
const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function rotr(n: number, x: number): number {
  return (x >>> n) | (x << (32 - n));
}

export function sha256Hex(asciiOrUtf8: string): string {
  const bytes = new TextEncoder().encode(asciiOrUtf8);
  const bitLen = bytes.length * 8;
  const totalLen = (((bytes.length + 8) >> 6) + 1) << 6;
  const padded = new Uint8Array(totalLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(totalLen - 4, bitLen >>> 0, false);
  view.setUint32(totalLen - 8, Math.floor(bitLen / 0x100000000), false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);
  for (let offset = 0; offset < totalLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(7, w[i - 15]!) ^ rotr(18, w[i - 15]!) ^ (w[i - 15]! >>> 3);
      const s1 = rotr(17, w[i - 2]!) ^ rotr(19, w[i - 2]!) ^ (w[i - 2]! >>> 10);
      w[i] = (w[i - 16]! + s0 + w[i - 7]! + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i++) {
      const S1 = rotr(6, e) ^ rotr(11, e) ^ rotr(25, e);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i]! + w[i]!) >>> 0;
      const S0 = rotr(2, a) ^ rotr(13, a) ^ rotr(22, a);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((v) => v.toString(16).padStart(8, '0'))
    .join('');
}

export interface FileMeta {
  fileName: string;
  mimeType?: string;
  sizeBytes: number;
}

export type RawRow = Record<string, string>;

export interface ColumnMapping {
  bookedOnColumn: string;
  descriptionColumn: string;
  amountColumn: string;
  referenceColumn?: string;
  balanceAfterColumn?: string;
  dateFormat?: 'YYYY-MM-DD' | 'DD/MM/YYYY' | 'YYYY/MM/DD';
}

export interface NormalizedTxn {
  bookedOn: string; // 'YYYY-MM-DD' en America/Bogota
  amountMinor: number; // con signo, entero seguro (Number.isSafeInteger)
  description: string;
  reference?: string;
  balanceAfterMinor?: number;
}

export interface StatementAdapter {
  id: string;
  detect(meta: FileMeta, sample: string): number;
  parse(input: ArrayBuffer | string, opts?: { password?: string }): Promise<RawRow[]>;
  normalize(rows: RawRow[], mapping?: ColumnMapping): NormalizedTxn[];
}

export const MAX_IMPORT_FILE_BYTES = 10 * 1024 * 1024; // 10 MB (Sección 8)

/**
 * Normaliza distintos formatos de fecha comunes en extractos bancarios colombianos ('DD/MM/YYYY', 'YYYY/MM/DD', 'YYYY-MM-DD')
 * a día civil 'YYYY-MM-DD'.
 */
export function normalizeStatementDate(rawDate: string): string {
  const trimmed = rawDate.trim().slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    parseCivilDate(trimmed);
    return trimmed;
  }
  const slashYMD = /^(\d{4})\/(\d{2})\/(\d{2})$/.exec(trimmed);
  if (slashYMD) {
    const candidate = `${slashYMD[1]}-${slashYMD[2]}-${slashYMD[3]}`;
    parseCivilDate(candidate);
    return candidate;
  }
  const slashDMY = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(rawDate.trim());
  if (slashDMY) {
    const day = String(Number(slashDMY[1])).padStart(2, '0');
    const month = String(Number(slashDMY[2])).padStart(2, '0');
    const year = slashDMY[3]!;
    const candidate = `${year}-${month}-${day}`;
    parseCivilDate(candidate);
    return candidate;
  }
  throw new Error(`Formato de fecha no reconocido en extracto: "${rawDate}"`);
}

const DEFAULT_DATE_HEADERS = ['fecha', 'booked_on', 'date', 'fecha movimiento'];
const DEFAULT_DESC_HEADERS = ['descripcion', 'descripción', 'description', 'concepto', 'detalle'];
const DEFAULT_AMOUNT_HEADERS = ['valor', 'monto', 'amount', 'importe', 'valor movimiento'];
const DEFAULT_BALANCE_HEADERS = ['saldo', 'balance', 'saldo final'];

function findHeader(headers: string[], candidates: string[]): string | undefined {
  for (const h of headers) {
    const clean = h
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
    if (candidates.includes(clean)) {
      return h;
    }
  }
  return undefined;
}

export class GenericCsvAdapter implements StatementAdapter {
  readonly id = 'generic-csv';

  detect(meta: FileMeta, sample: string): number {
    if (meta.sizeBytes > MAX_IMPORT_FILE_BYTES) {
      throw new Error('El archivo supera el tamaño máximo permitido de 10 MB');
    }
    const isCsvName = /\.csv$/i.test(meta.fileName);
    const parsed = Papa.parse<RawRow>(sample, { header: true, preview: 5, skipEmptyLines: true });
    const headers = parsed.meta.fields ?? [];
    const hasDate = Boolean(findHeader(headers, DEFAULT_DATE_HEADERS));
    const hasDesc = Boolean(findHeader(headers, DEFAULT_DESC_HEADERS));
    const hasAmount = Boolean(findHeader(headers, DEFAULT_AMOUNT_HEADERS));

    if (hasDate && hasDesc && hasAmount) {
      return isCsvName ? 0.95 : 0.85;
    }
    return isCsvName ? 0.6 : 0.2;
  }

  async parse(input: ArrayBuffer | string): Promise<RawRow[]> {
    const text =
      typeof input === 'string' ? input : new TextDecoder('utf-8').decode(new Uint8Array(input));
    const result = Papa.parse<RawRow>(text, {
      header: true,
      skipEmptyLines: true,
    });
    return result.data;
  }

  normalize(rows: RawRow[], mapping?: ColumnMapping): NormalizedTxn[] {
    if (rows.length === 0) return [];
    const headers = Object.keys(rows[0] ?? {});

    const dateCol = mapping?.bookedOnColumn ?? findHeader(headers, DEFAULT_DATE_HEADERS);
    const descCol = mapping?.descriptionColumn ?? findHeader(headers, DEFAULT_DESC_HEADERS);
    const amountCol = mapping?.amountColumn ?? findHeader(headers, DEFAULT_AMOUNT_HEADERS);
    const balanceCol = mapping?.balanceAfterColumn ?? findHeader(headers, DEFAULT_BALANCE_HEADERS);
    const refCol = mapping?.referenceColumn;

    if (!dateCol || !descCol || !amountCol) {
      throw new Error(
        'No se pudieron identificar las columnas de Fecha, Descripción y Valor. Configura el mapeo de columnas.',
      );
    }

    const normalized: NormalizedTxn[] = [];
    for (const row of rows) {
      const rawDate = row[dateCol]?.trim();
      const rawDesc = row[descCol]?.trim();
      const rawAmount = row[amountCol]?.trim();

      if (!rawDate || !rawDesc || !rawAmount) continue;

      const bookedOn = normalizeStatementDate(rawDate);
      const amountMinor = parseCOPInput(rawAmount);
      if (amountMinor === 0) continue;

      const item: NormalizedTxn = {
        bookedOn,
        amountMinor,
        description: rawDesc.slice(0, 200),
      };

      if (refCol && row[refCol]?.trim()) {
        item.reference = row[refCol]!.trim();
      }
      if (balanceCol && row[balanceCol]?.trim()) {
        try {
          item.balanceAfterMinor = parseCOPInput(row[balanceCol]!);
        } catch {
          // Si el saldo es vacío o no numérico en esa fila, se ignora
        }
      }

      normalized.push(item);
    }

    return normalized;
  }
}

/**
 * Calcula `dedupe_hash = sha256(account_id | booked_on | amount_minor | descripción normalizada | ordinal)`.
 * El `ordinal` (1, 2, 3...) distingue dos cafés idénticos el mismo día dentro del mismo extracto.
 */
export function computeDedupeHash(params: {
  accountId: string;
  bookedOn: string;
  amountMinor: number;
  description: string;
  ordinal: number;
}): string {
  assertSafeMinor(params.amountMinor);
  const normDesc = normalizeMerchant(params.description);
  const payload = `${params.accountId}|${params.bookedOn}|${params.amountMinor}|${normDesc}|${params.ordinal}`;
  return sha256Hex(payload);
}

/**
 * Asigna hashes de deduplicación con ordinal incremental a todas las filas de un extracto.
 */
export function assignDedupeHashes(
  accountId: string,
  rows: readonly NormalizedTxn[],
): Array<NormalizedTxn & { dedupeHash: string; ordinal: number }> {
  const counters = new Map<string, number>();

  return rows.map((row) => {
    const normDesc = normalizeMerchant(row.description);
    const baseKey = `${accountId}|${row.bookedOn}|${row.amountMinor}|${normDesc}`;
    const nextOrdinal = (counters.get(baseKey) ?? 0) + 1;
    counters.set(baseKey, nextOrdinal);

    const dedupeHash = computeDedupeHash({
      accountId,
      bookedOn: row.bookedOn,
      amountMinor: row.amountMinor,
      description: row.description,
      ordinal: nextOrdinal,
    });

    return {
      ...row,
      ordinal: nextOrdinal,
      dedupeHash,
    };
  });
}

export interface ExistingManualTxn {
  id: string;
  accountId: string;
  bookedOn: string;
  amountMinor: number;
  description: string;
  source: 'manual' | 'import' | 'recurring';
  dedupeHash?: string | null;
}

/**
 * Detecta coincidencias contra registros manuales (Sección 8):
 * Mismo monto, misma cuenta y fecha a ±2 días. Sugiere fusionar en vez de duplicar.
 */
export function findManualMergeCandidate(
  accountId: string,
  candidate: NormalizedTxn,
  existingTransactions: readonly ExistingManualTxn[],
): ExistingManualTxn | null {
  for (const existing of existingTransactions) {
    if (existing.accountId !== accountId) continue;
    if (existing.source !== 'manual') continue;
    if (existing.amountMinor !== candidate.amountMinor) continue;

    const dayDiff = Math.abs(diffCivilDays(candidate.bookedOn, existing.bookedOn));
    if (dayDiff <= 2) {
      return existing;
    }
  }
  return null;
}

export interface OwnTransferMatch {
  outflowAccountId: string;
  inflowAccountId: string;
  amountMinor: number; // positivo
  bookedOn: string;
  outflowIndex: number;
  inflowIndex: number;
}

/**
 * Detecta transferencias entre cuentas propias (Bre-B, PSE, traspasos):
 * Pares con el mismo monto, signo opuesto y máximo 1 día de diferencia entre dos cuentas del usuario (Sección 7).
 */
export function detectOwnTransferPairs(
  items: ReadonlyArray<{ accountId: string; bookedOn: string; amountMinor: number }>,
): OwnTransferMatch[] {
  const matchedIndices = new Set<number>();
  const matches: OwnTransferMatch[] = [];

  for (let i = 0; i < items.length; i++) {
    if (matchedIndices.has(i)) continue;
    const a = items[i]!;

    for (let j = i + 1; j < items.length; j++) {
      if (matchedIndices.has(j)) continue;
      const b = items[j]!;

      if (a.accountId === b.accountId) continue;
      if (a.amountMinor + b.amountMinor !== 0) continue;

      const dayDiff = Math.abs(diffCivilDays(a.bookedOn, b.bookedOn));
      if (dayDiff <= 1) {
        matchedIndices.add(i);
        matchedIndices.add(j);

        const isAOutflow = a.amountMinor < 0;
        matches.push({
          outflowAccountId: isAOutflow ? a.accountId : b.accountId,
          inflowAccountId: isAOutflow ? b.accountId : a.accountId,
          amountMinor: Math.abs(a.amountMinor),
          bookedOn: a.bookedOn < b.bookedOn ? a.bookedOn : b.bookedOn,
          outflowIndex: isAOutflow ? i : j,
          inflowIndex: isAOutflow ? j : i,
        });
        break;
      }
    }
  }

  return matches;
}

/**
 * Escapa celdas de CSV para prevenir inyección de fórmulas en Excel / Google Sheets (Sección 11):
 * Toda celda que empiece por `=`, `+`, `-`, `@`, `\t` o `\r` se prefija con comilla simple `'`.
 */
export function sanitizeCsvCell(value: string): string {
  if (/^[=+\-@\t\r]/.test(value)) {
    return `'${value}`;
  }
  return value;
}

export interface CsvExportRow {
  id: string;
  bookedOn: string;
  kind: string;
  accountName: string;
  categoryName: string;
  description: string;
  amountPesos: number;
}

/**
 * Exporta movimientos a CSV con protección contra inyección de fórmulas.
 */
export function exportTransactionsToCsv(rows: readonly CsvExportRow[]): string {
  const safeRows = rows.map((r) => ({
    ID: sanitizeCsvCell(r.id),
    Fecha: sanitizeCsvCell(r.bookedOn),
    Tipo: sanitizeCsvCell(r.kind),
    Cuenta: sanitizeCsvCell(r.accountName),
    Categoria: sanitizeCsvCell(r.categoryName),
    Descripcion: sanitizeCsvCell(r.description),
    Monto_COP: String(r.amountPesos),
  }));

  return Papa.unparse(safeRows, { quotes: true });
}
