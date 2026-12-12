# ADR-07: Escrituras multi-fila en RPCs PostgreSQL y cálculos puros en packages/core

- **Estado:** Aceptado
- **Fecha:** 2026-10-24

## Contexto
Las operaciones que insertan una transacción y uno o más asientos (`entries`), o confirman una importación completa (`commit_import`), requieren atomicidad transaccional en la base de datos.

## Decisión
- Toda escritura que abarque múltiples tablas o filas relacionadas (`create_transaction`, `create_transfer`, `commit_import`) se ejecuta mediante funciones PostgreSQL (RPC) con `security invoker` (o `security definer` con `set search_path = ''` y validación de `auth.uid()`).
- Los cálculos financieros, proyecciones, deduplicación y reglas de fechas son funciones puras en `packages/core`, cubiertas por pruebas unitarias sin necesidad de red.

## Alternativas descartadas
- Ejecutar múltiples `insert` secuenciales desde el cliente React sin transacción atómica.
