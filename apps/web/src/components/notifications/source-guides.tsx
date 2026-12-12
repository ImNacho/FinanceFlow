'use client';

import React, { useEffect, useState } from 'react';
import { BellRing, Camera, CreditCard, ExternalLink, Forward, Mail, MessageSquareText, Plus, Smartphone } from 'lucide-react';
import { ShortcutSetupGuide } from '@/components/notifications/shortcut-setup-guide';
import { CopyBox, Em, Key, Note, Step, SubSteps } from '@/components/notifications/guide-parts';
import {
  buildInboundEmailAddress,
  buildWebhookUrl,
  SHORTCUTS_CREATE_DEEPLINK,
  SHORTCUTS_OPEN_DEEPLINK,
  type SiriVoiceStyle,
} from '@/lib/shortcuts';
import { loadInboundVerificationCode, SHORTCUT_LOG_EVENT } from '@/lib/shortcut-inbox';

export type NotificationSourceId = 'sms' | 'wallet' | 'correo' | 'captura' | 'android' | 'reenvio';

export const NOTIFICATION_SOURCES: Array<{
  id: NotificationSourceId;
  label: string;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
  /** Fuentes que se configuran en el iPhone (para el QR y la página /atajo). */
  ios: boolean;
}> = [
  { id: 'captura', label: 'Notificaciones de apps', hint: 'Nequi, Nu, Daviplata… con un doble toque atrás', icon: BellRing, ios: true },
  { id: 'wallet', label: 'Apple Pay', hint: 'Automático al pagar con Wallet', icon: CreditCard, ios: true },
  { id: 'correo', label: 'Correo del banco', hint: 'Automático con la app Mail', icon: Mail, ios: true },
  { id: 'sms', label: 'SMS', hint: 'Automático si tu banco aún envía SMS', icon: MessageSquareText, ios: true },
  { id: 'android', label: 'Android', hint: 'Lee las notificaciones de cualquier app', icon: Smartphone, ios: false },
  { id: 'reenvio', label: 'Reenvío de correo', hint: 'Gmail u Outlook, sin tocar el teléfono', icon: Forward, ios: false },
];

export function SourcePicker({
  value,
  onChange,
  onlyIos = false,
}: {
  value: NotificationSourceId;
  onChange: (id: NotificationSourceId) => void;
  onlyIos?: boolean;
}) {
  const sources = NOTIFICATION_SOURCES.filter((s) => !onlyIos || s.ios);
  return (
    <div role="radiogroup" aria-label="¿Cómo te avisa tu banco?" className="grid grid-cols-2 sm:grid-cols-3 gap-2">
      {sources.map((s) => {
        const selected = s.id === value;
        return (
          <button
            key={s.id}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(s.id)}
            className={`dock-press text-left rounded-2xl border p-3 min-h-[76px] transition-colors ${
              selected ? 'border-[#c81e43] bg-brand-red-soft' : 'border-hairline hover:bg-black/[0.02] dark:hover:bg-white/[0.03]'
            }`}
          >
            <span className={`flex items-center gap-2 text-[14px] font-semibold ${selected ? 'text-[#c81e43] dark:text-[#ef5470]' : 'text-zinc-950 dark:text-zinc-50'}`}>
              <s.icon className="h-4 w-4 shrink-0" />
              {s.label}
            </span>
            <span className="mt-1 block text-[12px] leading-snug text-zinc-500 dark:text-zinc-400">{s.hint}</span>
          </button>
        );
      })}
    </div>
  );
}

interface GuideProps {
  source: NotificationSourceId;
  origin: string;
  token: string;
  voice: SiriVoiceStyle;
  userId?: string;
  onNotify?: (message: string) => void;
}

/** Guía paso a paso de la fuente elegida. */
export function SourceGuide({ source, origin, token, voice, userId, onNotify }: GuideProps) {
  if (!origin || !token) return null;
  switch (source) {
    case 'sms':
      return <ShortcutSetupGuide webhookUrl={buildWebhookUrl(origin, token, voice)} onNotify={onNotify} />;
    case 'wallet':
      return <WalletGuide url={buildWebhookUrl(origin, token, voice, 'wallet')} onNotify={onNotify} />;
    case 'correo':
      return <EmailAutomationGuide url={buildWebhookUrl(origin, token, voice, 'correo')} onNotify={onNotify} />;
    case 'captura':
      return <CaptureGuide url={buildWebhookUrl(origin, token, voice, 'captura')} onNotify={onNotify} />;
    case 'android':
      return <AndroidGuide url={buildWebhookUrl(origin, token, 'off', 'android')} onNotify={onNotify} />;
    case 'reenvio':
      return <ForwardGuide token={token} userId={userId} onNotify={onNotify} />;
  }
}

