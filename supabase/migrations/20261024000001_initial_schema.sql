-- =============================================================================
-- FinanceFlow V3 — Migración Inicial Completa
-- Modelo de dominio de partida doble ligera, RLS estricto, vistas derivadas y RPCs
-- =============================================================================

create extension if not exists "pgcrypto";

-- -----------------------------------------------------------------------------
-- 1. Tipos enumerados (Enums)
-- -----------------------------------------------------------------------------
create type account_type as enum (
  'bank',
  'wallet',
  'cash',
  'pocket',
  'investment',
  'credit_card',
  'loan'
);

create type txn_kind as enum (
  'income',
  'expense',
  'transfer',
  'adjustment',
  'opening_balance'
);

create type category_kind as enum (
  'income',
  'expense',
  'system'
);

create type review_status as enum (
  'ok',
  'needs_review',
  'unusual'
);

create type recurring_kind as enum (
  'payday',
  'subscription',
  'installment',
  'debt_payment',
  'statement_reminder',
  'custom'
);

create type occurrence_status as enum (
  'expected',
  'matched',
  'skipped'
);

create type goal_status as enum (
  'active',
  'completed',
  'cancelled'
);

create type import_status as enum (
  'pending',
  'committed',
  'failed',
  'purged'
);

create type rule_origin as enum (
  'system',
  'user',
  'ai'
);

create type match_type as enum (
  'contains',
  'exact',
  'starts_with',
  'regex'
);

-- -----------------------------------------------------------------------------
-- 2. Trigger genérico de updated_at y version (ADR-11)
-- -----------------------------------------------------------------------------
create or replace function public.handle_updated_at_and_version()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at := now();
  new.version := coalesce(old.version, 1) + 1;
  return new;
end;
$$;

create or replace function public.handle_updated_at_only()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- 3. Tabla: profiles
-- -----------------------------------------------------------------------------
create table public.profiles (
  id                uuid primary key references auth.users on delete cascade,
  full_name         text check (char_length(full_name) <= 120),
  locale            text not null default 'es-CO' check (char_length(locale) <= 10),
  timezone          text not null default 'America/Bogota' check (char_length(timezone) <= 64),
  currency          char(3) not null default 'COP',
  employment_type   text not null default 'employee' check (employment_type in ('employee', 'independent', 'mixed')),
  safety_buffer_bps int not null default 1000 check (safety_buffer_bps between 0 and 10000),
  data_consent_at   timestamptz,
  ai_consent_at     timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.handle_updated_at_only();

alter table public.profiles enable row level security;

create policy profiles_owner_all on public.profiles
  for all to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- Crear perfil automáticamente al registrarse un usuario en auth.users
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, data_consent_at)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', ''),
    now()
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- -----------------------------------------------------------------------------
-- 4. Tabla: accounts (incluye bolsillos con parent_account_id)
-- -----------------------------------------------------------------------------
create table public.accounts (
  id                    uuid primary key,
  user_id               uuid not null default auth.uid() references auth.users on delete cascade,
  name                  text not null check (char_length(name) between 1 and 80),
  type                  account_type not null,
  parent_account_id     uuid references public.accounts(id) on delete restrict,
  institution           text check (char_length(institution) <= 80),
  currency              char(3) not null default 'COP',
  opening_balance_minor bigint not null default 0,
  opening_date          date not null default current_date,
  is_reserved           boolean not null default false,
  is_gmf_exempt         boolean not null default false,
  include_in_net_worth  boolean not null default true,
  archived_at           timestamptz,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  deleted_at            timestamptz,
  version               int not null default 1,
  constraint chk_pocket_parent check (
    (type = 'pocket' and parent_account_id is not null)
    or (type <> 'pocket')
  )
);

create index idx_accounts_user on public.accounts (user_id) where deleted_at is null;
create index idx_accounts_parent on public.accounts (parent_account_id) where parent_account_id is not null;

create trigger trg_accounts_updated_at
  before update on public.accounts
  for each row execute function public.handle_updated_at_and_version();

alter table public.accounts enable row level security;

create policy accounts_owner_all on public.accounts
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and (
      parent_account_id is null
      or exists (
        select 1 from public.accounts p
        where p.id = parent_account_id and p.user_id = (select auth.uid())
      )
    )
  );

