# ADR-06: Saldos y progreso de metas derivados mediante vistas SQL

- **Estado:** Aceptado
- **Fecha:** 2026-10-24

## Contexto
Guardar columnas mutables como `current_balance` en `accounts` o `current_amount` en `goals` provoca desincronizaciones ante ediciones, borrados lógicos o reintentos de red.

## Decisión
- El saldo de cada cuenta se calcula en la vista `account_balances` (`with (security_invoker = true)`) como `opening_balance_minor + coalesce(sum(entries.amount_minor) filter (where transactions.deleted_at is null), 0)`.
- El progreso de una meta de ahorro se calcula en la vista `goal_progress` sumando los saldos de los bolsillos asociados en `goal_accounts`.
- Para series históricas de patrimonio se usa la tabla `snapshots` mensual.

## Alternativas descartadas
- Actualizar `current_balance` manualmente desde la aplicación en cada movimiento.
