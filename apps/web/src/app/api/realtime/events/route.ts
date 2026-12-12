import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  broadcastSseEvent,
  getActiveSseClientsCount,
  getRecentEventsForClient,
  readRealtimeStore,
  syncMutationToSupabase,
  writeRealtimeStore,
  type EventAudience,
  type RealtimeEventType,
} from '@/lib/realtime/sse-hub';
import { resolveRealtimeSession } from '@/lib/realtime/session';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const RealtimeEventBodySchema = z.object({
  type: z.enum([
    'users_updated',
    'roles_updated',
    'audit_updated',
    'vault_updated',
    'supabase_config_updated',
  ]),
  summary: z.string().max(200).optional(),
  targetUserId: z.string().max(128).optional(),
  vaultData: z.record(z.unknown()).nullable().optional(),
  payload: z.record(z.unknown()).optional(),
});

const SupabaseConfigSchema = z.object({
  url: z.string().url().max(300),
  anonKey: z.string().min(20).max(1000),
  connectedAt: z.string().max(64).optional(),
});

function deny(status: 401 | 403, error: string) {
  return NextResponse.json({ ok: false, error }, { status });
}

/** Estado del bus: solo para la consola de administración. */
export async function GET(request: NextRequest) {
  const store = readRealtimeStore();
  const session = resolveRealtimeSession(request, store);
  if (!session) return deny(401, 'Inicia sesión para continuar.');
  if (!session.isAdmin) return deny(403, 'Esta información solo está disponible para administradores.');

  return NextResponse.json({
    ok: true,
    activeSseClients: getActiveSseClientsCount(),
    store: { ...store, vaults: Object.keys(store.vaults) },
    recentEvents: getRecentEventsForClient({ userPrefix: session.userPrefix, isAdmin: true }).slice(0, 20),
  });
}

/**
 * Publica una mutación en el bus. Permisos:
 * - users_updated, roles_updated, supabase_config_updated: solo rol admin.
 * - audit_updated: roles con acceso a la consola (admin, auditor, soporte).
 * - vault_updated: cada usuario solo su propia bóveda; un admin puede vaciar la de otros.
 * Acepta la forma antigua de la bóveda ({ targetUserId, vaultData }) y la nueva ({ payload: { userId, vault } }).
 */
export async function POST(request: NextRequest) {
  const currentStore = readRealtimeStore();
  const session = resolveRealtimeSession(request, currentStore);
  if (!session) return deny(401, 'Inicia sesión para continuar.');

  const rawBody = await request.json().catch(() => null);
  const parsedBody = RealtimeEventBodySchema.safeParse(rawBody);
  if (!parsedBody.success) {
    return NextResponse.json({ ok: false, error: 'La solicitud no tiene un formato válido.' }, { status: 400 });
  }

  const body = parsedBody.data;
  const eventType: RealtimeEventType = body.type;
  const payload = body.payload ?? {};
  let updatedStore = currentStore;
  let audience: EventAudience | undefined;
  let broadcastPayload: Record<string, unknown> = {};

  switch (eventType) {
    case 'users_updated': {
      if (!session.canManage) return deny(403, 'Solo un administrador puede modificar usuarios.');
      if (!Array.isArray(payload.users)) return NextResponse.json({ ok: false, error: 'Falta la lista de usuarios.' }, { status: 400 });
      updatedStore = writeRealtimeStore({ users: payload.users });
      // El directorio completo solo lo reciben los administradores; cada usuario recibe su propio perfil
      audience = { admins: true };
      broadcastPayload = { users: payload.users };
      for (const user of payload.users as Array<{ id?: string }>) {
        if (typeof user?.id !== 'string') continue;
        broadcastSseEvent({
          type: 'users_updated',
          actorEmail: session.email,
          summary: 'Tu perfil o tus roles cambiaron',
          payload: { users: [user] },
          audience: { userPrefix: user.id.slice(0, 8) },
        });
      }
      break;
    }
    case 'roles_updated': {
      if (!session.canManage) return deny(403, 'Solo un administrador puede modificar roles y permisos.');
      updatedStore = writeRealtimeStore({
        customRoles: Array.isArray(payload.customRoles) ? payload.customRoles : currentStore.customRoles,
        roleModuleMatrix:
          payload.roleModuleMatrix && typeof payload.roleModuleMatrix === 'object'
            ? (payload.roleModuleMatrix as Record<string, string[]>)
            : currentStore.roleModuleMatrix,
      });
      // Todos lo necesitan: define a qué módulos entra cada rol
      broadcastPayload = { customRoles: updatedStore.customRoles, roleModuleMatrix: updatedStore.roleModuleMatrix };
      break;
    }
    case 'audit_updated': {
      if (!session.isAdmin) return deny(403, 'Solo la consola de administración registra auditoría.');
      if (Array.isArray(payload.auditLog)) updatedStore = writeRealtimeStore({ auditLog: payload.auditLog.slice(0, 200) });
      audience = { admins: true };
      broadcastPayload = { auditLog: updatedStore.auditLog };
      break;
    }
    case 'supabase_config_updated': {
      if (!session.canManage) return deny(403, 'Solo un administrador puede cambiar la conexión a Supabase.');
      const configParsed = SupabaseConfigSchema.safeParse(payload.supabaseConfig);
      if (!configParsed.success) {
        return NextResponse.json({ ok: false, error: 'URL o clave pública de Supabase inválida.' }, { status: 400 });
      }
      const config = configParsed.data;
      updatedStore = writeRealtimeStore({ supabaseConfig: config });
      audience = { admins: true };
      broadcastPayload = { supabaseConfig: { url: config.url, connectedAt: config.connectedAt } };
      break;
    }
    case 'vault_updated': {
      const targetUserId =
        (typeof payload.userId === 'string' && payload.userId) || (typeof body.targetUserId === 'string' && body.targetUserId) || '';
      const vault = 'vault' in payload ? payload.vault : body.vaultData;

      if (!targetUserId) {
        // Evento masivo de la consola (p. ej. limpieza de bóvedas): solo informativo para administradores
        if (!session.canManage) return deny(403, 'Solo un administrador puede hacer cambios masivos.');
        audience = { admins: true };
        broadcastPayload = { wipedCount: payload.wipedCount ?? null };
        break;
      }

      const isOwn = targetUserId === session.id;
      if (!isOwn && !(session.canManage && vault === null)) {
        return deny(403, 'Solo puedes sincronizar tu propia bóveda.');
      }
      updatedStore = writeRealtimeStore({ vaults: { ...currentStore.vaults, [targetUserId]: vault ?? null } });
      // El contenido de la bóveda no viaja por el bus: solo un aviso para el dueño y los administradores
      audience = { userPrefix: targetUserId.slice(0, 8), admins: true };
      broadcastPayload = { userId: targetUserId, cleared: vault === null };
      break;
    }
  }

  const supabaseSync = await syncMutationToSupabase(eventType, broadcastPayload, updatedStore);

  const broadcasted = broadcastSseEvent({
    type: eventType,
    actorEmail: session.email,
    summary: body.summary,
    payload: { ...broadcastPayload, supabaseSync, activeClients: getActiveSseClientsCount(), updatedAt: updatedStore.updatedAt },
    audience,
  });

  return NextResponse.json({ ok: true, eventId: broadcasted.id, supabaseSync, activeSseClients: getActiveSseClientsCount() });
}