-- -----------------------------------------------------------------------------
-- 5. Tablas: credit_card_details y loan_details
-- -----------------------------------------------------------------------------
create table public.credit_card_details (
  account_id         uuid primary key references public.accounts(id) on delete cascade,
  user_id            uuid not null default auth.uid() references auth.users on delete cascade,
  credit_limit_minor bigint not null check (credit_limit_minor >= 0),
  closing_day        int not null check (closing_day between 1 and 31),
  due_day            int not null check (due_day between 1 and 31),
  interest_rate_ea   numeric(7,4) check (interest_rate_ea >= 0),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

create trigger trg_credit_card_details_updated_at
  before update on public.credit_card_details
  for each row execute function public.handle_updated_at_only();

alter table public.credit_card_details enable row level security;

create policy credit_card_details_owner_all on public.credit_card_details
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.accounts a
      where a.id = account_id and a.user_id = (select auth.uid())
    )
  );

create table public.loan_details (
  account_id       uuid primary key references public.accounts(id) on delete cascade,
  user_id          uuid not null default auth.uid() references auth.users on delete cascade,
  lender           text not null check (char_length(lender) <= 100),
  principal_minor  bigint not null check (principal_minor > 0),
  interest_rate_ea numeric(7,4) check (interest_rate_ea >= 0),
  starts_on        date not null,
  ends_on          date,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create trigger trg_loan_details_updated_at
  before update on public.loan_details
  for each row execute function public.handle_updated_at_only();

alter table public.loan_details enable row level security;

create policy loan_details_owner_all on public.loan_details
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.accounts a
      where a.id = account_id and a.user_id = (select auth.uid())
    )
  );

-- -----------------------------------------------------------------------------
-- 6. Tabla: categories (globales de sistema + personalizadas por usuario)
-- -----------------------------------------------------------------------------
create table public.categories (
  id         uuid primary key,
  user_id    uuid references auth.users on delete cascade,
  parent_id  uuid references public.categories(id) on delete set null,
  kind       category_kind not null,
  name       text not null check (char_length(name) between 1 and 60),
  slug       text not null check (char_length(slug) between 1 and 60),
  icon       text not null default 'tag' check (char_length(icon) <= 40),
  color      text not null default '#0f766e' check (char_length(color) <= 20),
  is_system  boolean not null default false,
  created_at timestamptz not null default now(),
  constraint chk_system_category check (
    (is_system = true and user_id is null)
    or (is_system = false and user_id is not null)
  )
);

create index idx_categories_user on public.categories (user_id);
create index idx_categories_parent on public.categories (parent_id);

alter table public.categories enable row level security;

create policy categories_select_system_or_owner on public.categories
  for select to authenticated
  using (is_system = true or user_id = (select auth.uid()));

create policy categories_insert_owner on public.categories
  for insert to authenticated
  with check (is_system = false and user_id = (select auth.uid()));

create policy categories_update_owner on public.categories
  for update to authenticated
  using (is_system = false and user_id = (select auth.uid()))
  with check (is_system = false and user_id = (select auth.uid()));

create policy categories_delete_owner on public.categories
  for delete to authenticated
  using (is_system = false and user_id = (select auth.uid()));

-- -----------------------------------------------------------------------------
-- 7. Tabla: imports (extractos importados)
-- -----------------------------------------------------------------------------
create table public.imports (
  id                             uuid primary key,
  user_id                        uuid not null default auth.uid() references auth.users on delete cascade,
  account_id                     uuid not null references public.accounts(id) on delete cascade,
  source                         text not null check (char_length(source) <= 60),
  file_name                      text not null check (char_length(file_name) <= 255),
  file_sha256                    text not null check (char_length(file_sha256) = 64),
  storage_path                   text,
  period_start                   date,
  period_end                     date,
  status                         import_status not null default 'pending',
  total_rows                     int not null default 0,
  imported_rows                  int not null default 0,
  duplicate_rows                 int not null default 0,
  unclassified_rows              int not null default 0,
  statement_ending_balance_minor bigint,
  purged_at                      timestamptz,
  created_at                     timestamptz not null default now()
);

create index idx_imports_user_account on public.imports (user_id, account_id);
create index idx_imports_sha256 on public.imports (user_id, file_sha256);

alter table public.imports enable row level security;

create policy imports_owner_all on public.imports
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.accounts a
      where a.id = account_id and a.user_id = (select auth.uid())
    )
  );

