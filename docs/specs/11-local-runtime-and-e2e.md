# Spec 11 — Runtime Local Único, Apagado Limpio y Suite E2E Playwright (`S25`)

> **Sesión asignada:** `S25` (1 commit único: `feat(s25-spec11): runtime local unico, apagado limpio, lanzador windows y e2e playwright`)
> **Referencia visual:** `docs/design/design.md` (secciones 2, 3 y 4) + `docs/design/screens/01-dashboard.png` (ubicación del botón de apagado en el pie del sidebar).

---

## 1. Objetivo y dependencias

- **Depende de:** `Spec 00` a `Spec 10` (aplicación completa funcional en desarrollo y tests unitarios/integración en verde).
- **Objetivo:** Empaquetar la aplicación como un **ejecutable local único** (Hono sirviendo la API `/api/*` y el bundle estático de React `dist/web` en `127.0.0.1:3456`), implementar el apagado seguro `POST /api/shutdown` con botón integrado en el sidebar, crear el lanzador idempotente de Windows `scripts/start-app.ps1` en modo ventana de escritorio (`--app`), construir la suite **Playwright E2E** sobre el build real de producción y actualizar `pnpm verify` para incorporar `pnpm test:e2e`.
- **Fuera de alcance de esta Spec:** Empaquetado nativo con Tauri/Electron, instaladores `.msi`/`.exe`, autenticación remota o despliegue en la nube.

---

## 2. Reglas técnicas e invariantes

1. **Aislamiento de red y configuración por entorno (`entry.ts`):**
   - Escucha estrictamente en `127.0.0.1` (nunca `0.0.0.0`).
   - Variables soportadas con valores por defecto seguros:
     - `PORT` (default `3456`).
     - `DATABASE_URL` (default `file:data/finanzas.db`).
     - `SERVE_STATIC` (`"true"` en producción; `false` en desarrollo con Vite).
   - Al arrancar, ejecuta `runMigrations(db)` automáticamente antes de aceptar peticiones HTTP.
2. **Enrutado único Producción (`dist/web` + `/api/*`):**
   - Cualquier ruta `/api/*` no registrada debe devolver **HTTP `404` en JSON (`ApiErrorSchema`)**, nunca `index.html`.
   - Cuando `SERVE_STATIC === "true"`, los activos estáticos (`/assets/*`, favicon, etc.) se sirven desde `dist/web` y cualquier otra ruta GET de navegación (`/`, `/accounts`, `/portfolio/:id`, etc.) devuelve `dist/web/index.html` (SPA fallback).
3. **Apagado seguro (`POST /api/shutdown`):**
   - Devuelve HTTP `200` con `{ shuttingDown: true }`.
   - Tras un retardo breve (~100 ms para garantizar el envío de la respuesta al navegador), ejecuta la secuencia de cierre ordenado: cerrar el servidor HTTP → cerrar conexión SQLite (`container.close()`, haciendo checkpoint limpio del WAL) → `process.exit(0)`.
   - **Inyectabilidad obligatoria para TDD:** `createApp({ container, onShutdown })` recibe el callback `onShutdown` inyectado para que los tests de Vitest puedan verificar la invocación sin matar el proceso de pruebas.
   - Registrar también manejadores para `SIGINT` y `SIGTERM` en `entry.ts`.
4. **Lanzador idempotente Windows (`scripts/start-app.ps1`):**
   - Comprueba si `http://127.0.0.1:3456/api/health` responde `200`.
   - Si **ya está corriendo**, abre directamente la ventana en modo aplicación sin levantar un segundo servidor.
   - Si **no está corriendo**:
     1. Verifica que existan `dist/server/entry.js` y `dist/web/index.html` (si faltan, ejecuta `pnpm build`).
     2. Arranca `node dist/server/entry.js` con `SERVE_STATIC=true` en segundo plano (`Start-Process -WindowStyle Hidden`).
     3. Hace *polling* a `GET http://127.0.0.1:3456/api/health` hasta 15 segundos (intervalo 300 ms); si no responde, muestra error claro y sale con código `1`.
     4. Abre Microsoft Edge o Google Chrome con el flag `--app=http://127.0.0.1:3456` (si ninguno está instalado en las rutas estándar, recurre a `Start-Process "http://127.0.0.1:3456"`).
5. **Aislamiento de la suite Playwright E2E:**
   - Corre **siempre contra el build real** (`dist/server/entry.js` + `dist/web`), nunca contra Vite dev server ni datos *mock*.
   - Usa puerto dedicado (`3457`) y base de datos temporal dedicada (`data/e2e-test.db`, eliminada antes y después de la ejecución) para no tocar nunca `data/finanzas.db`.
6. **Actualización final de scripts en `package.json`:**
   - `"start"`: `"cross-env SERVE_STATIC=true node dist/server/entry.js"` (o script equivalente compatible con Windows/PowerShell).
   - `"test:e2e"`: `"playwright test"`
   - `"verify"`: `"pnpm lint && pnpm typecheck && pnpm test:run && pnpm build && pnpm test:e2e"`

