'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  Copy,
  Play,
  RefreshCw,
  Send,
  Smartphone,
} from 'lucide-react';
import { formatCOP, type CoreAccount, type TransactionLocation, type WorkIncomeProfile } from '@financeflow/core';
import {
  NOTIFICATION_SOURCES,
  SourceGuide,
  SourcePicker,
  type NotificationSourceId,
} from '@/components/notifications/source-guides';
import { SetupQr } from '@/components/notifications/setup-qr';
import { LocationLine } from '@/components/location/location-line';
import { LocationTestCard } from '@/components/location/location-test-card';
import {
  buildSetupPageUrl,
  buildWebhookUrl,
  copyText,
  isAppleMobileDevice,
  isLocalOnlyOrigin,
  loadOrCreateShortcutToken,
  rotateShortcutToken,
} from '@/lib/shortcuts';
import {
  appendShortcutLog,
  clearShortcutLogs,
  DEFAULT_NOTIFICATION_SETTINGS,
  formatColombiaTime,
  loadNotificationSettings,
  loadShortcutLogs,
  saveNotificationSettings,
  SHORTCUT_LOG_EVENT,
  type IngestedNotificationRecord,
  type NotificationCustomSettings,
} from '@/lib/shortcut-inbox';

export type { NotificationCustomSettings } from '@/lib/shortcut-inbox';

interface IosShortcutModuleProps {
  userId: string;
  userEmail: string;
  accounts: CoreAccount[];
  workIncomeProfile?: WorkIncomeProfile;
  autoRecordEnabled: boolean;
  onToggleAutoRecord: (next: boolean) => void;
  onNotify?: (message: string) => void;
}

const MIN_AMOUNT_OPTIONS = [
  { value: 0, label: 'Todos los montos' },
  { value: 5000, label: 'Desde $5.000' },
  { value: 20000, label: 'Desde $20.000' },
  { value: 50000, label: 'Desde $50.000' },
];

const VOICE_STYLES: Array<{ id: NotificationCustomSettings['siriVoiceStyle']; label: string; sample: string }> = [
  { id: 'detailed', label: 'Detallada', sample: '«Compra registrada: $85.900 en Crepes & Waffles.»' },
  { id: 'minimal', label: 'Breve', sample: '«$85.900 en Nu.»' },
  { id: 'financial', label: 'Con contexto', sample: '«FinanceFlow: Gasto de $85.900 registrado en Crepes & Waffles vía Nu.»' },
  { id: 'custom', label: 'Personalizada', sample: 'Escribe tu propia frase con {monto}, {banco}, {comercio} y {tipo}.' },
];

const SAMPLE_TEXTS = [
  { label: 'Compra con tarjeta', text: 'Nu: Compra aprobada por $85.900 en CREPES & WAFFLES con tu Moradita.' },
  { label: 'Prima', text: 'Davivienda: Abono por $2.000.000 en su cuenta de ahorros por concepto de Prima de Servicios.' },
];

