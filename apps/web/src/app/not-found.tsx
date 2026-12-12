import Link from 'next/link';
import { Compass, Home, LogIn } from 'lucide-react';

export default function NotFound() {
  return (
    <main
      id="main-content"
      className="min-h-screen flex items-center justify-center px-4 py-12"
    >
      <div className="w-full max-w-md bg-rose-card border border-rose-subtle rounded-3xl p-7 sm:p-8 shadow-2xl animate-apple-view text-center space-y-6">
        <div className="mx-auto w-14 h-14 rounded-2xl bg-violet-500/12 border border-violet-500/20 flex items-center justify-center text-violet-600 dark:text-violet-400">
          <Compass className="w-7 h-7 stroke-[1.8]" aria-hidden="true" />
        </div>

        <div className="space-y-2">
          <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-mono font-bold bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/15">
            404
          </span>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
            No encontramos esta página
          </h1>
          <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
            La dirección que abriste no existe o cambió de lugar. Vuelve a tu panel principal para
            seguir viendo tus finanzas.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 pt-1">
          <Link
            href="/"
            className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-brand-red shadow-brand-red text-white text-sm font-semibold spring-interactive"
          >
            <Home className="w-4 h-4 stroke-[2]" aria-hidden="true" />
            Ir al inicio
          </Link>
          <Link
            href="/login"
            className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-zinc-900/5 dark:bg-white/10 hover:bg-zinc-900/10 dark:hover:bg-white/15 text-zinc-900 dark:text-zinc-100 text-sm font-semibold border border-black/[0.07] dark:border-white/[0.1] spring-interactive"
          >
            <LogIn className="w-4 h-4 stroke-[2]" aria-hidden="true" />
            Iniciar sesión
          </Link>
        </div>
      </div>
    </main>
  );
}
