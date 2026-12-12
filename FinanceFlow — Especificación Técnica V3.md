# FinanceFlow — Especificación Técnica V3

Oct 24, 2026 · @Hernan Jose Mendoza Ibañez

## 1. Diagnóstico de la V2

La V2 tiene una visión sólida y varias reglas excelentes (RLS, idempotencia, America/Bogota, dinero sin punto flotante), pero describe un producto de 15 fases con contradicciones internas que bloquearían a cualquier implementador. La V3 conserva la visión, resuelve las decisiones que la V2 dejaba abiertas, corrige el modelo contable y recorta el alcance a un MVP que una persona puede construir y terminar.

**Qué se mantiene sin cambios:** la filosofía "Registrar menos. Entender más.", Supabase con RLS, la arquitectura de adaptadores de importación, Colombia como región por defecto, idempotencia en procesos automáticos y la regla de no inventar datos.

| # | Problema en la V2 | Consecuencia | Solución en la V3 |
| --- | --- | --- | --- |
| 1 | Tres roadmaps distintos (13 fases, luego 15; Colombia en fase 6 o 9; PWA en fase 7 u 11) | Nadie sabe qué va primero | Un único roadmap por releases con criterio de terminado (sección 13) |
| 2 | Dos estructuras de carpetas incompatibles (`app/` en la raíz vs. monorepo `apps/web`) | Migración dolorosa a mitad del proyecto | Monorepo mínimo desde el día 1 (sección 3) |
| 3 | Tres clientes a la vez: Next.js, PWA y Expo | Triple trabajo de UI antes de validar el producto | Web responsive + PWA primero; Expo solo después del MVP |
| 4 | El tipo `saving` se mezcla con bolsillos y metas; `current_balance` y `current_amount` se guardan a mano | Saldos que se desincronizan | Bolsillos = cuentas; ahorrar = transferencia; saldos y progreso derivados |
| 5 | Transferencias, pagos de tarjeta y cuotas pueden contarse como gasto dos veces | Estadísticas falsas | Partida doble ligera: transacción + asientos (sección 5) |
| 6 | Tablas duplicadas o solapadas: `accounts` dos veces, `import_jobs` vs `bank_statements`, `subscriptions` vs recurrentes vs `payday_settings` vs `financial_events` | Lógica repetida en 4 sitios | Unificadas en `imports`, `recurring_rules` y `occurrences` |
| 7 | Preferencias de notificación con una columna por tipo | Cada tipo nuevo exige migración | Una fila por tipo y canal |
| 8 | Sincronización offline sin base técnica (sin borrado lógico, sin IDs de cliente, sin versión) | Duplicados y datos perdidos | UUID generado en el cliente, `deleted_at`, `version` |
| 9 | Falta contexto colombiano clave: prima, cesantías, GMF 4x1000, PDF con contraseña, quincena que cae en festivo | La app no encaja con la realidad del usuario | Sección Colombia ampliada (sección 7) |
| 10 | El asistente IA no tiene límites técnicos | La IA podría inventar montos | La IA consulta herramientas tipadas; los números los calcula el motor |
| 11 | Sin marco legal | Riesgo al manejar datos financieros | Ley 1581 de 2012 y consentimiento explícito para IA |
| 12 | "Saldo disponible" nunca se define | Cada pantalla calcularía algo distinto | Definiciones financieras formales (sección 5) |
| 13 | Reglas para la IA implementadora repetidas en tres lugares | Contradicciones al editar | Una sola sección (sección 14) |

## 2. Visión, alcance y MVP

FinanceFlow es un asistente de finanzas personales para Colombia que convierte extractos y registros rápidos en respuestas claras: cuánto tengo, en qué gasto, cuánto me queda hasta la próxima quincena y cómo voy con mis metas. Principio: **registrar menos, entender más**.

### Usuario objetivo

Persona en Colombia, asalariada o independiente, con 2 a 5 cuentas (por ejemplo, un banco tradicional, Nequi o Daviplata, efectivo y una tarjeta de crédito), que cobra quincenal o mensualmente y hoy lleva sus cuentas en la cabeza o en una hoja de cálculo.

### Qué NO es FinanceFlow

- No mueve dinero, no paga, no transfiere. Solo lee y organiza.
- No pide ni guarda credenciales bancarias.
- No es asesoría financiera profesional; las recomendaciones se rotulan como estimaciones.
- No es una app contable para empresas.

### Definición del MVP (Release 1)

El MVP está terminado cuando un usuario puede hacer esto en el celular, en menos de 2 minutos al día:

1. Crear su cuenta (correo o Google) y sus cuentas financieras con saldo inicial.
2. Registrar un gasto o ingreso en 3 toques, con categoría sugerida.
3. Registrar transferencias entre cuentas sin que cuenten como gasto.
4. Configurar su quincena y recibir el recordatorio de registrar el pago.
5. Importar un CSV o Excel de su banco con vista previa y detección de duplicados.
6. Ver el dashboard: saldo líquido, ingresos y gastos del mes, gasto por categoría y próximo pago.
7. Crear una meta de ahorro ligada a un bolsillo.
8. Exportar todos sus datos en CSV.

### Fuera del MVP (se mantiene en la visión)

App nativa Expo, lectura de PDF, tarjetas con cuotas, deudas, asistente IA conversacional, patrimonio histórico, gamificación, integraciones de calendario y Open Finance. Todo sigue en el roadmap (sección 13), pero el diseño de datos ya los contempla para no rehacer el núcleo.

### Métricas de éxito

| Métrica | Objetivo del MVP |
| --- | --- |
| Tiempo para registrar un movimiento | ≤ 10 segundos |
| Movimientos importados clasificados automáticamente | ≥ 70 % tras el primer mes de uso |
| Diferencia entre saldo de la app y saldo real del banco | 0 pesos tras conciliar |
| Usuario activo semanal | Registra o importa al menos una vez por semana |

