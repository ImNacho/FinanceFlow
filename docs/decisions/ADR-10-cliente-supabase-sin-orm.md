# ADR-10: Cliente oficial de Supabase con tipos generados (sin ORM)

- **Estado:** Aceptado
- **Fecha:** 2026-10-24

## Contexto
El uso de ORMs tradicionales con una cadena de conexión directa al pooler de PostgreSQL utiliza un rol administrativo y puede saltarse accidentalmente las políticas de Row Level Security (RLS).

## Decisión
Acceder a los datos exclusivamente a través del cliente oficial `@supabase/supabase-js` / `@supabase/ssr` con el JWT del usuario autenticado y tipos TypeScript estrictos generados desde el esquema.

## Alternativas descartadas
- Prisma o Drizzle conectados con credenciales de superusuario en rutas de servidor.
