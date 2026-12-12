import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

export type RealtimeEventType =
  | 'connected'
  | 'heartbeat'
  | 'users_updated'
  | 'roles_updated'
  | 'audit_updated'
  | 'vault_updated'
  | 'supabase_config_updated'
  | 'notification_ingested'
  | 'inbound_email_verification';

export interface RealtimeSseEvent<T = unknown> {
  id: string;
  type: RealtimeEventType;
  timestamp: string;
  actorEmail?: string;
  summary?: string;
  payload: T;
  /** Si existe, solo lo reciben las sesiones indicadas (sin audiencia = todas las sesiones con login). */
  audience?: EventAudience;
}

/** A quién va dirigido un evento: un usuario (por prefijo de id) y/o los administradores. */
export interface EventAudience {
  userPrefix?: string;
  admins?: boolean;
}

/** Datos de la sesión que deciden qué eventos recibe un cliente SSE. */
export interface SseClientIdentity {
  userPrefix?: string;
  isAdmin?: boolean;
}

export function canClientReceive(event: Pick<RealtimeSseEvent, 'audience'>, client: SseClientIdentity): boolean {
  const audience = event.audience;
  if (!audience) return true;
  if (audience.admins && client.isAdmin) return true;
  if (audience.userPrefix && client.userPrefix === audience.userPrefix) return true;
  return false;
}

/** Formato de un evento en el stream; el `id:` permite al navegador reanudar con Last-Event-ID. */
export function formatSseEvent(event: RealtimeSseEvent): string {
  return `id: ${event.id}\nevent: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`;
}

export interface PersistedRealtimeStore {
  updatedAt: string;
  users: unknown[];
  customRoles: unknown[];
  roleModuleMatrix: Record<string, string[]>;
  auditLog: unknown[];
  vaults: Record<string, unknown>;
  /** Hashes SHA-256 de tokens personales de ingesta por `userPrefix` (para validar y revocar). */
  ingestTokenHashes?: Record<string, string>;
  supabaseConfig?: {
    url: string;
    anonKey: string;
    connectedAt?: string;
  };
}

interface SseClient extends SseClientIdentity {
  id: string;
  send: (chunk: string) => void;
}

declare global {
  // eslint-disable-next-line no-var
  var __ff_sse_clients: Map<string, SseClient> | undefined;
  // eslint-disable-next-line no-var
  var __ff_event_history: RealtimeSseEvent[] | undefined;
}

const STORE_FILE_PATH = path.join(process.cwd(), '.realtime-store.json');

function getClientsMap(): Map<string, SseClient> {
  if (!globalThis.__ff_sse_clients) {
    globalThis.__ff_sse_clients = new Map<string, SseClient>();
  }
  return globalThis.__ff_sse_clients;
}

/** Eventos recientes (más nuevo primero) que esta sesión tiene permitido ver. */
export function getRecentEventsForClient(client: SseClientIdentity): RealtimeSseEvent[] {
  return getRecentRealtimeEvents().filter((e) => canClientReceive(e, client));
}

export function getRecentRealtimeEvents(): RealtimeSseEvent[] {
  if (!globalThis.__ff_event_history) {
    globalThis.__ff_event_history = [];
  }
  return globalThis.__ff_event_history;
}

const DEFAULT_STORE: PersistedRealtimeStore = {
  updatedAt: new Date().toISOString(),
  users: [],
  customRoles: [],
  roleModuleMatrix: {},
  auditLog: [],
  vaults: {},
};

