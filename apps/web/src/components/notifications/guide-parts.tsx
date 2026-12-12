'use client';

import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { copyText } from '@/lib/shortcuts';

/** Paso numerado de una guía (son secuencias reales, por eso llevan número). */
export function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <li className="grid grid-cols-[2rem_1fr] gap-x-3">
      <span
        className="h-8 w-8 rounded-full border border-hairline-strong flex items-center justify-center text-[13px] font-semibold text-zinc-700 dark:text-zinc-200 font-mono"
        aria-hidden="true"
      >
        {n}
      </span>
      <div className="min-w-0 pt-1">
        <h4 className="text-[15px] font-semibold tracking-[-0.01em] text-zinc-950 dark:text-zinc-50">{title}</h4>
        <div className="mt-2 text-[13.5px] leading-relaxed text-zinc-600 dark:text-zinc-300">{children}</div>
      </div>
    </li>
  );
}

/** Lista de sub-pasos (a, b, c…). */
export function SubSteps({ children }: { children: React.ReactNode }) {
  return <ol className="space-y-1.5 list-[lower-alpha] pl-5">{children}</ol>;
}

/** Nombre de botón, acción o menú tal como aparece en la app. */
export function Em({ children }: { children: React.ReactNode }) {
  return <b className="font-semibold text-zinc-900 dark:text-zinc-100">{children}</b>;
}

/** Clave de un campo JSON. */
export function Key({ children }: { children: React.ReactNode }) {
  return <code className="font-code text-[12.5px] px-1 rounded surface-sunken text-zinc-800 dark:text-zinc-200">{children}</code>;
}

/** Caja con un valor para copiar (enlace, dirección de correo o plantilla). */
export function CopyBox({
  value,
  label,
  onNotify,
  multiline = false,
}: {
  value: string;
  label: string;
  onNotify?: (message: string) => void;
  multiline?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    const ok = await copyText(value);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    }
    onNotify?.(ok ? `${label} copiado.` : 'No se pudo copiar. Mantén presionado el texto para copiarlo.');
  };
  return (
    <div className="flex items-stretch gap-2">
      <output
        aria-label={label}
        className={`flex-1 min-w-0 px-3 py-2.5 rounded-xl surface-sunken border border-hairline font-code text-[12px] leading-relaxed text-zinc-700 dark:text-zinc-300 select-all ${
          multiline ? 'whitespace-pre-wrap break-all' : 'break-all'
        }`}
      >
        {value}
      </output>
      <button
        type="button"
        onClick={copy}
        aria-label={`Copiar ${label.toLowerCase()}`}
        className="spring-interactive shrink-0 min-h-[44px] min-w-[44px] px-3.5 rounded-xl bg-brand-red text-white text-sm font-semibold flex items-center gap-1.5"
      >
        {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
        <span className="hidden sm:inline">{copied ? 'Copiado' : 'Copiar'}</span>
      </button>
    </div>
  );
}

/** Nota secundaria bajo un paso. */
export function Note({ children }: { children: React.ReactNode }) {
  return <p className="mt-2 text-[12.5px] leading-relaxed text-zinc-500 dark:text-zinc-400">{children}</p>;
}
