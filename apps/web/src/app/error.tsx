'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { RefreshCw, Home, ShieldAlert } from 'lucide-react';

interface GlobalErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function GlobalError({ error, reset }: GlobalErrorProps) {
  useEffect(() => {
    // Registro silencioso en consola de desarrollo sin exponer detalles técnicos en pantalla
    if (process.env.NODE_ENV !== 'production') {
      console.error('[FinanceFlow ErrorBoundary]', error);
    }
  }, [error]);

  return (
    <main
      id="main-content"
      className="min-h-screen flex items-center justify-center px-4 py-12"
      role="alert"
      aria-live="assertive"
    >
      <div className="w-full max-w-md bg-rose-card border border-rose-subtle rounded-3xl p-7 sm:p-8 shadow-2xl animate-apple-view text-center space-y-6">
        <div className="mx-auto w-14 h-14 rounded-2xl bg-rose-500/12 border border-rose-500/20 flex items-center justify-center text-rose-600 dark:text-rose-400">
          <ShieldAlert className="w-7 h-7 stroke-[1.8]" aria-hidden="true" />
        </div>

        <div className="space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-rose-600 dark:text-rose-400">
            Tu información sigue a salvo
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
            Algo no salió como esperábamos
          </h1>
          <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
            Ocurrió un inconveniente temporal al cargar esta vista. Tus cuentas, saldos y
            movimientos no se han perdido.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 pt-1">
          <button
            type="button"
            onClick={() => reset()}
            className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-brand-red shadow-brand-red text-white text-sm font-semibold spring-interactive cursor-pointer"
          >
            <RefreshCw className="w-4 h-4 stroke-[2]" aria-hidden="true" />
            Intentar de nuevo
          </button>
          <Link
            href="/"
            className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-zinc-900/5 dark:bg-white/10 hover:bg-zinc-900/10 dark:hover:bg-white/15 text-zinc-900 dark:text-zinc-100 text-sm font-semibold border border-black/[0.07] dark:border-white/[0.1] spring-interactive"
          >
            <Home className="w-4 h-4 stroke-[2]" aria-hidden="true" />
            Volver al inicio
          </Link>
        </div>

        <p className="text-xs text-zinc-500 dark:text-zinc-500">
          Si el problema persiste, recarga la aplicación o revisa tu conexión a internet.
        </p>
      </div>
    </main>
  );
}
