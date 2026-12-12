import { createHash } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { resolveRealtimeSession } from '@/lib/realtime/session';
import { readRealtimeStore, writeRealtimeStore } from '@/lib/realtime/sse-hub';
import { userPrefixFromToken } from '@/lib/notifications/text';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const RegisterTokenSchema = z.object({
  token: z.string().min(12).max(80),
});

function hashIngestToken(token: string): string {
  return createHash('sha256').update(token.trim(), 'utf-8').digest('hex');
}

/**
 * Registra o rota el hash SHA-256 del token personal de avisos del usuario autenticado.
 * Cualquier token anterior queda automáticamente revocado.
 */
export async function POST(request: NextRequest) {
  const store = readRealtimeStore();
  const session = resolveRealtimeSession(request, store);
  if (!session) {
    return NextResponse.json({ ok: false, error: 'Inicia sesión para continuar.' }, { status: 401 });
  }

  const raw = await request.json().catch(() => null);
  const parsed = RegisterTokenSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Formato de token inválido.' }, { status: 400 });
  }

  const prefix = userPrefixFromToken(parsed.data.token);
  if (!prefix || prefix !== session.userPrefix) {
    return NextResponse.json(
      { ok: false, error: 'El token no corresponde a tu cuenta.' },
      { status: 403 },
    );
  }

  const nextHashes = {
    ...(store.ingestTokenHashes ?? {}),
    [session.userPrefix]: hashIngestToken(parsed.data.token),
  };
  writeRealtimeStore({ ingestTokenHashes: nextHashes });

  return NextResponse.json({ ok: true, registered: true });
}

/** Revoca el token personal de avisos del usuario autenticado. */
export async function DELETE(request: NextRequest) {
  const store = readRealtimeStore();
  const session = resolveRealtimeSession(request, store);
  if (!session) {
    return NextResponse.json({ ok: false, error: 'Inicia sesión para continuar.' }, { status: 401 });
  }

  const nextHashes = { ...(store.ingestTokenHashes ?? {}) };
  // Marca explícitamente como revocado para bloquear cualquier token anterior hasta registrar uno nuevo
  nextHashes[session.userPrefix] = 'REVOKED';
  writeRealtimeStore({ ingestTokenHashes: nextHashes });

  return NextResponse.json({ ok: true, revoked: true });
}
