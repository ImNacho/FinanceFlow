import { randomBytes } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { resolveRealtimeSession } from '@/lib/realtime/session';
import {
  buildWompiIntegritySignature,
  PRO_PLAN_AMOUNT_IN_CENTS,
  type ProPlanId,
} from '@/lib/billing/wompi';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const CheckoutSchema = z.object({
  planId: z.enum(['monthly', 'annual', 'lifetime']),
  paymentMethod: z.enum(['pse', 'card', 'nequi', 'apple_pay']).optional(),
});

/**
 * Inicia un checkout real de Wompi si existen `WOMPI_PUBLIC_KEY` y `WOMPI_INTEGRITY_SECRET`.
 * Si no están configuradas en el entorno, responde con `mode: 'sandbox'` para pruebas locales.
 */
export async function POST(request: NextRequest) {
  const session = resolveRealtimeSession(request);
  if (!session) {
    return NextResponse.json({ ok: false, error: 'Inicia sesión para continuar.' }, { status: 401 });
  }

  const raw = await request.json().catch(() => null);
  const parsed = CheckoutSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Plan seleccionado no válido.' }, { status: 400 });
  }

  const planId: ProPlanId = parsed.data.planId;
  const amountInCents = PRO_PLAN_AMOUNT_IN_CENTS[planId];
  const nonce = randomBytes(6).toString('hex');
  const reference = `ffpro|${planId}|${session.id}|${nonce}`;

  const publicKey = process.env.WOMPI_PUBLIC_KEY;
  const integritySecret = process.env.WOMPI_INTEGRITY_SECRET;

  if (!publicKey || !integritySecret) {
    return NextResponse.json({
      ok: true,
      mode: 'sandbox',
      reference,
      amountInCents,
      currency: 'COP',
    });
  }

  const signature = buildWompiIntegritySignature({
    reference,
    amountInCents,
    currency: 'COP',
    integritySecret,
  });

  const redirectUrl = `${request.nextUrl.origin}/?pro_checkout=return&ref=${encodeURIComponent(reference)}`;
  const checkoutUrl = new URL('https://checkout.wompi.co/p/');
  checkoutUrl.searchParams.set('public-key', publicKey);
  checkoutUrl.searchParams.set('currency', 'COP');
  checkoutUrl.searchParams.set('amount-in-cents', String(amountInCents));
  checkoutUrl.searchParams.set('reference', reference);
  checkoutUrl.searchParams.set('signature:integrity', signature);
  checkoutUrl.searchParams.set('redirect-url', redirectUrl);
  checkoutUrl.searchParams.set('customer-data:email', session.email);

  return NextResponse.json({
    ok: true,
    mode: 'live',
    checkoutUrl: checkoutUrl.toString(),
    reference,
    amountInCents,
    currency: 'COP',
  });
}