## 3. Decisiones de arquitectura (ADRs)

La V2 dejaba abiertas las decisiones más caras de cambiar; la V3 las cierra. Cada decisión se copia como archivo en `docs/decisions/ADR-XX.md` para que la IA implementadora no las reabra.

| ADR | Decisión | Por qué | Descartado |
| --- | --- | --- | --- |
| 01 | Monorepo con pnpm workspaces + Turborepo: `apps/web`, `packages/core`, `supabase/` | Evita la migración que la V2 obligaba; `core` se reutiliza luego en Expo | Repositorio único sin paquetes; 7 paquetes desde el día 1 (sobreingeniería) |
| 02 | Primer cliente: Next.js responsive instalable como PWA. Expo llega en el Release 4 | Un solo código de UI hasta validar el producto | Construir web, PWA y Expo en paralelo |
| 03 | Dinero como entero `bigint` en unidades menores (`amount_minor`) + `currency` ISO 4217. COP se guarda en centavos y se muestra sin decimales | Cero errores de redondeo; el mismo esquema sirve para USD o EUR | `float`; `numeric` mezclado con `number` de JavaScript |
| 04 | Fecha contable `booked_on date` (día civil en Colombia, sin hora) + `occurred_at timestamptz` opcional | Un gasto del 31 a las 11 p. m. nunca "salta" al mes siguiente | Guardar solo `timestamptz` y convertir en cada consulta |
| 05 | Partida doble ligera: una `transaction` con 1 o más `entries` firmadas por cuenta | Transferencias, pagos de tarjeta y cuotas cuadran por construcción | Tabla única con `type` y signos manuales |
| 06 | Saldos y progreso de metas derivados (vista SQL), nunca editados a mano; `snapshots` mensuales para históricos | Un único cálculo, imposible desincronizar | `current_balance` actualizado desde la app |
| 07 | Escrituras de varias filas en funciones PostgreSQL (RPC) con `security invoker`; cálculos puros en `packages/core` | Atomicidad en la base de datos; lógica testeable sin red | Lógica repartida entre componentes React |
| 08 | IDs `uuid` generados en el cliente + `insert … on conflict do nothing` | Reintentos y cola offline sin duplicados | IDs autoincrementales del servidor |
| 09 | Tareas programadas con `pg_cron` + Supabase Edge Functions; tabla `notifications` como bandeja de salida con `dedupe_key` única | Idempotencia garantizada por la base de datos | Cron en el servidor de Next.js; depender de la hora del servidor |
| 10 | Acceso a datos con el cliente oficial de Supabase + tipos generados (`supabase gen types`); sin ORM | Respeta RLS automáticamente con el JWT del usuario | Prisma o Drizzle con conexión directa (salta RLS si se configura mal) |
| 11 | Borrado lógico (`deleted_at`) y `version` en tablas sincronizables | Base para sync offline y para deshacer | Borrado físico inmediato |

&#91;embedded content: arquitectura · 2 clientes, 1 paquete compartido, Supabase\]

Los clientes nunca calculan saldos por su cuenta: importan `core` y leen vistas protegidas por RLS. Las cajas punteadas llegan en releases posteriores; la clave del proveedor LLM nunca toca el cliente.

## 4. Stack tecnológico

El stack base de la V2 se mantiene; la V3 añade solo las librerías que resuelven un problema concreto y fija qué NO se usa. Las versiones se fijan en el `pnpm-lock.yaml` con la última estable al iniciar; TypeScript en modo `strict`.

| Capa | Tecnología | Para qué |
| --- | --- | --- |
| Framework web | Next.js (App Router) + React | Rutas, Server Components, Server Actions, Route Handlers |
| Lenguaje | TypeScript `strict` | Tipos compartidos entre web, móvil y base de datos |
| Estilos y UI | Tailwind CSS + shadcn/ui + Lucide | Mobile first, componentes accesibles basados en Radix |
| Gráficos | Recharts (vía componentes Chart de shadcn) | Gastos por categoría, evolución mensual |
| Formularios y validación | React Hook Form + Zod | El mismo esquema Zod valida en cliente, servidor y Edge Functions |
| Estado del servidor | TanStack Query | Caché, UI optimista, reintentos y base de la cola offline |
| Fechas | date-fns + @date-fns/tz | Cálculos en America/Bogota sin depender del dispositivo |
| Festivos | Librería de festivos colombianos detrás de una interfaz propia `HolidayProvider` | Cambiar de librería sin tocar la lógica (requisito de la V2) |
| Importación | Papa Parse (CSV) + SheetJS (Excel); PDF en Release 3 | Lectura en el navegador para vista previa inmediata |
| PWA | `app/manifest.ts` nativo de Next.js + Serwist (service worker) | Instalación, caché y Web Push |
| Backend | Supabase: Auth, PostgreSQL, Storage, Edge Functions, `pg_cron` | Ver ADR 07 a 10 |
| Testing | Vitest (unitario), Playwright (E2E), pgTAP vía `supabase test db` (RLS) | Ver sección 12 |
| Calidad | ESLint + Prettier, Husky + lint-staged, GitHub Actions | Ningún cambio llega a `main` sin tests verdes |
| Observabilidad | Sentry (web y Edge Functions) | Errores con datos financieros filtrados |
| Despliegue | Vercel (web) + Supabase (dos proyectos: staging y producción) + Supabase CLI local | Entornos separados (regla 16 de la V2) |
| Móvil (Release 4) | Expo + Expo Router + expo-notifications + expo-secure-store | Reutiliza `packages/core` |