---

## 3. Contratos compartidos (`src/shared/contracts/shutdown.contract.ts`)

```ts
import { z } from "zod";

export const ShutdownResponseSchema = z.object({
  shuttingDown: z.literal(true),
});

export type ShutdownResponseDto = z.infer<typeof ShutdownResponseSchema>;
```

---

## 4. Plan por capas hexagonales

### 4.1 `src/domain/` y `src/application/`
- Sin cambios en esta Spec (lógica de negocio 100% completa desde `Spec 10`).

### 4.2 `src/infrastructure/`
- `http/routes/shutdown.routes.ts`:
  - `POST /api/shutdown`: responde `200` con `ShutdownResponseSchema` y programa la invocación de `onShutdown()`.
- `http/server.ts`:
  - Montar `/api/shutdown`.
  - Añadir manejador `app.notFound(...)` que devuelva `404` con `ApiErrorSchema` (`code: "NOT_FOUND"`) para cualquier ruta `/api/*`.
  - Cuando `staticDir` esté configurado (`SERVE_STATIC === "true"`), servir archivos estáticos de `dist/web` con `@hono/node-server/serve-static` y devolver `dist/web/index.html` como fallback para rutas SPA no-API.
- `http/entry.ts`:
  - Leer `PORT`, `DATABASE_URL`, `SERVE_STATIC`.
  - Ejecutar `runMigrations`, arrancar servidor en `127.0.0.1`, inyectar `onShutdown` real (cierre HTTP + `container.close()` + `process.exit(0)`) y registrar `SIGINT` / `SIGTERM`.
- `scripts/start-app.ps1`:
  - Script PowerShell idempotente documentado en `README.md` (con instrucciones breves para crear acceso directo en el escritorio si el usuario lo desea).

### 4.3 `src/ui/` — Especificación de Frontend

#### 1. Integración en Layout (`src/ui/layout/AppShell.tsx`)
- **Referencia visual:** `docs/design/design.md` + `docs/design/screens/01-dashboard.png`.
- **Ubicación:** Pie de la barra lateral izquierda (`AppShell`), junto al indicador `HealthIndicator`.
- **Elemento añadido:** Botón discreto de texto + icono `Power` de Lucide (**"Apagar aplicación"**) con estilo neutro que pasa a `hover:text-negative hover:bg-negative/10`.

#### 2. Árbol de componentes (3 niveles)
- **Nivel 2a (`src/ui/components/`):** Reutilizar `ConfirmDialog` (cero componentes nuevos en `components/`).
- **Layout (`src/ui/layout/`):**
  - `AppShell.tsx`: Añade estado `isShutDown: boolean`, botón *"Apagar aplicación"* y `ConfirmDialog` de confirmación (*"¿Apagar la aplicación?"*, *"El servidor local y la base de datos se cerrarán de forma segura."*).
  - `ShutdownScreen.tsx`: Pantalla limpia centrada sobre `bg-canvas` mostrada tras recibir `200` de `POST /api/shutdown`: icono de verificación verde, título *"Aplicación cerrada de forma segura"*, subtítulo *"Todos tus datos locales están guardados. Ya puedes cerrar esta ventana del navegador."* (y se desactiva el *polling* de `useHealth()` para no disparar alertas de desconexión).
- **Capa API (`src/ui/api/health.api.ts`):**
  - Añadir hook `useShutdown()` (`POST /api/shutdown`, validado con `ShutdownResponseSchema`).

#### 3. Flujos de interacción y estado
1. Pulsar **"Apagar aplicación"** en el pie del sidebar → abre `ConfirmDialog`.
2. Pulsar **"Apagar"** → ejecuta `POST /api/shutdown` → al recibir `200 { shuttingDown: true }`, cancela consultas activas de TanStack Query y muestra `ShutdownScreen`.
3. Si falla la petición (p. ej. el servidor ya estaba detenido), muestra `InlineBanner` o toast informativo indicando que la conexión ya está cerrada.

#### 4. Estados obligatorios de UI
- **Loading:** Botón *"Apagar"* en `ConfirmDialog` en estado `isLoading` mientras cursa la petición.
- **Empty / Cerrado:** `ShutdownScreen` limpia sin errores falsos de red.
- **Error de API:** Mensaje controlado en toast si la petición falla antes de cerrar.
- **Validación:** Validación Zod de `ShutdownResponseSchema` en `apiFetch`.

### 4.4 Suite Playwright E2E (`e2e/` y `playwright.config.ts`)
- `playwright.config.ts`:
  - `baseURL: "http://127.0.0.1:3457"`.
  - `webServer`: limpia `data/e2e-test.db` (si existe) y arranca `node dist/server/entry.js` con `PORT=3457`, `SERVE_STATIC=true`, `DATABASE_URL=file:data/e2e-test.db`, esperando `/api/health`.
  - `retries: 0` en local, `trace: "on-first-retry"`, navegador Chromium.
