# ADR-05: Partida doble ligera (transactions + entries)

- **Estado:** Aceptado
- **Fecha:** 2026-10-24

## Contexto
En una tabla única de transacciones con un campo `type`, las transferencias entre cuentas propias, el ahorro en bolsillos y los pagos de tarjetas de crédito suelen contarse erróneamente como gastos o ingresos duplicados.

## Decisión
Separar el evento financiero (`transactions`) de sus movimientos contables por cuenta (`entries`):
- Una transacción de tipo `income`, `expense`, `adjustment` u `opening_balance` genera 1 asiento (`entry`) con signo positivo o negativo en la cuenta afectada.
- Una transacción de tipo `transfer` (incluyendo ahorro en bolsillos y pago de tarjeta de crédito) genera 2 asientos de signo opuesto cuya suma es exactamente `0`.
- Solo las transacciones con `kind = 'income'` o `kind = 'expense'` cuentan en las estadísticas de ingresos y gastos del mes.

## Alternativas descartadas
- Tabla única de transacciones con signos manuales y banderas de exclusión.
