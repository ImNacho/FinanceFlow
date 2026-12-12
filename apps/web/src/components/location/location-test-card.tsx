'use client';

import React, { useState } from 'react';
import dynamic from 'next/dynamic';
import { LocateFixed, MapPinned, RefreshCw, Send } from 'lucide-react';
import { formatCOP, pesosToMinor, type TransactionLocation } from '@financeflow/core';
import { LocationLine } from '@/components/location/location-line';
import type { PickedPoint } from '@/components/location/location-picker-map';
import { GEO_MESSAGES, useGeolocation } from '@/lib/use-geolocation';

const LocationPickerMap = dynamic(() => import('@/components/location/location-picker-map'), {
  ssr: false,
  loading: () => <div className="h-full w-full surface-sunken animate-pulse" aria-label="Cargando mapa" />,
});

const PaymentMap = dynamic(() => import('@/components/location/payment-map'), {
  ssr: false,
  loading: () => <div className="h-full w-full surface-sunken animate-pulse" aria-label="Cargando mapa" />,
});

const PRESETS: Array<{ label: string; point: PickedPoint }> = [
  { label: 'El Poblado, Medellín', point: { lat: 6.20885, lon: -75.5677 } },
  { label: 'Parque 93, Bogotá', point: { lat: 4.67676, lon: -74.04831 } },
  { label: 'Centro histórico, Cartagena', point: { lat: 10.42361, lon: -75.54871 } },
  { label: 'Granada, Cali', point: { lat: 3.45923, lon: -76.53411 } },
];

/**
 * Prueba de la ubicación de pagos: simula un aviso bancario en tu ubicación actual o en un punto
 * elegido en el mapa, con el mismo recorrido que un aviso real del iPhone.
 */
