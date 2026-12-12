# ADR-03: Dinero como entero en unidades menores (bigint / safe integer)

- **Estado:** Aceptado
- **Fecha:** 2026-10-24

## Contexto
El uso de punto flotante (`float` / `number` decimal) o la mezcla de `numeric` de PostgreSQL con `parseFloat` en JavaScript introduce errores de redondeo inaceptables en contabilidad personal.

## Decisión
- En PostgreSQL, todos los montos se almacenan como `bigint` en unidades menores (`*_minor`, centavos) junto con `currency char(3)` (ISO 4217, por defecto `'COP'`).
- Para COP, `1 peso = 100 centavos` (`amount_minor = pesos * 100`), o unidad menor consistente validada con `Number.isSafeInteger` en TypeScript; se muestra sin decimales en formato colombiano (`$ 1.250.000`).
- Queda prohibido usar `parseFloat` sobre montos de dinero. Todo parseo y formateo pasa por `packages/core/src/money.ts`.

## Alternativas descartadas
- `float` / `double precision`.
- `numeric` mezclado con `number` decimal en JavaScript sin conversión entera.
