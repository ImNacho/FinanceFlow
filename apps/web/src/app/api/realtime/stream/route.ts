import { NextResponse, type NextRequest } from 'next/server';
import {
  formatSseEvent,
  getActiveSseClientsCount,
  getRecentEventsForClient,
  readRealtimeStore,
  registerSseClient,
  type PersistedRealtimeStore,
} from '@/lib/realtime/sse-hub';
import { resolveRealtimeSession, type RealtimeSession } from '@/lib/realtime/session';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const HEARTBEAT_MS = 20_000;
const RETRY_MS = 4_000;

/**
 * Instantánea inicial según permisos:
 * - Administradores: directorio, roles, bitácora y resumen de bóvedas (sin su contenido).
 * - Resto: su propio perfil y el catálogo de roles (necesario para saber a qué módulos entran).
 * Nunca se envían bóvedas ajenas.
 */
function snapshotFor(session: RealtimeSession, store: PersistedRealtimeStore) {
  const users = store.users as Array<{ id?: string }>;
  const base = {
    customRoles: store.customRoles,
    roleModuleMatrix: store.roleModuleMatrix,
    updatedAt: store.updatedAt,
  };
  if (session.isAdmin) {
    return {
      ...base,
      users,
      auditLog: store.auditLog,
      vaultSummary: Object.keys(store.vaults).map((userId) => ({ userId, hasVault: Boolean(store.vaults[userId]) })),
      supabaseConfig: store.supabaseConfig ? { url: store.supabaseConfig.url, connectedAt: store.supabaseConfig.connectedAt } : undefined,
    };
  }
  return { ...base, users: users.filter((u) => u?.id === session.id) };
}

export async function GET(request: NextRequest) {
  const store = readRealtimeStore();
  const session = resolveRealtimeSession(request, store);
  if (!session) {
    return NextResponse.json({ ok: false, error: 'Inicia sesión para continuar.' }, { status: 401 });
  }

  const identity = { userPrefix: session.userPrefix, isAdmin: session.isAdmin };
  const lastEventId = request.headers.get('last-event-id');
  const encoder = new TextEncoder();
  let cleanup: (() => void) | null = null;

  const stream = new ReadableStream({
    start(controller) {
      const clientId = `sse-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      let closed = false;
      let heartbeat: ReturnType<typeof setInterval> | null = null;
      let unregister: (() => void) | null = null;

      const send = (chunk: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          cleanup?.();
        }
      };

      cleanup = () => {
        if (closed) return;
        closed = true;
        if (heartbeat) clearInterval(heartbeat);
        unregister?.();
        try {
          controller.close();
        } catch {
          // ya cerrado
        }
      };

      // El navegador reintenta solo tras este tiempo si se corta la conexión
      send(`retry: ${RETRY_MS}\n\n`);
      unregister = registerSseClient({ id: clientId, ...identity, send });

      // Reanudación: si el navegador trae Last-Event-ID, se reenvían solo los eventos posteriores
      const visible = getRecentEventsForClient(identity);
      const resumeIndex = lastEventId ? visible.findIndex((e) => e.id === lastEventId) : -1;
      const missed = resumeIndex > 0 ? visible.slice(0, resumeIndex).reverse() : [];

      send(
        `event: connected\ndata: ${JSON.stringify({
          id: `init-${Date.now()}`,
          type: 'connected',
          timestamp: new Date().toISOString(),
          summary: 'Conectado al canal en tiempo real',
          payload: {
            clientId,
            activeClients: getActiveSseClientsCount(),
            session: { isAdmin: session.isAdmin, roles: session.roles },
            store: snapshotFor(session, store),
            recentEvents: resumeIndex >= 0 ? [] : visible.slice(0, 20),
          },
        })}\n\n`,
      );
      missed.forEach((event) => send(formatSseEvent(event)));

      heartbeat = setInterval(() => {
        send(
          `event: heartbeat\ndata: ${JSON.stringify({
            id: `hb-${Date.now()}`,
            type: 'heartbeat',
            timestamp: new Date().toISOString(),
            payload: { activeClients: getActiveSseClientsCount() },
          })}\n\n`,
        );
      }, HEARTBEAT_MS);

      // Next no siempre llama a cancel(): se limpia también cuando el cliente aborta la petición
      request.signal.addEventListener('abort', () => cleanup?.());
    },
    cancel() {
      cleanup?.();
    },
  });

  return new NextResponse(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
