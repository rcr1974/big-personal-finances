# Spec 07 — Asistente de Cierre Mensual y Detector de Erratas (`S15`, `S16` y `S17`)

> **Sesiones asignadas:**
> - `S15` (Parte A1 — Backend Borrador y Previsualización): `feat(s15-spec07): borrador, previsualizacion y detector de erratas`
> - `S16` (Parte A2 — Backend Complejo #3): `feat(s16-spec07): cierre mensual atomico y cierre de meses sin actividad`
> - `S17` (Parte B — Frontend + Promoción `components/domain/`): `feat(s17-spec07): asistente cierre mensual y promocion componentes dominio`
> **Referencia visual (`S17`):** `docs/design/design.md` (secciones 2, 3, 4 y 8) + `docs/design/screens/02-monthly-close.png`.

---

## 1. Objetivo y dependencias

- **Depende de:** `Spec 00`, `Spec 01`, `Spec 02` (`DrizzleAccountRepository`), `Spec 03` (`DrizzleVehicleRepository`), `Spec 04` (`DrizzleCapitalTransactionRepository`, `TransactionDrawer`, `TransactionTypeBadge`), `Spec 05` (`BalanceCalculator`, `DrizzleMonthlyFlowRepository`, `MonthNavigator`, `InlineMoneyCell`, `ReconcilePopover`) y `Spec 06` (`PortfolioCalculator`, `DrizzleValuationRepository`, `KpiCard`).
- **Objetivo:** Implementar el flujo guiado de cierre mensual en 4 pasos mediante 5 casos de uso (`GetMonthlyCloseDraft`, `PreviewMonthlyClose`, `SaveMonthlyCloseDraft`, `ExecuteMonthlyClose`, `CloseEmptyMonth`), el servicio puro `AnomalyDetector` (detector de erratas ±25% configurable vía `app_settings`), las rutas REST `/api/monthly-close/*`, la pantalla `/monthly-close` y la **promoción obligatoria** de `TransactionDrawer` y `ReconcilePopover` a `src/ui/components/domain/` para mantener el aislamiento entre features.
- **Fuera de alcance de esta Spec:** Pantalla de edición de ajustes de umbral de anomalías (corresponde a `Spec 10`; en esta Spec se lee `app_settings` aplicando el default `25%` / activado si aún no existe fila) y evaluación de objetivos anuales (`Spec 08`).

---

## 2. Reglas de negocio e invariantes

1. **Aislamiento por usuario (`userId`):** Todas las consultas, simulaciones y escrituras filtran obligatoriamente por `user_id = userId`. Referenciar cualquier cuenta o vehículo ajeno o inexistente lanza `NotFoundError` (`404`).
2. **Sugerencia automática de mes y detección de meses saltados (`GetMonthlyCloseDraft` — `S15`):**
   - **Mes sugerido (cuando no se pasa `?yearMonth`):**
     - Si existe al menos una fila en `monthly_flows` con `is_closed = true`, busca el `year_month` cerrado más reciente (`L`) y sugiere `L.next()` (siempre que `L.next() <= clock.currentYearMonth()`, en caso contrario sugiere `clock.currentYearMonth()`).
     - Si no existe ningún mes cerrado todavía, sugiere `clock.currentYearMonth()`.
   - **Meses saltados (`skippedMonths`):**
     - Determina el mes ancla `anchor`: si existe `L` (último mes cerrado), `anchor = L.next()`; si no existe `L`, `anchor` es el menor `startMonth` entre las cuentas y vehículos del usuario.
     - Si `targetMonth > anchor`, devuelve en `skippedMonths` todos los meses del rango `[anchor .. targetMonth.previous()]` que aún no estén cerrados (`is_closed = false`). Si no hay meses saltados, devuelve `[]`.
   - **Valoraciones sugeridas (Paso 3):** Para cada vehículo visible en `targetMonth` (`startMonth <= targetMonth` y no archivado antes de `targetMonth`), precarga su valoración explícita de `targetMonth` si existe; si no existe, precarga el valor *carry-forward* del mes anterior (o `initialValueCents`) con `hasExplicitValuation = false`.
3. **Detector de erratas (`AnomalyDetector` — 100% puro en `src/domain/services/`):**
   - Lee `anomalyAlertsEnabled` y `anomalyThresholdPct` desde `app_settings` (valores por defecto si no existe registro: `enabled = true`, `thresholdPct = 25`).
   - Si `anomalyAlertsEnabled === false`, devuelve `anomalies: []`.
   - Si está activado, evalúa dos reglas **estrictamente no bloqueantes** (avisos de revisión):
     - **Vehículos (`VEHICLE_VALUATION_ANOMALY`):** Calcula la base esperada del mes descontando movimientos de capital del propio mes (`expectedBaselineCents = previousValueCents + netVehicleFlowsInMonthCents`). Si `expectedBaselineCents > 0` y `|proposedValueCents - expectedBaselineCents| / expectedBaselineCents >= thresholdPct / 100`, emite alerta con variación porcentual exacta.
     - **Cuentas (`ACCOUNT_BALANCE_ANOMALY`):** Si `openingBalanceCents > 0` y `|closingBalanceCents - openingBalanceCents| / openingBalanceCents >= thresholdPct / 100`, emite alerta indicando cuenta, saldo inicial, saldo final propuesto y variación porcentual.
4. **Previsualización sin efectos secundarios (`PreviewMonthlyClose` — `S15`):**
   - **Nunca escribe en SQLite.** Simula en memoria con `BalanceCalculator`, `PortfolioCalculator` y `AnomalyDetector` el estado de `targetMonth` con los importes propuestos frente al mes inmediatamente anterior (`targetMonth.previous()`).
   - Devuelve comparativa **Antes vs. Después** (`liquidityCents`, `portfolioCents`, `netWorthCents`, `deltaCents`, `deltaRatio`), `monthlySavingsCents`, `savingsRateRatio` y `anomalies[]`.
5. **Guardado de borrador (`SaveMonthlyCloseDraft` — `S15`):**
   - Ejecutado dentro de `unitOfWork.run(async (repos) => ...)`.
   - Valida que todas las cuentas/vehículos existan (`404`) y cumplan `yearMonth >= startMonth` (`400`).
   - Hace *upsert* en `monthly_flows` preservando `isClosed = true` si la fila ya estaba cerrada y guardando `isClosed = false` en filas nuevas o abiertas.
   - Hace *upsert* en `valuations` para los vehículos incluidos en el borrador (sincronizando datos informativos en `vehicles` solo si `yearMonth` es la valoración más reciente de ese vehículo).
6. **Cierre definitivo atómico (`ExecuteMonthlyClose` — `S16`):**
   - Ejecutado íntegramente dentro de `unitOfWork.run(async (repos) => ...)` usando **solo** los `repos` del callback:
     1. Valida existencia de todas las cuentas y vehículos (`404`) y `yearMonth >= startMonth` (`400`).
     2. Hace *upsert* de todas las cuentas visibles del mes en `monthly_flows` marcando **`isClosed = true`**.
     3. Hace *upsert* de todas las valoraciones enviadas en `valuations` y sincroniza `infoUnits`, `infoUnitPriceCents` e `infoUpdatedAt` en `vehicles` únicamente cuando `yearMonth` sea la valoración más reciente del vehículo.
   - Si cualquier paso falla, SQLite revierte toda la transacción (`0` flujos cerrados, `0` valoraciones guardadas).
   - Las anomalías de `AnomalyDetector` **no bloquean** el cierre definitivo (el usuario puede confirmar tras revisarlas).
7. **Cierre de mes saltado sin actividad (`CloseEmptyMonth` — `S16`):**
   - Permite cerrar rápidamente un `yearMonth` saltado sin tener que recorrer los 4 pasos.
   - Dentro de `unitOfWork.run(async (repos) => ...)`:
     - Para cada cuenta visible en `yearMonth`: si ya existe fila en `monthly_flows`, conserva sus importes y marca `isClosed = true`; si no existe fila, inserta `incomeCents = 0`, `expenseCents = 0`, `adjustmentCents = 0`, `isClosed = true`.
     - Para cada vehículo visible en `yearMonth`: si no tiene valoración explícita en `yearMonth`, inserta valoración *carry-forward* con el valor del mes anterior (o `initialValueCents`) y `infoUnits`/`infoUnitPriceCents` heredados del mes previo.

---

## 3. Contratos compartidos (`src/shared/contracts/monthly-close.contract.ts`)

```ts
import { z } from "zod";
import { CentsSchema, YearMonthSchema } from "./common.contract";
import { MonthlyFlowRowDtoSchema, NonNegativeFlowCentsSchema } from "./monthly-flows.contract";
import { TransactionDtoSchema } from "./transactions.contract";
import { InfoUnitsSchema, NonNegativeCentsSchema } from "./vehicles.contract";

export const DraftVehicleValuationDtoSchema = z.object({
  vehicleId: z.string().uuid(),
  vehicleName: z.string().min(1),
  isinOrTicker: z.string().nullable(),
  institution: z.string().min(1),
  previousValueCents: NonNegativeCentsSchema,
  netVehicleFlowsInMonthCents: CentsSchema,
  totalValueCents: NonNegativeCentsSchema,
  hasExplicitValuation: z.boolean(),
  infoUnits: z.string().nullable(),
  infoUnitPriceCents: NonNegativeCentsSchema.nullable(),
});

export type DraftVehicleValuationDto = z.infer<typeof DraftVehicleValuationDtoSchema>;

export const GetMonthlyCloseDraftQuerySchema = z.object({
  yearMonth: YearMonthSchema.optional(),
});

export const GetMonthlyCloseDraftResponseSchema = z.object({
  yearMonth: YearMonthSchema,
  isMonthClosed: z.boolean(),
  skippedMonths: z.array(YearMonthSchema),
  transactions: z.array(TransactionDtoSchema),
  accountFlows: z.array(MonthlyFlowRowDtoSchema),
  vehicleValuations: z.array(DraftVehicleValuationDtoSchema),
});

export type GetMonthlyCloseDraftResponseDto = z.infer<typeof GetMonthlyCloseDraftResponseSchema>;

export const MonthlyCloseFlowInputSchema = z.object({
  accountId: z.string().uuid(),
  incomeCents: NonNegativeFlowCentsSchema,
  expenseCents: NonNegativeFlowCentsSchema,
  adjustmentCents: CentsSchema,
});

export const MonthlyCloseValuationInputSchema = z.object({
  vehicleId: z.string().uuid(),
  totalValueCents: NonNegativeCentsSchema,
  infoUnits: InfoUnitsSchema.nullable().optional().transform((v) => v ?? null),
  infoUnitPriceCents: NonNegativeCentsSchema.nullable().optional().transform((v) => v ?? null),
});

export const MonthlyClosePayloadSchema = z.object({
  yearMonth: YearMonthSchema,
  flows: z.array(MonthlyCloseFlowInputSchema),
  valuations: z.array(MonthlyCloseValuationInputSchema),
});

export type MonthlyClosePayload = z.infer<typeof MonthlyClosePayloadSchema>;

export const CloseAnomalyDtoSchema = z.object({
  code: z.enum(["VEHICLE_VALUATION_ANOMALY", "ACCOUNT_BALANCE_ANOMALY"]),
  entityId: z.string().uuid(),
  entityName: z.string().min(1),
  baselineCents: CentsSchema,
  proposedCents: CentsSchema,
  deviationRatio: z.number(),
  thresholdPct: z.number().int(),
  message: z.string().min(1),
});

export type CloseAnomalyDto = z.infer<typeof CloseAnomalyDtoSchema>;

export const SnapshotTotalsSchema = z.object({
  liquidityCents: CentsSchema,
  portfolioCents: NonNegativeCentsSchema,
  netWorthCents: CentsSchema,
});

export const PreviewMonthlyCloseResponseSchema = z.object({
  yearMonth: YearMonthSchema,
  before: SnapshotTotalsSchema,
  after: SnapshotTotalsSchema,
  netWorthDeltaCents: CentsSchema,
  netWorthDeltaRatio: z.number().nullable(),
  monthlySavingsCents: CentsSchema,
  savingsRateRatio: z.number().nullable(),
  anomalies: z.array(CloseAnomalyDtoSchema),
});

export type PreviewMonthlyCloseResponseDto = z.infer<typeof PreviewMonthlyCloseResponseSchema>;

export const SaveMonthlyCloseDraftResponseSchema = z.object({
  yearMonth: YearMonthSchema,
  savedFlowsCount: z.number().int().min(0),
  savedValuationsCount: z.number().int().min(0),
});

export type SaveMonthlyCloseDraftResponseDto = z.infer<typeof SaveMonthlyCloseDraftResponseSchema>;

export const ExecuteMonthlyCloseResponseSchema = z.object({
  yearMonth: YearMonthSchema,
  closedAccountsCount: z.number().int().min(0),
  savedValuationsCount: z.number().int().min(0),
  summary: PreviewMonthlyCloseResponseSchema,
});

export type ExecuteMonthlyCloseResponseDto = z.infer<typeof ExecuteMonthlyCloseResponseSchema>;

export const CloseEmptyMonthInputSchema = z.object({
  yearMonth: YearMonthSchema,
});

export type CloseEmptyMonthInput = z.infer<typeof CloseEmptyMonthInputSchema>;

export const CloseEmptyMonthResponseSchema = z.object({
  yearMonth: YearMonthSchema,
  closedAccountsCount: z.number().int().min(0),
  carriedValuationsCount: z.number().int().min(0),
});

export type CloseEmptyMonthResponseDto = z.infer<typeof CloseEmptyMonthResponseSchema>;
```

---

## 4. Plan por capas hexagonales

### Parte A1 — Sesión `S15` (Backend Borrador, Previsualización y Detector de Erratas)

#### 4.1 `src/domain/`
- `services/AnomalyDetector.ts`: Servicio 100% puro (sin I/O, usando `Money`) que recibe los flujos simulados, las valoraciones propuestas (con su `previousValueCents` y `netVehicleFlowsInMonthCents`) y la configuración `{ enabled, thresholdPct }` y devuelve `CloseAnomalyDto[]`.
- `ports/repositories.ts`: Confirmar en `AppSettingsRepository` el método `findByUser(userId): Promise<AppSettings | null>` (la escritura se completará en `Spec 10`).

#### 4.2 `src/application/use-cases/monthly-close/` (3 casos de uso en `S15`)
1. `GetMonthlyCloseDraft.ts`: Resuelve `yearMonth` sugerido, calcula `skippedMonths`, carga transacciones del mes (con nombres), calcula `accountFlows` vía `BalanceCalculator` y `vehicleValuations` sugeridas vía `PortfolioCalculator`.
2. `PreviewMonthlyClose.ts`: Simula en memoria el mes `targetMonth` combinando los datos históricos con el payload propuesto, calcula `before` (`targetMonth.previous()`) vs `after` (`targetMonth`), lee `app_settings` (o defaults `25%` / `true`) y ejecuta `AnomalyDetector`.
3. `SaveMonthlyCloseDraft.ts`: Ejecuta en `unitOfWork.run(...)` el *upsert* de flujos (preservando `isClosed` si ya era `true`, si no `false`) y valoraciones (con sincronización informativa condicional en `vehicles`).

#### 4.3 `src/infrastructure/` (en `S15`)
- `persistence/drizzle/mappers/settings.mapper.ts` y `repositories/DrizzleAppSettingsRepository.ts` (implementación inicial de `findByUser` filtrando por `user_id`; se completará en `Spec 10`).
- `http/routes/monthly-close.routes.ts`: montar:
  - `GET /api/monthly-close/draft` (`200`, `GetMonthlyCloseDraftResponseSchema`)
  - `POST /api/monthly-close/preview` (`200`, `PreviewMonthlyCloseResponseSchema`)
  - `PUT /api/monthly-close/draft` (`200`, `SaveMonthlyCloseDraftResponseSchema`)
- Registrar en `di/container.ts` y `http/server.ts`.

---

### Parte A2 — Sesión `S16` (Backend Complejo #3: `ExecuteMonthlyClose` y `CloseEmptyMonth`)

#### 4.4 `src/application/use-cases/monthly-close/` (2 casos de uso en `S16`)
1. `ExecuteMonthlyClose.ts`:
   - Dentro de `unitOfWork.run(async (repos) => ...)`:
     1. Valida propiedad (`userId`) y `startMonth` de todas las cuentas y vehículos del payload.
     2. Hace *upsert* de todos los `flows` con `isClosed = true`.
     3. Hace *upsert* de todas las `valuations` y sincroniza `vehicles` si `yearMonth` es la valoración más reciente de cada vehículo.
   - Calcula y devuelve el resumen final (`ExecuteMonthlyCloseResponseDto`).
2. `CloseEmptyMonth.ts`:
   - Dentro de `unitOfWork.run(async (repos) => ...)`:
     1. Determina cuentas visibles y vehículos visibles en `yearMonth`.
     2. Para cada cuenta visible: marca `isClosed = true` (creando `0/0/0` si no tenía fila).
     3. Para cada vehículo visible sin valoración explícita en `yearMonth`: inserta valoración *carry-forward* del mes anterior (o `initialValueCents`).

#### 4.5 `src/infrastructure/` (en `S16`)
- Ampliar `http/routes/monthly-close.routes.ts` con:
  - `POST /api/monthly-close/execute` (`200`, `ExecuteMonthlyCloseResponseSchema`)
  - `POST /api/monthly-close/close-empty` (`200`, `CloseEmptyMonthResponseSchema`)
- Registrar ambos casos de uso en `di/container.ts`.

---

### Parte B — Sesión `S17` (Frontend + Promoción a `src/ui/components/domain/`)

#### 1. Promoción obligatoria de componentes compartidos de negocio (antes de crear la pantalla)
Para respetar `eslint-plugin-boundaries` (cero imports entre carpetas `src/ui/features/*`):
1. Mover `src/ui/features/transactions/TransactionDrawer.tsx` → `src/ui/components/domain/TransactionDrawer.tsx` y actualizar los imports en `src/ui/features/transactions/TransactionsPage.tsx`.
2. Mover `src/ui/features/accounts/ReconcilePopover.tsx` → `src/ui/components/domain/ReconcilePopover.tsx` y actualizar los imports en `src/ui/features/accounts/MonthlyFlowTab.tsx`.
3. Verificar con `pnpm lint` que no existen dependencias cruzadas entre features.

#### 2. Ruta y Layout
- **Ruta:** `/monthly-close` (`src/ui/features/monthly-close/MonthlyClosePage.tsx`).
- **Referencia visual:** `docs/design/design.md` (secciones 2, 3, 4 y 8) + `docs/design/screens/02-monthly-close.png`.
- **Estructura general:**
  - Cabecera con `h1` (*"Cierre Mensual"*), `MonthNavigator` para elegir el mes a cerrar, badge de estado (*"Abierto"* / *"Cerrado"*) y botón secundario *"Guardar borrador"*.
  - Si `skippedMonths.length > 0`: `InlineBanner` variante `warning` avisando de los meses anteriores pendientes con botón rápido **"Cerrar [Mes] sin actividad"** (`CloseEmptyMonth`).
  - **Stepper horizontal de 4 pasos** (`MonthlyCloseStepper`):
    - **Paso 1 — Movimientos de capital:** Lista de transacciones del mes (`DataTableCard` + `TransactionTypeBadge`) y botón **"+ Registrar movimiento"** que abre `TransactionDrawer` (importado desde `src/ui/components/domain/`) con `defaultDate` dentro del mes en curso.
    - **Paso 2 — Cuentas bancarias:** Tabla editable en línea (`InlineMoneyCell` para ingresos/gastos + `ReconcilePopover` desde `src/ui/components/domain/` para cuadrar con el banco) mostrando el saldo final calculado en vivo.
    - **Paso 3 — Cartera e inversiones:** Tabla de vehículos activos con valor anterior, etiqueta *"Sugerido (arrastre)"* cuando `hasExplicitValuation === false` y celda editable (`InlineMoneyCell` con `allowNegative={false}`) para introducir el valor de cierre del mes.
    - **Paso 4 — Revisión y Cierre:** Dispara `POST /api/monthly-close/preview`, muestra **3 `KpiCard`s** comparativos (*Liquidez*, *Cartera*, *Patrimonio Neto* con variación *Antes vs. Después* y `PercentBadge`), lista las alertas de `anomalies[]` en `InlineBanner` variante `warning` (si existen) y el botón primario **"Confirmar y cerrar mes"** (`bg-brand text-white`) con `ConfirmDialog`.

#### 3. Árbol de componentes (3 niveles)
- **Nivel 2b (`src/ui/components/domain/` — Promovidos en Spec 07):** `TransactionDrawer.tsx`, `ReconcilePopover.tsx`.
- **Nivel 2a (`src/ui/components/` — Reutilizados):** `MonthNavigator`, `InlineMoneyCell`, `KpiCard`, `PercentBadge`, `InlineBanner`, `DataTableCard`, `TransactionTypeBadge`, `ConfirmDialog`, `EmptyState`, `TableSkeleton`.
- **Nivel 3 (`src/ui/features/monthly-close/`):**
  - `MonthlyClosePage.tsx`: Estado del borrador local (sincronizado con `useMonthlyCloseDraft`), stepper y coordinación de guardado/cierre.
  - `MonthlyCloseStepper.tsx`: Indicador visual de los 4 pasos con navegación directa entre pasos ya visitados.
  - `Step1Transactions.tsx`, `Step2AccountFlows.tsx`, `Step3Valuations.tsx`, `Step4ReviewAndClose.tsx`.
- **Capa API (`src/ui/api/monthly-close.api.ts`):**
  - `monthlyCloseKeys = { all: ["monthly-close"] as const, draft: (ym?: string) => ["monthly-close", "draft", ym ?? "auto"] as const }`
  - Hooks: `useMonthlyCloseDraft(yearMonth?)`, `usePreviewMonthlyClose()`, `useSaveMonthlyCloseDraft()`, `useExecuteMonthlyClose()`, `useCloseEmptyMonth()`.
  - **Invalidaciones obligatorias tras `SaveDraft` / `Execute` / `CloseEmpty`:** `monthlyCloseKeys.all`, `monthlyFlowsKeys.all`, `accountsKeys.all`, `portfolioKeys.all`, `vehiclesKeys.all`.

#### 4. Mapeo DTO → UI (Paso 4 — Revisión y Comparativa)
| Tarjeta / Bloque | Campos `PreviewMonthlyCloseResponseDto` | Formateador / Estilo Tailwind |
|---|---|---|
| KPI Liquidez | `before.liquidityCents` → `after.liquidityCents` | `formatCentsToEur` + `tabular-nums`, subtítulo `"Antes: {before}"` |
| KPI Cartera | `before.portfolioCents` → `after.portfolioCents` | `formatCentsToEur` + `tabular-nums`, subtítulo `"Antes: {before}"` |
| KPI Patrimonio Neto | `after.netWorthCents` + `netWorthDeltaCents` + `netWorthDeltaRatio` | `formatCentsToEur` + `<PercentBadge />` + variación firmada |
| Bloque Ahorro del mes | `monthlySavingsCents` + `savingsRateRatio` | `formatCentsToEur(..., { showSign: true })` + `formatRatioToPercent` |
| Alertas de erratas | `anomalies[]` | Un `InlineBanner` `warning` por alerta mostrando `entityName`, `baselineCents` → `proposedCents` y `deviationRatio` (no bloquea el botón de cierre) |

#### 5. Estados obligatorios de UI
- **Loading:** `TableSkeleton` y `KpiCard` en `isLoading` al cargar borrador o al calcular `preview` del Paso 4.
- **Empty:** Si el usuario aún no tiene ni cuentas ni vehículos, `EmptyState` guiando a dar de alta su primera cuenta en `/accounts`.
- **Error de API:** `InlineBanner` variante `error` con `error.message` y botón *"Reintentar"*.
- **Validación:** Validación Zod en `InlineMoneyCell` (ingresos, gastos y valoraciones `>= 0`) y validación del payload antes de enviar a `preview` / `execute`.

---

## 5. Plan TDD obligatorio (Red → Green → Refactor)

### Sesión `S15` (Backend Borrador y Detector — Vitest + SQLite `:memory:` con migraciones reales)
1. **Ciclo TDD 1 — `AnomalyDetector` puro (`src/domain/services/__tests__/AnomalyDetector.test.ts`):**
   - Vehículo con valor anterior `10.000 €` y valoración propuesta `13.000 €` sin compras → variación `+30% >= 25%` → emite `VEHICLE_VALUATION_ANOMALY`.
   - Vehículo con valor anterior `10.000 €`, compra de `5.000 €` en el mes y valoración propuesta `15.500 €` → base esperada `15.000 €`, variación `+3,3% < 25%` → **cero falsos positivos**.
   - Cuenta con saldo inicial `4.000 €` y saldo final `2.500 €` (`-37,5%`) → emite `ACCOUNT_BALANCE_ANOMALY`.
   - Con `anomalyAlertsEnabled = false` → devuelve `[]` aunque la variación sea `+200%`.
   - Con `anomalyThresholdPct = 10` → dispara alerta al `+12%`.
2. **Ciclo TDD 2 — `GetMonthlyCloseDraft`, `PreviewMonthlyClose` y `SaveMonthlyCloseDraft` (`monthly-close-draft.use-cases.test.ts` sobre SQLite `:memory:`):**
   - Mes sugerido: con `2026-09` cerrado y `clock = 2026-11`, sugiere `2026-10`; al pedir borrador de `2026-11`, devuelve `skippedMonths: ["2026-10"]`.
   - `PreviewMonthlyClose`: verifica que **no escribe ninguna fila** en `monthly_flows` ni `valuations` y devuelve `before` vs `after` exactos junto a `anomalies[]`.
   - `SaveMonthlyCloseDraft`: guarda filas con `isClosed = false` y conserva `isClosed = true` si se re-edita un mes ya cerrado.
3. **Ciclo TDD 3 — Rutas HTTP de `S15` (`monthly-close-draft.routes.test.ts`):**
   - `GET /api/monthly-close/draft`, `POST /api/monthly-close/preview` y `PUT /api/monthly-close/draft` en verde cumpliendo sus esquemas Zod.

### Sesión `S16` (Backend Complejo #3 — Vitest + SQLite `:memory:`)
4. **Ciclo TDD 4 — `ExecuteMonthlyClose` y Rollback real (`execute-monthly-close.use-case.test.ts`):**
   - **Caso feliz:** Cierra `2026-11` con 2 cuentas y 2 vehículos → todas las filas en `monthly_flows` quedan con `is_closed = true`, todas las valoraciones en `valuations` se guardan y se sincronizan los campos informativos en `vehicles` (solo si `2026-11` es el mes más reciente).
   - **Test obligatorio de Rollback:** Forzar un error al guardar la segunda valoración dentro de `UnitOfWork` → comprobar que **ninguna** cuenta quedó marcada con `is_closed = true` y **ninguna** valoración quedó persistida en SQLite.
   - Permite cerrar un mes aunque `AnomalyDetector` devuelva alertas ±25% (no bloqueante).
5. **Ciclo TDD 5 — `CloseEmptyMonth` y Rutas HTTP de `S16` (`monthly-close-execute.routes.test.ts`):**
   - `CloseEmptyMonth("2026-10")`: crea flujos `0/0/0` con `is_closed = true` para cuentas visibles sin actividad y arrastra valoraciones *carry-forward* para vehículos activos; después, `GetMonthlyCloseDraft("2026-11")` devuelve `skippedMonths: []`.
   - `POST /api/monthly-close/execute` y `POST /api/monthly-close/close-empty` devuelven `200` con DTOs válidos; payload con cuenta ajena devuelve `404`.

### Sesión `S17` (Frontend — Vitest + Testing Library)
6. **Ciclo TDD 6 — Stepper, alertas no bloqueantes y aislamiento ESLint (`src/ui/features/monthly-close/__tests__/`):**
   - `Step4ReviewAndClose`: cuando `anomalies` contiene alertas ±25%, las muestra en `InlineBanner` warning y mantiene el botón **"Confirmar y cerrar mes"** habilitado.
   - `MonthlyClosePage`: si `skippedMonths` no está vacío, renderiza el aviso con la acción *"Cerrar sin actividad"*.
   - Verificar con `pnpm lint` que `TransactionDrawer` y `ReconcilePopover` en `src/ui/components/domain/` cumplen las reglas de `eslint-plugin-boundaries` sin imports entre features.

---

## 6. Criterio de aceptación (DoD)

### Cierre de Sesión `S15` (Commit 1: `feat(s15-spec07): borrador, previsualizacion y detector de erratas`)
- [ ] Ciclo TDD completado en `AnomalyDetector` puro (sin falsos positivos ante compras/ventas), `GetMonthlyCloseDraft`, `PreviewMonthlyClose`, `SaveMonthlyCloseDraft` y sus rutas HTTP.
- [ ] `src/ui/` no modificado; `pnpm verify` pasa en verde sin patrones prohibidos.

### Cierre de Sesión `S16` (Commit 2: `feat(s16-spec07): cierre mensual atomico y cierre de meses sin actividad`)
- [ ] Ciclo TDD completado en `ExecuteMonthlyClose` (con test obligatorio de rollback real en `UnitOfWork`), `CloseEmptyMonth` y sus rutas HTTP.
- [ ] `src/ui/` no modificado; `pnpm verify` pasa en verde sin patrones prohibidos.

### Cierre de Sesión `S17` (Commit 3: `feat(s17-spec07): asistente cierre mensual y promocion componentes dominio`)
- [ ] `TransactionDrawer` y `ReconcilePopover` promovidos a `src/ui/components/domain/` con `eslint-plugin-boundaries` en verde.
- [ ] Asistente `/monthly-close` conectado a la API real, respetando `docs/design/design.md` y `docs/design/screens/02-monthly-close.png`.
- [ ] Verificados manualmente en `pnpm dev`: detección de mes saltado + cierre sin actividad, paso 1 (alta de movimiento desde el asistente), paso 2 (edición + cuadre), paso 3 (valoraciones sugeridas), paso 4 (alerta ±25% no bloqueante + comparativa Antes/Después) y cierre definitivo reflejado en `/accounts` y `/portfolio`.
- [ ] `pnpm verify` pasa en verde sin patrones prohibidos.