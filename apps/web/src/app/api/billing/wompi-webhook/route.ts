import { NextRequest, NextResponse } from 'next/server';
import {
  broadcastSseEvent,
  readRealtimeStore,
  syncMutationToSupabase,
  writeRealtimeStore,
} from '@/lib/realtime/sse-hub';
import {
  parseWompiReference,
  verifyWompiWebhookSignature,
  type WompiWebhookPayload,
} from '@/lib/billing/wompi';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * Webhook oficial de Wompi para activar el rol `premium` en el servidor
 * únicamente cuando la transacción llega confirmada (`APPROVED`) y firmada.
 */
export async function POST(request: NextRequest) {
  const eventsSecret = process.env.WOMPI_EVENTS_SECRET;
  if (!eventsSecret) {
    return NextResponse.json(
      { ok: false, error: 'Webhook de Wompi no configurado.' },
      { status: 503 },
    );
  }

  const payload = (await request.json().catch(() => null)) as WompiWebhookPayload | null;
  if (!payload || !verifyWompiWebhookSignature(payload, eventsSecret)) {
    return NextResponse.json({ ok: false, error: 'Firma de Wompi inválida.' }, { status: 401 });
  }

  if (payload.event !== 'transaction.updated') {
    return NextResponse.json({ ok: true, ignored: true });
  }

  const txn = payload.data?.transaction;
  if (!txn || txn.status !== 'APPROVED') {
    return NextResponse.json({ ok: true, status: txn?.status ?? 'ignored' });
  }

  const parsedRef = parseWompiReference(txn.reference);
  if (!parsedRef) {
    return NextResponse.json({ ok: true, ignored: 'Referencia no reconocida.' });
  }

  const store = readRealtimeStore();
  const users = Array.isArray(store.users)
    ? (store.users as Array<{ id?: string; email?: string; roles?: string[] }>)
    : [];

  let updatedUser: { id?: string; email?: string; roles?: string[] } | null = null;
  const nextUsers = users.map((u) => {
    const matchById = u?.id === parsedRef.userId;
    const matchByEmail =
      txn.customer_email &&
      typeof u?.email === 'string' &&
      u.email.toLowerCase() === txn.customer_email.toLowerCase();
    if (!matchById && !matchByEmail) return u;
    const roles = Array.from(new Set([...(Array.isArray(u.roles) ? u.roles : ['user']), 'premium']));
    updatedUser = { ...u, roles };
    return updatedUser;
  });

  if (updatedUser) {
    const nextStore = writeRealtimeStore({ users: nextUsers });
    await syncMutationToSupabase('users_updated', { users: nextUsers }, nextStore);
    broadcastSseEvent({
      type: 'users_updated',
      summary: 'Pago aprobado · Plan Pro activado',
      payload: { users: [updatedUser] },
      audience: { userPrefix: parsedRef.userId.slice(0, 8), admins: true },
    });
  }

  return NextResponse.json({
    ok: true,
    activated: Boolean(updatedUser),
    planId: parsedRef.planId,
  });
}
