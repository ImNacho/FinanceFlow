'use client';

import 'leaflet/dist/leaflet.css';
import React, { useEffect, useMemo, useState } from 'react';
import L from 'leaflet';
import { AttributionControl, MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet';

const PIN_SVG = `
<svg viewBox="0 0 28 38" width="28" height="38" class="ff-pin-drop-y" style="filter:drop-shadow(0 3px 4px rgba(0,0,0,.35))">
  <path d="M14 37c-1-3.6-3.4-7-6.4-10.4C4.3 22.9 1 19.3 1 14 1 6.8 6.8 1 14 1s13 5.8 13 13c0 5.3-3.3 8.9-6.6 12.6C17.4 30 15 33.4 14 37z" fill="#c81e43" stroke="#fff" stroke-width="2"/>
  <circle cx="14" cy="14" r="4.6" fill="#fff"/>
</svg>`;

export interface PickedPoint {
  lat: number;
  lon: number;
}

function ClickToPick({ onPick }: { onPick: (p: PickedPoint) => void }) {
  useMapEvents({
    click: (e) => onPick({ lat: e.latlng.lat, lon: e.latlng.lng }),
  });
  return null;
}

/** Mueve el mapa cuando el punto cambia desde fuera (atajos de lugares conocidos). */
function FollowPoint({ point }: { point: PickedPoint | null }) {
  const map = useMap();
  useEffect(() => {
    if (point) map.flyTo([point.lat, point.lon], Math.max(map.getZoom(), 15), { duration: 0.6 });
  }, [point, map]);
  return null;
}

/**
 * Mapa para elegir dónde simular una compra: toca cualquier punto y el pin cae ahí.
 * Se carga solo en el navegador.
 */
export default function LocationPickerMap({
  value,
  onChange,
}: {
  value: PickedPoint | null;
  onChange: (p: PickedPoint) => void;
}) {
  const [isDark, setIsDark] = useState(true);
  useEffect(() => {
    setIsDark(document.documentElement.classList.contains('dark'));
  }, []);
  const icon = useMemo(
    () => L.divIcon({ html: PIN_SVG, className: 'ff-leaflet-pin', iconSize: [28, 38], iconAnchor: [14, 38] }),
    [],
  );

  return (
    <MapContainer
      center={value ? [value.lat, value.lon] : [6.2088, -75.5677]}
      zoom={14}
      scrollWheelZoom
      zoomControl={false}
      attributionControl={false}
      className={`h-full w-full ff-map cursor-crosshair ${isDark ? 'ff-map-dark' : 'ff-map-light'}`}
      style={{ background: isDark ? '#131316' : '#f6f6f8' }}
    >
      <AttributionControl prefix={false} />
      <TileLayer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" attribution="&copy; OpenStreetMap" maxZoom={19} />
      <ClickToPick onPick={onChange} />
      <FollowPoint point={value} />
      {value && <Marker key={`${value.lat},${value.lon}`} position={[value.lat, value.lon]} icon={icon} keyboard={false} />}
    </MapContainer>
  );
}
