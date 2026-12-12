# ADR-02: Primer cliente web responsive e instalable como PWA

- **Estado:** Aceptado
- **Fecha:** 2026-10-24

## Contexto
Construir simultáneamente Next.js web, PWA y aplicación nativa en Expo triplica el esfuerzo de interfaz antes de validar el modelo contable y el flujo diario con usuarios reales.

## Decisión
El primer cliente es **Next.js (App Router) responsive (mobile-first) e instalable como PWA** (`app/manifest.ts` + service worker). La aplicación nativa con Expo se pospone al Release 4, reutilizando íntegramente `packages/core`.

## Alternativas descartadas
- Construir web, PWA y Expo en paralelo desde el inicio.
