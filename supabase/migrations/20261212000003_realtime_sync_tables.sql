-- =============================================================================
-- FinanceFlow V3 — Migración Tablas de Sincronización en Tiempo Real (SSE + MCP)
-- Cumple Regla 8 de CLAUDE.md: toda tabla nueva incluye RLS y políticas en la misma migración.
-- =============================================================================

-- 1. Catálogo extensible de roles dinámicos (complementa public.roles)
create table if not exists public.ff_roles (
  code text primary key check (code ~ '^[a-z0-9_-]{2,40}$'),
  name text not null,
  short_label text not null,
  description text not null default '',
  accent_hex text not null default '#be123c',
  allowed_modules text[] not null default array['dashboard']::text[],
  is_custom boolean not null default true,
  updated_at timestamptz not null default now()
);

alter table public.ff_roles enable row level security;

create policy "ff_roles_select_authenticated"
  on public.ff_roles
  for select
  to authenticated
  using (true);

create policy "ff_roles_write_admin_only"
  on public.ff_roles
  for all
  to authenticated
  using (public.has_role('admin'))
  with check (public.has_role('admin'));

-- 2. Directorio de usuarios sincronizados para el panel modular de administración
create table if not exists public.ff_users (
  id text primary key,
  email text not null unique,
  full_name text not null,
  provider text not null default 'google',
  is_cloud_synced boolean not null default true,
  roles text[] not null default array['user']::text[],
  status text not null default 'active' check (status in ('active', 'suspended')),
  city text not null default 'Medellín, CO',
  updated_at timestamptz not null default now()
);

create index if not exists idx_ff_users_email on public.ff_users(email);

alter table public.ff_users enable row level security;

create policy "ff_users_select_own_or_admin"
  on public.ff_users
  for select
  to authenticated
  using (
    id = auth.uid()::text
    or public.has_role('admin')
    or public.has_role('auditor')
    or public.has_role('support')
  );

create policy "ff_users_write_admin_only"
  on public.ff_users
  for all
  to authenticated
  using (public.has_role('admin'))
  with check (public.has_role('admin'));

-- 3. Estado sincronizado del bus en tiempo real (solo accesible por administradores)
create table if not exists public.financeflow_realtime_state (
  id text primary key default 'global',
  users_json jsonb not null default '[]'::jsonb,
  custom_roles_json jsonb not null default '[]'::jsonb,
  role_module_matrix_json jsonb not null default '{}'::jsonb,
  audit_logs_json jsonb not null default '[]'::jsonb,
  vaults_by_user_id_json jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.financeflow_realtime_state enable row level security;

create policy "realtime_state_admin_only"
  on public.financeflow_realtime_state
  for all
  to authenticated
  using (public.has_role('admin'))
  with check (public.has_role('admin'));
