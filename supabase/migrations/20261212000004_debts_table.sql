-- =============================================================================
-- FinanceFlow V3 — Tabla de Deudas (A quién le debes y quién te debe) con RLS
-- =============================================================================

create table if not exists public.debts (
  id                     uuid primary key,
  user_id                uuid not null default auth.uid() references auth.users on delete cascade,
  direction              text not null check (direction in ('i_owe', 'owed_to_me')),
  counterparty           text not null check (char_length(counterparty) between 1 and 120),
  description            text not null default '' check (char_length(description) <= 240),
  principal_minor        bigint not null check (principal_minor > 0),
  paid_minor             bigint not null default 0 check (paid_minor >= 0),
  monthly_payment_minor  bigint not null default 0 check (monthly_payment_minor >= 0),
  due_day                int not null default 15 check (due_day between 1 and 31),
  metadata               jsonb not null default '{}'::jsonb,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  deleted_at             timestamptz,
  version                int not null default 1
);

create index if not exists idx_debts_user on public.debts (user_id) where deleted_at is null;

create or replace trigger trg_debts_updated_at
  before update on public.debts
  for each row execute function public.handle_updated_at_and_version();

alter table public.debts enable row level security;

create policy debts_owner_all on public.debts
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
