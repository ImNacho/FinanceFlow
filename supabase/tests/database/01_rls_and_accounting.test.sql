-- =============================================================================
-- FinanceFlow V3 — Pruebas pgTAP de Aislamiento RLS y Modelo Contable
-- =============================================================================
begin;

select plan(12);

-- 1. Crear dos usuarios de prueba (Usuario A y Usuario B)
insert into auth.users (id, email, raw_user_meta_data)
values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'usuario.a@financeflow.co', '{"full_name":"Usuario A"}'::jsonb),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'usuario.b@financeflow.co', '{"full_name":"Usuario B"}'::jsonb);

-- Autenticar como Usuario A
set local role authenticated;
set local "request.jwt.claim.sub" = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

-- 2. Usuario A crea dos cuentas: Bancolombia ($1.000.000 = 100000000 minor) y Nequi ($0)
insert into public.accounts (id, name, type, institution, opening_balance_minor, opening_date)
values
  ('11111111-1111-1111-1111-111111111111', 'Bancolombia Ahorros', 'bank', 'Bancolombia', 100000000, '2026-10-01'),
  ('22222222-2222-2222-2222-222222222222', 'Nequi', 'wallet', 'Nequi', 0, '2026-10-01');

select is(
  (select balance_minor from public.account_balances where account_id = '11111111-1111-1111-1111-111111111111'),
  100000000::bigint,
  'El saldo inicial de Bancolombia debe ser 100.000.000 minor ($1.000.000 COP)'
);

-- 3. Usuario A registra un gasto de $42.500 (4250000 minor)
select public.create_transaction(
  '33333333-3333-3333-3333-333333333333'::uuid,
  'expense'::public.txn_kind,
  '11111111-1111-1111-1111-111111111111'::uuid,
  4250000::bigint,
  '2026-10-10'::date,
  'Almuerzo Corrientazo'
);

select is(
  (select balance_minor from public.account_balances where account_id = '11111111-1111-1111-1111-111111111111'),
  95750000::bigint,
  'El gasto descuenta exactamente 4.250.000 minor del saldo derivado'
);

-- 4. Idempotencia: reintentar create_transaction con el mismo UUID no duplica el movimiento
select public.create_transaction(
  '33333333-3333-3333-3333-333333333333'::uuid,
  'expense'::public.txn_kind,
  '11111111-1111-1111-1111-111111111111'::uuid,
  4250000::bigint,
  '2026-10-10'::date,
  'Almuerzo Corrientazo'
);

select is(
  (select balance_minor from public.account_balances where account_id = '11111111-1111-1111-1111-111111111111'),
  95750000::bigint,
  'Reintentar create_transaction con el mismo ID es idempotente'
);

-- 5. Transferencia Bancolombia -> Nequi por $500.000 (50000000 minor)
select public.create_transfer(
  '44444444-4444-4444-4444-444444444444'::uuid,
  '11111111-1111-1111-1111-111111111111'::uuid,
  '22222222-2222-2222-2222-222222222222'::uuid,
  50000000::bigint,
  '2026-10-12'::date,
  'Paso a Nequi'
);

select is(
  (select sum(amount_minor) from public.entries where transaction_id = '44444444-4444-4444-4444-444444444444'),
  0::bigint,
  'Los asientos de una transferencia suman exactamente cero'
);

select is(
  (select (get_dashboard_summary('2026-10-01'::date, '2026-10-31'::date)->>'monthly_expense_minor')::bigint),
  4250000::bigint,
  'La transferencia NO se suma a los gastos del mes'
);

-- 6. Cambiar a Usuario B y verificar aislamiento RLS total
set local "request.jwt.claim.sub" = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

select is(
  (select count(*)::int from public.accounts),
  0,
  'Usuario B no puede ver las cuentas de Usuario A'
);

select is(
  (select count(*)::int from public.transactions),
  0,
  'Usuario B no puede ver las transacciones de Usuario A'
);

select is(
  (select count(*)::int from public.entries),
  0,
  'Usuario B no puede ver los asientos de Usuario A'
);

select is(
  (select count(*)::int from public.account_balances),
  0,
  'Usuario B no puede ver los saldos derivados de Usuario A en account_balances'
);

-- 7. Usuario B intenta crear una transacción propia pero colgando el asiento en la cuenta de Usuario A
insert into public.accounts (id, name, type, opening_balance_minor, opening_date)
values ('55555555-5555-5555-5555-555555555555', 'Efectivo B', 'cash', 0, '2026-10-01');

select throws_ok(
  $$
    select public.create_transaction(
      '66666666-6666-6666-6666-666666666666'::uuid,
      'expense'::public.txn_kind,
      '11111111-1111-1111-1111-111111111111'::uuid,
      1000000::bigint,
      '2026-10-15'::date,
      'Ataque de llave foránea a cuenta ajena'
    )
  $$,
  null,
  'RLS en entries bloquea insertar un asiento apuntando a la cuenta de otro usuario'
);

-- 8. Volver a Usuario A y probar borrado lógico (deleted_at)
set local "request.jwt.claim.sub" = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

update public.transactions
   set deleted_at = now()
 where id = '33333333-3333-3333-3333-333333333333';

select is(
  (select balance_minor from public.account_balances where account_id = '11111111-1111-1111-1111-111111111111'),
  50000000::bigint,
  'Al aplicar borrado lógico al gasto, el saldo derivado se recalcula automáticamente'
);

select is(
  (select version from public.transactions where id = '33333333-3333-3333-3333-333333333333'),
  2,
  'El trigger incrementa automáticamente version al actualizar la fila'
);

select * from finish();
rollback;
