# FinanceFlow — Guía de Agentes y Sistema de Diseño (`AGENTS.md`)

Este archivo complementa [`CLAUDE.md`](./CLAUDE.md) y define las directrices permanentes de experiencia visual minimalista, paleta de baja saturación, animaciones suaves, seguridad de rutas y conexión en tiempo real con **Supabase MCP + SSE** para todos los agentes que trabajen en **FinanceFlow V3**.

---

## 1. Filosofía Visual: «Minimalismo Calmado y Descanso Visual (Quiet Luxury)»
- **Arquitectura de Navegación Minimalista:**
  - **Barra Superior (`AppleFloatingHeader`):** Conserva únicamente el monograma geométrico (`FinanceFlow` + fecha) a la izquierda y el bloque minimalista de usuario a la derecha (saldo disponible en `font-mono` con botón discreto de privacidad + avatar y menú desplegable limpio en `rounded-2xl bg-white/88 dark:bg-[#121215]/88`).
  - **Dock Inferior de Solo Iconos (`AppleFloatingDock`):** La navegación principal vive en la parte inferior (`fixed bottom-4 sm:bottom-5 left-1/2 -translate-x-1/2`), compuesta **exclusivamente por iconos** (`h-9 w-9 sm:h-10 sm:w-10 rounded-xl`, trazos finos `stroke-[1.85]`, estados activos monocromáticos `bg-zinc-900 text-white dark:bg-white dark:text-zinc-950`, micro-animaciones fluidas al pasar el cursor `hover:-translate-y-1 hover:scale-110 active:scale-95` y tooltips discretos).
  - **Notificaciones y Cuadros de Confirmación Viewport-Fixed:** Los banners de confirmación/notificación flotan fijos en pantalla (`fixed top-20 right-4 sm:right-6 z-[80]`) y los modales en centro de pantalla (`fixed inset-0 z-50 flex items-center justify-center`) para que el usuario nunca tenga que hacer scroll para verlos.
  - **Acceso Pro Silencioso:** Los usuarios que ya tienen rol Pro/Admin nunca ven insignias invasivas ni botones de activación; la interfaz funciona limpia y de forma nativa. La publicidad de "Desbloquea con Pro" se reserva exclusivamente para usuarios con plan básico.
  - **Monetización y Desbloqueo Pro / VIP (Pop-Out de Pago Obligatorio):**
    - **Prohibido auto-activar roles con 1 clic:** Cuando un usuario sin acceso Pro o VIP pulse un botón de desbloqueo ("Desbloquear Pro", "Desbloquear con Pro", "Activar FinanceFlow Pro"), **NUNCA se debe asignar el rol directamente en el frontend**.
    - **Pop-Out Checkout Modal (`ProCheckoutModal`):** Siempre debe abrir el modal pop-out de pago (`apps/web/src/components/subscription/pro-checkout-modal.tsx`) que detalla de forma atractiva y transparente los beneficios de compra, las opciones de suscripción (Mensual $19.900, Anual $149.000 con 37% de ahorro, Vitalicio $299.000) y pasarelas de pago colombianas (PSE, Tarjetas, Nequi, DaviPlata, Apple Pay). Solo tras completar la pasarela de pago simulada/real se otorga el rol `premium`.
- **Interfaces limpias, minimalistas y sin saturación cromática:**
  - **Diseño del Login alineado:** Pantalla de `/login` sobria, monocromática, sin textos técnicos como "Google OAuth activo" a la vista pública.
  - **Prohibido saturar la vista con colores chillones:** Nunca uses múltiples degradados brillantes (morados intensos, fucsias, rojos neón o naranjas saturados) compitiendo en la misma pantalla.
  - **Menos ruido visual, más espacio en blanco (`whitespace`):** Prioriza superficies neutras (`rounded-2xl`), bordes finos de `1px` (`border-black/[0.07] dark:border-white/[0.08]`), cifras financieras en `font-mono` y botones primarios monocromáticos (`bg-zinc-900 text-white dark:bg-white dark:text-zinc-950`).
  - **Identidad real de los bancos (`BankBrandLogo`):** Cada banco o billetera (Bancolombia, Nequi, Nu, Apple Wallet, DaviPlata, Davivienda, Lulo Bank, RappiPay, Bre-B, Banco de Bogotá, BBVA, Scotiabank, Ualá y bancos personalizados) debe mostrar su **logo real** sobre tarjetas de acabado sobrio (grafito, titanio o pizarra mate) en lugar de fondos chillones.
- **Animaciones fluidas y discretas:**
  - Cada cambio de vista usa `.animate-apple-view`.
  - Las tarjetas entran con `.animate-apple-card` y `.stagger-1` … `.stagger-6`.
  - Los controles interactivos usan `.spring-interactive` sin rebotes exagerados ni resplandores agresivos.

