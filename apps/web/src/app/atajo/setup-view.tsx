'use client';

import React, { useEffect, useState } from 'react';
import { SourceGuide, SourcePicker, type NotificationSourceId } from '@/components/notifications/source-guides';
import { isAppleMobileDevice, type SiriVoiceStyle } from '@/lib/shortcuts';

export function AtajoSetupView({
  token,
  voice,
  initialSource,
}: {
  token: string | null;
  voice: SiriVoiceStyle;
  initialSource: NotificationSourceId;
}) {
  const [origin, setOrigin] = useState('');
  const [source, setSource] = useState<NotificationSourceId>(initialSource);
  const [isIphone, setIsIphone] = useState(true);
  const [toast, setToast] = useState('');

  useEffect(() => {
    setOrigin(window.location.origin);
    setIsIphone(isAppleMobileDevice());
    const dark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    document.documentElement.classList.toggle('dark', dark);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(''), 2600);
    return () => window.clearTimeout(id);
  }, [toast]);

  return (
    <main className="min-h-screen px-5 pt-[max(2rem,env(safe-area-inset-top))] pb-[max(2.5rem,env(safe-area-inset-bottom))]">
      <div className="mx-auto max-w-md">
        <div className="flex items-center gap-2.5">
          <span className="h-9 w-9 rounded-full bg-brand-red flex items-center justify-center animate-seal" aria-hidden="true">
            <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none">
              <path d="M7.5 15V5h6M7.5 10h5" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
          <span className="text-[15px] font-semibold tracking-[-0.02em]">FinanceFlow</span>
        </div>

        <h1 className="mt-8 text-[30px] leading-[1.1] font-semibold tracking-[-0.03em] text-zinc-950 dark:text-zinc-50">
          Conecta tu iPhone
        </h1>
        <p className="mt-3 text-[15px] leading-relaxed text-zinc-600 dark:text-zinc-300">
          Elige cómo te avisa tu banco y sigue los pasos. Tus pagos quedarán registrados solos en FinanceFlow.
        </p>

        {!isIphone && token && (
          <p className="mt-5 rounded-xl border border-hairline p-3.5 text-[13.5px] leading-relaxed text-zinc-600 dark:text-zinc-300">
            Abre esta página en Safari desde tu iPhone: la app Atajos solo existe allí.
          </p>
        )}

        <section className="mt-8 rounded-3xl bg-rose-card border border-rose-subtle p-5">
          {token ? (
            origin ? (
              <div className="space-y-6">
                <SourcePicker value={source} onChange={setSource} onlyIos />
                <div className="border-t border-hairline pt-6">
                  <SourceGuide key={source} source={source} origin={origin} token={token} voice={voice} onNotify={setToast} />
                </div>
              </div>
            ) : (
              <div className="h-40 rounded-2xl surface-sunken animate-pulse" aria-label="Cargando" />
            )
          ) : (
            <div className="py-4">
              <h2 className="text-[17px] font-semibold text-zinc-950 dark:text-zinc-50">Este enlace no es válido</h2>
              <p className="mt-2 text-[14px] leading-relaxed text-zinc-600 dark:text-zinc-300">
                Abre FinanceFlow en tu computador, ve a la sección Avisos y escanea el código otra vez.
              </p>
            </div>
          )}
        </section>
      </div>

      {toast && (
        <div role="status" aria-live="polite" className="fixed inset-x-0 bottom-[max(1.25rem,env(safe-area-inset-bottom))] flex justify-center px-5 pointer-events-none">
          <p className="rounded-2xl bg-zinc-900 text-white dark:bg-white dark:text-zinc-950 px-4 py-3 text-[14px] font-medium animate-dynamic-island">
            {toast}
          </p>
        </div>
      )}
    </main>
  );
}