**No se usa, a propósito:** ORM (salta RLS si se configura mal), Redux o Zustand para datos del servidor (TanStack Query basta), librerías de dinero de terceros (un helper propio de 50 líneas sobre enteros es suficiente), y Moment.js.

## 5. Modelo de dominio y reglas contables

Toda la plata se mueve entre cuentas mediante asientos; una transacción solo cuenta como gasto o ingreso cuando el dinero entra o sale del patrimonio del usuario. Esta regla única elimina el doble conteo de transferencias, ahorros y tarjetas que permitía la V2.

### Conceptos

- **Cuenta:** lugar donde hay dinero (activo) o deuda (pasivo). Tipos: `bank`, `wallet` (Nequi, Daviplata), `cash`, `pocket`, `investment`, `credit_card`, `loan`.
- **Bolsillo:** cuenta tipo `pocket` con `parent_account_id`. Ahorrar = transferir al bolsillo. Desaparece el tipo `saving` de la V2.
- **Meta:** objetivo con monto y fecha, ligado a uno o más bolsillos. Su progreso es el saldo de esos bolsillos; nunca se edita a mano.
- **Transacción:** evento con fecha contable (`booked_on`), tipo y categoría. Tipos: `income`, `expense`, `transfer`, `adjustment` (conciliación) y `opening_balance`.
- **Asiento (entry):** línea firmada que afecta una cuenta. Una transacción tiene 1 asiento (ingreso o gasto) o 2 que suman cero (transferencia).
- **Regla recurrente:** patrón que se repite (quincena, suscripción, cuota, recordatorio de extracto). Genera **ocurrencias** esperadas que se concilian con transacciones reales.

### Cómo se registra cada caso

| Escenario | Asientos | ¿Cuenta como gasto o ingreso? |
| --- | --- | --- |
| Gasto con tarjeta débito, $42.500 | Banco −42.500 | Sí, gasto en su categoría |
| Transferencia Bancolombia → Nequi, $500.000 | Banco −500.000 · Nequi +500.000 | No |
| Ahorrar en el bolsillo "Nuevo PC", $200.000 | Banco −200.000 · Bolsillo +200.000 | No; sube el progreso de la meta |
| Compra con tarjeta de crédito, $3.000.000 | Tarjeta −3.000.000 (sube la deuda) | Sí, una sola vez, en la fecha de compra |
| Compra a 12 cuotas | Igual que la anterior + un plan de cuotas que genera 12 ocurrencias de pago | El gasto, una vez; las cuotas son compromisos de caja, no gastos nuevos |
| Pago de la tarjeta, $850.000 | Banco −850.000 · Tarjeta +850.000 | No; es una transferencia |
| Intereses o cuota de manejo | Tarjeta −monto | Sí, categoría Gastos financieros |
| GMF (4x1000) cobrado por el banco | Banco −monto | Sí, categoría Impuestos |
| Diferencia al conciliar con el extracto | Cuenta ± diferencia | No; tipo `adjustment`, excluido de estadísticas |

### Definiciones financieras (fuente única en `packages/core`)

| Indicador | Definición |
| --- | --- |
| Saldo de una cuenta | Saldo inicial + suma de sus asientos no borrados |
| Liquidez total | Suma de cuentas `bank`, `wallet`, `cash` y `pocket` |
| Disponible para gastar | Liquidez total − bolsillos marcados como reservados |
| Gasto del mes | Suma de transacciones `expense` con `booked_on` dentro del mes en America/Bogota |
| Ingreso del mes | Suma de transacciones `income` del mes |
| Ahorro del mes | Ingreso del mes − gasto del mes |
| Tasa de ahorro | Ahorro del mes ÷ ingreso del mes; "No disponible" si el ingreso es 0 |
| Patrimonio neto | Activos − pasivos de cuentas con `include_in_net_worth` |
| Variación mensual | Días 1 a N del mes actual vs. días 1 a N del mes anterior, no mes completo contra mes parcial |

El último punto corrige un error de la V2: comparar el día 10 de octubre contra todo septiembre siempre muestra "gastaste menos".

### Recurrencias unificadas

Quincena, suscripciones, cuotas de tarjeta, pagos de deudas y recordatorios de extracto son el mismo concepto: una `recurring_rule` que genera `occurrences`. Una ocurrencia pasa de `expected` a `matched` cuando se vincula con una transacción real, o a `skipped`. Esto reemplaza `payday_records`, `subscriptions`, `financial_events` y la detección separada de recurrentes de la V2, y alimenta el calendario financiero y las proyecciones con una sola consulta.

## 6. Modelo de datos V3

La V3 pasa de 24 tablas con solapamientos a 20 tablas sin duplicados, todas con RLS y con montos en `bigint`. Los saldos, el progreso de metas y el gasto de presupuestos son vistas, no columnas.

### Convenciones para todas las tablas

- `id uuid primary key` generado en el cliente (ADR 08).
- `user_id uuid not null default auth.uid() references auth.users on delete cascade`.
- `created_at`, `updated_at` (trigger), `deleted_at` y `version` en tablas sincronizables.
- Montos: `*_minor bigint`; moneda: `currency char(3)`; tasas: `numeric(7,4)` como efectivo anual.
- Enums de PostgreSQL para estados cerrados; `check` para longitudes de texto.
- Toda tabla nace con `enable row level security` en la misma migración.

### Tablas