export function LocationTestCard({ token, onNotify }: { token: string; onNotify?: (message: string) => void }) {
  const { permission, locating, locate } = useGeolocation();
  const [mode, setMode] = useState<'device' | 'map'>('map');
  const [point, setPoint] = useState<PickedPoint | null>(PRESETS[0]!.point);
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [geoError, setGeoError] = useState('');
  const [merchant, setMerchant] = useState('Juan Valdez Café');
  const [amountText, setAmountText] = useState('18.500');
  const [record, setRecord] = useState(true);
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<{ location: TransactionLocation | null; amount: string } | { error: string } | null>(null);

  const amountPesos = Number(amountText.replace(/\D/g, ''));
  const amountValid = Number.isSafeInteger(amountPesos) && amountPesos > 0;

  const useMyLocation = async () => {
    setGeoError('');
    const res = await locate();
    if (res.ok) {
      setPoint({ lat: res.reading.lat, lon: res.reading.lon });
      setAccuracy(res.reading.accuracy);
    } else {
      setGeoError(res.message);
    }
  };

  const simulate = async () => {
    if (!point || !amountValid || !merchant.trim()) return;
    setSending(true);
    setResult(null);
    try {
      const res = await fetch('/api/notifications/ingest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-ff-token': token },
        body: JSON.stringify({
          text: `Bancolombia: Compraste ${formatCOP(pesosToMinor(amountPesos))} en ${merchant.trim().toUpperCase()} con tu tarjeta`,
          lat: point.lat,
          lon: point.lon,
          accuracy: mode === 'device' ? accuracy : 5,
          source: record ? 'ios_location_test' : 'ios_simulator_web',
        }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        error?: string;
        detected?: { location?: TransactionLocation | null; amountFormatted: string };
      };
      if (!data.ok || !data.detected) {
        setResult({ error: data.error || 'No se pudo simular la compra.' });
        return;
      }
      setResult({ location: data.detected.location ?? null, amount: data.detected.amountFormatted });
      onNotify?.(record ? 'Compra de prueba registrada. Mírala en Actividad.' : 'Prueba enviada.');
    } catch {
      setResult({ error: 'Sin conexión con FinanceFlow. Inténtalo de nuevo.' });
    } finally {
      setSending(false);
    }
  };

  const permissionHint =
    permission === 'insecure'
      ? GEO_MESSAGES.insecure
      : permission === 'unsupported'
        ? GEO_MESSAGES.unsupported
        : permission === 'denied'
          ? GEO_MESSAGES.denied
          : permission === 'prompt'
            ? GEO_MESSAGES.prompt
            : '';

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-[15px] font-semibold text-zinc-950 dark:text-zinc-50">Probar la ubicación de un pago</h3>
        <p className="mt-0.5 text-[13px] text-zinc-500 dark:text-zinc-400">
          Simula una compra en un punto y mira cómo queda en el mapa, igual que un aviso real del iPhone.
        </p>
      </div>

      <div className="inline-flex rounded-full border border-hairline p-1" role="group" aria-label="Origen de la ubicación">
        {(
          [
            { id: 'map', label: 'Elegir en el mapa', icon: MapPinned },
            { id: 'device', label: 'Mi ubicación', icon: LocateFixed },
          ] as const
        ).map((m) => (
          <button
            key={m.id}
            type="button"
            aria-pressed={mode === m.id}
            onClick={() => {
              setMode(m.id);
              setGeoError('');
            }}
            className={`dock-press min-h-[40px] px-4 rounded-full text-[13.5px] inline-flex items-center gap-1.5 transition-colors ${
              mode === m.id ? 'bg-brand-red text-white font-semibold' : 'text-zinc-600 dark:text-zinc-300 font-medium'
            }`}
          >
            <m.icon className="h-4 w-4" />
            {m.label}
          </button>
        ))}
      </div>

      {mode === 'map' ? (
        <div className="space-y-2">
          <div className="h-64 overflow-hidden rounded-2xl border border-hairline">
            <LocationPickerMap value={point} onChange={setPoint} />
          </div>
          <p className="text-[12.5px] text-zinc-500 dark:text-zinc-400">Toca el mapa donde quieras simular la compra.</p>
          <div className="flex flex-wrap gap-2">
            {PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => setPoint(p.point)}
                className="dock-press min-h-[38px] px-3.5 rounded-full border border-hairline text-[12.5px] font-medium text-zinc-700 dark:text-zinc-300 hover:bg-black/[0.03] dark:hover:bg-white/[0.04]"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {permissionHint && (
            <p
              className={`rounded-xl border p-3 text-[13px] leading-relaxed ${
                permission === 'denied' || permission === 'insecure'
                  ? 'border-amber-500/25 bg-amber-500/[0.08] text-amber-800 dark:text-amber-200'
                  : 'border-hairline text-zinc-600 dark:text-zinc-300'
              }`}
            >
              {permissionHint}
            </p>
          )}
          <button
            type="button"
            onClick={useMyLocation}
            disabled={locating || permission === 'insecure' || permission === 'unsupported'}
            className="dock-press min-h-[44px] px-4 rounded-full border border-hairline-strong text-[13.5px] font-semibold text-zinc-800 dark:text-zinc-100 inline-flex items-center gap-2 disabled:opacity-50"
          >
            {locating ? <RefreshCw className="h-4 w-4 animate-spin" /> : <LocateFixed className="h-4 w-4" />}
            {locating ? 'Buscando tu ubicación…' : permission === 'granted' ? 'Actualizar mi ubicación' : 'Usar mi ubicación'}
          </button>
          {geoError && <p className="text-[13px] text-[#c81e43] dark:text-[#ef5470]">{geoError}</p>}
          {point && accuracy !== null && (
            <p className="text-[12.5px] text-zinc-500 dark:text-zinc-400">
              Ubicación lista ({point.lat.toFixed(5)}, {point.lon.toFixed(5)}), precisión de {accuracy} m.
            </p>
          )}
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-[1fr_160px]">
        <label className="block">
          <span className="text-[13px] font-medium text-zinc-700 dark:text-zinc-300">Comercio</span>
          <input
            type="text"
            value={merchant}
            onChange={(e) => setMerchant(e.target.value)}
            className="mt-1.5 w-full min-h-[44px] px-3.5 rounded-xl surface-sunken border border-hairline text-[14px] text-zinc-950 dark:text-zinc-50 focus:outline-none focus:border-[#c81e43]"
          />
        </label>
        <label className="block">
          <span className="text-[13px] font-medium text-zinc-700 dark:text-zinc-300">Monto (COP)</span>
          <input
            type="text"
            inputMode="numeric"
            value={amountText}
            onChange={(e) => setAmountText(e.target.value)}
            className="mt-1.5 w-full min-h-[44px] px-3.5 rounded-xl surface-sunken border border-hairline text-[14px] font-mono text-zinc-950 dark:text-zinc-50 focus:outline-none focus:border-[#c81e43]"
          />
        </label>
      </div>

      <label className="flex items-center gap-3 min-h-[44px] cursor-pointer select-none">
        <input type="checkbox" checked={record} onChange={(e) => setRecord(e.target.checked)} className="h-5 w-5 rounded accent-[#b3163c]" />
        <span className="text-[13.5px] text-zinc-700 dark:text-zinc-300">
          Registrarla en Actividad como movimiento de prueba (podrás borrarla)
        </span>
      </label>

      <button
        type="button"
        onClick={simulate}
        disabled={sending || !point || !amountValid || !merchant.trim() || !token}
        className="spring-interactive min-h-[48px] px-5 rounded-full bg-brand-red shadow-brand-red text-white text-[14px] font-semibold inline-flex items-center gap-2 disabled:opacity-60"
      >
        {sending ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
        {sending ? 'Simulando…' : 'Simular compra aquí'}
      </button>

      {result && (
        <div className="animate-apple-view rounded-2xl border border-hairline overflow-hidden">
          {'error' in result ? (
            <p className="p-4 text-[13.5px] text-zinc-800 dark:text-zinc-100">{result.error}</p>
          ) : result.location && typeof result.location.lat === 'number' && typeof result.location.lon === 'number' ? (
            <>
              <div className="h-56">
                <PaymentMap
                  key={`${result.location.lat},${result.location.lon}`}
                  lat={result.location.lat}
                  lon={result.location.lon}
                  accuracyM={result.location.accuracyM}
                  approximate={result.location.source !== 'device'}
                />
              </div>
              <div className="p-4">
                <p className="text-[14px] font-semibold text-zinc-950 dark:text-zinc-50">
                  {merchant.trim()} · <span className="font-mono">{result.amount}</span>
                </p>
                <LocationLine location={result.location} />
              </div>
            </>
          ) : (
            <p className="p-4 text-[13.5px] text-zinc-800 dark:text-zinc-100">
              La compra llegó, pero sin ubicación. Revisa que el punto sea válido.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