-- -----------------------------------------------------------------------------
-- 8. Tablas núcleo: transactions y entries (partida doble ligera)
-- -----------------------------------------------------------------------------
create table public.transactions (
  id                  uuid primary key,
  user_id             uuid not null default auth.uid() references auth.users on delete cascade,
  kind                txn_kind not null,
  booked_on           date not null,
  occurred_at         timestamptz,
  description         text not null check (char_length(description) between 1 and 200),
  merchant_normalized text check (char_length(merchant_normalized) <= 120),
  category_id         uuid references public.categories(id) on delete set null,
  source              text not null default 'manual' check (source in ('manual', 'import', 'recurring')),
  import_id           uuid references public.imports(id) on delete set null,
  dedupe_hash         text check (char_length(dedupe_hash) <= 128),
  review_status       review_status not null default 'ok',
  notes               text check (char_length(notes) <= 500),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  deleted_at          timestamptz,
  version             int not null default 1
);

create unique index idx_transactions_dedupe on public.transactions (user_id, dedupe_hash)
  where dedupe_hash is not null and deleted_at is null;

create index idx_transactions_user_booked on public.transactions (user_id, booked_on desc, id desc)
  where deleted_at is null;

create index idx_transactions_category on public.transactions (user_id, category_id)
  where deleted_at is null;

create trigger trg_transactions_updated_at
  before update on public.transactions
  for each row execute function public.handle_updated_at_and_version();

alter table public.transactions enable row level security;

create policy owner_all on public.transactions
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create table public.entries (
  id             uuid primary key default gen_random_uuid(),
  transaction_id uuid not null references public.transactions(id) on delete cascade,
  user_id        uuid not null default auth.uid() references auth.users on delete cascade,
  account_id     uuid not null references public.accounts(id) on delete restrict,
  amount_minor   bigint not null check (amount_minor <> 0)
);

create index idx_entries_account on public.entries (account_id);
create index idx_entries_transaction on public.entries (transaction_id);

-- RLS: Impide colgar asientos en la cuenta o transacción de OTRO usuario (Sección 6 y 11)
alter table public.entries enable row level security;

create policy owner_all on public.entries
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.accounts a
      where a.id = account_id and a.user_id = (select auth.uid())
    )
    and exists (
      select 1 from public.transactions t
      where t.id = transaction_id and t.user_id = (select auth.uid())
    )
  );

-- Trigger diferido para garantizar invariantes de partida doble ligera:
-- 1) Toda transacción no borrada tiene al menos un asiento.
-- 2) Toda transferencia ('transfer') tiene exactamente 2 asientos cuya suma es 0.
create or replace function public.enforce_transaction_entries_invariant()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_txn_id uuid;
  v_kind public.txn_kind;
  v_deleted_at timestamptz;
  v_entry_count int;
  v_entry_sum bigint;
begin
  if tg_table_name = 'transactions' then
    v_txn_id := coalesce(new.id, old.id);
  else
    v_txn_id := coalesce(new.transaction_id, old.transaction_id);
  end if;

  select t.kind, t.deleted_at
    into v_kind, v_deleted_at
    from public.transactions t
   where t.id = v_txn_id;

  if not found or v_deleted_at is not null then
    return null;
  end if;

  select count(*), coalesce(sum(e.amount_minor), 0)
    into v_entry_count, v_entry_sum
    from public.entries e
   where e.transaction_id = v_txn_id;

  if v_entry_count = 0 then
    raise exception 'FinanceFlow invariant violation: transaction % must have at least 1 entry', v_txn_id;
  end if;

  if v_kind = 'transfer' then
    if v_entry_count <> 2 or v_entry_sum <> 0 then
      raise exception 'FinanceFlow invariant violation: transfer % must have 2 entries summing to 0 (got count=%, sum=%)',
        v_txn_id, v_entry_count, v_entry_sum;
    end if;
  end if;

  return null;
end;
$$;

create constraint trigger trg_enforce_txn_invariant_on_txn
  after insert or update on public.transactions
  deferrable initially deferred
  for each row execute function public.enforce_transaction_entries_invariant();

create constraint trigger trg_enforce_txn_invariant_on_entries
  after insert or update or delete on public.entries
  deferrable initially deferred
  for each row execute function public.enforce_transaction_entries_invariant();

