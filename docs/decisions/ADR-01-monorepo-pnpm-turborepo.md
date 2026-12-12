# ADR-01: Monorepo con pnpm workspaces y Turborepo

- **Estado:** Aceptado
- **Fecha:** 2026-10-24

## Contexto
La especificación V2 presentaba dos estructuras de carpetas incompatibles (`app/` en la raíz frente a un monorepo con `apps/web`), lo que obligaba a una migración costosa a mitad del proyecto cuando se incorporara la aplicación móvil en Expo.

## Decisión
Adoptar desde el día 1 un monorepo mínimo gestionado con **pnpm workspaces** y **Turborepo** con la siguiente estructura:
- `apps/web`: Cliente Next.js (App Router, responsive + PWA).
- `packages/core`: Lógica financiera pura, dinero, fechas, módulo regional Colombia (`regions/co`), adaptadores de importación, clasificación y esquemas Zod.
- `supabase/`: Migraciones SQL, funciones RPC, políticas RLS, semillas y pruebas pgTAP.
- `docs/`: Especificación técnica (`spec.md`) y registro de decisiones de arquitectura (`decisions/`).

## Alternativas descartadas
- Repositorio único sin paquetes (obliga a migrar después).
- 7 paquetes desde el día 1 (sobreingeniería innecesaria para el MVP).
