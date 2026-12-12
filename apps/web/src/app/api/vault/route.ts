import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { resolveRealtimeSession } from '@/lib/realtime/session';
import {
  readRealtimeStore,
  syncMutationToSupabase,
  writeRealtimeStore,
} from '@/lib/realtime/sse-hub';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

async function fetchVaultFromSupabase(userId: string): Promise<Record<string, unknown> | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey || anonKey === 'your-anon-key-here') return null;

  try {
    const supabase = createClient(url, anonKey, { auth: { persistSession: false } });
    const { data, error } = await supabase
      .from('financeflow_realtime_state')
      .select('vaults_by_user_id_json')
      .eq('id', 'global')
      .maybeSingle();

    if (error || !data?.vaults_by_user_id_json || typeof data.vaults_by_user_id_json !== 'object') {
      return null;
    }

    const vaults = data.vaults_by_user_id_json as Record<string, unknown>;
    const userVault = vaults[userId];
    return userVault && typeof userVault === 'object' ? (userVault as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/**
 * GET /api/vault — Hidrata la bóveda del usuario autenticado desde el servidor/Supabase
 * (permite abrir sesión en otro dispositivo sin depender únicamente de `localStorage`).
 */
export async function GET(request: NextRequest) {
  const store = readRealtimeStore();
  const session = resolveRealtimeSession(request, store);
  if (!session) {
    return NextResponse.json({ ok: false, error: 'Inicia sesión para continuar.' }, { status: 401 });
  }

  const localVault = store.vaults[session.id];
  if (localVault && typeof localVault === 'object') {
    return NextResponse.json({ ok: true, source: 'server', vault: localVault });
  }

  const cloudVault = await fetchVaultFromSupabase(session.id);
  if (cloudVault) {
    writeRealtimeStore({ vaults: { ...store.vaults, [session.id]: cloudVault } });
    return NextResponse.json({ ok: true, source: 'supabase', vault: cloudVault });
  }

  return NextResponse.json({ ok: true, source: 'empty', vault: null });
}

/**
 * PUT /api/vault — Persiste la bóveda del usuario autenticado en el servidor y Supabase.
 */
export async function PUT(request: NextRequest) {
  const store = readRealtimeStore();
  const session = resolveRealtimeSession(request, store);
  if (!session) {
    return NextResponse.json({ ok: false, error: 'Inicia sesión para continuar.' }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as { vault?: Record<string, unknown> } | null;
  if (!body?.vault || typeof body.vault !== 'object') {
    return NextResponse.json({ ok: false, error: 'Datos de bóveda inválidos.' }, { status: 400 });
  }

  const updated = writeRealtimeStore({
    vaults: { ...store.vaults, [session.id]: body.vault },
  });
  const supabaseSync = await syncMutationToSupabase(
    'vault_updated',
    { userId: session.id, cleared: false },
    updated,
  );

  return NextResponse.json({ ok: true, supabaseSync });
}
