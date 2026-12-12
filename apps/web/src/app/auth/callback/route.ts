import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { normalizeFinanceUser, SESSION_COOKIE_NAME } from '@/lib/supabase/client';
import {
  sanitizeRedirectPath,
  SESSION_SIGNATURE_COOKIE_NAME,
  signSessionIdentity,
} from '@/lib/auth/session-crypto';

function setSignedSessionCookies(
  response: NextResponse,
  userPayload: ReturnType<typeof normalizeFinanceUser>,
) {
  const isProd = process.env.NODE_ENV === 'production';
  const maxAge = 60 * 60 * 24 * 30;
  response.cookies.set(SESSION_COOKIE_NAME, JSON.stringify(userPayload), {
    path: '/',
    maxAge,
    sameSite: 'lax',
    secure: isProd,
  });
  const sig = signSessionIdentity(userPayload.id, userPayload.email);
  if (sig) {
    response.cookies.set(SESSION_SIGNATURE_COOKIE_NAME, sig, {
      path: '/',
      maxAge,
      sameSite: 'lax',
      httpOnly: true,
      secure: isProd,
    });
  }
}

/**
 * Callback OAuth2 para Google Sign-In (Directo con Google OAuth2 o vía Supabase Auth).
 * Intercambia el `code` de autorización con el Client ID + Client Secret en servidor,
 * obtiene el perfil real del usuario, le asigna sus roles y fija la cookie firmada.
 */
export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get('code');
  const next = sanitizeRedirectPath(requestUrl.searchParams.get('next'), '/');

  const response = NextResponse.redirect(new URL(next, requestUrl.origin));

  if (!code) {
    return response;
  }

  // 1. Intercambio directo con Google OAuth 2.0 si tenemos GOOGLE_CLIENT_SECRET
  const googleClientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
  const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET;

  if (googleClientId && googleClientSecret) {
    try {
      const redirectUri = `${requestUrl.origin}/auth/callback`;
      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code,
          client_id: googleClientId,
          client_secret: googleClientSecret,
          redirect_uri: redirectUri,
          grant_type: 'authorization_code',
        }),
      });

      if (tokenRes.ok) {
        const tokenData = (await tokenRes.json()) as { access_token?: string };
        if (tokenData.access_token) {
          const profileRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
            headers: { Authorization: `Bearer ${tokenData.access_token}` },
          });
          if (profileRes.ok) {
            const profile = (await profileRes.json()) as {
              sub: string;
              email: string;
              name?: string;
              picture?: string;
            };
            const userPayload = normalizeFinanceUser({
              id: `google-${profile.sub}`,
              email: profile.email,
              fullName: profile.name || profile.email.split('@')[0] || 'Usuario Google',
              avatarUrl: profile.picture,
              provider: 'google',
              isCloudSynced: true,
            });
            setSignedSessionCookies(response, userPayload);
            return response;
          }
        }
      }
    } catch {
      // Fallback a Supabase si aplica
    }
  }

  // 2. Fallback: Intercambio vía Supabase Auth si está configurado
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (supabaseUrl && supabaseAnonKey && supabaseAnonKey !== 'your-anon-key-here') {
    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      auth: { persistSession: false },
    });
    const { data } = await supabase.auth.exchangeCodeForSession(code);
    if (data?.user) {
      const userPayload = normalizeFinanceUser({
        id: data.user.id,
        email: data.user.email ?? '',
        fullName:
          data.user.user_metadata?.full_name ||
          data.user.user_metadata?.name ||
          data.user.email?.split('@')[0] ||
          'Usuario',
        avatarUrl: data.user.user_metadata?.avatar_url,
        provider: 'google',
        isCloudSynced: true,
      });
      setSignedSessionCookies(response, userPayload);
    }
  }

  return response;
}