| Tabla | Columnas clave | Reemplaza en la V2 |
| --- | --- | --- |
| `profiles` | `full_name`, `locale` (es-CO), `timezone` (America/Bogota), `currency` (COP), `ai_consent_at` | `profiles` + `financial_settings` |
| `accounts` | `type`, `parent_account_id`, `institution`, `opening_balance_minor`, `opening_date`, `is_reserved`, `include_in_net_worth`, `archived_at` | `accounts` (definida dos veces) |
| `credit_card_details` | `account_id`, `credit_limit_minor`, `closing_day`, `due_day`, `interest_rate_ea` | `credit_cards` |
| `loan_details` | `account_id`, `lender`, `principal_minor`, `interest_rate_ea`, `starts_on`, `ends_on` | `debts` |
| `categories` | `parent_id`, `kind`, `name`, `icon`, `color`, `is_system` (`user_id` nulo = categoría global) | `categories` + subcategorías |
| `transactions` | `kind`, `booked_on`, `occurred_at`, `description`, `merchant_normalized`, `category_id`, `source`, `import_id`, `dedupe_hash`, `review_status` | `transactions` |
| `entries` | `transaction_id`, `account_id`, `amount_minor` (con signo) | Nueva |
| `installment_plans` | `transaction_id`, `installments`, `installment_minor`, `interest_rate_ea`, `first_due_on` | `credit_card_purchases` |
| `budgets` | `category_id`, `amount_minor`, `period`, `starts_on`, `rollover` | `budgets` |
| `goals` + `goal_accounts` | `name`, `target_minor`, `target_date`, `status`; relación con bolsillos | `savings_goals` |
| `recurring_rules` | `kind` (payday, subscription, installment, debt\_payment, statement\_reminder, custom), `schedule jsonb`, `amount_minor` (nulo si es variable), `reminder_offset_days`, `reminder_time` | `payday_settings`, `subscriptions` |
| `occurrences` | `rule_id`, `due_on`, `expected_minor`, `status`, `transaction_id`; único por (`rule_id`, `due_on`) | `payday_records`, `financial_events` |
| `imports` | `account_id`, `source`, `file_sha256`, `storage_path`, `period_start`, `period_end`, `status`, contadores, `purged_at` | `import_jobs` + `bank_statements` |
| `classification_rules` | `pattern`, `match_type`, `category_id`, `priority`, `origin` (system, user, ai), `hits` | `classification_rules` |
| `notification_preferences` | PK (`user_id`, `type`, `channel`), `enabled`, `quiet_hours` | Una columna por tipo |
| `push_subscriptions` | `device_id`, `platform`, `endpoint` o `token`, `last_seen_at`, `revoked_at` | `notification_devices` |
| `notifications` | `type`, `title`, `body`, `deep_link`, `dedupe_key` única, `scheduled_for`, `sent_at`, `read_at`, `dismissed_at` | `notifications` |
| `snapshots` | único (`user_id`, `month`): activos, pasivos, patrimonio, ingresos, gastos | `financial_snapshots` |

Se eliminan `device_sessions` (Supabase Auth ya gestiona sesiones), `sync_queue` en el servidor (la cola vive en el dispositivo) y `colombian_holidays` (se calculan; ver sección 7). Para eventos de seguridad se añade `audit_log` sin montos ni descripciones.

### SQL de referencia del núcleo

```sql
create type txn_kind as enum ('income','expense','transfer','adjustment','opening_balance');

create table transactions (
  id                  uuid primary key,
  user_id             uuid not null default auth.uid() references auth.users on delete cascade,
  kind                txn_kind not null,
  booked_on           date not null,              -- día civil en Colombia
  occurred_at         timestamptz,
  description         text not null check (char_length(description) <= 200),
  merchant_normalized text,
  category_id         uuid references categories,
  source              text not null default 'manual' check (source in ('manual','import','recurring')),
  import_id           uuid references imports,
  dedupe_hash         text,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  deleted_at          timestamptz,
  version             int not null default 1
);
create unique index on transactions (user_id, dedupe_hash) where dedupe_hash is not null;
create index on transactions (user_id, booked_on desc) where deleted_at is null;

create table entries (
  id             uuid primary key default gen_random_uuid(),
  transaction_id uuid not null references transactions on delete cascade,
  user_id        uuid not null default auth.uid(),
  account_id     uuid not null references accounts,
  amount_minor   bigint not null check (amount_minor <> 0)
);
create index on entries (account_id);
create index on entries (transaction_id);

-- RLS: (select auth.uid()) se evalúa una vez por consulta, no por fila
alter table transactions enable row level security;
create policy owner_all on transactions for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- Impide colgar asientos en la cuenta de OTRO usuario
alter table entries enable row level security;
create policy owner_all on entries for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from accounts a
                where a.id = account_id and a.user_id = (select auth.uid()))
  );

-- Saldo derivado: nunca se edita a mano
create view account_balances with (security_invoker = true) as
select a.id as account_id,
       a.opening_balance_minor
         + coalesce(sum(e.amount_minor) filter (where t.deleted_at is null), 0) as balance_minor
from accounts a
left join entries e      on e.account_id = a.id
left join transactions t on t.id = e.transaction_id
group by a.id;
```

Las transferencias se crean solo con la función `create_transfer(...)`, que inserta la transacción y sus dos asientos en una sola operación; un trigger diferido rechaza cualquier `transfer` cuyos asientos no sumen cero. Cuando el volumen crezca, `account_balances` pasa a vista materializada o a una columna mantenida por trigger, sin cambiar la API.

## 7. Colombia como módulo regional

Todo lo colombiano vive en `packages/core/regions/co` y se inyecta por configuración; ningún componente de UI conoce festivos, UVT ni formatos. Así se cumple la regla de la V2 de internacionalizar después sin rehacer el núcleo, y se añaden cinco realidades locales que la V2 no contemplaba.

### Fechas y formatos

