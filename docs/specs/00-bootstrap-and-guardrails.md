# Spec 00 — Bootstrap, Guardrails Hexagonales, Seguridad Local, Tailwind v4 y Base UI (`S01`)

> **Sesión asignada:** `S01` (1 commit único: `feat(s01-spec00): bootstrap, guardrails hexagonales, seguridad local, tailwind v4 y base ui`)
> **Referencia visual:** `docs/design/design.md` + `docs/design/screens/01-dashboard.png` (exclusivamente para estructura de `AppShell`, sidebar, tipografía y tokens). 

---

## 1. Objetivo y dependencias

- **Depende de:** Ninguna (punto de partida del repositorio; `scripts/check-guardrails.mjs` ya existe en el repositorio inicial).
- **Objetivo:** Inicializar el proyecto completo (`pnpm`), materializar el árbol de carpetas de `AGENTS.md`, configurar **Tailwind CSS v4** (`@tailwindcss/vite`) + shadcn/ui + tokens de `docs/design/design.md`, activar las fronteras hexagonales y de UI en `eslint.config.js`, conectar `scripts/check-guardrails.mjs` en `pnpm verify`, configurar Vitest + Testing Library para trabajar en **TDD estricto**, levantar Hono con `GET /api/health`, blindar la API con **hardening OWASP + token de sesión local efímero (`POST /api/auth/bootstrap`)** y construir `AppShell` junto a los 6 componentes base que nacen en esta Spec.
- **Fuera de alcance de esta Spec:** Tablas SQLite, Drizzle ORM, lógica de dominio financiero (`Money`, `YearMonth`), datos *mock*, pantallas de login/JWT o contenido de pantallas futuras (las rutas pendientes muestran solo un placeholder limpio con su título).

---

## 2. Reglas técnicas e invariantes de arquitectura

1. **Cumplimiento de `AGENTS.md`:** Respetar estrictamente el árbol de carpetas, el ciclo **TDD (Red → Green → Refactor)** y la prohibición de patrones inseguros (`eslint-disable`, `@ts-ignore`, `as any`, `parseFloat` en moneda). Prohibido modificar `scripts/check-guardrails.mjs` para relajar reglas.
2. **TypeScript estricto (`tsconfig.json`):** `strict: true`, `noUncheckedIndexedAccess: true`, `exactOptionalPropertyTypes: true`, `noImplicitReturns: true` y alias `@/*` -> `src/*`.
3. **Fronteras ESLint (`eslint.config.js` con `eslint-plugin-boundaries` + `eslint-import-resolver-typescript`):**
   - Backend hexagonal: `shared`, `domain`, `application`, `infrastructure`.
   - Frontend 3 niveles: `ui-primitives`, `ui-domain-components`, `ui-components`, `ui-api`, `ui-lib`, `ui-layout`, `ui-feature` (con `capture: ["featureName"]` bloqueando imports entre features hermanas), `ui-app`.
4. **Estilado exclusivo con Tailwind CSS v4:**
   - Plugin `@tailwindcss/vite` en `vite.config.ts`.
   - Tokens `@theme` exactos de `docs/design/design.md` en `src/ui/styles/globals.css`.
   - Utilidad `cn()` (`clsx` + `tailwind-merge`) en `src/ui/lib/utils.ts`.
5. **Aislamiento de red local:** Hono escucha únicamente en `127.0.0.1:3456`. Vite corre en `127.0.0.1:5173` con proxy transparente de `/api` hacia `http://127.0.0.1:3456`.
6. **Seguridad OWASP y Token de Sesión Efímero (ADR-07):**
   - Al arrancar `entry.ts`, se genera en RAM un token aleatorio de 256 bits (`crypto.randomBytes(32).toString("hex")`) que muere al apagar la app.
   - Cabeceras OWASP (`secureHeaders()` de Hono) activas globalmente, con CSP que permita `fonts.googleapis.com` y `fonts.gstatic.com` para `Plus Jakarta Sans` e `Inter`.
   - Validación estricta de `Host` (anti DNS Rebinding → `403`), validación de `Origin` + cabecera `X-Cierre-Client: web` en métodos de escritura (`POST`, `PUT`, `PATCH`, `DELETE` → `403`) y `bodyLimit` de `1 MB` en `/api/*` (`413`).
   - Todas las rutas `/api/*` (salvo `GET /api/health` y `POST /api/auth/bootstrap`) exigen la cookie `cierre_session` (`HttpOnly; SameSite=Strict; Path=/`) validada en tiempo constante con `crypto.timingSafeEqual` → inyecta `c.set("userId", "local-user")` o devuelve `401 UNAUTHORIZED`.
   - Prohibido exponer `err.stack` o errores crudos de base de datos en respuestas JSON.
