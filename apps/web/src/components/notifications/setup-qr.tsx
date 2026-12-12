'use client';

import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';

/**
 * Código QR generado en el navegador. No se usa un servicio externo para no enviar
 * el token personal del usuario a terceros.
 */
export function SetupQr({ value, size = 184 }: { value: string; size?: number }) {
  const [dataUrl, setDataUrl] = useState<string>('');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setFailed(false);
    QRCode.toDataURL(value, {
      margin: 1,
      width: size * 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#141417', light: '#ffffff' },
    })
      .then((url) => {
        if (!cancelled) setDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [value, size]);

  if (failed) {
    return (
      <div
        style={{ width: size, height: size }}
        className="flex items-center justify-center rounded-xl bg-white text-center text-xs text-zinc-500 p-4"
      >
        No se pudo generar el código. Abre el enlace de abajo en tu iPhone.
      </div>
    );
  }

  return dataUrl ? (
    <img
      src={dataUrl}
      width={size}
      height={size}
      alt="Código QR para configurar el atajo en tu iPhone"
      className="rounded-xl bg-white"
    />
  ) : (
    <div style={{ width: size, height: size }} className="rounded-xl bg-white/80 animate-pulse" aria-label="Generando código QR" />
  );
}