/** Tono breve de confirmación con Web Audio (sin archivos de sonido). */
function playTone(tone: 'chime' | 'pop') {
  try {
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const gain = ctx.createGain();
    gain.connect(ctx.destination);
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.connect(gain);
    if (tone === 'chime') {
      osc.frequency.setValueAtTime(1046.5, now);
      osc.frequency.setValueAtTime(1318.51, now + 0.08);
      gain.gain.setValueAtTime(0.07, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      osc.start(now);
      osc.stop(now + 0.35);
    } else {
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(120, now + 0.06);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      osc.start(now);
      osc.stop(now + 0.06);
    }
  } catch {
    // Audio no disponible: se ignora sin afectar el flujo
  }
}

export function IosShortcutModule({
  userId,
  accounts,
  workIncomeProfile,
  autoRecordEnabled,
  onToggleAutoRecord,
  onNotify,
}: IosShortcutModuleProps) {
  const [token, setToken] = useState('');
  const [origin, setOrigin] = useState('');
  const [isIphone, setIsIphone] = useState(false);
  const [activeTab, setActiveTab] = useState<'alerts' | 'voice' | 'test' | 'history'>('alerts');
  const [settings, setSettings] = useState<NotificationCustomSettings>(DEFAULT_NOTIFICATION_SETTINGS);
  const [logs, setLogs] = useState<IngestedNotificationRecord[]>([]);
  const [copiedSetupLink, setCopiedSetupLink] = useState(false);
  const [confirmRotate, setConfirmRotate] = useState(false);
  const [pingStatus, setPingStatus] = useState<'checking' | 'online' | 'error'>('checking');

  const [testText, setTestText] = useState(
    `Bancolombia le informa abono por ${
      workIncomeProfile?.biweeklyFirstAmountMinor ? formatCOP(workIncomeProfile.biweeklyFirstAmountMinor) : '$2.400.000'
    } de ${workIncomeProfile?.employerNameOrKeyword || 'EMPRESA NOMINA SAS'}.`,
  );
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<
    | { ok: true; speech: string; merchant: string; amount: string; kind: string; bank: string; location: TransactionLocation | null }
    | { ok: false; error: string }
    | null
  >(null);

  useEffect(() => {
    setOrigin(window.location.origin);
    setIsIphone(isAppleMobileDevice());
    try {
      setToken(loadOrCreateShortcutToken(userId));
    } catch {
      // Almacenamiento local no disponible (modo privado)
    }
    setLogs(loadShortcutLogs(userId));
    setSettings(loadNotificationSettings(userId));

    // El historial se actualiza en vivo cuando llega un aviso real del iPhone
    const onLog = () => setLogs(loadShortcutLogs(userId));
    window.addEventListener(SHORTCUT_LOG_EVENT, onLog);
    return () => window.removeEventListener(SHORTCUT_LOG_EVENT, onLog);
  }, [userId]);

  const checkEndpoint = useCallback(async () => {
    setPingStatus('checking');
    try {
      const res = await fetch('/api/notifications/ingest', { cache: 'no-store' });
      setPingStatus(res.ok ? 'online' : 'error');
    } catch {
      setPingStatus('error');
    }
  }, []);

  useEffect(() => {
    void checkEndpoint();
  }, [checkEndpoint]);

  const voice = settings.enableVoiceSpeech ? settings.siriVoiceStyle : 'off';
  const webhookUrl = useMemo(() => (origin && token ? buildWebhookUrl(origin, token, voice) : ''), [origin, token, voice]);
  const [source, setSource] = useState<NotificationSourceId>('captura');
  const sourceInfo = NOTIFICATION_SOURCES.find((s) => s.id === source)!;
  const setupPageUrl = useMemo(
    () => (origin && token ? `${buildSetupPageUrl(origin, token, voice)}&fuente=${source}` : ''),
    [origin, token, voice, source],
  );
  const localOnly = origin ? isLocalOnlyOrigin(origin) : false;

  const saveSettings = (next: NotificationCustomSettings) => {
    setSettings(next);
    saveNotificationSettings(userId, next);
  };

  const activeAccounts = accounts.filter((a) => !a.deletedAt);

  const handleRotate = () => {
    setToken(rotateShortcutToken(userId));
    setConfirmRotate(false);
    onNotify?.('Enlace nuevo generado. Pégalo otra vez en tu atajo.');
  };

  const copySetupLink = async () => {
    const ok = await copyText(setupPageUrl);
    if (ok) {
      setCopiedSetupLink(true);
      window.setTimeout(() => setCopiedSetupLink(false), 2400);
    }
    onNotify?.(ok ? 'Enlace copiado. Ábrelo en Safari desde tu iPhone.' : 'No se pudo copiar el enlace.');
  };

  const runTest = async () => {
    if (!testText.trim() || !token) return;
    setIsTesting(true);
    setTestResult(null);
    try {
      const res = await fetch('/api/notifications/ingest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-ff-token': token },
        body: JSON.stringify({ text: testText, source: 'ios_simulator_web', settings }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        error?: string;
        speech?: string;
        detected?: {
          id: string;
          rawText: string;
          merchant: string;
          amountFormatted: string;
          kind: 'expense' | 'income' | 'transfer';
          institution: { name: string; shortName: string };
          location?: TransactionLocation | null;
        };
      };

      if (!data.ok || !data.detected) {
        setTestResult({ ok: false, error: data.error || 'No se pudo leer el aviso. Revisa que incluya un monto.' });
        return;
      }

      if (settings.soundEffect !== 'mute') playTone(settings.soundEffect);
      setTestResult({
        ok: true,
        speech: data.speech || '',
        merchant: data.detected.merchant,
        amount: data.detected.amountFormatted,
        kind: data.detected.kind,
        bank: data.detected.institution.name,
        location: data.detected.location ?? null,
      });

      setLogs(
        appendShortcutLog(userId, {
          id: data.detected.id,
          rawText: data.detected.rawText,
          receivedAt: formatColombiaTime(new Date().toISOString()),
          institutionName: data.detected.institution.name,
          kind: data.detected.kind,
          amountFormatted: data.detected.amountFormatted,
          merchant: data.detected.merchant,
          speech: data.speech || '',
          source: 'Prueba',
          outcome: 'received',
          location: data.detected.location ?? null,
        }),
      );
    } catch {
      setTestResult({ ok: false, error: 'Sin conexión con FinanceFlow. Revisa tu internet e inténtalo de nuevo.' });
    } finally {
      setIsTesting(false);
    }
  };

  const tabs: Array<{ id: typeof activeTab; label: string }> = [
    { id: 'alerts', label: 'Ajustes' },
    { id: 'test', label: 'Probar' },
    { id: 'history', label: `Historial${logs.length ? ` (${logs.length})` : ''}` },
  ];

  return (
    <div className="space-y-5 animate-apple-view">
      {/* Encabezado */}
      <header className="flex flex-wrap items-end justify-between gap-3 px-1">
        <div className="max-w-xl">
          <h1 className="text-2xl sm:text-[28px] font-semibold tracking-[-0.025em] text-zinc-950 dark:text-zinc-50">
            Avisos automáticos
          </h1>
          <p className="mt-1 text-[14px] leading-relaxed text-zinc-500 dark:text-zinc-400">
            Tus pagos llegan a FinanceFlow desde SMS, notificaciones de apps, Apple Pay o correo, sin escribir nada.
          </p>
        </div>
      </header>

      {/* Conexión: primero se elige cómo avisa el banco, luego los pasos de esa fuente */}
      <section className="rounded-3xl bg-rose-card border border-rose-subtle p-5 sm:p-7" aria-labelledby="setup-title">
        <h2 id="setup-title" className="text-[17px] font-semibold tracking-[-0.015em] text-zinc-950 dark:text-zinc-50">
          ¿Cómo te avisa tu banco?
        </h2>
        <p className="mt-1 text-[13.5px] text-zinc-500 dark:text-zinc-400">
          Puedes conectar varias: los avisos repetidos no se registran dos veces.
        </p>
        <div className="mt-4">
          <SourcePicker value={source} onChange={setSource} />
        </div>

        <div className="mt-6 border-t border-hairline pt-6">
          {sourceInfo.ios && !isIphone ? (
            <>
              <div className="grid gap-6 md:grid-cols-[1fr_auto] md:items-center">
                <div className="max-w-md">
                  <h3 className="text-[16px] font-semibold tracking-[-0.015em] text-zinc-950 dark:text-zinc-50">
                    Escanea el código con la cámara de tu iPhone
                  </h3>
                  <p className="mt-2 text-[14px] leading-relaxed text-zinc-600 dark:text-zinc-300">
                    Se abre una página con los pasos de «{sourceInfo.label}» y tu enlace personal listo para pegar.
                  </p>
                  {localOnly && (
                    <p className="mt-3 flex gap-2 rounded-xl bg-amber-500/[0.08] border border-amber-500/20 p-3 text-[13px] leading-relaxed text-amber-800 dark:text-amber-200">
                      <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                      Estás usando FinanceFlow en «localhost» y tu iPhone no puede abrirlo. Entra desde la IP de tu red
                      (por ejemplo, http://192.168.1.10:3000) o desde el dominio publicado y vuelve a esta pantalla.
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={copySetupLink}
                    disabled={!setupPageUrl}
                    className="spring-interactive mt-4 min-h-[44px] px-4 rounded-full border border-hairline-strong text-[13.5px] font-semibold text-zinc-800 dark:text-zinc-100 inline-flex items-center gap-2 hover:bg-black/[0.03] dark:hover:bg-white/[0.04]"
                  >
                    {copiedSetupLink ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                    {copiedSetupLink ? 'Enlace copiado' : 'Copiar enlace para el iPhone'}
                  </button>
                </div>
                <div className="justify-self-center md:justify-self-end rounded-2xl border border-hairline p-3 bg-white">
                  {setupPageUrl ? <SetupQr value={setupPageUrl} /> : <div className="h-[184px] w-[184px]" />}
                </div>
              </div>
              <details className="mt-6 border-t border-hairline pt-4">
                <summary className="cursor-pointer min-h-[44px] flex items-center text-[14px] font-medium text-zinc-600 dark:text-zinc-300">
                  Ver los pasos aquí
                </summary>
                <div className="pt-4">
                  <SourceGuide source={source} origin={origin} token={token} voice={voice} userId={userId} onNotify={onNotify} />
                </div>
              </details>
            </>
          ) : (
            <SourceGuide key={source} source={source} origin={origin} token={token} voice={voice} userId={userId} onNotify={onNotify} />
          )}
        </div>
      </section>

      {/* Ajustes de la conexión */}
      <section className="rounded-3xl bg-rose-card border border-rose-subtle divide-y divide-[var(--hairline)]">
        <div className="flex items-center justify-between gap-4 p-5">
          <div className="min-w-0">
            <p id="auto-record-label" className="text-[15px] font-semibold text-zinc-950 dark:text-zinc-50">
              Registrar sin preguntar
            </p>
            <p className="mt-0.5 text-[13px] text-zinc-500 dark:text-zinc-400">
              Cada aviso se guarda como movimiento en la cuenta que elijas en «Registro y avisos». Puedes editarlo después.
            </p>
          </div>
          <Switch checked={autoRecordEnabled} onChange={onToggleAutoRecord} labelledBy="auto-record-label" />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 p-5">
          <div className="min-w-0 max-w-md">
            <p className="text-[15px] font-semibold text-zinc-950 dark:text-zinc-50">Enlace personal</p>
            <p className="mt-0.5 text-[13px] text-zinc-500 dark:text-zinc-400">
              Si crees que alguien más lo tiene, genera uno nuevo y vuelve a pegarlo en el atajo.
            </p>
          </div>
          {confirmRotate ? (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmRotate(false)}
                className="min-h-[44px] px-4 rounded-xl text-[13.5px] font-medium text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.04] dark:hover:bg-white/[0.05]"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleRotate}
                className="spring-interactive min-h-[44px] px-4 rounded-xl bg-brand-red text-white text-[13.5px] font-semibold"
              >
                Generar enlace nuevo
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmRotate(true)}
              className="min-h-[44px] px-4 rounded-xl border border-hairline-strong text-[13.5px] font-semibold text-zinc-800 dark:text-zinc-100 inline-flex items-center gap-2 hover:bg-black/[0.03] dark:hover:bg-white/[0.04]"
            >
              <RefreshCw className="h-4 w-4" />
              Generar otro
            </button>
          )}
        </div>
      </section>

      {/* Pestañas secundarias */}
      <section className="rounded-3xl bg-rose-card border border-rose-subtle">
        <div
          role="tablist"
          aria-label="Opciones del atajo"
          className="flex gap-1 px-3 pt-2 border-b border-hairline overflow-x-auto"
        >
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveTab(tab.id)}
                className={`relative min-h-[48px] px-3 text-[14px] whitespace-nowrap transition-colors ${
                  isActive
                    ? 'font-semibold text-zinc-950 dark:text-white'
                    : 'font-medium text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
              >
                {tab.label}
                {isActive && <span className="lacre-rule absolute inset-x-3 bottom-0" aria-hidden="true" />}
              </button>
            );
          })}
        </div>

        <div className="p-5 sm:p-6" role="tabpanel">
          {activeTab === 'alerts' && (
            <div className="space-y-6">
              <div>
                <label htmlFor="target-account" className="text-[15px] font-semibold text-zinc-950 dark:text-zinc-50">
                  Cuenta donde se registran
                </label>
                <p className="mt-0.5 text-[13px] text-zinc-500 dark:text-zinc-400">
                  Se usa cuando «Registrar sin preguntar» está activo.
                </p>
                {activeAccounts.length === 0 ? (
                  <p className="mt-3 rounded-xl border border-hairline p-3 text-[13.5px] text-zinc-600 dark:text-zinc-300">
                    Aún no tienes cuentas. Crea una en «Cuentas» para registrar los avisos automáticamente.
                  </p>
                ) : (
                  <select
                    id="target-account"
                    value={activeAccounts.some((a) => a.id === settings.targetAccountId) ? settings.targetAccountId : ''}
                    onChange={(e) => saveSettings({ ...settings, targetAccountId: e.target.value })}
                    className="ff-select mt-3 w-full sm:max-w-sm min-h-[44px] px-3.5 text-[14px]"
                  >
                    <option value="">Primera cuenta activa ({activeAccounts[0]?.name})</option>
                    {activeAccounts.map((account) => (
                      <option key={account.id} value={account.id}>
                        {account.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div>
                <h3 className="text-[15px] font-semibold text-zinc-950 dark:text-zinc-50">Monto mínimo</h3>
                <p className="mt-0.5 text-[13px] text-zinc-500 dark:text-zinc-400">
                  Los avisos por debajo quedan en el historial, pero no se registran ni te avisan.
                </p>
                <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Monto mínimo">
                  {MIN_AMOUNT_OPTIONS.map((option) => {
                    const selected = settings.minAmountFilterCOP === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => saveSettings({ ...settings, minAmountFilterCOP: option.value })}
                        className={`min-h-[44px] px-4 rounded-full text-[13.5px] transition-colors ${
                          selected
                            ? 'bg-brand-red text-white font-semibold'
                            : 'border border-hairline text-zinc-700 dark:text-zinc-300 font-medium hover:bg-black/[0.03] dark:hover:bg-white/[0.04]'
                        }`}
                      >
                        {option.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="divide-y divide-[var(--hairline)] border-y border-hairline">
                <div className="flex items-center justify-between gap-4 py-4">
                  <div className="min-w-0">
                    <p id="only-income-label" className="text-[15px] font-semibold text-zinc-950 dark:text-zinc-50">
                      Solo ingresos
                    </p>
                    <p className="mt-0.5 text-[13px] text-zinc-500 dark:text-zinc-400">
                      Registra y avisa únicamente abonos, nómina y transferencias recibidas.
                    </p>
                  </div>
                  <Switch
                    checked={settings.notifyOnlyIncome}
                    onChange={(next) => saveSettings({ ...settings, notifyOnlyIncome: next })}
                    labelledBy="only-income-label"
                  />
                </div>
                <div className="flex items-center justify-between gap-4 py-4">
                  <div className="min-w-0">
                    <p id="unusual-label" className="text-[15px] font-semibold text-zinc-950 dark:text-zinc-50">
                      Resaltar gastos fuera de lo habitual
                    </p>
                    <p className="mt-0.5 text-[13px] text-zinc-500 dark:text-zinc-400">
                      Compara con tus gastos anteriores de la misma categoría (necesita al menos 3).
                    </p>
                  </div>
                  <Switch
                    checked={settings.highlightUnusual}
                    onChange={(next) => saveSettings({ ...settings, highlightUnusual: next })}
                    labelledBy="unusual-label"
                  />
                </div>
              </div>

              <div>
                <h3 className="text-[15px] font-semibold text-zinc-950 dark:text-zinc-50">Tiempo del aviso en pantalla</h3>
                <div className="mt-3 inline-flex rounded-full border border-hairline p-1" role="group" aria-label="Duración del aviso">
                  {[3, 5, 8].map((sec) => {
                    const selected = settings.bannerDurationSeconds === sec;
                    return (
                      <button
                        key={sec}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => saveSettings({ ...settings, bannerDurationSeconds: sec })}
                        className={`min-h-[40px] px-4 rounded-full text-[13.5px] transition-colors ${
                          selected ? 'bg-brand-red text-white font-semibold' : 'text-zinc-600 dark:text-zinc-300 font-medium'
                        }`}
                      >
                        {sec} s
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'alerts' && (
            <div className="space-y-7 mt-8 border-t border-hairline pt-7">
              <div>
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <h3 id="voice-label" className="text-[15px] font-semibold text-zinc-950 dark:text-zinc-50">
                      Confirmación de Siri
                    </h3>
                    <p className="mt-0.5 text-[13px] text-zinc-500 dark:text-zinc-400">
                      Lo que Siri dice cuando el atajo termina. Si cambias el estilo, vuelve a copiar el enlace en tu
                      atajo.
                    </p>
                  </div>
                  <Switch
                    checked={settings.enableVoiceSpeech}
                    onChange={(next) => saveSettings({ ...settings, enableVoiceSpeech: next })}
                    labelledBy="voice-label"
                  />
                </div>

                {settings.enableVoiceSpeech && (
                  <fieldset className="mt-4 grid gap-2 sm:grid-cols-2">
                    <legend className="sr-only">Estilo de voz</legend>
                    {VOICE_STYLES.map((style) => {
                      const selected = settings.siriVoiceStyle === style.id;
                      return (
                        <label
                          key={style.id}
                          className={`cursor-pointer rounded-2xl border p-4 transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-[#c81e43] ${
                            selected
                              ? 'border-[#c81e43] bg-brand-red-soft'
                              : 'border-hairline hover:bg-black/[0.02] dark:hover:bg-white/[0.03]'
                          }`}
                        >
                          <input
                            type="radio"
                            name="voice-style"
                            value={style.id}
                            checked={selected}
                            onChange={() => saveSettings({ ...settings, siriVoiceStyle: style.id })}
                            className="sr-only"
                          />
                          <span className="block text-[14px] font-semibold text-zinc-950 dark:text-zinc-50">
                            {style.label}
                          </span>
                          <span className="mt-1 block text-[13px] leading-relaxed text-zinc-500 dark:text-zinc-400">
                            {style.sample}
                          </span>
                        </label>
                      );
                    })}
                  </fieldset>
                )}

                {settings.enableVoiceSpeech && settings.siriVoiceStyle === 'custom' && (
                  <div className="mt-3">
                    <label htmlFor="custom-template" className="text-[13px] font-medium text-zinc-700 dark:text-zinc-300">
                      Tu frase (se aplica en las pruebas; el atajo usa la detallada)
                    </label>
                    <input
                      id="custom-template"
                      type="text"
                      value={settings.customSpeechTemplate}
                      onChange={(e) => saveSettings({ ...settings, customSpeechTemplate: e.target.value })}
                      className="mt-1.5 w-full min-h-[44px] px-3.5 rounded-xl surface-sunken border border-hairline text-[14px] text-zinc-950 dark:text-zinc-50 focus:outline-none focus:border-[#c81e43]"
                    />
                  </div>
                )}
              </div>

              <div>
                <h3 className="text-[15px] font-semibold text-zinc-950 dark:text-zinc-50">Sonido en esta pantalla</h3>
                <div className="mt-3 inline-flex rounded-full border border-hairline p-1">
                  {(
                    [
                      { id: 'chime', label: 'Campana' },
                      { id: 'pop', label: 'Clic' },
                      { id: 'mute', label: 'Silencio' },
                    ] as const
                  ).map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      aria-pressed={settings.soundEffect === s.id}
                      onClick={() => {
                        if (s.id !== 'mute') playTone(s.id);
                        saveSettings({ ...settings, soundEffect: s.id });
                      }}
                      className={`min-h-[40px] px-4 rounded-full text-[13.5px] transition-colors ${
                        settings.soundEffect === s.id
                          ? 'bg-brand-red text-white font-semibold'
                          : 'text-zinc-600 dark:text-zinc-300 font-medium'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'test' && (
            <div className="space-y-4">
              <LocationTestCard token={token} onNotify={onNotify} />
              <div className="border-t border-hairline pt-5">
                <h3 className="text-[15px] font-semibold text-zinc-950 dark:text-zinc-50">Probar el texto de un aviso</h3>
              </div>
              <p className="text-[14px] leading-relaxed text-zinc-600 dark:text-zinc-300">
                Pega un aviso real de tu banco para ver qué entendería FinanceFlow. La prueba se envía como si viniera de
                tu iPhone.
              </p>
              <div className="flex flex-wrap gap-2">
                {SAMPLE_TEXTS.map((sample) => (
                  <button
                    key={sample.label}
                    type="button"
                    onClick={() => setTestText(sample.text)}
                    className="min-h-[40px] px-3.5 rounded-xl border border-hairline text-[13px] font-medium text-zinc-700 dark:text-zinc-300 hover:bg-black/[0.03] dark:hover:bg-white/[0.04]"
                  >
                    {sample.label}
                  </button>
                ))}
              </div>
              <label htmlFor="test-text" className="sr-only">
                Texto del aviso
              </label>
              <textarea
                id="test-text"
                rows={3}
                value={testText}
                onChange={(e) => setTestText(e.target.value)}
                className="w-full p-3.5 rounded-xl surface-sunken border border-hairline text-[14px] leading-relaxed text-zinc-950 dark:text-zinc-50 focus:outline-none focus:border-[#c81e43]"
              />
              <button
                type="button"
                onClick={runTest}
                disabled={isTesting || !testText.trim()}
                className="spring-interactive min-h-[48px] px-5 rounded-xl bg-brand-red text-white text-[14px] font-semibold inline-flex items-center gap-2 disabled:opacity-60"
              >
                {isTesting ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                {isTesting ? 'Enviando…' : 'Enviar prueba'}
              </button>

              {testResult && (
                <div
                  role="status"
                  className={`rounded-2xl border p-4 animate-apple-view ${
                    testResult.ok ? 'border-hairline surface-sunken' : 'border-[#c81e43]/30 bg-brand-red-soft'
                  }`}
                >
                  {testResult.ok ? (
                    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[13.5px]">
                      <dt className="text-zinc-500 dark:text-zinc-400">Tipo</dt>
                      <dd className="font-medium text-zinc-950 dark:text-zinc-50">
                        {testResult.kind === 'income'
                          ? 'Ingreso'
                          : testResult.kind === 'transfer'
                            ? 'Transferencia'
                            : 'Gasto'}
                      </dd>
                      <dt className="text-zinc-500 dark:text-zinc-400">Monto</dt>
                      <dd className="font-mono font-semibold text-zinc-950 dark:text-zinc-50">{testResult.amount}</dd>
                      <dt className="text-zinc-500 dark:text-zinc-400">Comercio</dt>
                      <dd className="font-medium text-zinc-950 dark:text-zinc-50">{testResult.merchant}</dd>
                      <dt className="text-zinc-500 dark:text-zinc-400">Banco</dt>
                      <dd className="font-medium text-zinc-950 dark:text-zinc-50">{testResult.bank}</dd>
                      <dt className="text-zinc-500 dark:text-zinc-400">Lugar</dt>
                      <dd className="min-w-0">
                        {testResult.location ? (
                          <LocationLine location={testResult.location} />
                        ) : (
                          <span className="text-zinc-500 dark:text-zinc-400">No disponible</span>
                        )}
                      </dd>
                      {testResult.speech && (
                        <>
                          <dt className="text-zinc-500 dark:text-zinc-400">Siri dirá</dt>
                          <dd className="text-zinc-700 dark:text-zinc-200">«{testResult.speech}»</dd>
                        </>
                      )}
                    </dl>
                  ) : (
                    <p className="text-[13.5px] text-zinc-800 dark:text-zinc-100">{testResult.error}</p>
                  )}
                </div>
              )}
            </div>
          )}

          {activeTab === 'history' && (
            <div>
              {logs.length === 0 ? (
                <div className="py-10 text-center">
                  <Smartphone className="h-8 w-8 mx-auto text-zinc-300 dark:text-zinc-600 stroke-[1.5]" />
                  <p className="mt-3 text-[14px] text-zinc-600 dark:text-zinc-300">Todavía no ha llegado ningún aviso.</p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('test')}
                    className="mt-3 min-h-[44px] px-4 rounded-xl border border-hairline-strong text-[13.5px] font-semibold text-zinc-800 dark:text-zinc-100 inline-flex items-center gap-2"
                  >
                    <Play className="h-4 w-4" />
                    Enviar una prueba
                  </button>
                </div>
              ) : (
                <>
                <div className="flex items-center justify-between gap-3 pb-2">
                  <p className="text-[13px] text-zinc-500 dark:text-zinc-400">{logs.length === 1 ? 'Último aviso' : `Últimos ${logs.length} avisos`} en este dispositivo</p>
                  <button
                    type="button"
                    onClick={() => {
                      clearShortcutLogs(userId);
                      setLogs([]);
                      onNotify?.('Historial borrado. Tus movimientos registrados no cambian.');
                    }}
                    className="min-h-[44px] px-3 rounded-full text-[13px] font-medium text-[#c81e43] dark:text-[#ef5470] hover:bg-brand-red-soft"
                  >
                    Borrar historial
                  </button>
                </div>
                <ul className="divide-y divide-[var(--hairline)]">
                  {logs.map((log) => (
                    <li key={log.id} className="flex items-center justify-between gap-3 py-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`h-9 w-9 shrink-0 rounded-full flex items-center justify-center ${
                            log.kind === 'income'
                              ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                              : 'surface-sunken text-zinc-600 dark:text-zinc-300'
                          }`}
                          aria-hidden="true"
                        >
                          {log.kind === 'income' ? (
                            <ArrowDownLeft className="h-4 w-4" />
                          ) : (
                            <ArrowUpRight className="h-4 w-4" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <p className="text-[14px] font-medium text-zinc-950 dark:text-zinc-50 truncate">
                            {log.merchant}
                          </p>
                          <p className="text-[12.5px] text-zinc-500 dark:text-zinc-400 truncate">
                            {log.institutionName}, {log.receivedAt}
                            {log.outcome === 'recorded' && ', registrado'}
                            {log.outcome === 'filtered' && ', filtrado'}
                            {log.source === 'Prueba' && ', prueba'}
                          </p>
                          {log.location && <LocationLine location={log.location} compact showMap />}
                        </div>
                      </div>
                      <span
                        className={`font-mono text-[14px] font-semibold shrink-0 ${
                          log.kind === 'income'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-zinc-950 dark:text-zinc-50'
                        }`}
                      >
                        {log.amountFormatted}
                      </span>
                    </li>
                  ))}
                </ul>
                </>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

function Switch({
  checked,
  onChange,
  labelledBy,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  labelledBy: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-labelledby={labelledBy}
      onClick={() => onChange(!checked)}
      className="shrink-0 min-h-[44px] min-w-[52px] flex items-center justify-center"
    >
      <span
        className={`relative h-[30px] w-[50px] rounded-full transition-colors ${
          checked ? 'bg-brand-red' : 'bg-zinc-300 dark:bg-zinc-700'
        }`}
      >
        <span
          className={`absolute top-[3px] left-[3px] h-6 w-6 rounded-full bg-white shadow transition-transform ${
            checked ? 'translate-x-5' : ''
          }`}
        />
      </span>
    </button>
  );
}
