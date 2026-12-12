# ADR-11: Borrado lógico (deleted_at) y control de versión (version)

- **Estado:** Aceptado
- **Fecha:** 2026-10-24

## Contexto
Permitir "deshacer" tras eliminar un movimiento y soportar sincronización entre dispositivos exige conservar la traza de eliminación y detectar ediciones concurrentes.

## Decisión
Las tablas sincronizables (`accounts`, `transactions`, `budgets`, `goals`, `recurring_rules`) incluyen `deleted_at timestamptz` y `version int not null default 1` incrementado automáticamente por trigger en cada `update`. Las vistas de saldos e indicadores filtran `where deleted_at is null`.

## Alternativas descartadas
- Borrado físico inmediato (`DELETE FROM transactions`) en operaciones cotidianas del usuario.