7. **Scripts obligatorios en `package.json`:**
   - `"dev"`: levanta en paralelo Hono (`tsx watch`) y Vite (`concurrently`).
   - `"guardrails"`: `"node scripts/check-guardrails.mjs"`
   - `"lint"`: `"eslint ."`
   - `"typecheck"`: `"tsc --noEmit"`
   - `"test"`: `"vitest"` (modo watch para TDD interactivo)
   - `"test:run"`: `"vitest run"`
   - `"build"`: compila frontend (`dist/web`) y backend (`dist/server`).
   - `"verify"`: `"pnpm guardrails && pnpm lint && pnpm typecheck && pnpm test:run && pnpm build"`

---

## 3. Contratos compartidos (`src/shared/`)

### `src/shared/contracts/common.contract.ts`
```ts
import { z } from "zod";

export const ApiErrorSchema = z.object({
  code: z.string().min(1),
  message: z.string().min(1),
  details: z.record(z.string(), z.unknown()).optional(),
});

export type ApiErrorDto = z.infer<typeof ApiErrorSchema>;

export const YearMonthSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Formato esperado YYYY-MM");

export type YearMonthString = z.infer<typeof YearMonthSchema>;

export const IsoDateSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, "Formato esperado YYYY-MM-DD");

export const CentsSchema = z.number().int("El importe debe ser un entero en céntimos");
```

### `src/shared/contracts/health.contract.ts`
```ts
import { z } from "zod";

export const HealthResponseSchema = z.object({
  status: z.literal("ok"),
  version: z.string().min(1),
  timestamp: z.string().datetime(),
});

export type HealthResponseDto = z.infer<typeof HealthResponseSchema>;
```

### `src/shared/formatters/` (funciones puras vía TDD)
- `money.ts`:
  - `formatCentsToEur(cents: number, options?: { showSign?: boolean }): string`
  - `formatCentsCompactEur(cents: number): string` (para ejes Y de Recharts: `0 €`, `15k €`, `140k €`)
  - `parseEurInputToCents(raw: string): number | null` (soporta `"1.250,50"`, `"1250,5"`, `"-4,50"`, rechaza texto inválido; conversión aritmética exacta sobre string sin `parseFloat * 100`).
- `percent.ts`:
  - `formatRatioToPercent(ratio: number, options?: { showSign?: boolean; decimals?: number }): string` (`0.187` → `"+18,7%"`).
- `date.ts`:
  - `formatYearMonthLong(ym: string): string` (`"2026-11"` → `"Noviembre 2026"`).
  - `formatYearMonthShort(ym: string): string` (`"2026-11"` → `"Nov 26"`).

---

## 4. Plan por capas hexagonales

### 4.1 Esqueleto de carpetas (`src/domain/` y `src/application/`)
- Crear el árbol exacto definido en `AGENTS.md` con `.gitkeep` en las subcarpetas aún vacías (`domain/{entities,value-objects,errors,services,ports}`, `application/use-cases`, `infrastructure/{persistence/drizzle,di}`, `ui/components/domain`, `ui/features`) para que `eslint-plugin-boundaries` opere sobre toda la estructura desde el día 1.