- Fuente de verdad: `profiles.timezone` (por defecto America/Bogota). Colombia no tiene horario de verano, pero el código no lo asume.
- `booked_on` es un día civil; `getColombiaToday()` decide a qué día y mes pertenece un movimiento, nunca `new Date()` del dispositivo ni del servidor.
- Formato de montos: `Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 })` → "$ 1.250.000". Al escribir, el punto es separador de miles y la coma, decimal.
- Funciones de la V2 que se mantienen: `getColombiaNow`, `formatColombiaDate`, `isColombianHoliday`, `getNextPayday`, `getMonthStart`, `getMonthEnd`. Se añaden `isBusinessDay`, `adjustToBusinessDay` y `lastDayOfMonth`.

### Festivos

Se calculan en código, no se guardan en tabla: fechas fijas, festivos que se trasladan al lunes siguiente (Ley 51 de 1983) y festivos que dependen de la Semana Santa. Los tests comparan el resultado con el calendario oficial de 2026 a 2030.

### Quincena y día hábil

Cada regla de pago tiene un ajuste configurable cuando la fecha cae en sábado, domingo o festivo: `previous_business_day` (por defecto, porque es la práctica habitual de nómina), `next_business_day` o `none`. El día 31 en meses cortos usa el último día real del mes, como pedía la V2.

### Prestaciones sociales (nuevo)

Al configurar "Soy empleado", FinanceFlow ofrece plantillas de reglas recurrentes para la prima de servicios (dos pagos al año, en junio y diciembre) y los intereses sobre las cesantías (enero). Las cesantías se consignan en un fondo, no en la cuenta del usuario; pueden registrarse como cuenta `investment` opcional para el patrimonio. Las fechas exactas se toman del Código Sustantivo del Trabajo y se validan antes de publicar.

### GMF o 4x1000 (nuevo)

