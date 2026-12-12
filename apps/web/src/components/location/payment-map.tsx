'use client';

import 'leaflet/dist/leaflet.css';
import React, { useEffect, useMemo, useState } from 'react';
import L from 'leaflet';
import { AttributionControl, Circle, MapContainer, Marker, TileLayer, useMap } from 'react-leaflet';
import { LocateFixed, Minus, Plus } from 'lucide-react';

/** SVG del pin (misma gota de lacre que la vista previa); la punta es el ancla exacta del punto. */
const PIN_SVG = `
<svg viewBox="0 0 28 38" width="28" height="38" class="ff-pin-drop-y" style="filter:drop-shadow(0 3px 4px rgba(0,0,0,.35))">
  <defs><linearGradient id="ffpl" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#e0314f"/><stop offset=".55" stop-color="#b3163c"/><stop offset="1" stop-color="#7f1230"/>
  </linearGradient></defs>
  <path d="M14 37c-1-3.6-3.4-7-6.4-10.4C4.3 22.9 1 19.3 1 14 1 6.8 6.8 1 14 1s13 5.8 13 13c0 5.3-3.3 8.9-6.6 12.6C17.4 30 15 33.4 14 37z" fill="url(#ffpl)" stroke="#fff" stroke-width="2"/>
  <circle cx="14" cy="14" r="4.6" fill="#fff"/>
</svg>`;

function MapControls({ lat, lon, zoom }: { lat: number; lon: number; zoom: number }) {
  const map = useMap();
  const button =
    'dock-press h-10 w-10 rounded-full bg-rose-glass border border-rose-subtle text-zinc-800 dark:text-zinc-100 flex items-center justify-center shadow-[0_6px_16px_-8px_rgba(0,0,0,0.6)]';
  return (
    <div className="absolute right-3 top-3 z-[500] flex flex-col gap-2">
      <button type="button" aria-label="Acercar" className={button} onClick={() => map.zoomIn()}>
        <Plus className="h-4 w-4" />
      </button>
      <button type="button" aria-label="Alejar" className={button} onClick={() => map.zoomOut()}>
        <Minus className="h-4 w-4" />
      </button>
      <button
        type="button"
        aria-label="Centrar en el lugar del pago"
        className={button}
        onClick={() => map.flyTo([lat, lon], zoom, { duration: 0.6 })}
      >
        <LocateFixed className="h-4 w-4" />
      </button>
    </div>
  );
}

/**
 * Mapa interactivo del lugar del pago (Leaflet + teselas de OpenStreetMap, sin clave de API).
 * Se carga solo en el navegador (ver `next/dynamic` en location-line.tsx).
 */
export default function PaymentMap({
  lat,
  lon,
  accuracyM,
  approximate = false,
}: {
  lat: number;
  lon: number;
  accuracyM?: number | null;
  approximate?: boolean;
}) {
  const [isDark, setIsDark] = useState(true);
  useEffect(() => {
    setIsDark(document.documentElement.classList.contains('dark'));
  }, []);

  const zoom = approximate ? 16 : 17;
  const icon = useMemo(
    () => L.divIcon({ html: PIN_SVG, className: 'ff-leaflet-pin', iconSize: [28, 38], iconAnchor: [14, 38] }),
    [],
  );

  return (
    <MapContainer
      center={[lat, lon]}
      zoom={zoom}
      scrollWheelZoom={false}
      zoomControl={false}
      attributionControl={false}
      className={`relative h-full w-full ff-map ${isDark ? 'ff-map-dark' : 'ff-map-light'}`}
      style={{ background: isDark ? '#131316' : '#f6f6f8' }}
    >
      <AttributionControl prefix={false} />
      <TileLayer
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        maxZoom={19}
      />
      {!approximate && accuracyM && accuracyM > 10 && accuracyM < 2000 && (
        <Circle
          center={[lat, lon]}
          radius={accuracyM}
          pathOptions={{ color: '#c81e43', weight: 1, opacity: 0.45, fillColor: '#e0314f', fillOpacity: 0.1 }}
        />
      )}
      <Marker position={[lat, lon]} icon={icon} keyboard={false} />
      <MapControls lat={lat} lon={lon} zoom={zoom} />
    </MapContainer>
  );
}
