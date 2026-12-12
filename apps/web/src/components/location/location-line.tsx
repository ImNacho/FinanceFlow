'use client';

import React, { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { createPortal } from 'react-dom';
import { ExternalLink, MapPin, X } from 'lucide-react';
import type { TransactionLocation } from '@financeflow/core';
import { StaticMap } from '@/components/location/static-map';

const PaymentMap = dynamic(() => import('@/components/location/payment-map'), {
  ssr: false,
  loading: () => <div className="h-full w-full surface-sunken animate-pulse" aria-label="Cargando mapa" />,
});

function hasCoordinates(location: TransactionLocation): location is TransactionLocation & { lat: number; lon: number } {
  return typeof location.lat === 'number' && typeof location.lon === 'number';
}

/** Enlace a Mapas: en iPhone abre Apple Maps; en otros equipos, su versión web. */
function mapsUrl(location: TransactionLocation): string {
  const url = new URL('https://maps.apple.com/');
  if (hasCoordinates(location)) {
    url.searchParams.set('ll', `${location.lat},${location.lon}`);
    url.searchParams.set('q', location.label);
  } else {
    url.searchParams.set('q', `${location.label}, Colombia`);
  }
  return url.toString();
}

/**
 * Línea «📍 lugar» bajo un movimiento y, con `showMap`, una vista previa del mapa con el punto exacto.
 * Al tocar cualquiera de los dos se abre una hoja con el mapa interactivo y el origen del dato.
 */
export function LocationLine({
  location,
  compact = false,
  showMap = false,
}: {
  location: TransactionLocation;
  compact?: boolean;
  showMap?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const withCoords = hasCoordinates(location);

  return (
    <>
      {showMap && withCoords && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setOpen(true);
          }}
          className="dock-press mt-1.5 block w-full max-w-sm text-left"
          aria-label={`Abrir el mapa: ${location.label}`}
        >
          <StaticMap lat={location.lat} lon={location.lon} approximate={location.source !== 'device'} className="h-28 w-full" />
        </button>
      )}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen(true);
        }}
        className={`group inline-flex max-w-full items-center gap-1 rounded-full text-left text-[#c81e43] dark:text-[#ef5470] hover:underline underline-offset-2 ${
          compact ? 'text-[11px] min-h-[24px]' : 'text-[12px] min-h-[28px]'
        }`}
        aria-label={`Ver en el mapa: ${location.label}`}
      >
        <MapPin className="h-3.5 w-3.5 shrink-0 transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:-translate-y-0.5" />
        <span className="truncate">{location.label}</span>
        {location.source === 'merchant_search' && (
          <span className="shrink-0 text-zinc-500 dark:text-zinc-400 no-underline">(aprox.)</span>
        )}
      </button>
      {/* Portal al body: el contenido de la vista tiene su propio contexto de apilamiento (animación) */}
      {open && createPortal(<LocationSheet location={location} onClose={() => setOpen(false)} />, document.body)}
    </>
  );
}

function LocationSheet({ location, onClose }: { location: TransactionLocation; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const withCoords = hasCoordinates(location);
  const origin =
    location.source === 'device'
      ? withCoords
        ? `Punto exacto donde estaba tu iPhone cuando llegó el aviso${location.accuracyM ? ` (precisión aproximada de ${location.accuracyM} m)` : ''}.`
        : 'Dirección enviada por tu iPhone cuando llegó el aviso.'
      : location.source === 'merchant_search'
        ? 'Estimación: es el lugar más probable de este comercio en la ciudad del aviso, según OpenStreetMap. Si la cadena tiene varias sedes, puede no ser la tuya. Para el punto exacto, agrega la ubicación al atajo.'
        : 'Ciudad mencionada en el aviso del banco. No hay ubicación exacta para este movimiento.';

  return (
    <div className="fixed inset-0 z-[110] flex items-end sm:items-center justify-center" role="dialog" aria-modal="true" aria-label="Lugar del pago">
      <button type="button" aria-label="Cerrar" className="absolute inset-0 bg-black/55 backdrop-blur-[2px] animate-apple-view" onClick={onClose} />
      <div className="dock-panel-in relative w-full sm:max-w-md mx-3 mb-[max(0.75rem,env(safe-area-inset-bottom))] sm:mb-0 rounded-[28px] bg-rose-card border border-rose-subtle overflow-hidden">
        {withCoords && (
          <div className="h-64 sm:h-72 w-full">
            <PaymentMap
              lat={location.lat}
              lon={location.lon}
              accuracyM={location.accuracyM}
              approximate={location.source !== 'device'}
            />
          </div>
        )}
        <div className="p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-[17px] font-semibold tracking-[-0.015em] text-zinc-950 dark:text-zinc-50">
                {location.label}
              </h3>
              {location.city && location.city !== location.label && (
                <p className="mt-0.5 text-[13px] text-zinc-500 dark:text-zinc-400">{location.city}</p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar"
              className="dock-press shrink-0 h-11 w-11 -mr-2 -mt-2 rounded-full flex items-center justify-center text-zinc-500 hover:bg-black/[0.04] dark:hover:bg-white/[0.06]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <p className="mt-3 text-[13px] leading-relaxed text-zinc-500 dark:text-zinc-400">{origin}</p>
          <a
            href={mapsUrl(location)}
            target="_blank"
            rel="noreferrer"
            className="spring-interactive mt-4 w-full min-h-[48px] rounded-full bg-brand-red text-white text-[14px] font-semibold inline-flex items-center justify-center gap-2"
          >
            <ExternalLink className="h-4 w-4" />
            Abrir en Mapas
          </a>
        </div>
      </div>
    </div>
  );
}
