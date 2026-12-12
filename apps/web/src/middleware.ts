import { NextResponse, type NextRequest } from 'next/server';
import {
  canAccessAdminPanel,
  normalizeFinanceUser,
  SESSION_COOKIE_NAME,
  type FinanceUser,
} from '@/lib/supabase/client';

/**
 * Middleware de Protección de Rutas y Control de Acceso Basado en Múltiples Roles (RBAC)
 *
 * - Bloquea el acceso no autenticado a `/` y `/admin`, redirigiendo a `/login`.
 * - `/api/realtime` exige sesión (expone el estado sincronizado); la ingesta del atajo y `/atajo` son públicas.
 * - En `/admin`, verifica que el usuario autenticado posea alguno de los roles administrativos
 *   (`admin`, `auditor` o `support`). Si no lo tiene, lo redirige a `/`.
 */
export function middleware(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;

  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/auth/callback') ||
    pathname.startsWith('/api/auth/session') ||
    pathname.startsWith('/api/public') ||
    pathname.startsWith('/api/notifications') ||
    pathname.startsWith('/api/shortcuts') ||
    pathname.startsWith('/api/billing/wompi-webhook') ||
    pathname === '/api/health' ||
    pathname === '/atajo' ||
    pathname === '/icon.svg' ||
    pathname === '/icon-192.png' ||
    pathname === '/icon-512.png' ||
    pathname === '/apple-touch-icon.png' ||
    pathname === '/sw.js' ||
    pathname === '/manifest.webmanifest' ||
    pathname === '/favicon.ico'
  ) {
    return NextResponse.next();
  }

  const sessionCookie = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const hasSupabaseCookie = request.cookies
    .getAll()
    .some((cookie) => cookie.name.startsWith('sb-') && cookie.name.endsWith('-auth-token'));

  const isAuthenticated = Boolean(sessionCookie || hasSupabaseCookie);
  const isLoginRoute = pathname === '/login';
  const isAdminRoute = pathname.startsWith('/admin');
  const isSwitchingAccount = searchParams.get('switch') === '1';

  // Las API protegidas responden 401 en JSON en lugar de redirigir a una página HTML.
  if (!isAuthenticated && pathname.startsWith('/api/')) {
    return NextResponse.json({ ok: false, error: 'Inicia sesión para continuar.' }, { status: 401 });
  }

  if (!isAuthenticated && !isLoginRoute) {
    const loginUrl = new URL('/login', request.url);
    if (pathname !== '/') {
      loginUrl.searchParams.set('next', pathname);
    }
    return NextResponse.redirect(loginUrl);
  }

  if (isAuthenticated && isLoginRoute && !isSwitchingAccount) {
    return NextResponse.redirect(new URL('/', request.url));
  }

  // Protección RBAC para `/admin`
  if (isAuthenticated && isAdminRoute && sessionCookie) {
    try {
      const decoded = decodeURIComponent(sessionCookie);
      const parsed = JSON.parse(decoded) as Partial<FinanceUser>;
      if (parsed && parsed.id && parsed.email) {
        const user = normalizeFinanceUser(parsed as FinanceUser);
        if (!canAccessAdminPanel(user)) {
          return NextResponse.redirect(new URL('/', request.url));
        }
      }
    } catch {
      // permitir que el cliente valide
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|sw.js|icon.svg|icon-192.png|icon-512.png|apple-touch-icon.png).*)',
  ],
};
