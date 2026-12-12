'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, CheckCircle2, Flame, Moon, Sun } from 'lucide-react';
import { AdminPanelView } from '@/components/admin/admin-panel';
import {
  canAccessAdminPanel,
  normalizeFinanceUser,
  readActiveUserSession,
  saveActiveUserSession,
  type FinanceUser,
} from '@/lib/supabase/client';

const THEME_KEY = 'financeflow_v3_theme';

export default function AdminRoutePage() {
  const router = useRouter();
  const [user, setUser] = useState<FinanceUser | null>(null);
  const [isDark, setIsDark] = useState(true);
  const [banner, setBanner] = useState<string | null>(null);

  useEffect(() => {
    const savedTheme = window.localStorage.getItem(THEME_KEY);
    const prefersDark = savedTheme ? savedTheme === 'dark' : true;
    setIsDark(prefersDark);
    document.documentElement.classList.toggle('dark', prefersDark);

    const activeUser = readActiveUserSession();
    if (!activeUser) {
      router.replace('/login?next=/admin');
      return;
    }

    const normalized = normalizeFinanceUser(activeUser);
    if (!canAccessAdminPanel(normalized)) {
      router.replace('/');
      return;
    }

    setUser(normalized);
  }, [router]);

  const handleToggleTheme = () => {
    const nextDark = !isDark;
    setIsDark(nextDark);
    window.localStorage.setItem(THEME_KEY, nextDark ? 'dark' : 'light');
    document.documentElement.classList.toggle('dark', nextDark);
  };

  if (!user) return null;

  return (
    <div className="min-h-screen text-slate-900 dark:text-white pb-20 transition-colors duration-300">
      <header className="sticky top-0 z-30 bg-rose-card border-b border-rose-subtle">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => router.push('/')}
              className="spring-interactive px-3.5 py-2 rounded-full bg-black/[0.05] dark:bg-white/[0.09] text-xs font-extrabold flex items-center gap-1.5"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Volver a mi Wallet</span>
            </button>

            <div className="hidden sm:flex items-center gap-2">
              <div className="h-8 w-8 rounded-xl bg-brand-red flex items-center justify-center text-white shadow-brand-red">
                <Flame className="h-4 w-4" />
              </div>
              <span className="font-black text-sm tracking-tight">
                Finance<span className="text-brand-red">Flow</span> · Admin RBAC
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleToggleTheme}
            aria-label={isDark ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}
            className="spring-interactive h-11 w-11 rounded-full bg-black/[0.06] dark:bg-white/[0.1] flex items-center justify-center"
          >
            {isDark ? <Sun className="h-4 w-4 text-amber-400" aria-hidden="true" /> : <Moon className="h-4 w-4" aria-hidden="true" />}
          </button>
        </div>
      </header>

      {banner && (
        <div role="status" className="max-w-lg mx-auto px-4 mt-4 animate-dynamic-island">
          <div className="px-4 py-3 rounded-full bg-[#1c1c1e] text-white shadow-2xl border border-red-500/30 flex items-center justify-between gap-3 text-xs sm:text-sm">
            <div className="flex items-center gap-2 font-semibold truncate">
              <CheckCircle2 className="w-4 h-4 text-red-500 shrink-0" />
              <span className="truncate">{banner}</span>
            </div>
            <button
              type="button"
              onClick={() => setBanner(null)}
              className="text-xs text-slate-400 hover:text-white px-2"
            >
              OK
            </button>
          </div>
        </div>
      )}

      <main id="main-content" tabIndex={-1} className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 focus:outline-none">
        <AdminPanelView
          currentUser={user}
          onUpdateCurrentUser={(updated) => {
            setUser(updated);
            saveActiveUserSession(updated);
          }}
          onExitAdminDashboard={() => router.push('/')}
          onNotify={(msg) => setBanner(msg)}
        />
      </main>
    </div>
  );
}
