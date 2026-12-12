import type { Metadata } from 'next';
import { AtajoSetupView } from './setup-view';

export const metadata: Metadata = {
  title: 'Conecta tu iPhone — FinanceFlow',
  robots: { index: false, follow: false },
};

const TOKEN_PATTERN = /^ff_ios_[A-Za-z0-9-]{1,8}_[a-z0-9]{6,32}$/;
const VOICES = new Set(['minimal', 'financial', 'off']);
const IOS_SOURCES = new Set(['captura', 'wallet', 'correo', 'sms']);

/**
 * Página pública para el iPhone (se abre desde el QR o un enlace copiado).
 * No muestra datos financieros: solo los pasos y el enlace personal del atajo.
 */
export default async function AtajoPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const rawToken = typeof params.t === 'string' ? params.t : '';
  const rawVoice = typeof params.voz === 'string' ? params.voz : '';
  const rawSource = typeof params.fuente === 'string' ? params.fuente : '';

  return (
    <AtajoSetupView
      token={TOKEN_PATTERN.test(rawToken) ? rawToken : null}
      voice={VOICES.has(rawVoice) ? (rawVoice as 'minimal' | 'financial' | 'off') : 'detailed'}
      initialSource={IOS_SOURCES.has(rawSource) ? (rawSource as 'captura' | 'wallet' | 'correo' | 'sms') : 'captura'}
    />
  );
}
