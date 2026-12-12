'use client';

import React, { useState } from 'react';
import { Check, Copy, ExternalLink, Plus } from 'lucide-react';
import {
  copyText,
  ICLOUD_SHORTCUT_URL,
  SHORTCUTS_CREATE_DEEPLINK,
  SHORTCUTS_OPEN_DEEPLINK,
} from '@/lib/shortcuts';

interface ShortcutSetupGuideProps {
  webhookUrl: string;
  onNotify?: (message: string) => void;
}

/**
 * Pasos para dejar funcionando el atajo en el iPhone. Es una secuencia real, por eso va numerada.
 * Con enlace de iCloud configurado son dos pasos; sin él, se crea a mano con una sola acción.
 */
export function ShortcutSetupGuide({ webhookUrl, onNotify }: ShortcutSetupGuideProps) {
  const [copied, setCopied] = useState(false);

  const copyLink = async () => {
    const ok = await copyText(webhookUrl);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    }
    onNotify?.(ok ? 'Enlace personal copiado.' : 'No se pudo copiar. Mantén presionado el enlace para copiarlo.');
    return ok;
  };

  const installFromICloud = async () => {
    await copyLink();
    window.location.href = ICLOUD_SHORTCUT_URL;
  };

  const linkBox = (
    <div className="flex items-stretch gap-2">
      <output
        className="flex-1 min-w-0 px-3 py-2.5 rounded-xl surface-sunken border border-hairline font-code text-[12px] leading-relaxed text-zinc-700 dark:text-zinc-300 break-all select-all"
        aria-label="Tu enlace personal"
      >
        {webhookUrl}
      </output>
      <button
        type="button"
        onClick={copyLink}
        className="spring-interactive shrink-0 min-h-[44px] min-w-[44px] px-3.5 rounded-xl bg-brand-red text-white text-sm font-semibold flex items-center gap-1.5"
      >
        {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
        <span className="hidden sm:inline">{copied ? 'Copiado' : 'Copiar'}</span>
        <span className="sr-only sm:hidden">{copied ? 'Copiado' : 'Copiar enlace'}</span>
      </button>
    </div>
  );

  const automationStep = (
    <Step n={ICLOUD_SHORTCUT_URL ? 2 : 5} title="Haz que se ejecute solo con cada aviso del banco">
      <ol className="space-y-1.5 text-[13.5px] leading-relaxed text-zinc-600 dark:text-zinc-300 list-[lower-alpha] pl-5">
        <li>
          En Atajos, ve a <b className="font-semibold text-zinc-900 dark:text-zinc-100">Automatización</b> y toca{' '}
          <b className="font-semibold text-zinc-900 dark:text-zinc-100">Nueva automatización</b>.
        </li>
        <li>
          Elige <b className="font-semibold text-zinc-900 dark:text-zinc-100">Mensaje</b>, toca «El mensaje contiene» y
          escribe el nombre de tu banco (por ejemplo, Bancolombia).
        </li>
        <li>
          Marca <b className="font-semibold text-zinc-900 dark:text-zinc-100">Ejecutar inmediatamente</b> y toca Siguiente.
        </li>
        <li>
          Agrega la acción <b className="font-semibold text-zinc-900 dark:text-zinc-100">Ejecutar atajo</b>, elige
          FinanceFlow y en «Entrada» selecciona <b className="font-semibold text-zinc-900 dark:text-zinc-100">Mensaje</b>.
        </li>
      </ol>
      <a
        href={SHORTCUTS_OPEN_DEEPLINK}
        className="mt-3 inline-flex min-h-[44px] items-center gap-1.5 px-3.5 rounded-xl border border-hairline text-sm font-semibold text-zinc-800 dark:text-zinc-100 hover:bg-black/[0.03] dark:hover:bg-white/[0.04]"
      >
        <ExternalLink className="h-4 w-4" />
        Abrir Atajos
      </a>
    </Step>
  );

  if (ICLOUD_SHORTCUT_URL) {
    return (
      <ol className="space-y-6">
        <Step n={1} title="Añade el atajo">
          <p className="text-[13.5px] leading-relaxed text-zinc-600 dark:text-zinc-300">
            Al tocar el botón se copia tu enlace personal y se abre Atajos. Toca{' '}
            <b className="font-semibold text-zinc-900 dark:text-zinc-100">Añadir atajo</b> y, cuando lo pida, pega el
            enlace.
          </p>
          <button
            type="button"
            onClick={installFromICloud}
            className="spring-interactive mt-3 w-full sm:w-auto min-h-[52px] px-6 rounded-2xl bg-brand-red shadow-brand-red text-white text-[15px] font-semibold flex items-center justify-center gap-2"
          >
            <Plus className="h-5 w-5 stroke-[2.2]" />
            Añadir a Atajos
          </button>
          <details className="mt-3 group">
            <summary className="cursor-pointer text-[13px] font-medium text-zinc-500 dark:text-zinc-400 min-h-[44px] flex items-center">
              Ver o copiar el enlace manualmente
            </summary>
            <div className="pt-1">{linkBox}</div>
          </details>
        </Step>
        {automationStep}
      </ol>
    );
  }

  return (
    <ol className="space-y-6">
      <Step n={1} title="Copia tu enlace personal">
        {linkBox}
        <p className="mt-2 text-[12.5px] text-zinc-500 dark:text-zinc-400">
          Es privado: quien lo tenga puede enviar avisos a tu cuenta. Si lo compartes por error, genera otro.
        </p>
      </Step>

      <Step n={2} title="Crea el atajo con una sola acción">
        <ol className="space-y-1.5 text-[13.5px] leading-relaxed text-zinc-600 dark:text-zinc-300 list-[lower-alpha] pl-5">
          <li>Toca «Crear atajo en Atajos». Se abre un atajo en blanco.</li>
          <li>
            Busca y agrega la acción{' '}
            <b className="font-semibold text-zinc-900 dark:text-zinc-100">Obtener contenido de URL</b> y pega el enlace.
          </li>
          <li>
            Toca la flecha de la acción: Método <b className="font-semibold text-zinc-900 dark:text-zinc-100">POST</b>,
            Cuerpo de la solicitud <b className="font-semibold text-zinc-900 dark:text-zinc-100">JSON</b>.
          </li>
          <li>
            Agrega un campo de texto con clave <code className="font-code text-[12.5px] px-1 rounded surface-sunken">text</code>{' '}
            y como valor elige <b className="font-semibold text-zinc-900 dark:text-zinc-100">Entrada del atajo</b>.
          </li>
        </ol>
        <a
          href={SHORTCUTS_CREATE_DEEPLINK}
          className="spring-interactive mt-3 w-full sm:w-auto min-h-[52px] px-6 rounded-2xl bg-brand-red shadow-brand-red text-white text-[15px] font-semibold inline-flex items-center justify-center gap-2"
        >
          <Plus className="h-5 w-5 stroke-[2.2]" />
          Crear atajo en Atajos
        </a>
      </Step>

      <Step n={3} title="Opcional: guarda dónde pagaste">
        <ol className="space-y-1.5 text-[13.5px] leading-relaxed text-zinc-600 dark:text-zinc-300 list-[lower-alpha] pl-5">
          <li>
            Arriba de «Obtener contenido de URL», agrega{' '}
            <b className="font-semibold text-zinc-900 dark:text-zinc-100">Obtener ubicación actual</b>.
          </li>
          <li>
            En el cuerpo JSON agrega dos campos de número:{' '}
            <code className="font-code text-[12.5px] px-1 rounded surface-sunken">lat</code> con{' '}
            <b className="font-semibold text-zinc-900 dark:text-zinc-100">Ubicación actual › Latitud</b> y{' '}
            <code className="font-code text-[12.5px] px-1 rounded surface-sunken">lon</code> con{' '}
            <b className="font-semibold text-zinc-900 dark:text-zinc-100">Ubicación actual › Longitud</b>.
          </li>
          <li>La primera vez, el iPhone pedirá permiso de ubicación: elige «Permitir siempre».</li>
        </ol>
        <p className="mt-2 text-[12.5px] text-zinc-500 dark:text-zinc-400">
          Sin este paso, FinanceFlow usa la ciudad que aparezca en el aviso del banco, si la hay.
        </p>
      </Step>

      <Step n={4} title="Opcional: que Siri te confirme">
        <p className="text-[13.5px] leading-relaxed text-zinc-600 dark:text-zinc-300">
          Agrega <b className="font-semibold text-zinc-900 dark:text-zinc-100">Obtener valor del diccionario</b> con la
          clave <code className="font-code text-[12.5px] px-1 rounded surface-sunken">speech</code> y luego{' '}
          <b className="font-semibold text-zinc-900 dark:text-zinc-100">Leer texto</b>. Nombra el atajo «FinanceFlow».
        </p>
      </Step>

      {automationStep}
    </ol>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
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
        <div className="mt-2">{children}</div>
      </div>
    </li>
  );
}