## 2. Paleta de Color: Un Tono Más Bajo con Superficies en Degradado Rojo Claro
- **Superficies y Tarjetas (No Blanco Puro / No Monocromático Estéril):**
  - **En lugar de blanco clínico plano:** Todas las superficies de tarjetas, headers y contenedores usan un degradado suave de rojo en tonalidad clara y luminosa (`.bg-rose-card`: `linear-gradient(145deg, #ffffff 0%, #fff5f6 40%, #fee4e7 100%)` y `.bg-rose-glass`).
  - **Bordes con Sutil Matiz Carmesí:** `.border-rose-subtle` (`rgba(225, 29, 72, 0.12)` en modo claro y `rgba(225, 29, 72, 0.18)` en modo oscuro).
  - **Modo Oscuro:** Terciopelo grafito con sutiles matices vino profundo (`#0d090b` a `#151113` y `#1f1318`).
  - **Fondo Global del Body:** Ligeramente teñido con degradado carmesí suave (`from-[#fff5f6] via-[#fffafa] to-[#fcf3f5]`).
- **Acento Principal (Burdeos / Vino Mate Elegante):**
  - El acento activo usa un burdeos refinado (`#9f1239` a `#be123c`):
    - Clase utilitaria `.bg-brand-red`: `bg-gradient-to-r from-[#9f1239] to-[#be123c]` (elegante, con presencia y descansado para la vista).
    - Sombra discreta `.shadow-brand-red`: `shadow-[0_6px_18px_-6px_rgba(159,18,57,0.28)]`.
  - **Insignias y estados semánticos suaves:** Usa fondos translúcidos al `6%–10%` de opacidad (`bg-zinc-500/10`, `bg-emerald-500/10`, `bg-rose-500/10`) con texto matizado, nunca bloques sólidos estridentes.

## 3. Rutas Protegidas y Autenticación Personal
- **Rutas protegidas por Middleware (`apps/web/src/middleware.ts`) y Guardia de Cliente:**
  - `/login`: Inicio de sesión minimalista con Google OAuth y selector de cuentas personales. Si el usuario ya tiene sesión activa, redirige a `/`.
  - `/`: Dashboard principal protegido. Si no existe sesión (`ff_session_user` o sesión de Supabase), redirige a `/login`.
  - `/auth/callback`: Intercambio seguro de código OAuth PKCE de Google con Supabase.
- **Aislamiento por persona:** Cada cuenta autenticada almacena sus datos de forma aislada (`financeflow_v3_state_user_${user.id}` en local + tablas `public.ff_user_vaults`, `public.ff_accounts`, `public.ff_transactions` en Supabase).

## 4. Reglas Financieras y Técnicas (heredadas de `CLAUDE.md`)
- Dinero siempre en enteros (`amount_minor`, `Number.isSafeInteger`).
- Fechas y festivos de Colombia siempre desde `@financeflow/core`.
- Cumplimiento de Ley 1581 de 2012 (consentimiento explícito, exportación CSV y reinicio/borrado de cuenta).

## 5. Conexión Directa con Supabase MCP + Sincronización SSE en Tiempo Real
- **Servidor MCP de Supabase Configurado (`.mcp.json` y `mcp_config.json`):**
  - URL MCP: `https://mcp.supabase.com/mcp?features=docs%2Caccount%2Cdatabase%2Cdebugging%2Cdevelopment%2Cfunctions%2Cbranching`
  - Proyecto Activo en Supabase: **FinanceFlow V3 (`llnpxebadnuwrjlpqxry`)** (`https://llnpxebadnuwrjlpqxry.supabase.co`).
  - Tablas en producción con RLS y publicación `supabase_realtime`: `public.ff_roles`, `public.ff_users`, `public.ff_user_vaults`, `public.ff_accounts`, `public.ff_transactions`, `public.ff_audit_logs` y `public.financeflow_realtime_state`.
- **Stream Server-Sent Events (`/api/realtime/stream` y `/api/realtime/events`):**
  - Todo cambio en usuarios, roles, permisos de módulos, cuentas, movimientos y auditoría se transmite en vivo por SSE y se persiste en Supabase sin recargar la página.

## 6. Arquitectura del Panel de Administración (Dashboard Modular por Botones)
- El **Panel de Administración (`/admin` y vista Admin)** funciona como un **Dashboard Modular Independiente** y minimalista navegado por 5 botones:
  1. **Centro de Mando (`overview`)**
  2. **Gestión de Usuarios (`users`)**
  3. **Gestión y Creación de Roles (`roles`)**
  4. **Acceso a Módulos (`modules`)**
  5. **Supabase & Stream SSE (`realtime`)**

