'use client';

import React, { useEffect, useState } from 'react';

const TILE = 256;

/**
 * Vista previa ligera del mapa (sin Leaflet): compone teselas de OpenStreetMap alrededor del punto y
 * coloca el pin exactamente sobre la coordenada. Pensada para listas con muchos movimientos.
 */
export function StaticMap({
  lat,
  lon,
  zoom = 16,
  approximate = false,
  className = '',
}: {
  lat: number;
  lon: number;
  zoom?: number;
  /** Punto estimado (búsqueda por nombre del comercio): pin sin halo de precisión. */
  approximate?: boolean;
  className?: string;
}) {
  const [isDark, setIsDark] = useState(true);
  useEffect(() => {
    setIsDark(document.documentElement.classList.contains('dark'));
  }, []);

  // Coordenadas de tesela fraccionarias (proyección Web Mercator)
  const n = 2 ** zoom;
  const x = ((lon + 180) / 360) * n;
  const latRad = (lat * Math.PI) / 180;
  const y = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
  const tx = Math.floor(x);
  const ty = Math.floor(y);
  const ox = (x - tx) * TILE;
  const oy = (y - ty) * TILE;

  const tiles: Array<{ key: string; src: string; left: number; top: number }> = [];
  for (let i = -1; i <= 1; i += 1) {
    for (let j = -1; j <= 1; j += 1) {
      const cx = (((tx + i) % n) + n) % n;
      const cy = ty + j;
      if (cy < 0 || cy >= n) continue;
      tiles.push({
        key: `${cx}-${cy}`,
        src: `https://tile.openstreetmap.org/${zoom}/${cx}/${cy}.png`,
        left: i * TILE - ox,
        top: j * TILE - oy,
      });
    }
  }

  return (
    <div
      className={`relative overflow-hidden rounded-2xl border border-hairline ${isDark ? 'bg-[#1a1a1e]' : 'bg-[#efeff2]'} ${className}`}
      role="img"
      aria-label="Mapa con el lugar del pago"
    >
      <div className={`absolute left-1/2 top-1/2 ${isDark ? 'ff-map-dark' : 'ff-map-light'}`}>
        <div className="leaflet-tile-pane">
          {tiles.map((t) => (
            <img
              key={t.key}
              src={t.src}
              alt=""
              width={TILE}
              height={TILE}
              loading="lazy"
              draggable={false}
              className="absolute max-w-none select-none"
              style={{ left: t.left, top: t.top }}
            />
          ))}
        </div>
      </div>
      <MapPin approximate={approximate} className="absolute left-1/2 top-1/2" />
      <span className="absolute bottom-1 right-2 text-[9px] text-white/70 [text-shadow:0_1px_2px_rgba(0,0,0,0.6)]">
        © OpenStreetMap
      </span>
    </div>
  );
}

/**
 * Pin estilo Mapas: gota de lacre con centro blanco. La punta queda exactamente sobre la coordenada
 * (el contenedor se posiciona en el punto). Cae con rebote y, si es GPS, emite un pulso de precisión.
 */
export function MapPin({ approximate = false, className = '' }: { approximate?: boolean; className?: string }) {
  return (
    <span className={`pointer-events-none block h-0 w-0 ${className}`} aria-hidden="true">
      <span className="absolute left-0 top-0 h-2 w-4 -translate-x-1/2 -translate-y-1/2 rounded-[50%] bg-black/35 blur-[2px]" />
      {!approximate && (
        <span className="ff-pin-pulse absolute left-0 top-0 h-7 w-7 -translate-x-1/2 -translate-y-1/2 rounded-full" />
      )}
      <svg
        viewBox="0 0 28 38"
        width="28"
        height="38"
        className="ff-pin-drop absolute left-0 top-0 -translate-x-1/2 -translate-y-full drop-shadow-[0_3px_4px_rgba(0,0,0,0.35)]"
      >
        <defs>
          <linearGradient id="ff-pin-lacre" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#e0314f" />
            <stop offset="0.55" stopColor="#b3163c" />
            <stop offset="1" stopColor="#7f1230" />
          </linearGradient>
        </defs>
        <path
          d="M14 37c-1-3.6-3.4-7-6.4-10.4C4.3 22.9 1 19.3 1 14 1 6.8 6.8 1 14 1s13 5.8 13 13c0 5.3-3.3 8.9-6.6 12.6C17.4 30 15 33.4 14 37z"
          fill="url(#ff-pin-lacre)"
          stroke="#ffffff"
          strokeWidth="2"
        />
        <circle cx="14" cy="14" r="4.6" fill="#ffffff" />
      </svg>
    </span>
  );
}