-- -----------------------------------------------------------------------------
-- 9. Tabla: installment_plans (compras a cuotas)
-- -----------------------------------------------------------------------------
create table public.installment_plans (
  id                uuid primary key,
  user_id           uuid not null default auth.uid() references auth.users on delete cascade,
  transaction_id    uuid not null references public.transactions(id) on delete cascade,
  installments      int not null check (installments between 1 and 120),
  installment_minor bigint not null check (installment_minor > 0),
  interest_rate_ea  numeric(7,4) check (interest_rate_ea >= 0),
  first_due_on      date not null,
  created_at        timestamptz not null default now()
);

alter table public.installment_plans enable row level security;

create policy installment_plans_owner_all on public.installment_plans
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- -----------------------------------------------------------------------------
-- 10. Tabla: budgets (presupuestos por categoría)
-- -----------------------------------------------------------------------------
create table public.budgets (
  id           uuid primary key,
  user_id      uuid not null default auth.uid() references auth.users on delete cascade,
  category_id  uuid not null references public.categories(id) on delete cascade,
  amount_minor bigint not null check (amount_minor > 0),
  period       text not null default 'monthly' check (period in ('monthly')),
  starts_on    date not null default current_date,
  rollover     boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  deleted_at   timestamptz,
  version      int not null default 1
);

create trigger trg_budgets_updated_at
  before update on public.budgets
  for each row execute function public.handle_updated_at_and_version();

alter table public.budgets enable row level security;

create policy budgets_owner_all on public.budgets
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- -----------------------------------------------------------------------------
-- 11. Tablas: goals y goal_accounts (metas ligadas a bolsillos)
-- -----------------------------------------------------------------------------
create table public.goals (
  id           uuid primary key,
  user_id      uuid not null default auth.uid() references auth.users on delete cascade,
  name         text not null check (char_length(name) between 1 and 80),
  target_minor bigint not null check (target_minor > 0),
  target_date  date,
  status       goal_status not null default 'active',
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  deleted_at   timestamptz,
  version      int not null default 1
);

create trigger trg_goals_updated_at
  before update on public.goals
  for each row execute function public.handle_updated_at_and_version();

alter table public.goals enable row level security;

create policy goals_owner_all on public.goals
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create table public.goal_accounts (
  goal_id    uuid not null references public.goals(id) on delete cascade,
  account_id uuid not null references public.accounts(id) on delete cascade,
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  primary key (goal_id, account_id)
);

alter table public.goal_accounts enable row level security;

create policy goal_accounts_owner_all on public.goal_accounts
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.goals g where g.id = goal_id and g.user_id = (select auth.uid()))
    and exists (select 1 from public.accounts a where a.id = account_id and a.user_id = (select auth.uid()))
  );

-- -----------------------------------------------------------------------------
-- 12. Tablas: recurring_rules y occurrences (recurrencias unificadas)
-- -----------------------------------------------------------------------------
create table public.recurring_rules (
  id                      uuid primary key,
  user_id                 uuid not null default auth.uid() references auth.users on delete cascade,
  name                    text not null check (char_length(name) between 1 and 100),
  kind                    recurring_kind not null,
  account_id              uuid references public.accounts(id) on delete set null,
  category_id             uuid references public.categories(id) on delete set null,
  schedule                jsonb not null,
  amount_minor            bigint,
  business_day_adjustment text not null default 'previous_business_day'
    check (business_day_adjustment in ('previous_business_day', 'next_business_day', 'none')),
  reminder_offset_days    int not null default 0 check (reminder_offset_days between 0 and 30),
  reminder_time           time not null default '08:00:00',
  is_active               boolean not null default true,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),
  deleted_at              timestamptz,
  version                 int not null default 1
);

create trigger trg_recurring_rules_updated_at
  before update on public.recurring_rules
  for each row execute function public.handle_updated_at_and_version();

alter table public.recurring_rules enable row level security;

create policy recurring_rules_owner_all on public.recurring_rules
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create table public.occurrences (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users on delete cascade,
  rule_id        uuid not null references public.recurring_rules(id) on delete cascade,
  due_on         date not null,
  expected_minor bigint,
  status         occurrence_status not null default 'expected',
  transaction_id uuid references public.transactions(id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (rule_id, due_on)
);

create index idx_occurrences_user_due on public.occurrences (user_id, due_on);

create trigger trg_occurrences_updated_at
  before update on public.occurrences
  for each row execute function public.handle_updated_at_only();

alter table public.occurrences enable row level security;

create policy occurrences_owner_all on public.occurrences
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.recurring_rules r
      where r.id = rule_id and r.user_id = (select auth.uid())
    )
  );

