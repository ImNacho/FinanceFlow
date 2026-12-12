'use client';

import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ExternalLink,
  KeyRound,
  Lock,
  Moon,
  Plus,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import {
  getSupabaseBrowserClient,
  isSupabaseConfigured,
  normalizeFinanceUser,
  saveActiveUserSession,
  type FinanceUser,
} from '@/lib/supabase/client';

const ACCOUNTS_DIRECTORY_KEY = 'financeflow_v3_known_accounts';
const GOOGLE_CLIENT_ID_STORAGE_KEY = 'financeflow_v3_google_client_id';
const DEFAULT_GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || '';

declare global {
  interface Window {
    google?: {
      accounts: {
        oauth2: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            callback: (response: { access_token?: string; error?: string }) => void;
          }) => {
            requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
          };
        };
      };
    };
  }
}

export function GoogleLogoSvg({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 10.2v3.9h5.5c-.24 1.26-.96 2.33-2.04 3.05l3.3 2.56c1.92-1.77 3.04-4.38 3.04-7.48 0-.72-.06-1.42-.19-2.09H12z"
      />
      <path
        fill="#34A853"
        d="M12 22c2.75 0 5.06-.91 6.75-2.47l-3.3-2.56c-.91.61-2.08.98-3.45.98-2.65 0-4.9-1.79-5.7-4.2H2.89v2.64C4.57 19.73 8.01 22 12 22z"
      />
      <path
        fill="#4A90E2"
        d="M6.3 13.75A5.98 5.98 0 0 1 5.98 12c0-.61.11-1.2.32-1.75V7.61H2.89A9.98 9.98 0 0 0 2 12c0 1.61.39 3.14 1.09 4.39l3.21-2.64z"
      />
      <path
        fill="#FBBC05"
        d="M12 5.95c1.5 0 2.84.52 3.9 1.53l2.92-2.92C17.05 2.91 14.75 2 12 2 8.01 2 4.57 4.27 2.89 7.61l3.41 2.64c.8-2.41 3.05-4.3 5.7-4.3z"
      />
    </svg>
  );
}

const DEV_KNOWN_ACCOUNTS: FinanceUser[] = [
  normalizeFinanceUser({
    id: 'google-andromixm',
    email: 'andromixm@gmail.com',
    fullName: 'Sebastián (andromixm)',
    provider: 'google',
    isCloudSynced: true,
    roles: ['admin', 'auditor', 'premium', 'user'],
  }),
  normalizeFinanceUser({
    id: 'google-sebasmi085',
    email: 'sebasmi085@gmail.com',
    fullName: 'Sebastián (sebasmi085)',
    provider: 'google',
    isCloudSynced: true,
    roles: ['user'],
  }),
  normalizeFinanceUser({
    id: 'google-nacho-personal',
    email: 'nacho@gmail.com',
    fullName: 'Nacho',
    provider: 'google',
    isCloudSynced: false,
    roles: ['user', 'premium'],
  }),
  normalizeFinanceUser({
    id: 'google-valentina-auditor',
    email: 'valentina.auditoria@gmail.com',
    fullName: 'Valentina Gómez',
    provider: 'google',
    isCloudSynced: true,
    roles: ['auditor', 'support', 'user'],
  }),
];

/** En producción nunca se pre-cargan correos personales en el selector del login. */
const DEFAULT_KNOWN_ACCOUNTS: FinanceUser[] =
  process.env.NODE_ENV === 'development' ? DEV_KNOWN_ACCOUNTS : [];

export function loadKnownAccounts(): FinanceUser[] {
  if (typeof window === 'undefined') return DEFAULT_KNOWN_ACCOUNTS;
  const raw = window.localStorage.getItem(ACCOUNTS_DIRECTORY_KEY);
  if (!raw) return DEFAULT_KNOWN_ACCOUNTS;
  try {
    const parsed = JSON.parse(raw) as FinanceUser[];
    if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_KNOWN_ACCOUNTS;
    const normalizedList = parsed.map((u) => normalizeFinanceUser(u));
    // En desarrollo, asegurar que el administrador inicial exista en el directorio local
    const defaultAdmin = DEFAULT_KNOWN_ACCOUNTS[0];
    if (defaultAdmin) {
      const hasDefaultAdmin = normalizedList.some(
        (u) => u.email.toLowerCase() === defaultAdmin.email.toLowerCase(),
      );
      if (!hasDefaultAdmin) {
        return [defaultAdmin, ...normalizedList];
      }
    }
    return normalizedList;
  } catch {
    return DEFAULT_KNOWN_ACCOUNTS;
  }
}