### 4.2 `src/infrastructure/http/`
- `middleware/security.ts`:
  - `secureHeaders()` de Hono con `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer` y CSP restrictiva (`default-src 'self'`, estilos/fuentes de Google Fonts para `Plus Jakarta Sans` e `Inter`).
  - Validación de `Host` contra hosts locales permitidos (`127.0.0.1:<PORT>`, `localhost:<PORT>`, y `localhost` en entorno de test) → `403 FORBIDDEN`.
  - Validación CSRF en métodos de escritura (`POST`, `PUT`, `PATCH`, `DELETE`) sobre `/api/*`: exige `X-Cierre-Client: web` y, si viene cabecera `Origin`, que coincida con orígenes locales permitidos (`:3456` y `:5173` en dev) → `403 FORBIDDEN`.
  - `bodyLimit` global de `1 MB` en `/api/*` → `413 PAYLOAD_TOO_LARGE` (`ApiErrorSchema`).
- `middleware/session-auth.ts`:
  - Middleware `createSessionAuthMiddleware(sessionToken: string)` que exime únicamente `GET /api/health` y `POST /api/auth/bootstrap`.
  - Lee la cookie `cierre_session`, valida longitud y compara con `crypto.timingSafeEqual`. Si es válida fija `c.set("userId", LOCAL_USER_ID)`; en caso contrario responde `401 UNAUTHORIZED` (`ApiErrorSchema`).
- `routes/auth.routes.ts`:
  - `POST /api/auth/bootstrap`: emite `Set-Cookie: cierre_session=<sessionToken>; HttpOnly; SameSite=Strict; Path=/` y responde `204 No Content`.
- `routes/health.routes.ts`:
  - `GET /api/health`: responde `200` validado con `HealthResponseSchema`.
- `error-handler.ts`:
  - Middleware global `onError` de Hono que traduce `ZodError` → `400` (`VALIDATION_ERROR`), errores de autorización/acceso (`401` / `403`) y errores inesperados → `500` (`INTERNAL_ERROR`) devolviendo siempre `ApiErrorSchema` **sin `err.stack` ni mensajes crudos de SQLite**.
- `server.ts`:
  - Fábrica `createApp({ sessionToken, allowedPort? })` que registra middlewares de seguridad, `sessionAuthMiddleware`, `onError`, `/api/health` y `/api/auth/bootstrap`.
- `entry.ts`:
  - Genera `sessionToken = crypto.randomBytes(32).toString("hex")` en memoria y arranca `@hono/node-server` en `127.0.0.1` (`process.env.PORT ?? 3456`).
- `__tests__/test-auth.ts`:
  - Helper reutilizable en las Specs `02`–`11` exportando `TEST_SESSION_TOKEN` y `authHeaders()` (`{ Cookie: "cierre_session=...", "X-Cierre-Client": "web", Host: "127.0.0.1:3456" }`).

### 4.3 `src/ui/` — Especificación de Frontend

#### 1. Configuración Tailwind CSS v4, Ruta y Layout
- **Tailwind CSS v4:** `@tailwindcss/vite` en `vite.config.ts` (junto a `@vitejs/plugin-react` y proxy `/api` → `http://127.0.0.1:3456`); `src/ui/styles/globals.css` con `@import "tailwindcss";` y el bloque `@theme` exacto de `docs/design/design.md`; fuentes **`Plus Jakarta Sans` e `Inter`** cargadas en `index.html`.
- **Referencia visual:** `docs/design/design.md` (secciones 2, 3, 4 y 8) + `docs/design/screens/01-dashboard.png`.
- **Rutas en `src/ui/App.tsx`** (envueltas en `AppShell`, `QueryClientProvider` y `Toaster`):
  - `/`, `/monthly-close`, `/accounts`, `/portfolio`, `/portfolio/:id`, `/transactions`, `/goals`, `/settings`.
  - Al montar `App.tsx`, invoca `bootstrapSession()` (`POST /api/auth/bootstrap`) antes de habilitar las consultas protegidas de la app.
  - En Spec 00 renderizan `PendingRoutePlaceholder` con su `h1` oficial y aviso neutro *"Módulo pendiente de implementación"* (cero datos *mock*).

