# ADR-08: UUIDs generados en el cliente e inserción idempotente

- **Estado:** Aceptado
- **Fecha:** 2026-10-24

## Contexto
En conexiones móviles inestables o con cola offline, reintentar una petición sin identificador determinista duplica registros financieros.

## Decisión
- Las entidades creadas por el usuario (`accounts`, `transactions`, `goals`, `budgets`, `recurring_rules`) reciben un `id uuid` generado en el cliente (`crypto.randomUUID()`).
- Las escrituras e importaciones emplean claves únicas (`id`, `dedupe_hash`, `dedupe_key`) y cláusulas `on conflict do nothing` para garantizar idempotencia.

## Alternativas descartadas
- IDs autoincrementales generados únicamente en el servidor.
