'use client';

import { useEffect } from 'react';

/**
 * Registra el Service Worker ligero de FinanceFlow sin bloquear el render inicial.
 * En desarrollo se omite automáticamente para evitar conflictos de caché con HMR de Next.js.
 */
export function PwaRegister() {
  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
    if (process.env.NODE_ENV !== 'production') return;

    const register = () => {
      navigator.serviceWorker
        .register('/sw.js', { scope: '/' })
        .catch(() => {
          // Silencioso: la app sigue funcionando perfectamente sin Service Worker
        });
    };

    if (document.readyState === 'complete') {
      register();
    } else {
      window.addEventListener('load', register, { once: true });
      return () => window.removeEventListener('load', register);
    }
  }, []);

  return null;
}