#### 2. Árbol de componentes (3 niveles)
- **Nivel 1 (`src/ui/components/ui/` — shadcn/ui):** `button.tsx`, `input.tsx`, `sheet.tsx`, `badge.tsx`, `skeleton.tsx`, `sonner.tsx`.
- **Nivel 2a (`src/ui/components/` — Nacen en Spec 00):**
  - `MoneyInput.tsx` (input controlado en `€`, `tabular-nums`, `valueCents: number | null`, `onChangeCents`, `allowNegative?: boolean`, `error?: string`).
  - `DrawerShell.tsx` (panel lateral derecho `max-w-[420px]` sobre `Sheet`, cabecera fija, cuerpo con scroll y pie fijo).
  - `PercentBadge.tsx` (variantes `positive | negative | warning | neutral`, `tabular-nums`).
  - `InlineBanner.tsx` (variantes `warning | error | info`, icono Lucide y botón opcional `onRetry`).
  - `EmptyState.tsx` (icono, título, descripción y CTA opcional).
  - `TableSkeleton.tsx` (`rows?: number`, `columns?: number`).
- **Layout (`src/ui/layout/`):**
  - `AppShell.tsx`: Sidebar izquierda fija `w-60` (colapsable en `< lg`), logo, CTA **"Cierre Mensual"** (`bg-brand text-white hover:bg-brand-hover`), 5 enlaces principales, enlace *Ajustes y Datos* y `HealthIndicator` en el pie.
- **Capa API (`src/ui/api/`):**
  - `http-client.ts`:
    - `bootstrapSession()`: ejecuta `POST /api/auth/bootstrap` con `credentials: "same-origin"` y `X-Cierre-Client: web`.
    - `apiFetch<T>(url, schema, init)`: envía siempre `credentials: "same-origin"` y `X-Cierre-Client: web`, parsea errores con `ApiErrorSchema` → `ApiClientError(status, code, message, details)`. Si recibe `401` (p. ej. tras reinicio del servidor local), reintenta una sola vez tras llamar a `bootstrapSession()`.
  - `health.api.ts`: `useHealth()` (`queryKey: ["health"]`, `retry: 1`).

#### 3. Mapeo DTO → UI (`HealthResponseDto`)
| Elemento en pie de Sidebar | Campo / Estado | Clases Tailwind y formato |
|---|---|---|
| Punto de estado | `status === "ok"` | `h-2 w-2 rounded-full`: `bg-positive` si ok, `bg-negative` si error, `bg-ink-muted animate-pulse` si cargando. |
| Etiqueta | `version` | `text-xs text-ink-muted`: `"Local · v{version}"` (si error: `"API desconectada"`). |

#### 4. Flujos de interacción y estado
1. Al abrir `http://127.0.0.1:5173`, `App.tsx` llama silenciosamente a `POST /api/auth/bootstrap` (establece cookie `HttpOnly`) y `AppShell` consulta `GET /api/health` vía proxy de Vite.
2. Al navegar entre los 7 enlaces del sidebar, la ruta activa aplica `bg-brand-soft text-brand font-medium`.
3. Si Hono está caído, `HealthIndicator` muestra `"API desconectada"` sin bloquear el renderizado.

#### 5. Estados obligatorios de UI
- **Loading:** Indicador de salud pulsante (`"Conectando..."`); `TableSkeleton` listo para Specs siguientes.
- **Empty:** `EmptyState` disponible y renderizado en rutas pendientes.
- **Error de API:** `InlineBanner` variante `error` con botón *"Reintentar"* y `HealthIndicator` en rojo.
- **Validación:** `MoneyInput` aplica `border-negative`, `aria-invalid="true"` y mensaje auxiliar cuando recibe `error`.

---

## 5. Plan TDD obligatorio (Red → Green → Refactor)

Ejecutar cada ciclo escribiendo primero el test, verificando que falla con `pnpm test:run`, implementando el mínimo para pasarlo y refactorizando:

1. **Ciclo TDD 1 — Formateadores (`src/shared/formatters/__tests__/`):**
   - `formatCentsToEur`: `0` → `"0,00 €"`, `14285000` → `"142.850,00 €"`, `-450` → `"-4,50 €"`, `showSign: true` → `"+12,30 €"`.
   - `parseEurInputToCents`: `"1.250,50"` → `125050`, `"19,99"` → `1999`, `"-4,5"` → `-450`, `"abc"` → `null`, `""` → `null`.
   - `formatCentsCompactEur`, `formatRatioToPercent`, `formatYearMonthLong`, `formatYearMonthShort`.
