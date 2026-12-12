import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { normalizeFinanceUser, SESSION_COOKIE_NAME, type FinanceUser } from '@/lib/supabase/client';
import { SESSION_SIGNATURE_COOKIE_NAME, signSessionIdentity } from '@/lib/auth/session-crypto';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const SessionUserSchema = z.object({
  id: z.string().min(1).max(128),
  email: z.string().email().max(254),
  fullName: z.string().max(120).optional(),
  avatarUrl: z.string().url().max(500).optional().or(z.literal('')),
  provider: z.enum(['google', 'local-personal']).optional(),
  isCloudSynced: z.boolean().optional(),
  roles: z.array(z.string().min(1).max(40)).max(20).optional(),
  status: z.enum(['active', 'suspended']).optional(),
  city: z.string().max(100).optional(),
  hideBalances: z.boolean().optional(),
  notificationsEnabled: z.boolean().optional(),
});

const COOKIE_MAX_AGE = 60 * 60 * 24 * 30;

/**
 * Emite la cookie de sesión firmada con HMAC (`httpOnly`) para que el servidor
 * verifique la identidad del usuario en `/api/realtime/*` y `/admin`.
 */
export async function POST(request: NextRequest) {
  const raw = await request.json().catch(() => null);
  const parsed = SessionUserSchema.safeParse(raw?.user ?? raw);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Datos de sesión inválidos.' }, { status: 400 });
  }

  const normalized = normalizeFinanceUser({
    ...parsed.data,
    avatarUrl: parsed.data.avatarUrl || undefined,
  } as FinanceUser);

  const signature = signSessionIdentity(normalized.id, normalized.email);
  const isProd = process.env.NODE_ENV === 'production';

  const response = NextResponse.json({ ok: true, signed: Boolean(signature) });
  response.cookies.set(SESSION_COOKIE_NAME, JSON.stringify(normalized), {
    path: '/',
    maxAge: COOKIE_MAX_AGE,
    sameSite: 'lax',
    secure: isProd,
  });

  if (signature) {
    response.cookies.set(SESSION_SIGNATURE_COOKIE_NAME, signature, {
      path: '/',
      maxAge: COOKIE_MAX_AGE,
      sameSite: 'lax',
      httpOnly: true,
      secure: isProd,
    });
  }

  return response;
}

/** Cierra la sesión eliminando tanto el perfil como la firma `httpOnly`. */
export async function DELETE() {
  const isProd = process.env.NODE_ENV === 'production';
  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE_NAME, '', {
    path: '/',
    maxAge: 0,
    sameSite: 'lax',
    secure: isProd,
  });
  response.cookies.set(SESSION_SIGNATURE_COOKIE_NAME, '', {
    path: '/',
    maxAge: 0,
    sameSite: 'lax',
    httpOnly: true,
    secure: isProd,
  });
  return response;
}