function OpenShortcutsButton({ create = false, label }: { create?: boolean; label: string }) {
  return (
    <a
      href={create ? SHORTCUTS_CREATE_DEEPLINK : SHORTCUTS_OPEN_DEEPLINK}
      className="spring-interactive mt-3 w-full sm:w-auto min-h-[48px] px-5 rounded-full bg-brand-red shadow-brand-red text-white text-[14px] font-semibold inline-flex items-center justify-center gap-2"
    >
      {create ? <Plus className="h-5 w-5 stroke-[2.2]" /> : <ExternalLink className="h-4 w-4" />}
      {label}
    </a>
  );
}

function LocationTip() {
  return (
    <Note>
      Para ver en el mapa dónde pagaste, agrega antes <Em>Obtener ubicación actual</Em> y dos campos de número:{' '}
      <Key>lat</Key> (Latitud) y <Key>lon</Key> (Longitud).
    </Note>
  );
}

/* --------------------------------- Captura --------------------------------- */

function CaptureGuide({ url, onNotify }: { url: string; onNotify?: (m: string) => void }) {
  return (
    <div className="space-y-5">
      <p className="text-[14px] leading-relaxed text-zinc-600 dark:text-zinc-300">
        iOS no deja que ninguna app lea las notificaciones de otras apps. Este atajo lo resuelve con un gesto: cuando
        veas el aviso de Nequi, Nu o tu banco, das doble toque en la parte de atrás del iPhone y FinanceFlow lee lo que
        hay en pantalla. Si la captura tiene varios pagos, registra todos; si un aviso ya estaba, no lo repite.
      </p>
      <ol className="space-y-6">
        <Step n={1} title="Copia tu enlace de capturas">
          <CopyBox value={url} label="Enlace de capturas" onNotify={onNotify} />
        </Step>
        <Step n={2} title="Crea el atajo «FinanceFlow captura»">
          <SubSteps>
            <li>
              Agrega <Em>Hacer captura de pantalla</Em>.
            </li>
            <li>
              Agrega <Em>Extraer texto de la imagen</Em> (usa la captura).
            </li>
            <li>
              Agrega <Em>Obtener contenido de URL</Em>, pega el enlace, Método <Em>POST</Em>, Cuerpo <Em>JSON</Em> con el
              campo de texto <Key>text</Key> = <Em>Texto</Em> (el resultado del paso anterior).
            </li>
            <li>
              Opcional: <Em>Obtener valor del diccionario</Em> con la clave <Key>speech</Key> y <Em>Mostrar notificación</Em>{' '}
              para ver qué registró.
            </li>
          </SubSteps>
          <OpenShortcutsButton create label="Crear atajo en Atajos" />
          <LocationTip />
        </Step>
        <Step n={3} title="Asígnalo al doble toque atrás">
          <SubSteps>
            <li>
              Ajustes › <Em>Accesibilidad</Em> › <Em>Tocar</Em> › <Em>Toque atrás</Em>.
            </li>
            <li>
              Elige <Em>Doble toque</Em> y selecciona «FinanceFlow captura».
            </li>
          </SubSteps>
          <Note>
            En iPhone 15 Pro o posteriores también puedes asignarlo al botón de Acción. Si el aviso ya se fue de la
            pantalla, baja el centro de notificaciones y haz el doble toque ahí.
          </Note>
        </Step>
      </ol>
    </div>
  );
}

/* -------------------------------- Apple Pay -------------------------------- */