El GMF descuenta 0,4 % de los movimientos gravados. La exención mensual es de 350 UVT, que en 2026 equivalen a $18.330.900 con una UVT de $52.374 ([Actualícese](https://actualicese.com/transacciones-exentas-del-gmf-en-2026/)). La Ley 2277 de 2022 busca aplicar la exención por persona, pero en la práctica casi todos los bancos siguen usando una sola cuenta marcada.

- La importación detecta líneas como "GMF", "4X1000" o "GRAVAMEN" y las clasifica como Impuestos.
- El dashboard muestra "4x1000 pagado este año".
- Alerta opcional cuando los retiros de la cuenta marcada como exenta se acercan al tope mensual.
- El valor de la UVT se guarda por año en configuración, nunca en el código.

### Bre-B, PSE y transferencias propias (nuevo)

Bre-B, el sistema de pagos inmediatos del Banco de la República, opera desde septiembre de 2025 y mueve dinero entre bancos y billeteras con llaves ([El País](https://www.elpais.com.co/economia/en-su-primer-ano-bre-b-mueve-262-billones-y-alcanza-116-millones-de-llaves-en-colombia-0604.html)). Por eso son frecuentes las transferencias entre cuentas propias. Al importar, FinanceFlow busca pares con el mismo monto, signo opuesto y máximo un día de diferencia entre dos cuentas del usuario, y sugiere unirlos como una transferencia en lugar de un gasto más un ingreso.

### Extractos en PDF con contraseña (nuevo)

Muchos bancos colombianos envían el extracto en PDF protegido con contraseña. La app la pide en cada importación, la usa solo en memoria durante el procesamiento y nunca la guarda ni la registra en logs.

## 8. Importación de extractos

Los archivos se procesan en el dispositivo por defecto y al servidor solo llegan las filas normalizadas que el usuario confirma. Es más privado que la V2 (que subía todo a Storage), más rápido para la vista previa y elimina el problema de retener extractos.

### Contrato de adaptadores

La V2 definía dos interfaces distintas (`normalize/detectDuplicates/classify/importTransactions` y `connect/fetchTransactions/...`). En la V3 un adaptador solo lee y normaliza; deduplicar, clasificar y guardar son etapas comunes del motor, escritas una sola vez.

```ts
export interface StatementAdapter {
  id: string;                                   // 'generic-csv', 'bancolombia-xlsx', 'nequi-pdf'
  detect(meta: FileMeta, sample: string): number; // confianza de 0 a 1
  parse(input: ArrayBuffer, opts?: { password?: string }): Promise<RawRow[]>;
  normalize(rows: RawRow[], mapping?: ColumnMapping): NormalizedTxn[];
}

export interface NormalizedTxn {
  bookedOn: string;          // 'YYYY-MM-DD' en America/Bogota
  amountMinor: number;       // con signo, entero seguro (Number.isSafeInteger)
  description: string;
  reference?: string;
  balanceAfterMinor?: number; // si el extracto trae saldo, sirve para conciliar
}
```

El primer adaptador es un **CSV/Excel genérico con mapeo de columnas**: el usuario indica una vez cuál columna es fecha, descripción y monto, y el mapeo se guarda por institución. Así cualquier banco funciona desde el día 1; los adaptadores específicos llegan después según uso real.

### Etapas

1. **Validar:** tipo de archivo, tamaño máximo 10 MB y huella SHA-256. Si la huella ya fue importada, se avisa antes de procesar.
2. **Detectar adaptador** por confianza; si ninguno supera 0,8, se abre el mapeo de columnas.
3. **Leer y normalizar** a `NormalizedTxn`.
4. **Deduplicar** contra la base de datos (ver abajo).
5. **Clasificar** con reglas (sección 9).
6. **Detectar transferencias propias** (sección 7).
7. **Vista previa editable:** totales, nuevos, duplicados y sin categoría; el usuario corrige antes de confirmar.
8. **Confirmar:** la función `commit_import` inserta todo en una sola transacción de base de datos; si algo falla, no queda nada a medias.
9. **Conciliar:** si el extracto trae saldo final, se compara con el saldo calculado y se propone un ajuste por la diferencia.
10. **Descartar el archivo:** no se conserva salvo que el usuario lo pida; en ese caso, bucket privado, URL firmada de 60 segundos y borrado a los 30 días.

### Duplicados

- **Exactos:** `dedupe_hash = sha256(account_id | booked_on | amount_minor | descripción normalizada | ordinal)`. El ordinal distingue dos cafés idénticos el mismo día.
- **Contra registros manuales:** mismo monto, misma cuenta y fecha a ±2 días. Se sugiere fusionar en vez de duplicar; es el caso más común, porque el usuario registra en el momento y luego importa el extracto.

### Lectura de PDF (Release 3)

Se hace en el navegador con pdf.js, con adaptadores por banco basados en la posición del texto. Si el PDF está protegido, la contraseña vive solo en memoria (sección 7). No se usa IA para extraer montos: un error de lectura en un monto es inaceptable, y las reglas por banco son verificables con tests.

## 9. Clasificación, IA y asistente

Los números siempre los calcula el motor determinista; la IA solo sugiere categorías y explica resultados. Con esta separación se cumplen las reglas 14 y 19 de la V2 (no inventar, diferenciar estimaciones) por diseño y no por instrucción al modelo.

### Cascada de clasificación

1. **Reglas del usuario**, por prioridad.
2. **Historial:** si el usuario ya categorizó ese comercio normalizado, se reutiliza.
3. **Diccionario del sistema** de comercios colombianos frecuentes (Rappi, Uber, DiDi, Éxito, D1, Ara, Netflix, Spotify, EPM, Claro, Movistar…).
4. **Sugerencia de IA** (Release 3), solo con consentimiento: se envían descripción y rango de monto, nunca números de cuenta ni nombre del titular.
5. **Sin categoría:** bandeja para revisar con un toque.

Antes de clasificar, la descripción se normaliza: se quitan prefijos ("COMPRA EN", "PAGO PSE", "TRANSF"), números de referencia y ciudad. "PAGO RAPPI 8841 MEDELLIN" queda como "rappi". Cada corrección del usuario crea o actualiza una regla con `origin = 'user'`; el campo `confidence` de la V2 se reemplaza por `priority` y `hits`, que sí son medibles.

Corrección de una inconsistencia de la V2: el ejemplo enviaba Rappi a "Domicilios" y luego a "Alimentación", y "Domicilios" no existía en la lista. En la V3 "Domicilios" es subcategoría de Alimentación (`categories.parent_id`).

### Gastos inusuales

Se marca un movimiento como `unusual` cuando supera la mediana de su categoría más 3 desviaciones absolutas medianas (MAD) y un mínimo de $50.000. La mediana resiste valores extremos mejor que el promedio que proponía la V2. Se elimina el estado `suspicious`: la app nunca sugiere fraude, solo pregunta "¿Reconoces este movimiento?".

### "¿Puedo permitírmelo?" con reglas claras

El motor proyecta el saldo diario desde hoy hasta el próximo pago con las ocurrencias esperadas, resta la compra y aplica el colchón mínimo que define el usuario (por defecto, 10 % del ingreso mensual).

| Resultado | Condición |
| --- | --- |
| Viable | El saldo proyectado más bajo antes del próximo pago queda por encima del colchón y ninguna meta se retrasa |
| Precaución | Queda entre $0 y el colchón, o alguna meta se retrasa |
| No recomendable | El saldo proyectado más bajo queda por debajo de $0 |

La IA puede redactar la explicación, pero el semáforo sale del motor. Siempre se muestra el texto "Estimación basada en tus datos; no es asesoría financiera".

### Asistente conversacional (Release 3)

- El modelo no escribe SQL ni suma montos: llama herramientas tipadas como `get_spending`, `get_balances`, `list_transactions` (máximo 50 filas), `get_upcoming` y `can_afford`.
- Las herramientas corren en una Edge Function con el JWT del usuario, así que RLS aplica también a la IA.
- Cada cifra de la respuesta viene de una herramienta y se rotula como dato real o estimación.
- Se envían agregados en lugar de filas completas siempre que alcance.
- Requiere `ai_consent_at`; el usuario puede revocarlo y la app sigue funcionando sin IA.
- Límite de uso por usuario y día; proveedor detrás de una interfaz `LlmProvider` para cambiarlo sin tocar la app.
- Las conversaciones no se guardan por defecto.

## 10. Notificaciones y tareas programadas

Una sola Edge Function `scheduler`, invocada por `pg_cron` cada 15 minutos, genera todas las notificaciones; la base de datos garantiza que ninguna se duplique. El centro de notificaciones dentro de la app es el canal principal y el push es un extra, porque en iPhone el push web solo funciona si el usuario instaló la PWA en la pantalla de inicio (iOS 16.4 o superior).

### Flujo del scheduler

1. **Materializar ocurrencias** de cada `recurring_rule` para los próximos 60 días. El índice único (`rule_id`, `due_on`) hace que repetir el paso no cree duplicados.
2. **Crear notificaciones** cuyo momento ya llegó en America/Bogota, con `dedupe_key = tipo:rule_id:due_on` e `insert … on conflict do nothing`. Si el job corre dos veces, la segunda no hace nada.
3. **Despachar** las pendientes a cada `push_subscription` activa; reintentar con espera creciente hasta 5 veces; revocar suscripciones que respondan 404 o 410.
4. **Registrar** la ejecución en la tabla técnica `job_runs` (inicio, fin, conteos, error), que alimenta el monitoreo.

### Tipos y reglas anti-spam

| Tipo | Cuándo | Lleva a |
| --- | --- | --- |
| `payday` | Día de pago (o N días antes) a la hora elegida | Registrar pago con monto sugerido |
| `statement_reminder` | Por defecto el día 2 hábil del mes siguiente, 6:00 p. m. | Importar extracto |
| `card_due` | 3 días antes del vencimiento de la tarjeta | Detalle de la tarjeta |
| `subscription_upcoming` | 1 día antes del cobro | Suscripción |
| `budget_threshold` | Al cruzar 80 % y 100 %, una vez por umbral y mes | Presupuesto |
| `goal_near` | Al llegar al 90 % de una meta | Meta |
| `unusual_expense` | Al importar un movimiento inusual | Revisar movimiento |
| `monthly_summary` | Día 1 de cada mes | Informe del mes anterior |
| `security_login` | Inicio de sesión en un dispositivo nuevo | Seguridad |

Cambio frente a la V2: el recordatorio de extracto pasa del último día del mes al día 2 hábil del mes siguiente, porque el extracto del mes aún no existe el día 30. Sigue siendo configurable.

- Máximo 3 push por usuario al día; lo demás queda solo en el centro de notificaciones.
- Horario de silencio por defecto de 9:00 p. m. a 7:00 a. m., hora de Colombia.
- Cada notificación abre su pantalla exacta (`/pagos/registrar?ocurrencia=…`), nunca el dashboard genérico.
- El permiso de push se pide después de que el usuario configure su primer recordatorio, no al abrir la app.

## 11. Seguridad, privacidad y cumplimiento

La seguridad se verifica con tests automáticos, no solo con listas de buenas intenciones: cada tabla tiene pruebas que demuestran que el usuario A no puede leer, crear, modificar ni borrar datos del usuario B. Las medidas de la V2 se mantienen; estas son las que faltaban o eran ambiguas.

### Base de datos y claves

- En el cliente solo existe la clave pública (anon/publishable). La clave `service_role` vive únicamente en Edge Functions; ninguna variable secreta lleva prefijo `NEXT_PUBLIC_`.
- RLS en todas las tablas, incluido el ataque de llave foránea: insertar un asiento propio apuntando a la cuenta de otro usuario (la política de `entries` en la sección 6 lo bloquea).
- Vistas con `security_invoker = true`. Toda función `security definer` fija `set search_path = ''` y valida `auth.uid()` al inicio.
- Storage: bucket privado, rutas `{user_id}/…` con política por carpeta, URLs firmadas de 60 segundos.

### Aplicación

- Validación con Zod en cliente y servidor; nunca `dangerouslySetInnerHTML` con textos de extractos.
- Exportación CSV protegida contra inyección de fórmulas: celdas que empiezan por `=`, `+`, `-` o `@` se escapan.
- Cabeceras: Content-Security-Policy estricta, HSTS, `frame-ancestors 'none'`.
- Límites de uso: los de Supabase Auth para login, y propios por usuario en importaciones (20 al día) e IA.
- Logs y Sentry con filtro `beforeSend`: nunca montos, descripciones, tokens ni contenido de extractos.

### Autenticación por releases

| Release | Medida |
| --- | --- |
| 1 | Correo con confirmación + Google OAuth; cierre de sesión en todos los dispositivos |
| 2 | MFA con app autenticadora (TOTP de Supabase Auth); alerta de inicio de sesión nuevo |
| 4 | Bloqueo local con PIN o biometría en la app móvil (complementa, no reemplaza, la sesión del servidor) |

### Ley 1581 de 2012 (habeas data)

FinanceFlow trata datos financieros de personas en Colombia, así que antes de abrirla a otros usuarios necesita:

- Política de tratamiento de datos publicada y autorización previa, expresa e informada en el registro.
- Finalidades explícitas, y un consentimiento separado para enviar datos a un proveedor de IA.
- Aviso de transferencia internacional: Supabase, Vercel y el proveedor de IA alojan datos fuera de Colombia.
- Canales para que el titular conozca, actualice, rectifique y suprima sus datos: en la app, "Exportar mis datos" y "Eliminar mi cuenta" (borrado total en máximo 30 días, con backups que expiran en ese plazo).

Mientras la app sea de uso personal o académico basta con documentarlo; antes de un lanzamiento público conviene revisar estos puntos con un abogado.

## 12. Calidad: pruebas, observabilidad, rendimiento y accesibilidad

La V2 pedía "tests" en general; la V3 fija qué se prueba, con qué herramienta y qué umbral bloquea un despliegue. Ningún cambio entra a `main` si falla cualquiera de estas verificaciones en GitHub Actions.

### Pruebas

| Nivel | Herramienta | Qué cubre | Umbral |
| --- | --- | --- | --- |
| Unitario | Vitest | `packages/core`: dinero, fechas, festivos, quincenas, saldos, proyecciones, deduplicación | ≥ 90 % de cobertura en `core` |
| Propiedades | fast-check | Una transferencia siempre suma cero; formatear y leer un monto devuelve el mismo entero; el último día del mes siempre es válido | Todas verdes |
| Base de datos | pgTAP (`supabase test db`) | RLS de cada tabla, funciones `create_transfer` y `commit_import`, triggers | Una prueba de aislamiento por tabla |
| E2E | Playwright (viewport de iPhone y escritorio) | Registro, crear gasto, transferir, importar CSV, configurar quincena | Flujos del MVP verdes |
| Accesibilidad | axe dentro de Playwright | Pantallas del MVP | 0 violaciones graves |

Casos de fecha obligatorios (se conservan los de la V2 y se añaden los marcados como nuevos):

- 31 de enero, 28 y 29 de febrero, 30 de abril, 31 de mayo y cambio de año.
- Quincena configurada en día 30 y 31 en meses cortos.
- Gasto registrado a las 11:30 p. m. del 31 en Colombia, con servidor en UTC y dispositivo en otra zona horaria.
- Nuevo: quincena que cae en sábado, domingo o festivo trasladado.
- Nuevo: Semana Santa en marzo y en abril.
- Nuevo: job ejecutado dos veces, extracto importado dos veces y dos cafés idénticos el mismo día.

### Observabilidad

- Sentry en web y Edge Functions, con datos financieros filtrados.
- `job_runs` y un endpoint `/api/health` (base de datos, auth, storage, scheduler) visible solo para el administrador.
- Alerta si el scheduler no corre en 30 minutos o si más del 5 % de los push fallan en una hora.

### Rendimiento

- Objetivos en un celular de gama media con 4G: LCP < 2,5 s, INP < 200 ms.
- Paginación por cursor (`booked_on`, `id`) de 50 movimientos; virtualización a partir de 200 filas visibles.
- Dashboard servido por una función SQL que devuelve todos los indicadores en una sola consulta.

### Accesibilidad

- WCAG 2.2 nivel AA, objetivos táctiles de al menos 44 × 44 px.
- Los montos nunca dependen solo del color: llevan signo (+/−) y texto.
- Cada gráfico tiene una tabla alternativa accesible con los mismos datos.
- Respeta "reducir movimiento" y el tamaño de texto del sistema.

## 13. Roadmap V3

Las tres hojas de ruta de la V2 (13, 15 y 15 fases con orden distinto) se reemplazan por seis releases. Cada release entrega algo usable de punta a punta y solo empieza cuando la anterior pasa su puerta de calidad; la funcionalidad no se reparte por capas ("primero toda la base de datos, luego toda la UI").

&#91;embedded content: roadmap · 6 releases con su puerta de calidad\]

La puerta de la Release 1 es la más importante: si durante cuatro semanas el saldo de la app no coincide con el del banco, el modelo contable tiene un error y conviene corregirlo antes de añadir tarjetas, IA o la app móvil. Todas las funcionalidades de la V2 siguen en el plan; ninguna se descarta.

## 14. Reglas para la IA implementadora

Las 20 reglas de la V2, repetidas en tres secciones, se condensan en 12 sin perder ninguna obligación. Este bloque se copia tal cual en `CLAUDE.md` (o el archivo equivalente de la herramienta) en la raíz del repositorio.

1. **Lee antes de escribir.** Revisa esta especificación, `docs/decisions/` y el código afectado. Los ADR son vinculantes: si crees que uno está mal, propón un ADR nuevo en lugar de ignorarlo.
2. **Decide sin preguntar cuando sea reversible;** pregunta antes de algo irreversible (borrar datos, cambiar el esquema de dinero o fechas, contradecir un ADR) y documenta cada decisión importante.
3. **Seguridad primero.** Nunca desactives RLS, nunca uses `service_role` en el cliente, nunca registres datos financieros en logs. Si algo "no funciona por RLS", corrige la política, no la quites.
4. **Una sola fuente de verdad.** Toda regla financiera, de fechas o de dinero vive en `packages/core` con tests; las apps solo la llaman.
5. **Dinero en enteros.** `amount_minor` en `bigint` y `number` seguro en TypeScript; prohibido `parseFloat` sobre montos.
6. **Fechas en Colombia.** Usa las funciones de `core`; prohibido `new Date()` para decidir día o mes de un movimiento.
7. **Idempotencia.** Todo lo que pueda ejecutarse dos veces (jobs, importaciones, reintentos, cola offline) usa claves únicas y `on conflict do nothing`.
8. **Migraciones versionadas** con Supabase CLI; cada tabla nueva incluye RLS y su test de aislamiento en la misma migración.
9. **Cambios pequeños.** Una funcionalidad por rama y pull request, con tests; nada se marca como terminado sin cumplir el criterio de su release (sección 13).
10. **Estados completos en la UI:** carga, vacío, error amigable (nunca "Postgres error 23505") y éxito; responsive y accesible.
11. **No inventes datos.** Si un valor no existe se muestra "No disponible"; las estimaciones se rotulan como tales.
12. **Sin sobreingeniería.** Cada dependencia nueva se justifica en el pull request; si algo no está en el release actual, no se construye todavía.

## 15. Próximos pasos (Release 0, esta semana)

El objetivo de la primera semana es un repositorio que despliega, con la base de datos protegida y los dos helpers más delicados (dinero y fechas) probados. Sin pantallas todavía.

- [ ] Crear el repositorio `financeflow` con pnpm workspaces + Turborepo: `apps/web`, `packages/core`, `supabase/`, `docs/`.
- [ ] Generar `apps/web` con Next.js, TypeScript, Tailwind y App Router; inicializar shadcn/ui.
- [ ] Instalar Supabase CLI y levantar el entorno local (`supabase init`, `supabase start`).
- [ ] Copiar esta especificación a `docs/spec.md`, los ADR de la sección 3 a `docs/decisions/` y la sección 14 a `CLAUDE.md`.
- [ ] Primera migración: `profiles`, `accounts`, `categories`, `transactions`, `entries` con RLS, la vista `account_balances` y sus pruebas pgTAP.
- [ ] En `packages/core`: `money.ts` (leer y formatear COP en enteros) y `date.ts` (`getColombiaToday`, `lastDayOfMonth`) con pruebas Vitest de todos los casos de la sección 12.
- [ ] GitHub Actions: lint, verificación de tipos, Vitest y `supabase test db` en cada pull request.
- [ ] Crear el proyecto de staging en Supabase y conectar el repositorio a Vercel.

### Fuentes

- [Actualícese — transacciones exentas del GMF en 2026](https://actualicese.com/transacciones-exentas-del-gmf-en-2026/) (UVT 2026 y tope de 350 UVT)
- [Gerencie — exención del GMF](https://www.gerencie.com/exencion-gmf.html)
- [El País — primer año de Bre-B](https://www.elpais.com.co/economia/en-su-primer-ano-bre-b-mueve-262-billones-y-alcanza-116-millones-de-llaves-en-colombia-0604.html)