export function readRealtimeStore(): PersistedRealtimeStore {
  try {
    if (fs.existsSync(STORE_FILE_PATH)) {
      const raw = fs.readFileSync(STORE_FILE_PATH, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<PersistedRealtimeStore>;
      return {
        updatedAt: parsed.updatedAt ?? new Date().toISOString(),
        users: Array.isArray(parsed.users) ? parsed.users : [],
        customRoles: Array.isArray(parsed.customRoles) ? parsed.customRoles : [],
        roleModuleMatrix:
          parsed.roleModuleMatrix && typeof parsed.roleModuleMatrix === 'object'
            ? parsed.roleModuleMatrix
            : {},
        auditLog: Array.isArray(parsed.auditLog) ? parsed.auditLog : [],
        vaults:
          parsed.vaults && typeof parsed.vaults === 'object' ? parsed.vaults : {},
        ingestTokenHashes:
          parsed.ingestTokenHashes && typeof parsed.ingestTokenHashes === 'object'
            ? parsed.ingestTokenHashes
            : {},
        supabaseConfig: parsed.supabaseConfig,
      };
    }
  } catch {
    // ignore read error
  }
  return { ...DEFAULT_STORE };
}

export function writeRealtimeStore(partial: Partial<PersistedRealtimeStore>): PersistedRealtimeStore {
  const current = readRealtimeStore();
  const next: PersistedRealtimeStore = {
    ...current,
    ...partial,
    updatedAt: new Date().toISOString(),
  };
  try {
    // Escritura atómica: evita corromper el JSON ante escrituras concurrentes
    const tmpPath = `${STORE_FILE_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(next, null, 2), 'utf-8');
    fs.renameSync(tmpPath, STORE_FILE_PATH);
  } catch {
    // Entornos serverless de solo lectura: el estado sigue en memoria y en Supabase
  }
  return next;
}

/**
 * Sincroniza hacia Supabase Real (tablas PostgreSQL + canal Realtime Broadcast).
 * Verifica explícitamente el error de cada upsert para nunca reportar `synced: true` en falso.
 */
export async function syncMutationToSupabase(
  type: RealtimeEventType,
  payload: unknown,
  store: PersistedRealtimeStore,
): Promise<{ synced: boolean; detail: string }> {
  const envUrl =
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
    process.env.NEXT_PUBLIC_SUPABASE_URL !== 'http://127.0.0.1:54321'
      ? process.env.NEXT_PUBLIC_SUPABASE_URL
      : '';
  const envKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY &&
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY !== 'your-anon-key-here'
      ? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
      : '';

  const url = store.supabaseConfig?.url || envUrl;
  const anonKey = store.supabaseConfig?.anonKey || envKey;

  if (!url || !anonKey) {
    return {
      synced: false,
      detail: 'Supabase no está configurado en variables de entorno (NEXT_PUBLIC_SUPABASE_URL / ANON_KEY).',
    };
  }

  try {
    const supabase = createClient(url, anonKey, {
      auth: { persistSession: false },
    });

    const errors: string[] = [];

    // 1. Persistir snapshot completo en public.financeflow_realtime_state
    const stateRes = await supabase.from('financeflow_realtime_state').upsert(
      {
        id: 'global',
        users_json: store.users,
        custom_roles_json: store.customRoles,
        role_module_matrix_json: store.roleModuleMatrix,
        audit_logs_json: store.auditLog,
        vaults_by_user_id_json: store.vaults,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' },
    );
    if (stateRes.error) {
      errors.push(`financeflow_realtime_state: ${stateRes.error.message}`);
    }

    // 2. Si se actualizaron usuarios, sincronizar en public.ff_users
    if (type === 'users_updated' && Array.isArray(store.users)) {
      const rows = (
        store.users as Array<{
          id: string;
          email: string;
          fullName?: string;
          provider?: string;
          roles?: string[];
          status?: string;
          city?: string;
        }>
      )
        .filter((u) => u && u.id && u.email)
        .map((u) => ({
          id: u.id,
          email: u.email,
          full_name: u.fullName || u.email.split('@')[0] || 'Usuario',
          provider: u.provider || 'google',
          is_cloud_synced: true,
          roles: Array.isArray(u.roles) ? u.roles : ['user'],
          status: u.status || 'active',
          city: u.city || 'Medellín, CO',
          updated_at: new Date().toISOString(),
        }));
      if (rows.length > 0) {
        const usersRes = await supabase.from('ff_users').upsert(rows, { onConflict: 'email' });
        if (usersRes.error) {
          errors.push(`ff_users: ${usersRes.error.message}`);
        }
      }
    }

    // 3. Si se actualizaron roles, sincronizar en public.ff_roles
    if (type === 'roles_updated' && Array.isArray(store.customRoles)) {
      const roleRows = (
        store.customRoles as Array<{
          code: string;
          name: string;
          shortLabel: string;
          description?: string;
          accentHex?: string;
          allowedModules?: string[];
        }>
      )
        .filter((r) => r && r.code)
        .map((r) => ({
          code: r.code,
          name: r.name,
          short_label: r.shortLabel || r.name,
          description: r.description || '',
          accent_hex: r.accentHex || '#be123c',
          allowed_modules: r.allowedModules || ['dashboard'],
          is_custom: true,
          updated_at: new Date().toISOString(),
        }));
      if (roleRows.length > 0) {
        const rolesRes = await supabase.from('ff_roles').upsert(roleRows, { onConflict: 'code' });
        if (rolesRes.error) {
          errors.push(`ff_roles: ${rolesRes.error.message}`);
        }
      }
    }

    // 4. Emitir también por Supabase Realtime Broadcast Channel
    const channel = supabase.channel('financeflow_realtime_bus');
    await channel.send({
      type: 'broadcast',
      event: type,
      payload: { type, payload, timestamp: new Date().toISOString() },
    });

    if (errors.length > 0) {
      return {
        synced: false,
        detail: `Sincronización parcial con Supabase (${errors.join(' | ')})`,
      };
    }

    return {
      synced: true,
      detail: `Sincronizado en vivo con Supabase (${new URL(url).hostname}) + SSE`,
    };
  } catch (err) {
    return {
      synced: false,
      detail: err instanceof Error ? err.message : 'Error de red con Supabase',
    };
  }
}

export function registerSseClient(client: SseClient): () => void {
  const map = getClientsMap();
  map.set(client.id, client);
  return () => {
    map.delete(client.id);
  };
}

export function getActiveSseClientsCount(): number {
  return getClientsMap().size;
}

export function broadcastSseEvent<T = unknown>(
  event: Omit<RealtimeSseEvent<T>, 'id' | 'timestamp'>,
): RealtimeSseEvent<T> {
  const fullEvent: RealtimeSseEvent<T> = {
    ...event,
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
  };

  if (fullEvent.type !== 'heartbeat' && fullEvent.type !== 'connected') {
    const history = getRecentRealtimeEvents();
    // Historial compartido por todos los usuarios: se guarda más para que cada uno conserve sus avisos recientes
    globalThis.__ff_event_history = [fullEvent, ...history].slice(0, 200);
  }

  const formatted = formatSseEvent(fullEvent as RealtimeSseEvent);
  const map = getClientsMap();
  for (const [id, client] of map.entries()) {
    if (!canClientReceive(fullEvent, client)) continue;
    try {
      client.send(formatted);
    } catch {
      map.delete(id);
    }
  }

  return fullEvent;
}