- **Escenario E2E 1 — Ciclo financiero completo (`e2e/full-lifecycle.spec.ts`):**
  1. Abrir `/` → comprobar estado vacío de bienvenida.
  2. Ir a `/accounts` → crear 2 cuentas (*Cuenta Nómina* `5.000,00 €` y *Cuenta Ahorro* `10.000,00 €`).
  3. Ir a `/portfolio` → crear 2 vehículos (*Fondo MSCI World* `0,00 €` y *ETF S&P 500* `0,00 €`).
  4. Ir a `/transactions` → registrar compra de `2.000,00 €` desde *Cuenta Nómina* hacia *Fondo MSCI World* y traspaso (`switch`) de `500,00 €` hacia *ETF S&P 500*.
  5. Ir a `/monthly-close` → completar los 4 pasos (introducir ingresos/gastos, valorar ambos vehículos disparando una alerta ±25% no bloqueante, confirmar y cerrar mes).
  6. Ir a `/goals` → crear un objetivo anual de ahorro y verificar barra de progreso con marca de ritmo esperado.
  7. Ir a `/` (Dashboard) → comprobar que los 4 KPIs, las cuentas activas y el pulso de objetivos muestran cifras reales consistentes (`Patrimonio Neto = Liquidez + Cartera`).
  8. Ir a `/transactions` → ejecutar **Venta Total** (`isFullLiquidation`) sobre *ETF S&P 500* → verificar en `/portfolio` que quedó archivado y a `0,00 €`.
- **Escenario E2E 2 — Backup portable y Reset destructivo (`e2e/backup-roundtrip.spec.ts`):**
  1. Ir a `/settings` → pulsar *"Cargar datos de demostración"* y confirmar.
  2. Navegar a `/` y capturar el texto exacto del KPI **Patrimonio Neto**.
  3. Volver a `/settings` → pulsar *"Exportar copia JSON"* y capturar el archivo descargado vía evento `download` de Playwright.
  4. Pulsar *"Borrar todos los datos"* → verificar que el botón de confirmación está deshabilitado hasta escribir `"BORRAR"` → confirmar reset.
  5. Ir a `/` y comprobar que muestra el estado vacío sin datos.
  6. Volver a `/settings` → subir el JSON exportado → comprobar tabla de previsualización válida → confirmar restauración.
  7. Volver a `/` y comprobar que el KPI **Patrimonio Neto** coincide **exactamente al céntimo** con el valor capturado en el paso 2.

---

## 5. Plan TDD obligatorio (Red → Green → Refactor)

Ejecutar cada bloque escribiendo primero el test, verificando que falla (`Red`), implementando el mínimo necesario (`Green`) y refactorizando:

1. **Ciclo TDD 1 — `POST /api/shutdown`, `404` API y SPA fallback (`src/infrastructure/http/__tests__/runtime.routes.test.ts`):**
   - `POST /api/shutdown` responde `200 { shuttingDown: true }` e invoca el spy `onShutdown` exactamente una vez.
   - `GET /api/ruta-inexistente` responde `404` con `Content-Type: application/json` y formato `ApiErrorSchema` (incluso con `staticDir` activo).
   - Con `staticDir` apuntando a un directorio temporal con `index.html`, `GET /accounts` y `GET /portfolio/abc` devuelven `200` con el contenido de `index.html`.
2. **Ciclo TDD 2 — Flujo de apagado en `AppShell` (`src/ui/layout/__tests__/AppShell.shutdown.test.tsx`):**
   - Al pulsar *"Apagar aplicación"* se abre `ConfirmDialog` sin llamar todavía a `POST /api/shutdown`.
   - Al confirmar, invoca `POST /api/shutdown` y renderiza `ShutdownScreen` (*"Aplicación cerrada de forma segura"*).
3. **Ciclo TDD 3 — Suite Playwright E2E (`pnpm test:e2e`):**
   - Ejecutar `pnpm build` y `pnpm test:e2e` verificando en verde `e2e/full-lifecycle.spec.ts` y `e2e/backup-roundtrip.spec.ts` sobre SQLite temporal (`data/e2e-test.db`).
   - Confirmar que `data/e2e-test.db` queda eliminada al finalizar y `data/finanzas.db` no ha sido modificada.

---

## 6. Criterio de aceptación (DoD)

- [ ] Ciclo TDD completado en `/api/shutdown`, SPA fallback, `AppShell` shutdown y suite Playwright E2E.
- [ ] `pnpm build && pnpm start` levanta el servidor único en `http://127.0.0.1:3456` sirviendo tanto `/api/*` como todas las pantallas React sin depender de Vite.
- [ ] `scripts/start-app.ps1` verificado manualmente en Windows: arranca el servidor si está apagado, abre la app en modo ventana `--app` y es idempotente si se ejecuta una segunda vez.
- [ ] Botón **"Apagar aplicación"** en el sidebar cierra el servidor y SQLite limpiamente mostrando `ShutdownScreen`.
- [ ] `pnpm verify` (`lint` + `typecheck` + `test:run` + `build` + `test:e2e`) pasa completamente en verde sin `eslint-disable`, `@ts-ignore`, `@ts-expect-error` ni `as any`.