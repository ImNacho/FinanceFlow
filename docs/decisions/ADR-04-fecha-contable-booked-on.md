# ADR-04: Fecha contable civil en Colombia (booked_on date)

- **Estado:** Aceptado
- **Fecha:** 2026-10-24

## Contexto
Si un movimiento se guarda únicamente como `timestamptz` en UTC, un gasto realizado el día 31 a las 11:30 p. m. en Colombia (`America/Bogota`, UTC-5) se almacena como día 1 del mes siguiente en UTC, distorsionando los cierres mensuales y presupuestos.

## Decisión
- Cada transacción tiene una fecha contable `booked_on date` que representa el día civil en la zona horaria del perfil (`America/Bogota` por defecto), más un campo opcional `occurred_at timestamptz` para auditoría.
- Prohibido usar `new Date()` directamente para decidir a qué día o mes pertenece un movimiento; siempre se utiliza `getColombiaToday()` y las utilidades de `packages/core`.

## Alternativas descartadas
- Guardar solo `timestamptz` y convertir zonas horarias en cada consulta SQL.