function WalletGuide({ url, onNotify }: { url: string; onNotify?: (m: string) => void }) {
  return (
    <div className="space-y-5">
      <p className="text-[14px] leading-relaxed text-zinc-600 dark:text-zinc-300">
        Cada vez que pagues acercando el iPhone o el Apple Watch, el iPhone le pasa a FinanceFlow el comercio, el monto y
        la tarjeta. No depende de SMS ni de notificaciones. Requiere iOS 17 o posterior y tu tarjeta en Wallet.
      </p>
      <ol className="space-y-6">
        <Step n={1} title="Copia tu enlace de Apple Pay">
          <CopyBox value={url} label="Enlace de Apple Pay" onNotify={onNotify} />
        </Step>
        <Step n={2} title="Crea la automatización de Wallet">
          <SubSteps>
            <li>
              En Atajos › <Em>Automatización</Em> › <Em>Nueva automatización</Em> › <Em>Wallet</Em>.
            </li>
            <li>Elige tus tarjetas y deja «Cualquier comercio» y «Cualquier categoría».</li>
            <li>
              Marca <Em>Ejecutar inmediatamente</Em> › Siguiente › <Em>Nueva automatización en blanco</Em>.
            </li>
          </SubSteps>
          <OpenShortcutsButton label="Abrir Atajos" />
        </Step>
        <Step n={3} title="Envía la transacción a FinanceFlow">
          <SubSteps>
            <li>
              Agrega <Em>Obtener contenido de URL</Em>, pega el enlace, Método <Em>POST</Em>, Cuerpo <Em>JSON</Em>.
            </li>
            <li>
              Agrega tres campos de texto: <Key>merchant</Key> = Entrada del atajo › <Em>Comercio</Em>, <Key>amount</Key> ={' '}
              <Em>Importe</Em> y <Key>card</Key> = <Em>Tarjeta</Em> (o <Em>Nombre</Em>).
            </li>
          </SubSteps>
          <Note>Los nombres de estas variables pueden variar un poco según tu versión de iOS (Comerciante, Cantidad).</Note>
          <LocationTip />
        </Step>
      </ol>
    </div>
  );
}

/* ---------------------------------- Correo --------------------------------- */

function EmailAutomationGuide({ url, onNotify }: { url: string; onNotify?: (m: string) => void }) {
  return (
    <div className="space-y-5">
      <p className="text-[14px] leading-relaxed text-zinc-600 dark:text-zinc-300">
        La mayoría de bancos envía alertas de compras y transferencias por correo (actívalas en la app del banco, en
        «Alertas y notificaciones»). Con iOS 17 o posterior, Atajos puede reaccionar a esos correos en la app Mail.
      </p>
      <ol className="space-y-6">
        <Step n={1} title="Copia tu enlace de correo">
          <CopyBox value={url} label="Enlace de correo" onNotify={onNotify} />
        </Step>
        <Step n={2} title="Crea la automatización de Correo">
          <SubSteps>
            <li>
              En Atajos › <Em>Automatización</Em> › <Em>Nueva automatización</Em> › <Em>Correo</Em>.
            </li>
            <li>
              En <Em>Remitente</Em> pon la dirección desde la que te llegan las alertas del banco (búscala en un correo de
              alerta que ya tengas).
            </li>
            <li>
              Marca <Em>Ejecutar inmediatamente</Em> › Siguiente › <Em>Nueva automatización en blanco</Em>.
            </li>
          </SubSteps>
          <OpenShortcutsButton label="Abrir Atajos" />
          <Note>La app Mail debe tener configurada la cuenta donde recibes las alertas.</Note>
        </Step>
        <Step n={3} title="Envía el correo a FinanceFlow">
          <SubSteps>
            <li>
              Agrega <Em>Obtener contenido de URL</Em>, pega el enlace, Método <Em>POST</Em>, Cuerpo <Em>JSON</Em>.
            </li>
            <li>
              Campos de texto: <Key>subject</Key> = Entrada del atajo › <Em>Asunto</Em>, <Key>body</Key> ={' '}
              <Em>Contenido</Em> y <Key>from</Key> = <Em>Remitente</Em>.
            </li>
          </SubSteps>
        </Step>
      </ol>
    </div>
  );
}

/* --------------------------------- Android --------------------------------- */

const ANDROID_BODY = '{"app":"[not_app_name]","title":"[not_title]","text":"[notification]"}';

function AndroidGuide({ url, onNotify }: { url: string; onNotify?: (m: string) => void }) {
  return (
    <div className="space-y-5">
      <p className="text-[14px] leading-relaxed text-zinc-600 dark:text-zinc-300">
        Android sí permite leer las notificaciones de otras apps. Con MacroDroid (gratis en Google Play) cada aviso de
        Nequi, Bancolombia, Nu o Daviplata llega a FinanceFlow solo, sin programar nada.
      </p>
      <ol className="space-y-6">
        <Step n={1} title="Copia tu enlace de Android">
          <CopyBox value={url} label="Enlace de Android" onNotify={onNotify} />
        </Step>
        <Step n={2} title="Crea la macro en MacroDroid">
          <SubSteps>
            <li>
              Disparador: <Em>Notificación</Em> › <Em>Notificación recibida</Em> › elige las apps de tus bancos.
            </li>
            <li>
              Acción: <Em>Conectividad</Em> › <Em>Solicitud HTTP</Em>, método <Em>POST</Em>, pega el enlace.
            </li>
            <li>
              En el cuerpo elige tipo <Em>application/json</Em> y pega esta plantilla:
            </li>
          </SubSteps>
          <div className="mt-2">
            <CopyBox value={ANDROID_BODY} label="Plantilla JSON" onNotify={onNotify} multiline />
          </div>
          <Note>
            MacroDroid reemplaza lo que está entre corchetes por el nombre de la app, el título y el texto de la
            notificación. Concédele el acceso a notificaciones cuando lo pida. Con Tasker funciona igual: evento de
            notificación y una acción HTTP Request con el mismo JSON.
          </Note>
        </Step>
        <Step n={3} title="Pruébala">
          Haz un pago pequeño o pídele a alguien que te envíe $1.000 por Nequi. Debe aparecer en FinanceFlow en segundos.
          Los avisos sin monto (promociones, códigos) se ignoran.
        </Step>
      </ol>
    </div>
  );
}