-- -----------------------------------------------------------------------------
-- 13. Tabla: classification_rules
-- -----------------------------------------------------------------------------
create table public.classification_rules (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid references auth.users on delete cascade,
  pattern     text not null check (char_length(pattern) between 1 and 120),
  match_type  match_type not null default 'contains',
  category_id uuid not null references public.categories(id) on delete cascade,
  priority    int not null default 100,
  origin      rule_origin not null default 'user',
  hits        int not null default 0 check (hits >= 0),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint chk_system_classification_rule check (
    (origin = 'system' and user_id is null)
    or (origin <> 'system' and user_id is not null)
  )
);

create index idx_classification_rules_user on public.classification_rules (user_id, priority desc);

alter table public.classification_rules enable row level security;

create policy classification_rules_select on public.classification_rules
  for select to authenticated
  using (origin = 'system' or user_id = (select auth.uid()));

create policy classification_rules_modify_owner on public.classification_rules
  for all to authenticated
  using (origin <> 'system' and user_id = (select auth.uid()))
  with check (origin <> 'system' and user_id = (select auth.uid()));

-- -----------------------------------------------------------------------------
-- 14. Tablas de notificaciones, snapshots, audit_log y job_runs
-- -----------------------------------------------------------------------------
create table public.notification_preferences (
  user_id     uuid not null default auth.uid() references auth.users on delete cascade,
  type        text not null check (char_length(type) <= 50),
  channel     text not null check (channel in ('in_app', 'push', 'email')),
  enabled     boolean not null default true,
  quiet_hours jsonb not null default '{"start":"21:00","end":"07:00"}'::jsonb,
  updated_at  timestamptz not null default now(),
  primary key (user_id, type, channel)
);

alter table public.notification_preferences enable row level security;

create policy notification_preferences_owner_all on public.notification_preferences
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create table public.push_subscriptions (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users on delete cascade,
  device_id    text not null check (char_length(device_id) <= 120),
  platform     text not null check (platform in ('web', 'ios', 'android')),
  endpoint     text not null,
  keys         jsonb,
  last_seen_at timestamptz not null default now(),
  revoked_at   timestamptz,
  created_at   timestamptz not null default now()
);

alter table public.push_subscriptions enable row level security;

create policy push_subscriptions_owner_all on public.push_subscriptions
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create table public.notifications (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users on delete cascade,
  type          text not null check (char_length(type) <= 50),
  title         text not null check (char_length(title) <= 140),
  body          text not null check (char_length(body) <= 500),
  deep_link     text not null check (char_length(deep_link) <= 255),
  dedupe_key    text not null check (char_length(dedupe_key) <= 140),
  scheduled_for timestamptz not null default now(),
  sent_at       timestamptz,
  read_at       timestamptz,
  dismissed_at  timestamptz,
  created_at    timestamptz not null default now(),
  unique (user_id, dedupe_key)
);

create index idx_notifications_user_unread on public.notifications (user_id, scheduled_for desc)
  where dismissed_at is null;

alter table public.notifications enable row level security;

create policy notifications_owner_all on public.notifications
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create table public.snapshots (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null default auth.uid() references auth.users on delete cascade,
  month             date not null,
  assets_minor      bigint not null default 0,
  liabilities_minor bigint not null default 0,
  net_worth_minor   bigint not null default 0,
  income_minor      bigint not null default 0,
  expense_minor     bigint not null default 0,
  created_at        timestamptz not null default now(),
  unique (user_id, month)
);

alter table public.snapshots enable row level security;