---

## 7. Regla de Oro para Nuevos Módulos y Componentes
Para que **FinanceFlow V3** mantenga su identidad coherente sin degradarse con el tiempo, **todo nuevo módulo, vista, diálogo o tarjeta DEBE cumplir**:
1. **Contenedores y Paneles:** Utilizar siempre `.bg-rose-card` o `.bg-rose-glass` con bordes `.border-rose-subtle`. Nunca usar fondos planos clínicos (#ffffff puro o grises descoloridos).
2. **Números Financieros:** Cualquier valor en pesos colombianos, porcentajes o cantidades debe ir envuelto en `font-mono font-semibold` o `font-mono font-bold`.
3. **Acciones Principales:** Botón en burdeos refinado (`.bg-brand-red .shadow-brand-red text-white`) o contraste monocromático mate (`bg-zinc-900 text-white dark:bg-white dark:text-zinc-950`).
4. **Modales y Diálogos:** Centrados fijos en el viewport (`fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-md animate-apple-view`) para evitar cualquier scroll forzado.
5. **Gating de Funciones:** Ninguna función restringida debe desbloquearse sin pasar por `ProCheckoutModal` si el usuario no tiene la membresía correspondiente.

---

## 8. Verificación Obligatoria, Cohesión Visual Total y Skills de Frontend / Diseño
1. **Prueba siempre todo lo que haces (Regla Innegociable):**
   - Nunca des una tarea por terminada solo porque compila con `tsc`.
   - Verifica siempre en ejecución real los flujos modificados (clic en botones, apertura y cierre de modales, respuestas de API, validaciones de hooks de React y pruebas unitarias).
   - Comprueba explícitamente que no haya violaciones de *Rules of Hooks* (ningún `useState`/`useEffect` después de un `return` condicional) ni efectos que cancelen timers o peticiones activas.
2. **Cohesión Visual Total Obligatoria (Todos los Paneles Incluyendo Admin):**
   - Cada vez que se cambie el diseño, la paleta o el sistema visual, **DEBEN actualizarse TODOS los paneles y vistas de la plataforma** — Dashboard, Registro rápido, Movimientos, Cuentas/Wallet, Avisos, Metas, Quincena, Importar, Ajustes, Login, Modales y **el Panel de Administración (`/admin`)** — para que toda la aplicación comparta exactamente la misma estética sin pantallas rezagadas.
   - **Dock Inferior Intocable:** El dock inferior (`AppleFloatingDock`) conserva su diseño y comportamiento actual salvo que el usuario pida explícitamente modificarlo.
   - **Dirección Estética Activa («Aurora Prism & Luminous Color»):** Fondo atmosférico multicolor en modo claro y oscuro, tarjetas luminosas `.bg-rose-card` con bordes `.border-rose-subtle`, héroes vibrantes `.ff-hero-prism` / `.ff-hero-admin` y tarjetas KPI cromáticas (`.ff-tile-emerald`, `.ff-tile-coral`, `.ff-tile-violet`, `.ff-tile-amber`) manteniendo contraste WCAG 2.2 AA (≥ 4.5:1).
3. **Skill `modern-web-guidance` obligatoria en Frontend:**
   - Antes de implementar o modificar cualquier UI, CSS, modal/diálogo, popover, tabla, formulario, animación, accesibilidad o lógica JS de cliente, ejecuta **primero** la skill `modern-web-guidance` (`search` + `retrieve`) y aplica las APIs modernas de la plataforma web (p. ej. `<dialog>` nativo con `showModal()` y `closedby`, `overscroll-behavior: contain`, gradientes `in oklch`/`in oklab` con fallbacks documentados).
4. **Skill `frontend-design` de Anthropic para Detalles Visuales:**
   - Para decisiones visuales, jerarquía tipográfica, composición, micro-interacciones y pulido estético, aplica los principios de la skill `frontend-design` de Anthropic (diseño intencional, sin plantillas genéricas, ritmo visual claro y alto impacto estético).
5. **Commits Locales y Push Automático a GitHub (`FinanceFlow`):**
   - Al finalizar y verificar cada cambio o funcionalidad (`tsc --noEmit` + pruebas en verde), crea siempre un **commit local en Git** (`git add` selectivo + `git commit -m "<tipo>: <resumen claro>"` usando Conventional Commits: `feat:`, `fix:`, `style:`, `refactor:`, `chore:`) y haz **`git push`** a `origin` (`FinanceFlow`) para mantener tanto la rama local como GitHub siempre actualizadas.
   - **Nunca incluyas archivos locales o sensibles** (`.env*.local`, `.realtime-store.json`, `.claude/settings.local.json`).