/* ---------------------------- Reenvío de correo ---------------------------- */

function ForwardGuide({ token, userId, onNotify }: { token: string; userId?: string; onNotify?: (m: string) => void }) {
  const address = buildInboundEmailAddress(token);
  const [code, setCode] = useState<{ code: string; at: string } | null>(null);

  useEffect(() => {
    if (!userId) return;
    const load = () => setCode(loadInboundVerificationCode(userId));
    load();
    window.addEventListener(SHORTCUT_LOG_EVENT, load);
    return () => window.removeEventListener(SHORTCUT_LOG_EVENT, load);
  }, [userId]);

  if (!address) {
    return (
      <div className="rounded-2xl border border-hairline p-4 text-[14px] leading-relaxed text-zinc-600 dark:text-zinc-300">
        <p className="font-semibold text-zinc-950 dark:text-zinc-50">El reenvío de correo aún no está activado</p>
        <p className="mt-1">
          Un administrador debe conectar un servicio de correo entrante (Cloudflare Email Routing o Postmark) y definir{' '}
          <Key>NEXT_PUBLIC_INBOUND_EMAIL_DOMAIN</Key> e <Key>INBOUND_EMAIL_SECRET</Key>. Las instrucciones están en{' '}
          <Key>infra/email-worker/README.md</Key>. Mientras tanto, usa la opción «Correo del banco».
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <p className="text-[14px] leading-relaxed text-zinc-600 dark:text-zinc-300">
        Tu correo reenvía las alertas del banco a una dirección personal de FinanceFlow. Funciona aunque el teléfono esté
        apagado. No incluye ubicación.
      </p>
      <ol className="space-y-6">
        <Step n={1} title="Copia tu dirección de reenvío">
          <CopyBox value={address} label="Dirección de reenvío" onNotify={onNotify} />
          <Note>Es privada: quien la tenga puede enviar avisos a tu cuenta. Si generas un enlace nuevo, cambia también esta dirección.</Note>
        </Step>
        <Step n={2} title="Agrégala en Gmail">
          <SubSteps>
            <li>
              Gmail en el computador › <Em>Configuración</Em> › <Em>Ver toda la configuración</Em> ›{' '}
              <Em>Reenvío y correo POP/IMAP</Em> › <Em>Agregar una dirección de reenvío</Em>.
            </li>
            <li>Pega la dirección. Gmail enviará un código de confirmación: aparecerá aquí mismo en unos segundos.</li>
          </SubSteps>
          {code ? (
            <div className="mt-3 rounded-2xl border border-[#c81e43]/30 bg-brand-red-soft p-3">
              <p className="text-[12.5px] text-zinc-600 dark:text-zinc-300">Código de confirmación de Gmail</p>
              <p className="mt-0.5 font-mono text-[22px] font-semibold tracking-[0.08em] text-zinc-950 dark:text-zinc-50">{code.code}</p>
            </div>
          ) : (
            <Note>Esperando el código de Gmail…</Note>
          )}
        </Step>
        <Step n={3} title="Crea un filtro solo para las alertas">
          <SubSteps>
            <li>
              Busca <Key>from:(dirección de alertas de tu banco)</Key>, abre las opciones de búsqueda y toca{' '}
              <Em>Crear filtro</Em>.
            </li>
            <li>
              Marca <Em>Reenviar a</Em> y elige tu dirección de FinanceFlow. Repite con cada banco.
            </li>
          </SubSteps>
          <Note>En Outlook: Configuración › Correo › Reglas › Agregar regla › Reenviar a.</Note>
        </Step>
      </ol>
    </div>
  );
}
