-- =============================================================================
-- FinanceFlow V3 — Migración RBAC Multi-Rol (1 Usuario -> Múltiples Roles N:M)
-- =============================================================================

-- 1. Catálogo de Roles del Sistema
create table if not exists public.roles (
  code text primary key check (code ~ '^[a-z_]+$'),
  name text not null,
  description text not null,
  is_system boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.roles enable row level security;

-- Todos los usuarios autenticados pueden leer el catálogo de roles
create policy "roles_select_authenticated"
  on public.roles
  for select
  to authenticated
  using (true);

-- Semilla de roles oficiales de FinanceFlow V3
insert into public.roles (code, name, description, is_system)
values
  ('admin', 'Administrador', 'Control total del panel de administración, usuarios, asignación de roles y parámetros globales.', true),
  ('auditor', 'Auditor / Compliance', 'Supervisión de cumplimiento Ley 1581, bitácora de auditoría y métricas agregadas sin exponer datos privados.', true),
  ('support', 'Soporte y Operaciones', 'Asistencia a usuarios, verificación de estado de cuenta e importaciones.', true),
  ('premium', 'Usuario Pro / VIP', 'Acceso a múltiples bolsillos protegidos, simulador financiero avanzado y automatizaciones.', true),
  ('user', 'Usuario Personal', 'Acceso estándar a su bóveda financiera personal aislada por RLS.', true)
on conflict (code) do update
  set name = excluded.name,
      description = excluded.description;

-- 2. Tabla puente N:M (Un usuario puede tener múltiples roles simultáneamente)
create table if not exists public.user_roles (
  user_id uuid not null references auth.users(id) on delete cascade,
  role_code text not null references public.roles(code) on delete restrict,
  assigned_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (user_id, role_code)
);

create index if not exists idx_user_roles_user_id on public.user_roles(user_id);
create index if not exists idx_user_roles_role_code on public.user_roles(role_code);

alter table public.user_roles enable row level security;

-- Función auxiliar SECURITY DEFINER para verificar si el usuario actual posee un rol específico
create or replace function public.has_role(check_role text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.user_roles
    where user_id = auth.uid()
      and role_code = check_role
  );
$$;

-- Función para obtener todos los roles activos del usuario autenticado
create or replace function public.get_my_roles()
returns text[]
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(array_agg(role_code order by role_code), array['user']::text[])
  from public.user_roles
  where user_id = auth.uid();
$$;

-- Políticas RLS sobre user_roles:
-- a) Cada usuario puede ver sus propios roles, y los administradores/auditores pueden ver todos.
create policy "user_roles_select_own_or_admin"
  on public.user_roles
  for select
  to authenticated
  using (
    user_id = auth.uid()
    or public.has_role('admin')
    or public.has_role('auditor')
  );

-- b) Solo los administradores pueden asignar nuevos roles a los usuarios.
create policy "user_roles_insert_admin_only"
  on public.user_roles
  for insert
  to authenticated
  with check (public.has_role('admin'));

-- c) Solo los administradores pueden revocar roles.
create policy "user_roles_delete_admin_only"
  on public.user_roles
  for delete
  to authenticated
  using (public.has_role('admin'));

-- 3. Bitácora de Auditoría de Roles (Audit Log)
create table if not exists public.role_audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid references auth.users(id) on delete set null,
  target_user_email text not null,
  action text not null check (action in ('role_added', 'role_removed', 'user_status_changed', 'user_created')),
  role_code text,
  details text,
  created_at timestamptz not null default now()
);

alter table public.role_audit_logs enable row level security;

create policy "role_audit_logs_select_admin_or_auditor"
  on public.role_audit_logs
  for select
  to authenticated
  using (public.has_role('admin') or public.has_role('auditor'));

create policy "role_audit_logs_insert_admin"
  on public.role_audit_logs
  for insert
  to authenticated
  with check (public.has_role('admin'));
