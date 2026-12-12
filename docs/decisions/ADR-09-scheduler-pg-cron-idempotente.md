# ADR-09: Tareas programadas con pg_cron, Edge Functions y bandeja de salida idempotente

- **Estado:** Aceptado
- **Fecha:** 2026-10-24

## Contexto
Los recordatorios de quincena, extractos y vencimientos no deben duplicarse si el planificador se ejecuta más de una vez.

## Decisión
- Una única Edge Function `scheduler`, invocada cada 15 minutos por `pg_cron`, materializa las `occurrences` de los próximos 60 días (índice único `(rule_id, due_on)`) e inserta en `notifications` usando `dedupe_key = tipo:rule_id:due_on` con `on conflict do nothing`.
- Cada ejecución queda registrada en la tabla técnica `job_runs`.

## Alternativas descartadas
- Cron acoplado al servidor de Next.js o sin clave de deduplicación en base de datos.