export function saveAllKnownAccounts(accounts: FinanceUser[]): void {
  if (typeof window === 'undefined') return;
  const normalized = accounts.map((u) => normalizeFinanceUser(u));
  window.localStorage.setItem(ACCOUNTS_DIRECTORY_KEY, JSON.stringify(normalized));
}

export function saveKnownAccount(user: FinanceUser): void {
  if (typeof window === 'undefined') return;
  const existing = loadKnownAccounts();
  const match = existing.find(
    (u) => u.id === user.id || u.email.toLowerCase() === user.email.toLowerCase(),
  );
  const merged = normalizeFinanceUser({
    ...match,
    ...user,
    roles: user.roles && user.roles.length > 0 ? user.roles : match?.roles,
  });
  const filtered = existing.filter(
    (u) => u.id !== user.id && u.email.toLowerCase() !== user.email.toLowerCase(),
  );
  const updated = [merged, ...filtered];
  window.localStorage.setItem(ACCOUNTS_DIRECTORY_KEY, JSON.stringify(updated));
}

export function AuthScreen({
  onAuthenticated,
  isDark,
  onToggleTheme,
}: {
  onAuthenticated: (user: FinanceUser) => void;
  isDark?: boolean;
  onToggleTheme?: () => void;
}) {
  const [knownAccounts, setKnownAccounts] = useState<FinanceUser[]>(() => loadKnownAccounts());
  const [showAccountDrawer, setShowAccountDrawer] = useState(false);
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [showOAuthSetupModal, setShowOAuthSetupModal] = useState(false);
  const [googleClientId, setGoogleClientId] = useState<string>(DEFAULT_GOOGLE_CLIENT_ID);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [acceptedLey1581, setAcceptedLey1581] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isLoadingOAuth, setIsLoadingOAuth] = useState(false);

  // Cargar script oficial de Google Identity Services (`accounts.google.com/gsi/client`)
  useEffect(() => {
    const storedClientId =
      typeof window !== 'undefined'
        ? (window.localStorage.getItem(GOOGLE_CLIENT_ID_STORAGE_KEY) ?? '')
        : '';
    const isValidStored =
      storedClientId.endsWith('.apps.googleusercontent.com') &&
      !storedClientId.startsWith('tu-google-client-id');

    const activeId = isValidStored ? storedClientId : DEFAULT_GOOGLE_CLIENT_ID;
    setGoogleClientId(activeId);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(GOOGLE_CLIENT_ID_STORAGE_KEY, activeId);
    }

    if (typeof window !== 'undefined' && !document.getElementById('google-gsi-script')) {
      const script = document.createElement('script');
      script.id = 'google-gsi-script';
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }
  }, []);

  const launchRealGooglePopup = (clientIdToUse: string) => {
    if (!window.google?.accounts?.oauth2) {
      setErrorMsg(
        'El SDK de Google aún está cargando. Espera un segundo y vuelve a presionar el botón.',
      );
      return;
    }

    setIsLoadingOAuth(true);
    try {
      const tokenClient = window.google.accounts.oauth2.initTokenClient({
        client_id: clientIdToUse.trim(),
        scope: 'openid email profile',
        callback: async (tokenResponse) => {
          if (tokenResponse.error || !tokenResponse.access_token) {
            setIsLoadingOAuth(false);
            setErrorMsg(
              `Google canceló o rechazó el inicio de sesión (${tokenResponse.error ?? 'sin token'}). Verifica que http://localhost:3000 esté en "Orígenes de JavaScript autorizados" en Google Cloud.`,
            );
            return;
          }

          try {
            const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
              headers: { Authorization: `Bearer ${tokenResponse.access_token}` },
            });
            if (!res.ok) {
              throw new Error('No se pudo obtener el perfil de Google.');
            }
            const profile = (await res.json()) as {
              sub: string;
              email: string;
              name?: string;
              picture?: string;
            };

            const existingMatch = loadKnownAccounts().find(
              (u) => u.email.toLowerCase() === profile.email.toLowerCase(),
            );
            const realGoogleUser = normalizeFinanceUser({
              id: `google-${profile.sub}`,
              email: profile.email,
              fullName: profile.name || profile.email.split('@')[0] || 'Usuario Google',
              avatarUrl: profile.picture,
              provider: 'google',
              isCloudSynced: true,
              roles: existingMatch?.roles,
            });

            saveKnownAccount(realGoogleUser);
            saveActiveUserSession(realGoogleUser);
            setIsLoadingOAuth(false);
            onAuthenticated(realGoogleUser);
          } catch (err) {
            setIsLoadingOAuth(false);
            setErrorMsg(
              err instanceof Error ? err.message : 'Error al verificar tu cuenta con Google.',
            );
          }
        },
      });

      tokenClient.requestAccessToken({ prompt: 'select_account' });
    } catch (err) {
      setIsLoadingOAuth(false);
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Client ID de Google inválido. Revisa que termine en .apps.googleusercontent.com',
      );
    }
  };

  const handleGoogleSignInClick = async () => {
    setErrorMsg(null);
    if (!acceptedLey1581) {
      setErrorMsg('Autoriza el tratamiento de datos (Ley 1581) para continuar.');
      return;
    }

    // 1. Si hay un Google Client ID configurado (en .env.local o pegado en el navegador), abre el popup REAL de accounts.google.com
    const cleanClientId = googleClientId.trim();
    if (cleanClientId && cleanClientId.endsWith('.apps.googleusercontent.com')) {
      launchRealGooglePopup(cleanClientId);
      return;
    }

    // 2. Si hay Supabase configurado con Google OAuth activo, redirige a Supabase OAuth
    if (isSupabaseConfigured()) {
      const supabase = getSupabaseBrowserClient();
      if (supabase) {
        setIsLoadingOAuth(true);
        const { error } = await supabase.auth.signInWithOAuth({
          provider: 'google',
          options: {
            redirectTo: `${window.location.origin}/auth/callback`,
            queryParams: {
              access_type: 'offline',
              prompt: 'select_account',
            },
          },
        });
        if (error) {
          setIsLoadingOAuth(false);
          setErrorMsg(`No se pudo conectar con Google: ${error.message}`);
        }
        return;
      }
    }

    // 3. Si aún no ha puesto su Google Client ID, abrir el modal para conectarlo en 1 paso (o usar modo local)
    setShowOAuthSetupModal(true);
  };

  const handleSaveClientIdAndLaunch = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = googleClientId.trim();
    if (!cleaned.endsWith('.apps.googleusercontent.com')) {
      setErrorMsg('El Client ID debe terminar en .apps.googleusercontent.com');
      return;
    }
    window.localStorage.setItem(GOOGLE_CLIENT_ID_STORAGE_KEY, cleaned);
    setShowOAuthSetupModal(false);
    launchRealGooglePopup(cleaned);
  };

  const handleSelectAccount = (account: FinanceUser) => {
    if (!acceptedLey1581) {
      setErrorMsg('Autoriza el tratamiento de datos (Ley 1581) para continuar.');
      return;
    }
    saveKnownAccount(account);
    saveActiveUserSession(account);
    onAuthenticated(account);
  };

  const handleCreateCustomGoogleAccount = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!acceptedLey1581) {
      setErrorMsg('Debes autorizar el tratamiento de datos (Ley 1581).');
      return;
    }

    const cleanName = fullName.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanName || !cleanEmail || !cleanEmail.includes('@')) {
      setErrorMsg('Ingresa tu nombre y correo de Google válido.');
      return;
    }

    const idSlug = cleanEmail.replace(/[^a-z0-9]/g, '-');
    const newUser = normalizeFinanceUser({
      id: `google-${idSlug}`,
      email: cleanEmail,
      fullName: cleanName,
      provider: 'google',
      isCloudSynced: false,
    });

    saveKnownAccount(newUser);
    saveActiveUserSession(newUser);
    setKnownAccounts(loadKnownAccounts());
    onAuthenticated(newUser);
  };

  const isRealOAuthReady =
    Boolean(googleClientId.trim().endsWith('.apps.googleusercontent.com')) ||
    isSupabaseConfigured();

  return (
    <div className="min-h-screen relative overflow-hidden flex flex-col justify-between px-4 py-6 transition-colors duration-500">
      <header className="relative z-10 max-w-5xl w-full mx-auto flex items-center justify-between">
        <span className="text-[15px] font-semibold tracking-[-0.02em] text-zinc-950 dark:text-zinc-100">
          FinanceFlow
        </span>
        {onToggleTheme && (
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
            className="h-11 w-11 rounded-xl border border-rose-subtle flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white transition-colors"
          >
            {isDark ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
          </button>
        )}
      </header>

      <main id="main-content" tabIndex={-1} className="relative z-10 w-full max-w-5xl mx-auto my-auto py-8 animate-apple-view focus:outline-none">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Panel Editorial Izquierdo (Desktop) */}
          <section className="hidden lg:flex lg:col-span-7 ff-hero-prism ff-grid-pattern rounded-[36px] p-9 flex-col justify-between">
            <div className="relative z-10 space-y-6">
              <div className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-white/15 backdrop-blur-md border border-white/25 text-xs font-bold text-white">
                <span className="h-2 w-2 rounded-full bg-emerald-300 animate-pulse" />
                <span>Finanzas personales · Colombia</span>
              </div>
              <div className="space-y-3">
                <h1 className="text-4xl xl:text-[44px] leading-[1.08] font-bold tracking-[-0.03em] text-white">
                  Tu plata, en orden y a la vista.
                </h1>
                <p className="text-base leading-relaxed text-white/85 max-w-md">
                  Controla lo que puedes gastar hoy, tus quincenas, tus bolsillos de ahorro y tus avisos bancarios desde un solo lugar.
                </p>
              </div>
            </div>

            <div className="relative z-10 grid grid-cols-3 gap-3 pt-8">
              <div className="rounded-2xl bg-black/20 backdrop-blur-md border border-white/15 p-4 space-y-1">
                <p className="text-xs font-bold text-amber-200">Quincena</p>
                <p className="text-xs text-white/85 leading-snug">
                  Calendario de pagos, festivos y prima en Colombia.
                </p>
              </div>
              <div className="rounded-2xl bg-black/20 backdrop-blur-md border border-white/15 p-4 space-y-1">
                <p className="text-xs font-bold text-emerald-200">Bolsillos</p>
                <p className="text-xs text-white/85 leading-snug">
                  Separa tus metas sin mezclarlas con tu gasto diario.
                </p>
              </div>
              <div className="rounded-2xl bg-black/20 backdrop-blur-md border border-white/15 p-4 space-y-1">
                <p className="text-xs font-bold text-sky-200">Avisos</p>
                <p className="text-xs text-white/85 leading-snug">
                  Registra tus compras de banco automáticamente.
                </p>
              </div>
            </div>
          </section>

          {/* Columna Derecha: Acceso */}
          <div className="lg:col-span-5 flex flex-col justify-center space-y-6 max-w-[420px] lg:max-w-none w-full mx-auto">
            {/* Marca visible en móvil */}
            <div className="flex flex-col items-center text-center lg:hidden">
              <div className="relative h-20 w-20 rounded-full bg-brand-red shadow-brand-red flex items-center justify-center animate-seal" aria-hidden="true">
                <span className="absolute inset-[7px] rounded-full border border-white/25" />
                <svg viewBox="0 0 20 20" className="h-8 w-8" fill="none">
                  <path d="M7.5 15V5h6M7.5 10h5" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
              <h1 className="mt-5 text-[28px] leading-tight font-bold tracking-[-0.03em] text-zinc-950 dark:text-zinc-50">
                Tu plata, en orden
              </h1>
              <p className="mt-2 max-w-[32ch] text-[14.5px] leading-relaxed text-zinc-600 dark:text-zinc-400">
                Entra con Google para ver tus cuentas, tu quincena y lo que puedes gastar hoy.
              </p>
            </div>

        <div className="rounded-[32px] bg-rose-card border border-rose-subtle p-6 sm:p-7 space-y-5">
          <div className="hidden lg:block space-y-1">
            <h2 className="text-xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
              Inicia sesión
            </h2>
            <p className="text-xs text-zinc-600 dark:text-zinc-400">
              Entra con tu cuenta de Google para abrir tu bóveda personal.
            </p>
          </div>
          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl bg-rose-500/10 border border-rose-500/20 p-2.5 text-xs font-medium text-rose-600 dark:text-rose-400 text-center animate-dynamic-island"
            >
              {errorMsg}
            </div>
          )}

          {/* Acción Principal: Continuar con Google */}
          {!showCustomForm ? (
            <div className="space-y-3">
              <button
                type="button"
                onClick={handleGoogleSignInClick}
                disabled={isLoadingOAuth}
                className="spring-interactive w-full min-h-[52px] px-4 py-2.5 rounded-2xl bg-brand-red text-white font-semibold text-[15px] flex items-center justify-center gap-2.5 shadow-brand-red"
              >
                <div className="h-5 w-5 rounded-full bg-white flex items-center justify-center shrink-0">
                  <GoogleLogoSvg className="h-3.5 w-3.5" />
                </div>
                <span>
                  {isLoadingOAuth ? 'Abriendo Google...' : 'Continuar con Google'}
                </span>
                <ArrowRight className="h-3.5 w-3.5 ml-auto opacity-70" />
              </button>

              {/* Selector desplegable limpio de perfiles locales */}
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setShowAccountDrawer((prev) => !prev)}
                  className="w-full min-h-[44px] py-1.5 px-3 rounded-lg text-[13px] font-medium text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white flex items-center justify-center gap-1.5 transition"
                >
                  <span>
                    {showAccountDrawer
                      ? 'Ocultar cuentas de acceso rápido'
                      : `Acceso rápido (${knownAccounts.length} perfiles)`}
                  </span>
                  <ChevronDown
                    className={`h-3 w-3 transition-transform duration-200 ${
                      showAccountDrawer ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {showAccountDrawer && (
                  <div className="mt-2 space-y-1.5 animate-apple-view">
                    {knownAccounts.map((acc) => (
                      <button
                        key={acc.id}
                        type="button"
                        onClick={() => handleSelectAccount(acc)}
                        className="spring-interactive w-full flex items-center justify-between gap-3 p-2.5 rounded-xl bg-rose-glass hover:bg-rose-50/70 dark:hover:bg-white/[0.08] border border-rose-subtle text-left group"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="h-7 w-7 rounded-lg bg-brand-red text-white font-bold text-[11px] flex items-center justify-center shrink-0">
                            {acc.fullName.charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                              {acc.fullName}
                            </p>
                            <p className="text-[10px] text-zinc-500 dark:text-zinc-400 truncate">
                              {acc.email}
                            </p>
                          </div>
                        </div>
                        <span className="text-xs font-medium text-rose-600 dark:text-rose-400 shrink-0">
                          Entrar
                        </span>
                      </button>
                    ))}

                    <button
                      type="button"
                      onClick={() => setShowCustomForm(true)}
                      className="spring-interactive w-full flex items-center justify-center gap-1.5 p-2 rounded-xl border border-dashed border-black/[0.1] dark:border-white/[0.15] text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white"
                    >
                      <Plus className="h-3 w-3" />
                      <span>Crear perfil local nuevo</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <form onSubmit={handleCreateCustomGoogleAccount} className="space-y-3 animate-apple-view">
              <div>
                <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                  Tu nombre
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ej: Valentina Gómez"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl bg-black/[0.03] dark:bg-white/[0.04] px-3.5 py-2 text-sm font-medium text-zinc-950 dark:text-white border border-black/[0.07] dark:border-white/[0.08] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                  Correo
                </label>
                <input
                  type="email"
                  required
                  placeholder="valentina@gmail.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl bg-black/[0.03] dark:bg-white/[0.04] px-3.5 py-2 text-sm font-medium text-zinc-950 dark:text-white border border-black/[0.07] dark:border-white/[0.08] focus:outline-none"
                />
              </div>
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowCustomForm(false)}
                  className="flex-1 min-h-[44px] py-2 rounded-xl bg-black/[0.04] dark:bg-white/[0.06] text-xs font-medium text-zinc-600 dark:text-zinc-300"
                >
                  Volver
                </button>
                <button
                  type="submit"
                  className="spring-interactive flex-1 min-h-[44px] py-2 rounded-xl bg-brand-red text-white text-xs font-semibold shadow-sm"
                >
                  Crear y Entrar
                </button>
              </div>
            </form>
          )}

          {/* Consentimiento Compacto Ley 1581 */}
          <div className="pt-3 border-t border-black/[0.06] dark:border-white/[0.08] space-y-2.5">
            <label className="flex items-start gap-3 cursor-pointer select-none min-h-[44px]">
              <input
                type="checkbox"
                checked={acceptedLey1581}
                onChange={(e) => setAcceptedLey1581(e.target.checked)}
                className="mt-0.5 h-5 w-5 shrink-0 rounded accent-[#b3163c]"
              />
              <span className="text-[13px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                Acepto el tratamiento privado de mis datos conforme a la{' '}
                <strong className="text-zinc-800 dark:text-zinc-200">Ley 1581 de 2012</strong>.
              </span>
            </label>

            <div className="flex items-center justify-between text-[11px] text-zinc-600 dark:text-zinc-400">
              <span className="inline-flex items-center gap-1 font-medium">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
                Aislamiento por usuario
              </span>
              <span className="inline-flex items-center gap-1">
                <Lock className="h-3.5 w-3.5 text-violet-500" aria-hidden="true" />
                Rutas protegidas
              </span>
            </div>
          </div>
        </div>
          </div>
        </div>
      </main>

      {/* Modal para conectar el Client ID Real de Google OAuth en 1 paso */}
      {showOAuthSetupModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Configurar Google OAuth"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowOAuthSetupModal(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xl px-4 py-6"
        >
          <div className="animate-apple-view w-full max-w-md rounded-[32px] bg-rose-card border border-rose-subtle shadow-2xl p-6 sm:p-7 space-y-4">
            <div className="flex items-center gap-3">
              <div className="h-11 w-11 rounded-2xl bg-brand-red text-white flex items-center justify-center shadow-brand-red shrink-0">
                <GoogleLogoSvg className="h-5 w-5 bg-white rounded-full p-0.5" />
              </div>
              <div>
                <h2 className="text-base font-black text-zinc-900 dark:text-white">
                  Activar ventana oficial de Google
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Google exige un Client ID para abrir el popup oficial de accounts.google.com
                </p>
              </div>
            </div>

            <div className="rounded-2xl bg-zinc-100 dark:bg-zinc-900/90 p-3.5 text-xs text-zinc-600 dark:text-zinc-300 space-y-1.5 border border-black/[0.05] dark:border-white/[0.06]">
              <p className="font-bold text-zinc-900 dark:text-white">¿Cómo obtenerlo en 1 minuto?</p>
              <ol className="list-decimal list-inside space-y-1 text-[11px]">
                <li>
                  Ve a{' '}
                  <a
                    href="https://console.cloud.google.com/apis/credentials"
                    target="_blank"
                    rel="noreferrer"
                    className="text-red-500 font-bold underline inline-flex items-center gap-0.5"
                  >
                    Google Cloud Credentials <ExternalLink className="h-3 w-3" />
                  </a>
                </li>
                <li>
                  Crea un <strong>ID de cliente de OAuth 2.0</strong> (Aplicación web).
                </li>
                <li>
                  En <strong>Orígenes de JavaScript autorizados</strong> agrega{' '}
                  <code className="px-1.5 py-0.5 rounded bg-black/10 dark:bg-white/10 font-mono">
                    http://localhost:3000
                  </code>
                </li>
              </ol>
            </div>

            <form onSubmit={handleSaveClientIdAndLaunch} className="space-y-3">
              <div>
                <label className="block text-[11px] font-bold text-zinc-500 dark:text-zinc-400 mb-1">
                  Pega tu Google Client ID aquí (o en apps/web/.env.local)
                </label>
                <input
                  type="text"
                  required
                  value={googleClientId}
                  onChange={(e) => setGoogleClientId(e.target.value)}
                  placeholder="1234567890-abcde.apps.googleusercontent.com"
                  className="w-full rounded-2xl bg-zinc-100 dark:bg-zinc-900 px-3.5 py-2.5 text-xs font-mono font-semibold text-zinc-900 dark:text-white border border-black/[0.08] dark:border-white/[0.1] focus:outline-none focus:ring-2 focus:ring-red-600"
                />
              </div>

              <div className="flex flex-col gap-2 pt-1">
                <button
                  type="submit"
                  className="spring-interactive w-full min-h-[44px] rounded-2xl bg-brand-red text-white text-xs font-extrabold shadow-brand-red"
                >
                  Guardar y Abrir Google Real
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowOAuthSetupModal(false);
                    setShowAccountDrawer(true);
                  }}
                  className="w-full min-h-[40px] rounded-2xl bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 text-xs font-bold"
                >
                  Usar perfil local mientras tanto
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Pie limpio */}
      <footer className="relative z-10 text-center text-[11px] text-zinc-400 dark:text-zinc-600">
        FinanceFlow V3 · Colombia
      </footer>
    </div>
  );
}

/**
 * Asistente de bienvenida cuando un usuario inicia sesión por primera vez en su cuenta personal.
 */
export function PersonalOnboardingModal({
  user,
  onCompleteOnboarding,
}: {
  user: FinanceUser;
  onCompleteOnboarding: (options: {
    mode: 'blank' | 'demo';
    mainBankName: string;
    mainBankBalanceCOP: number;
    nequiBalanceCOP: number;
    cashBalanceCOP: number;
  }) => void;
}) {
  const [mainBankName, setMainBankName] = useState('Ahorros Bancolombia');
  const [mainBankBalance, setMainBankBalance] = useState('0');
  const [nequiBalance, setNequiBalance] = useState('0');
  const [cashBalance, setCashBalance] = useState('0');

  const parseSafeInteger = (raw: string): number => {
    const digits = raw.replace(/[^0-9]/g, '');
    if (!digits) return 0;
    const parsed = Number.parseInt(digits, 10);
    return Number.isSafeInteger(parsed) ? parsed : 0;
  };

  const handleStartPersonal = (e: React.FormEvent) => {
    e.preventDefault();
    onCompleteOnboarding({
      mode: 'blank',
      mainBankName: mainBankName.trim() || 'Cuenta Principal',
      mainBankBalanceCOP: parseSafeInteger(mainBankBalance),
      nequiBalanceCOP: parseSafeInteger(nequiBalance),
      cashBalanceCOP: parseSafeInteger(cashBalance),
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Configuración inicial de tu cuenta"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 backdrop-blur-xl px-4 py-6 overflow-y-auto"
    >
      <div className="animate-apple-view w-full max-w-md rounded-[32px] bg-rose-card border border-rose-subtle shadow-2xl p-6 sm:p-7 space-y-5">
        <div className="flex items-center gap-3.5">
          <div className="h-11 w-11 rounded-2xl bg-brand-red text-white font-black text-base flex items-center justify-center shadow-brand-red">
            {user.fullName.charAt(0).toUpperCase()}
          </div>
          <div>
            <span className="text-[10px] font-bold text-red-500">
              Bienvenida
            </span>
            <h2 className="text-lg font-black text-zinc-900 dark:text-white tracking-tight">
              ¡Hola, {user.fullName.split(' ')[0]}!
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">{user.email}</p>
          </div>
        </div>

        <form onSubmit={handleStartPersonal} className="space-y-3.5">
          <div>
            <label className="block text-xs font-bold text-zinc-500 dark:text-zinc-400 mb-1">
              Tu banco principal
            </label>
            <input
              type="text"
              value={mainBankName}
              onChange={(e) => setMainBankName(e.target.value)}
              className="w-full rounded-2xl bg-zinc-100 dark:bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-red-600"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-zinc-500 dark:text-zinc-400 mb-1">
                ¿Cuánto tienes ahí?
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={mainBankBalance}
                onChange={(e) => setMainBankBalance(e.target.value)}
                placeholder="0"
                className="w-full rounded-2xl bg-zinc-100 dark:bg-zinc-900 px-4 py-2.5 text-sm font-bold text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-red-600"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-zinc-500 dark:text-zinc-400 mb-1">
                ¿Y en Nequi?
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={nequiBalance}
                onChange={(e) => setNequiBalance(e.target.value)}
                placeholder="0"
                className="w-full rounded-2xl bg-zinc-100 dark:bg-zinc-900 px-4 py-2.5 text-sm font-bold text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-red-600"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-zinc-500 dark:text-zinc-400 mb-1">
              ¿Y en efectivo?
            </label>
            <input
              type="text"
              inputMode="numeric"
              value={cashBalance}
              onChange={(e) => setCashBalance(e.target.value)}
              placeholder="0"
              className="w-full rounded-2xl bg-zinc-100 dark:bg-zinc-900 px-4 py-2.5 text-sm font-bold text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-red-600"
            />
          </div>

          <div className="pt-2 flex flex-col gap-2">
            <button
              type="submit"
              className="spring-interactive w-full min-h-[46px] px-5 py-2.5 rounded-2xl bg-brand-red text-white text-xs sm:text-sm font-extrabold shadow-brand-red"
            >
              Empezar
            </button>
            <button
              type="button"
              onClick={() =>
                onCompleteOnboarding({
                  mode: 'demo',
                  mainBankName: 'Ahorros Bancolombia',
                  mainBankBalanceCOP: 6450000,
                  nequiBalanceCOP: 420000,
                  cashBalanceCOP: 180000,
                })
              }
              className="spring-interactive w-full min-h-[42px] px-4 py-2 rounded-2xl bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 text-xs font-bold"
            >
              Explorar con datos de ejemplo
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