2. **Ciclo TDD 2 — Ruta HTTP y manejo de errores (`src/infrastructure/http/__tests__/health.routes.test.ts`):**
   - `GET /api/health` responde `200`, `status: "ok"` y cumple `HealthResponseSchema`.
   - Error controlado devuelve `ApiErrorSchema` con el código HTTP correspondiente y **nunca** incluye `stack`.
3. **Ciclo TDD 3 — Componente `MoneyInput` (`src/ui/components/__tests__/MoneyInput.test.tsx`):**
   - Escribir `"1234,56"` emite `123456`; escribir `"19,99"` emite `1999`.
   - Con `allowNegative={false}` impide valores negativos.
   - Con prop `error` muestra el mensaje y `aria-invalid="true"`.
4. **Ciclo TDD 4 — Seguridad OWASP y sesión efímera (`src/infrastructure/http/__tests__/security.test.ts`):**
   - **Cabeceras OWASP:** `GET /api/health` devuelve `x-content-type-options: nosniff` y `x-frame-options: DENY`.
   - **Anti DNS Rebinding:** Petición con `Host: evil.com` devuelve `403 FORBIDDEN` (`ApiErrorSchema`).
   - **Anti CSRF:** `POST /api/auth/bootstrap` sin cabecera `X-Cierre-Client: web` o con `Origin: https://evil.com` devuelve `403 FORBIDDEN`.
   - **Sesión efímera:** Ruta protegida `/api/...` sin cookie o con cookie inválida devuelve `401 UNAUTHORIZED`; `POST /api/auth/bootstrap` válido devuelve `204` con `Set-Cookie` (`cierre_session=...`, `HttpOnly`, `SameSite=Strict`); reenviar esa cookie permite acceder e inyecta `userId = "local-user"`.
   - **Límite de payload:** Body superior a `1 MB` en ruta `/api/*` devuelve `413 PAYLOAD_TOO_LARGE` (`ApiErrorSchema`).
5. **Verificación negativa de guardrails (`pnpm guardrails` y `eslint-plugin-boundaries`, antes de cerrar `S01`):**
   - Import temporal de `src/infrastructure/` desde `src/domain/` → `pnpm lint` debe fallar.
   - Import temporal de `src/ui/features/accounts/` desde `src/ui/features/dashboard/` → `pnpm lint` debe fallar.
   - Ejecutar `pnpm guardrails` confirmando que devuelve `0 patrones prohibidos detectados en src/`.
   - Eliminar ambos imports temporales y dejar `pnpm verify` completamente limpio.

---

## 6. Criterio de aceptación (DoD)

- [ ] Árbol exacto de `AGENTS.md` creado y verificado con las 2 pruebas negativas de `eslint-plugin-boundaries`.
- [ ] `pnpm guardrails` (`scripts/check-guardrails.mjs`) conectado como primer paso de `pnpm verify`.
- [ ] Ciclo **TDD (Red → Green → Refactor)** seguido en formateadores, `/api/health`, `MoneyInput` y **seguridad OWASP / sesión efímera (`security.test.ts`)**.
- [ ] Helper `src/infrastructure/http/__tests__/test-auth.ts` creado y listo para reutilizar en Specs `02`–`11`.
- [ ] **Tailwind CSS v4** (`@tailwindcss/vite`) compila correctamente los tokens de `@theme` en `globals.css` con `Plus Jakarta Sans` e `Inter`.
- [ ] `pnpm verify` (`guardrails` + `lint` + `typecheck` + `test:run` + `build`) pasa en verde sin patrones prohibidos.
- [ ] `pnpm dev` arranca Vite (`5173`) y Hono (`3456`) simultáneamente, `POST /api/auth/bootstrap` emite la cookie `HttpOnly` al cargar la página y `AppShell` refleja `docs/design/design.md` y `docs/design/screens/01-dashboard.png` con indicador verde en el pie.