create policy snapshots_owner_all on public.snapshots
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create table public.audit_log (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  event_type text not null check (char_length(event_type) <= 80),
  metadata   jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.audit_log enable row level security;

create policy audit_log_owner_select_insert on public.audit_log
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create table public.job_runs (
  id              uuid primary key default gen_random_uuid(),
  job_name        text not null,
  started_at      timestamptz not null default now(),
  finished_at     timestamptz,
  status          text not null default 'running' check (status in ('running', 'succeeded', 'failed')),
  processed_count int not null default 0,
  error_message   text
);

alter table public.job_runs enable row level security;
-- job_runs solo es accesible vía service_role (Edge Functions / administración)

-- -----------------------------------------------------------------------------
-- 15. Vistas derivadas (ADR-06: nunca se editan saldos a mano)
-- -----------------------------------------------------------------------------
create or replace view public.account_balances with (security_invoker = true) as
select
  a.id as account_id,
  a.user_id,
  a.name,
  a.type,
  a.parent_account_id,
  a.is_reserved,
  a.is_gmf_exempt,
  a.include_in_net_worth,
  a.opening_balance_minor
    + coalesce(sum(e.amount_minor) filter (where t.deleted_at is null), 0)::bigint as balance_minor
from public.accounts a
left join public.entries e      on e.account_id = a.id
left join public.transactions t on t.id = e.transaction_id
where a.deleted_at is null
group by a.id;

create or replace view public.goal_progress with (security_invoker = true) as
select
  g.id as goal_id,
  g.user_id,
  g.name,
  g.target_minor,
  g.target_date,
  g.status,
  coalesce(sum(ab.balance_minor), 0)::bigint as current_minor,
  case
    when g.target_minor > 0 then
      least(100, greatest(0, round((coalesce(sum(ab.balance_minor), 0)::numeric / g.target_minor::numeric) * 100, 1)))
    else 0
  end as progress_pct
from public.goals g
left join public.goal_accounts ga   on ga.goal_id = g.id
left join public.account_balances ab on ab.account_id = ga.account_id
where g.deleted_at is null
group by g.id;

-- -----------------------------------------------------------------------------
-- 16. Funciones RPC atómicas con security invoker (ADR-07 y ADR-08)
-- -----------------------------------------------------------------------------

-- Crear ingreso, gasto o ajuste con su asiento en una sola operación idempotente
create or replace function public.create_transaction(
  p_id                  uuid,
  p_kind                public.txn_kind,
  p_account_id          uuid,
  p_amount_minor        bigint,
  p_booked_on           date,
  p_description         text,
  p_category_id         uuid default null,
  p_merchant_normalized text default null,
  p_source              text default 'manual',
  p_dedupe_hash         text default null,
  p_notes               text default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_signed_amount bigint;
  v_inserted_id uuid;
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;

  if p_kind = 'transfer' then
    raise exception 'Use create_transfer for transfer transactions';
  end if;

  if p_amount_minor = 0 then
    raise exception 'Amount cannot be zero';
  end if;

  if p_kind = 'expense' then
    v_signed_amount := -abs(p_amount_minor);
  elsif p_kind = 'income' then
    v_signed_amount := abs(p_amount_minor);
  else
    v_signed_amount := p_amount_minor;
  end if;

  insert into public.transactions (
    id,
    user_id,
    kind,
    booked_on,
    occurred_at,
    description,
    merchant_normalized,
    category_id,
    source,
    dedupe_hash,
    notes
  ) values (
    p_id,
    v_user_id,
    p_kind,
    p_booked_on,
    now(),
    p_description,
    p_merchant_normalized,
    p_category_id,
    p_source,
    p_dedupe_hash,
    p_notes
  )
  on conflict (id) do nothing
  returning id into v_inserted_id;

  if v_inserted_id is not null then
    insert into public.entries (
      transaction_id,
      user_id,
      account_id,
      amount_minor
    ) values (
      v_inserted_id,
      v_user_id,
      p_account_id,
      v_signed_amount
    );
  end if;

  return coalesce(v_inserted_id, p_id);
end;
$$;

-- Crear transferencia entre dos cuentas (incluye ahorrar en un bolsillo o pagar tarjeta)
create or replace function public.create_transfer(
  p_id              uuid,
  p_from_account_id uuid,
  p_to_account_id   uuid,
  p_amount_minor    bigint,
  p_booked_on       date,
  p_description     text default 'Transferencia entre cuentas',
  p_notes           text default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_abs_amount bigint := abs(p_amount_minor);
  v_inserted_id uuid;
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;

  if p_from_account_id = p_to_account_id then
    raise exception 'Source and destination accounts must be different';
  end if;

  if v_abs_amount <= 0 then
    raise exception 'Transfer amount must be positive';
  end if;

  insert into public.transactions (
    id,
    user_id,
    kind,
    booked_on,
    occurred_at,
    description,
    source,
    notes
  ) values (
    p_id,
    v_user_id,
    'transfer',
    p_booked_on,
    now(),
    p_description,
    'manual',
    p_notes
  )
  on conflict (id) do nothing
  returning id into v_inserted_id;

  if v_inserted_id is not null then
    insert into public.entries (transaction_id, user_id, account_id, amount_minor)
    values
      (v_inserted_id, v_user_id, p_from_account_id, -v_abs_amount),
      (v_inserted_id, v_user_id, p_to_account_id, v_abs_amount);
  end if;

  return coalesce(v_inserted_id, p_id);
end;
$$;

-- Confirmar importación de extracto en una sola transacción atómica (Sección 8)
create or replace function public.commit_import(
  p_import_id      uuid,
  p_account_id     uuid,
  p_source         text,
  p_file_name      text,
  p_file_sha256    text,
  p_rows           jsonb,
  p_ending_balance bigint default null
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_row jsonb;
  v_txn_id uuid;
  v_amount bigint;
  v_kind public.txn_kind;
  v_imported_count int := 0;
  v_duplicate_count int := 0;
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;

  insert into public.imports (
    id,
    user_id,
    account_id,
    source,
    file_name,
    file_sha256,
    status,
    total_rows,
    statement_ending_balance_minor
  ) values (
    p_import_id,
    v_user_id,
    p_account_id,
    p_source,
    p_file_name,
    p_file_sha256,
    'committed',
    jsonb_array_length(p_rows),
    p_ending_balance
  )
  on conflict (id) do nothing;

  for v_row in select * from jsonb_array_elements(p_rows)
  loop
    v_txn_id := coalesce((v_row->>'id')::uuid, gen_random_uuid());
    v_amount := (v_row->>'amount_minor')::bigint;
    v_kind := case when v_amount >= 0 then 'income'::public.txn_kind else 'expense'::public.txn_kind end;

    insert into public.transactions (
      id,
      user_id,
      kind,
      booked_on,
      description,
      merchant_normalized,
      category_id,
      source,
      import_id,
      dedupe_hash,
      review_status
    ) values (
      v_txn_id,
      v_user_id,
      v_kind,
      (v_row->>'booked_on')::date,
      v_row->>'description',
      v_row->>'merchant_normalized',
      nullif(v_row->>'category_id', '')::uuid,
      'import',
      p_import_id,
      v_row->>'dedupe_hash',
      coalesce((v_row->>'review_status')::public.review_status, 'ok'::public.review_status)
    )
    on conflict do nothing
    returning id into v_txn_id;

    if v_txn_id is not null then
      insert into public.entries (transaction_id, user_id, account_id, amount_minor)
      values (v_txn_id, v_user_id, p_account_id, v_amount);
      v_imported_count := v_imported_count + 1;
    else
      v_duplicate_count := v_duplicate_count + 1;
    end if;
  end loop;

  update public.imports
     set imported_rows = v_imported_count,
         duplicate_rows = v_duplicate_count
   where id = p_import_id and user_id = v_user_id;

  return jsonb_build_object(
    'import_id', p_import_id,
    'imported_rows', v_imported_count,
    'duplicate_rows', v_duplicate_count
  );
end;
$$;

-- Dashboard en una sola consulta SQL (Sección 12: Rendimiento)
create or replace function public.get_dashboard_summary(
  p_month_start date,
  p_month_end   date
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_liquidity bigint := 0;
  v_reserved bigint := 0;
  v_income bigint := 0;
  v_expense bigint := 0;
begin
  select
    coalesce(sum(balance_minor) filter (where type in ('bank', 'wallet', 'cash', 'pocket')), 0),
    coalesce(sum(balance_minor) filter (where type = 'pocket' and is_reserved = true), 0)
  into v_liquidity, v_reserved
  from public.account_balances
  where user_id = v_user_id;

  select
    coalesce(sum(e.amount_minor) filter (where t.kind = 'income'), 0),
    coalesce(sum(abs(e.amount_minor)) filter (where t.kind = 'expense'), 0)
  into v_income, v_expense
  from public.transactions t
  join public.entries e on e.transaction_id = t.id
  where t.user_id = v_user_id
    and t.deleted_at is null
    and t.booked_on between p_month_start and p_month_end;

  return jsonb_build_object(
    'total_liquidity_minor', v_liquidity,
    'reserved_pockets_minor', v_reserved,
    'available_to_spend_minor', v_liquidity - v_reserved,
    'monthly_income_minor', v_income,
    'monthly_expense_minor', v_expense,
    'monthly_savings_minor', v_income - v_expense
  );
end;
$$;
