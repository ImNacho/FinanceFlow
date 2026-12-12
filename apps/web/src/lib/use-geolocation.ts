'use client';

import { useCallback, useEffect, useState } from 'react';

/**
 * Permiso y lectura de la ubicación del navegador.
 *
 * - `insecure`: la página no está en HTTPS (p. ej. http://192.168.x.x desde el iPhone). Safari y Chrome
 *   bloquean la ubicación sin preguntar; solo funciona en HTTPS o en localhost.
 * - `unsupported`: el navegador no tiene geolocalización.
 * - `prompt` / `granted` / `denied`: estado del permiso (Permissions API cuando existe).
 * El permiso solo se pide al tocar un botón, nunca al cargar la página.
 */
export type GeoPermission = 'checking' | 'insecure' | 'unsupported' | 'prompt' | 'granted' | 'denied';

export interface GeoReading {
  lat: number;
  lon: number;
  accuracy: number;
}

export function useGeolocation() {
  const [permission, setPermission] = useState<GeoPermission>('checking');
  const [locating, setLocating] = useState(false);

  useEffect(() => {
    if (!window.isSecureContext) {
      setPermission('insecure');
      return;
    }
    if (!('geolocation' in navigator)) {
      setPermission('unsupported');
      return;
    }
    let status: PermissionStatus | null = null;
    const update = () => status && setPermission(status.state as GeoPermission);
    navigator.permissions
      ?.query({ name: 'geolocation' as PermissionName })
      .then((s) => {
        status = s;
        update();
        s.addEventListener('change', update);
      })
      .catch(() => setPermission('prompt'));
    if (!navigator.permissions) setPermission('prompt');
    return () => status?.removeEventListener('change', update);
  }, []);

  /** Pide la ubicación (dispara el diálogo de permiso si hace falta). Devuelve el punto o un mensaje de error. */
  const locate = useCallback((): Promise<{ ok: true; reading: GeoReading } | { ok: false; message: string }> => {
    if (!window.isSecureContext) {
      return Promise.resolve({ ok: false, message: GEO_MESSAGES.insecure });
    }
    if (!('geolocation' in navigator)) {
      return Promise.resolve({ ok: false, message: GEO_MESSAGES.unsupported });
    }
    setLocating(true);
    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setLocating(false);
          setPermission('granted');
          resolve({
            ok: true,
            reading: { lat: pos.coords.latitude, lon: pos.coords.longitude, accuracy: Math.round(pos.coords.accuracy) },
          });
        },
        (err) => {
          setLocating(false);
          if (err.code === err.PERMISSION_DENIED) {
            setPermission('denied');
            resolve({ ok: false, message: GEO_MESSAGES.denied });
          } else if (err.code === err.TIMEOUT) {
            resolve({ ok: false, message: 'La ubicación tardó demasiado. Sal a un lugar abierto o inténtalo de nuevo.' });
          } else {
            resolve({ ok: false, message: 'No se pudo obtener tu ubicación. Revisa que el GPS esté encendido.' });
          }
        },
        { enableHighAccuracy: true, timeout: 12_000, maximumAge: 30_000 },
      );
    });
  }, []);

  return { permission, locating, locate };
}

export const GEO_MESSAGES: Record<'insecure' | 'unsupported' | 'denied' | 'prompt', string> = {
  insecure:
    'Tu navegador solo comparte la ubicación en sitios con HTTPS. Desde la red local (http://192.168…) no funciona: usa el dominio publicado o elige el punto en el mapa.',
  unsupported: 'Este navegador no permite obtener la ubicación. Elige el punto en el mapa.',
  denied:
    'Bloqueaste la ubicación para este sitio. En iPhone: Ajustes › Privacidad y seguridad › Localización › Sitios web de Safari › «Al usar la app». En Chrome: toca el candado junto a la dirección › Permisos › Ubicación.',
  prompt: 'Al tocar el botón, el navegador te pedirá permiso para usar tu ubicación.',
};
