import { createHash, timingSafeEqual } from 'node:crypto';

export type ProPlanId = 'monthly' | 'annual' | 'lifetime';

/** Precios oficiales en centavos (enteros seguros, Regla 5 de CLAUDE.md). */
export const PRO_PLAN_AMOUNT_IN_CENTS: Record<ProPlanId, number> = {
  monthly: 19_900 * 100,
  annual: 149_000 * 100,
  lifetime: 299_000 * 100,
};

/**
 * Firma de integridad oficial de Wompi Checkout:
 * SHA-256(`${reference}${amountInCents}${currency}${integritySecret}`)
 */
export function buildWompiIntegritySignature(params: {
  reference: string;
  amountInCents: number;
  currency?: string;
  integritySecret: string;
}): string {
  const currency = params.currency ?? 'COP';
  const raw = `${params.reference}${params.amountInCents}${currency}${params.integritySecret}`;
  return createHash('sha256').update(raw, 'utf-8').digest('hex');
}

export interface WompiWebhookPayload {
  event?: string;
  timestamp?: number;
  signature?: {
    properties?: string[];
    checksum?: string;
  };
  data?: {
    transaction?: {
      id?: string;
      status?: string;
      reference?: string;
      amount_in_cents?: number;
      currency?: string;
      customer_email?: string;
    };
  };
}

function getNestedValue(obj: Record<string, unknown>, path: string): string {
  const parts = path.split('.');
  let current: unknown = obj;
  for (const part of parts) {
    if (current && typeof current === 'object' && part in current) {
      current = (current as Record<string, unknown>)[part];
    } else {
      return '';
    }
  }
  return current === undefined || current === null ? '' : String(current);
}

/**
 * Verifica el checksum oficial de webhooks de Wompi:
 * SHA-256(valores de `signature.properties` en `data` + `timestamp` + `eventsSecret`)
 */
export function verifyWompiWebhookSignature(
  payload: WompiWebhookPayload,
  eventsSecret: string,
): boolean {
  const props = payload.signature?.properties;
  const checksum = payload.signature?.checksum;
  const timestamp = payload.timestamp;
  const data = payload.data;

  if (!Array.isArray(props) || !checksum || typeof timestamp !== 'number' || !data || !eventsSecret) {
    return false;
  }

  const concatenated =
    props.map((p) => getNestedValue(data as unknown as Record<string, unknown>, p)).join('') +
    String(timestamp) +
    eventsSecret;

  const expected = createHash('sha256').update(concatenated, 'utf-8').digest('hex');
  const a = Buffer.from(checksum.toLowerCase(), 'utf-8');
  const b = Buffer.from(expected.toLowerCase(), 'utf-8');
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Extrae el `userId` desde la referencia `ffpro|<planId>|<userId>|<nonce>`. */
export function parseWompiReference(
  reference: string | undefined,
): { planId: ProPlanId; userId: string } | null {
  if (!reference) return null;
  const parts = reference.split('|');
  if (parts.length < 4 || parts[0] !== 'ffpro') return null;
  const planId = parts[1] as ProPlanId;
  if (!(planId in PRO_PLAN_AMOUNT_IN_CENTS)) return null;
  const userId = parts[2];
  if (!userId) return null;
  return { planId, userId };
}
