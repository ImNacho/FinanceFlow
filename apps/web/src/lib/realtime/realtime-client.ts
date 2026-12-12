'use client';

import { useSyncExternalStore } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { getSupabaseBrowserClient } from '@/lib/supabase/client';

/**
 * Conexión SSE única y compartida por pestaña (`/api/realtime/stream`).
 *
 * - La página y la consola de administración se suscriben aquí en lugar de abrir cada una su EventSource.
 * - Reconexión: EventSource reintenta solo en cortes de red; si el servidor responde con error
 *   (401, reinicio), la conexión queda cerrada y aquí se reabre con espera exponencial (1 s → 30 s).
 * - Se reconecta al volver la red o al regresar a la pestaña, y se cierra cuando nadie la usa.
 */

export type RealtimeStatus = 'idle' | 'connecting' | 'live' | 'reconnecting' | 'offline';

export interface RealtimeEnvelope<T = Record<string, unknown>> {
  id: string;
  type: string;
  timestamp: string;
  actorEmail?: string;
  summary?: string;
  payload: T;
}

type Handler = (event: RealtimeEnvelope<any>) => void;

const EVENT_TYPES = [
  'connected',
  'heartbeat',
  'users_updated',
  'roles_updated',
  'audit_updated',
  'vault_updated',
  'supabase_config_updated',
  'notification_ingested',
  'inbound_email_verification',
] as const;

let source: EventSource | null = null;
let supabaseChannel: RealtimeChannel | null = null;
let status: RealtimeStatus = 'idle';
let attempt = 0;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let closeTimer: ReturnType<typeof setTimeout> | null = null;
let refCount = 0;
let windowListenersReady = false;
const handlers = new Map<string, Set<Handler>>();
const statusListeners = new Set<() => void>();
const seenEventIds = new Set<string>();

function markSeen(id: string | undefined): boolean {
  if (!id) return false;
  if (seenEventIds.has(id)) return true;
  seenEventIds.add(id);
  if (seenEventIds.size > 300) {
    const first = seenEventIds.values().next().value;
    if (first) seenEventIds.delete(first);
  }
  return false;
}

function setStatus(next: RealtimeStatus) {
  if (status === next) return;
  status = next;
  statusListeners.forEach((l) => l());
}

function dispatchEnvelope(type: string, envelope: RealtimeEnvelope) {
  if (type !== 'connected' && type !== 'heartbeat' && markSeen(envelope.id)) {
    return;
  }
  handlers.get(type)?.forEach((handler) => {
    try {
      handler(envelope);
    } catch {
      // Un suscriptor con error no debe cortar a los demás
    }
  });
}

function dispatch(type: string, raw: string) {
  let envelope: RealtimeEnvelope;
  try {
    envelope = JSON.parse(raw) as RealtimeEnvelope;
  } catch {
    return;
  }
  dispatchEnvelope(type, envelope);
}

function openSupabaseBroadcast() {
  if (supabaseChannel || typeof window === 'undefined') return;
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return;
  try {
    const channel = supabase.channel('financeflow_realtime_bus');
    EVENT_TYPES.forEach((type) => {
      if (type === 'connected' || type === 'heartbeat') return;
      channel.on('broadcast', { event: type }, (msg) => {
        const body = msg?.payload as { type?: string; payload?: Record<string, unknown>; timestamp?: string } | undefined;
        if (!body) return;
        dispatchEnvelope(type, {
          id: `sb-${type}-${body.timestamp ?? Date.now()}`,
          type,
          timestamp: body.timestamp ?? new Date().toISOString(),
          payload: body.payload ?? {},
        });
      });
    });
    channel.subscribe();
    supabaseChannel = channel;
  } catch {
    // Si falla el WebSocket de Supabase, SSE sigue operando
  }
}

function closeSupabaseBroadcast() {
  if (!supabaseChannel) return;
  try {
    const supabase = getSupabaseBrowserClient();
    if (supabase) {
      void supabase.removeChannel(supabaseChannel);
    }
  } catch {
    // ignore
  }
  supabaseChannel = null;
}

function open() {
  if (source || typeof window === 'undefined') return;
  if (!navigator.onLine) {
    setStatus('offline');
    return;
  }
  setStatus(attempt === 0 ? 'connecting' : 'reconnecting');
  openSupabaseBroadcast();
  const es = new EventSource('/api/realtime/stream');
  source = es;

  EVENT_TYPES.forEach((type) => {
    es.addEventListener(type, (ev) => {
      if (type === 'connected') {
        attempt = 0;
        setStatus('live');
      }
      dispatch(type, (ev as MessageEvent).data);
    });
  });

  es.onerror = () => {
    if (es.readyState === EventSource.CLOSED) {
      // El navegador no reintentará: se programa la reconexión manual
      es.close();
      if (source === es) source = null;
      scheduleReconnect();
    } else {
      setStatus('reconnecting');
    }
  };
}

function scheduleReconnect() {
  if (refCount === 0) {
    setStatus('idle');
    return;
  }
  if (!navigator.onLine) {
    setStatus('offline');
    return;
  }
  if (retryTimer) clearTimeout(retryTimer);
  const delay = Math.min(30_000, 1_000 * 2 ** attempt) + Math.round(Math.random() * 400);
  attempt += 1;
  setStatus('reconnecting');
  retryTimer = setTimeout(() => {
    retryTimer = null;
    open();
  }, delay);
}

function close() {
  if (retryTimer) clearTimeout(retryTimer);
  retryTimer = null;
  source?.close();
  source = null;
  closeSupabaseBroadcast();
  attempt = 0;
  setStatus('idle');
}

function reconnectNow() {
  if (refCount === 0 || source) return;
  if (retryTimer) clearTimeout(retryTimer);
  retryTimer = null;
  attempt = 0;
  open();
}

function ensureWindowListeners() {
  if (windowListenersReady || typeof window === 'undefined') return;
  windowListenersReady = true;
  window.addEventListener('online', reconnectNow);
  window.addEventListener('offline', () => {
    if (refCount > 0) setStatus('offline');
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') reconnectNow();
  });
}

function retain() {
  refCount += 1;
  if (closeTimer) {
    clearTimeout(closeTimer);
    closeTimer = null;
  }
  ensureWindowListeners();
  if (!source && !retryTimer) open();
}

function release() {
  refCount = Math.max(0, refCount - 1);
  if (refCount === 0) {
    // Pequeña espera: evita cerrar y reabrir al re-montar componentes
    closeTimer = setTimeout(() => {
      closeTimer = null;
      if (refCount === 0) close();
    }, 1_500);
  }
}

/** Escucha un tipo de evento del bus. Devuelve la función para dejar de escuchar. */
export function subscribeRealtime<T = Record<string, unknown>>(
  type: (typeof EVENT_TYPES)[number],
  handler: (event: RealtimeEnvelope<T>) => void,
): () => void {
  let set = handlers.get(type);
  if (!set) {
    set = new Set();
    handlers.set(type, set);
  }
  set.add(handler as Handler);
  retain();
  return () => {
    set?.delete(handler as Handler);
    release();
  };
}

export function getRealtimeStatus(): RealtimeStatus {
  return status;
}

function subscribeStatus(listener: () => void) {
  statusListeners.add(listener);
  return () => statusListeners.delete(listener);
}

/** Estado de la conexión en tiempo real para mostrarlo en la interfaz. */
export function useRealtimeStatus(): RealtimeStatus {
  return useSyncExternalStore(subscribeStatus, getRealtimeStatus, () => 'idle');
}
