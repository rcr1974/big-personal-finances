# Spec 06 — Cartera de Inversiones, Valoraciones Mensuales y Gráficas (`S12`, `S13` y `S14`)

> **Sesiones asignadas:**
> - `S12` (Parte A1 — Backend Escrituras): `feat(s12-spec06): valoraciones mensuales y sincronizacion informativa`
> - `S13` (Parte A2 — Backend Complejo #2): `feat(s13-spec06): portfolio-calculator, cartera global y ficha de vehiculo`
> - `S14` (Parte B — Frontend): `feat(s14-spec06): cartera completa, valoraciones, ficha de vehiculo y graficas`
> **Referencia visual (`S14`):** `docs/design/design.md` (secciones 2, 3, 4, 7 y 8) + `docs/design/screens/04-portfolio.png`.

---

## 1. Objetivo y dependencias

- **Depende de:** `Spec 00`, `Spec 01`, `Spec 03` (`DrizzleVehicleRepository`), `Spec 04` (`DrizzleCapitalTransactionRepository`, `DrizzleValuationRepository` parcial, `TransactionTypeBadge`) y `Spec 05` (`ChartCard`, `ChartTooltip`, `ChartRangeSelector`).
- **Objetivo:** Completar el módulo de inversiones con los 4 casos de uso restantes (`UpsertValuation`, `DeleteValuation`, `GetPortfolioOverview`, `GetVehicleDetail`), el servicio puro `PortfolioCalculator` (cálculo de valor con *carry-forward*, aportado neto, ganancia/rentabilidad con traspasos neutros y series históricas), la evolución completa de `/portfolio` (KPIs + **Gráfica 3** + `ValuationDrawer`) y la nueva ficha individual `/portfolio/:id` (**Gráfica 4** + historial de valoraciones + movimientos vinculados). En esta Spec nace el componente compartido `KpiCard`.
- **Fuera de alcance de esta Spec:** Detector de erratas ±25% al cerrar mes (corresponde a `Spec 07`), distribución agregada por tipo/entidad en el Dashboard (`Spec 09`) y cálculo de TIR/MWRR avanzada (fuera de alcance del MVP v1.0).

---

## 2. Reglas de negocio e invariantes

1. **Aislamiento por usuario (`userId`):** Todas las consultas y escrituras filtran obligatoriamente por `user_id = userId`. Consultar o valorar un `vehicleId` inexistente o ajeno lanza `NotFoundError` (`404`).
2. **Reglas de escritura en `UpsertValuation` (`S12`):**
   - `totalValueCents`: entero en céntimos **mayor o igual a `0`** (`Money.fromCents`).
   - `yearMonth`: debe ser válido (`YYYY-MM`) y **mayor o igual a `vehicle.startMonth`**; si es anterior lanza `ValidationError` (`400`).
   - Campos informativos opcionales (`infoUnits`, `infoUnitPriceCents`): nunca recalculan ni sobrescriben `totalValueCents`.
   - **Sincronización atómica con `vehicles` vía `UnitOfWork`:**
     1. Ejecuta `repos.valuations.upsert(...)` sobre `(userId, vehicleId, yearMonth)`.
     2. Consulta la valoración más reciente del vehículo (`repos.valuations.findLatestByVehicle(userId, vehicleId)`).
     3. **Solo si `yearMonth` es la valoración más reciente del vehículo**, sincroniza en `vehicles` los campos `infoUnits`, `infoUnitPriceCents`, `infoUpdatedAt` (`clock.nowIso()` si alguno no es `null`, o `null` si ambos son `null`) y `updatedAt`. Si es una valoración retroactiva de un mes antiguo, **no sobrescribe** los datos informativos actuales de `vehicles`.
3. **Borrado de valoración (`DeleteValuation` — `S12`):**
   - Valida existencia del vehículo y de la valoración `(userId, vehicleId, yearMonth)` (`404` si falta).
   - Elimina la fila de `valuations`. Las lecturas posteriores recuperan automáticamente el valor por *carry-forward* del mes previo o `initialValueCents`.
4. **Valoración con *carry-forward* (`PortfolioCalculator` — `S13`):**
   - Para un vehículo `v` y un mes `m >= v.startMonth`:
     - Si existe valoración explícita en `valuations` para `(v.id, m)`: `totalValueCents = row.totalValueCents`, `isEstimated = false`.
     - Si no existe valoración en `m`: toma `totalValueCents` de la valoración explícita más reciente con `yearMonth < m`; si no existe ninguna previa, usa `v.initialValueCents`. En ambos casos `isEstimated = true`.
   - Si `m < v.startMonth`, el vehículo no aporta valor ni aportación en el mes `m`.
5. **Aportado neto y Traspasos neutros (`PortfolioCalculator` — `S13`):**
   - **Por vehículo individual `v` hasta el mes `m`:**
     $$\text{netContributed}(v, m) = \text{initialValue}(v) + \sum \text{buy}_{\to v} + \sum \text{switch}_{\to v} - \sum \text{sell}_{v \to} - \sum \text{switch}_{v \to}$$
     *(solo transacciones con `tx.yearMonth <= m`)*.
   - **Global de cartera hasta el mes `m` (traspasos estrictamente neutros):**
     $$\text{netContributed}_{\text{global}}(m) = \sum_{v: \text{startMonth} \le m} \text{initialValue}(v) + \sum_{\text{tx} \le m} \text{buy} - \sum_{\text{tx} \le m} \text{sell}$$
     Un traspaso (`switch`) entre dos fondos de la cartera mueve capital de un vehículo a otro pero **no altera `netContributedCents` ni `gainLossCents` globales** (impacto neto `0`).
   - **Ganancia y rentabilidad:**
     - `gainLossCents = totalValueCents - netContributedCents` (operado con `Money`).
     - `gainLossRatio`: si `netContributedCents > 0`, `Money.fromCents(gainLossCents).ratioTo(Money.fromCents(netContributedCents))`; si `netContributedCents <= 0`, devuelve `null` (evita porcentajes distorsionados o divisiones por cero).
   - **Peso en cartera (`weightRatio`):** `Money.fromCents(row.currentValueCents).ratioTo(Money.fromCents(totalValueCents))` (`null` si el valor total global es `0`).
6. **Series históricas (`portfolioHistory` y `vehicleHistory` — `S13`):**
   - Ordenadas cronológicamente (`yearMonth` ascendente) hasta `asOfMonth` (por defecto `clock.currentYearMonth()`).
   - **Sin relleno de ceros previos:** comienzan en el primer `startMonth` existente (de cualquier vehículo en Gráfica 3, o del vehículo `v` en Gráfica 4). Si no hay vehículos, devuelve `[]`.
   - Recorte por `range`: `6m` (últimos 6 meses), `1y` (últimos 12 meses, defecto) o `all` (desde el inicio).
   - `isEstimated` en serie global (Gráfica 3): `true` si al menos un vehículo activo en ese mes (con `startMonth <= m` y no archivado antes de `m`) carece de valoración explícita en `m`; `false` si todos tienen valoración explícita.
   - `monthlyChangeCents` en Gráfica 4: diferencia de `totalValueCents` respecto al mes inmediatamente anterior en la serie (`null` en el primer punto).

---

## 3. Contratos compartidos (`src/shared/contracts/portfolio.contract.ts`)

```ts
import { z } from "zod";
import { CentsSchema, YearMonthSchema } from "./common.contract";
import { VehicleTypeSchema } from "./enums.contract";
import { ChartRangeSchema } from "./monthly-flows.contract";
import { TransactionDtoSchema } from "./transactions.contract";
import { InfoUnitsSchema, NonNegativeCentsSchema, VehicleDtoSchema } from "./vehicles.contract";

export const ValuationDtoSchema = z.object({
  id: z.string().uuid(),
  vehicleId: z.string().uuid(),
  yearMonth: YearMonthSchema,
  totalValueCents: NonNegativeCentsSchema,
  infoUnits: z.string().nullable(),
  infoUnitPriceCents: NonNegativeCentsSchema.nullable(),
  monthlyChangeCents: CentsSchema.nullable(),
  monthlyChangeRatio: z.number().nullable(),
  updatedAt: z.string().datetime(),
});

export type ValuationDto = z.infer<typeof ValuationDtoSchema>;

export const UpsertValuationInputSchema = z.object({
  totalValueCents: NonNegativeCentsSchema,
  infoUnits: InfoUnitsSchema.nullable().optional().transform((v) => v ?? null),
  infoUnitPriceCents: NonNegativeCentsSchema.nullable().optional().transform((v) => v ?? null),
});

export type UpsertValuationInput = z.infer<typeof UpsertValuationInputSchema>;

export const PortfolioQuerySchema = z.object({
  asOfMonth: YearMonthSchema.optional(),
  range: ChartRangeSchema.optional().default("1y"),
  includeArchived: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => v === "true"),
});

export type PortfolioQuery = z.infer<typeof PortfolioQuerySchema>;

export const PortfolioPositionDtoSchema = z.object({
  vehicle: VehicleDtoSchema,
  currentValueCents: NonNegativeCentsSchema,
  netContributedCents: CentsSchema,
  gainLossCents: CentsSchema,
  gainLossRatio: z.number().nullable(),
  weightRatio: z.number().nullable(),
  isEstimated: z.boolean(),
  lastValuationMonth: YearMonthSchema.nullable(),
});

export type PortfolioPositionDto = z.infer<typeof PortfolioPositionDtoSchema>;

export const PortfolioHistoryPointSchema = z.object({
  yearMonth: YearMonthSchema,
  totalValueCents: NonNegativeCentsSchema,
  netContributedCents: CentsSchema,
  gainLossCents: CentsSchema,
  gainLossRatio: z.number().nullable(),
  isEstimated: z.boolean(),
});

export type PortfolioHistoryPointDto = z.infer<typeof PortfolioHistoryPointSchema>;

export const GetPortfolioOverviewResponseSchema = z.object({
  asOfMonth: YearMonthSchema,
  range: ChartRangeSchema,
  kpis: z.object({
    totalValueCents: NonNegativeCentsSchema,
    netContributedCents: CentsSchema,
    gainLossCents: CentsSchema,
    gainLossRatio: z.number().nullable(),
    hasEstimatedPositions: z.boolean(),
  }),
  positions: z.array(PortfolioPositionDtoSchema),
  portfolioHistory: z.array(PortfolioHistoryPointSchema),
});

export type GetPortfolioOverviewResponseDto = z.infer<typeof GetPortfolioOverviewResponseSchema>;

export const VehicleHistoryPointSchema = PortfolioHistoryPointSchema.extend({
  monthlyChangeCents: CentsSchema.nullable(),
});

export type VehicleHistoryPointDto = z.infer<typeof VehicleHistoryPointSchema>;

export const GetVehicleDetailResponseSchema = z.object({
  asOfMonth: YearMonthSchema,
  range: ChartRangeSchema,
  position: PortfolioPositionDtoSchema,
  vehicleHistory: z.array(VehicleHistoryPointSchema),
  valuations: z.array(ValuationDtoSchema),
  transactions: z.array(TransactionDtoSchema),
});

export type GetVehicleDetailResponseDto = z.infer<typeof GetVehicleDetailResponseSchema>;
```

---

## 4. Plan por capas hexagonales

### Parte A1 — Sesión `S12` (Backend Escrituras: `UpsertValuation` y `DeleteValuation`)

#### 4.1 `src/domain/`
- `ports/repositories.ts`: Completar en `ValuationRepository` los métodos `async`:
  - `findAllByUser(userId): Promise<Valuation[]>`
  - `findByVehicle(userId, vehicleId): Promise<Valuation[]>` (ordenado `yearMonth DESC`)
  - `findByVehicleAndMonth(userId, vehicleId, yearMonth): Promise<Valuation | null>`
  - `findLatestByVehicle(userId, vehicleId): Promise<Valuation | null>`
  - `upsert(valuation: Valuation): Promise<void>`
  - `delete(userId, vehicleId, yearMonth): Promise<void>`

#### 4.2 `src/application/use-cases/valuations/` (2 casos de uso)
1. `UpsertValuation.ts`:
   - Valida existencia de vehículo (`404`) y `yearMonth >= vehicle.startMonth` (`400`).
   - Dentro de `unitOfWork.run(async (repos) => ...)`:
     - Persiste la valoración con `repos.valuations.upsert(...)`.
     - Consulta `repos.valuations.findLatestByVehicle(userId, vehicleId)`.
     - Si `latest?.yearMonth === yearMonth`, actualiza en `repos.vehicles.update(...)` los campos `infoUnits`, `infoUnitPriceCents`, `infoUpdatedAt` y `updatedAt`.
   - Devuelve `ValuationDto`.
2. `DeleteValuation.ts`:
   - Valida existencia de vehículo (`404`) y de la valoración para `(userId, vehicleId, yearMonth)` (`404`).
   - Ejecuta `valuations.delete(userId, vehicleId, yearMonth)`.

#### 4.3 `src/infrastructure/` (en `S12`)
- Completar `DrizzleValuationRepository.ts` con todos los métodos de `ValuationRepository` filtrando siempre por `user_id`.
- `http/routes/valuations.routes.ts`:
  - `PUT /api/valuations/:vehicleId/:yearMonth` (`200`, `ValuationDtoSchema`)
  - `DELETE /api/valuations/:vehicleId/:yearMonth` (`204`, sin cuerpo)
- Registrar en `di/container.ts` y `http/server.ts`.

---

### Parte A2 — Sesión `S13` (Backend Complejo #2: `PortfolioCalculator`, `GetPortfolioOverview` y `GetVehicleDetail`)

#### 4.4 `src/domain/services/PortfolioCalculator.ts`
Servicio 100% puro (sin I/O, usando `Money` y `YearMonth`) con métodos deterministas:
- `resolveVehicleValueAtMonth(vehicle, valuations, targetMonth)` → `{ valueCents, isEstimated, lastValuationMonth }`.
- `calculateVehiclePosition(vehicle, valuations, transactions, asOfMonth, totalPortfolioValueCents)` → posición completa (`currentValueCents`, `netContributedCents`, `gainLossCents`, `gainLossRatio`, `weightRatio`, `isEstimated`).
- `calculatePortfolioOverview(vehicles, valuations, transactions, asOfMonth, range, includeArchived)` → `kpis` globales (traspasos neutros), `positions` ordenadas por `currentValueCents DESC` (activos primero, archivados al final) y `portfolioHistory` (Gráfica 3).
- `calculateVehicleDetail(vehicle, valuations, transactions, asOfMonth, range)` → `position`, `vehicleHistory` (Gráfica 4) y tabla `valuations` con `monthlyChangeCents` / `monthlyChangeRatio`.

#### 4.5 `src/application/use-cases/vehicles/` (2 casos de uso)
1. `GetPortfolioOverview.ts`: Carga todos los vehículos del usuario (`includeArchived: true` para no perder aportaciones/ventas históricas en el cálculo global), todas las valoraciones y transacciones del usuario, fija `asOfMonth ?? clock.currentYearMonth()` y delega en `PortfolioCalculator.calculatePortfolioOverview`.
2. `GetVehicleDetail.ts`: Valida existencia del vehículo (`404`), carga sus valoraciones y sus transacciones enriquecidas con nombres (`findAllWithNames(userId, { vehicleId })`), calcula el detalle con `PortfolioCalculator.calculateVehicleDetail` y devuelve `GetVehicleDetailResponseDto`.

#### 4.6 `src/infrastructure/` (en `S13`)
- `http/routes/portfolio.routes.ts`:
  - `GET /api/portfolio` (`200`, `GetPortfolioOverviewResponseSchema`)
  - `GET /api/portfolio/:id` (`200`, `GetVehicleDetailResponseSchema`)
- Registrar en `di/container.ts` y `http/server.ts`.

---

### Parte B — Sesión `S14` (Frontend conectado a la API real)

#### 1. Rutas y Layout
- **Ruta 1 (`/portfolio` — `PortfolioPage.tsx` ampliada):**
  - Referencia visual: `docs/design/design.md` (secciones 2, 3, 4, 7 y 8) + `docs/design/screens/04-portfolio.png`.
  - Bloque superior: **3 `KpiCard`s** en grid (`grid-cols-1 md:grid-cols-3 gap-4`): *Valor actual de cartera* (con badge discreto *"Estimado"* si `hasEstimatedPositions`), *Aportado neto* y *Ganancia / Rentabilidad* (`PercentBadge`).
  - Bloque medio: **Gráfica 3 — Evolución de Cartera** (`PortfolioEvolutionChart` en `ChartCard` con `ChartRangeSelector`).
  - Bloque inferior: Barra de filtros existente de Spec 03 + tabla ampliada en `DataTableCard` con columnas de aportado, ganancia, peso, botón rápido *"Valorar"* y enlace en el nombre del vehículo hacia `/portfolio/:id`.
- **Ruta 2 (`/portfolio/:id` — `VehicleDetailPage.tsx` nueva):**
  - Breadcrumb `← Cartera / {vehicle.name}`, cabecera con `isinOrTicker`, tipo, entidad, última posición informativa y botones **"+ Registrar valoración"** (`bg-brand`) y *"Editar vehículo"*.
  - **3 `KpiCard`s** individuales (*Valor actual*, *Aportado neto*, *Ganancia / Rentabilidad*).
  - **Gráfica 4 — Histórico del Vehículo** (`VehicleHistoryChart` en `ChartCard` con `ChartRangeSelector`).
  - Dos tablas inferiores en `DataTableCard`: **Historial de valoraciones** (con acciones *Editar* y *Eliminar* vía `ConfirmDialog`) y **Movimientos vinculados** (reutilizando `TransactionTypeBadge`).

#### 2. Árbol de componentes (3 niveles — auditar `src/ui/components/` antes de crear)
- **Nivel 1 (`src/ui/components/ui/`):** Reutilizar primitivos existentes.
- **Nivel 2a (`src/ui/components/` — Nace en Spec 06 según sección 8.2 de `design.md`):**
  - `KpiCard.tsx`: Tarjeta KPI estándar (`bg-surface border border-border rounded-card shadow-card p-5`) con `title`, `value` (`text-2xl font-bold tabular-nums`), `subtitle?`, `badge?`, `tone?: "default" | "positive" | "negative"` y `isLoading?: boolean` (`Skeleton`).
- **Nivel 3 (`src/ui/features/portfolio/`):**
  - `PortfolioPage.tsx`: Actualizada para consumir `usePortfolioOverview` + filtros locales de vista (búsqueda, tipo, entidad, `includeArchived`).
  - `VehicleDetailPage.tsx`: Ficha completa del vehículo (`/portfolio/:id`).
  - `ValuationDrawer.tsx`: Formulario crear/editar valoración sobre `DrawerShell` + React Hook Form + Zod (`UpsertValuationInputSchema`), selector de mes (`yearMonth`), `MoneyInput` (`allowNegative={false}`), campos informativos opcionales y botón auxiliar **"Usar Uds × Precio"** reutilizando `computeInformativeTotalCents`.
  - `PortfolioEvolutionChart.tsx` (**Gráfica 3**) y `VehicleHistoryChart.tsx` (**Gráfica 4**): Recharts `ComposedChart` dentro de `ChartCard` cumpliendo sección 7 de `design.md`:
    - Área rellena con degradado suave (`--color-brand`) para `totalValueCents` y línea discontinua gris (`strokeDasharray="4 4"`, `--color-ink-muted`) para `netContributedCents`.
    - **Punto hueco en *carry-forward*:** Cuando un punto tiene `isEstimated === true` (típicamente el mes en curso aún sin valorar), renderizar un dot personalizado con relleno blanco (`fill="var(--color-surface)"`) y borde `--color-brand` (`strokeWidth={2}`), e indicarlo en el `ChartTooltip` como *"(estimado por arrastre)"*.
- **Capa API (`src/ui/api/portfolio.api.ts`):**
  - `portfolioKeys = { all: ["portfolio"] as const, overview: (q: PortfolioQuery) => ["portfolio", "overview", q] as const, detail: (id: string, range: ChartRange) => ["portfolio", "detail", id, range] as const }`
  - Hooks: `usePortfolioOverview(query)`, `useVehicleDetail(id, range)`, `useUpsertValuation()`, `useDeleteValuation()`.
  - **Invalidaciones obligatorias tras `useUpsertValuation` / `useDeleteValuation`:** `portfolioKeys.all` y `vehiclesKeys.all`.

#### 3. Mapeo DTO → UI (Tabla de Cartera `/portfolio`)
| Columna | Campo DTO | Alineación | Formateador / Estilo Tailwind |
|---|---|---|---|
| Vehículo | `vehicle.name` + `vehicle.isinOrTicker` | Izquierda | Link a `/portfolio/${vehicle.id}`, `font-medium hover:text-brand` |
| Tipo / Entidad | `vehicle.type`, `vehicle.institution` | Izquierda | `Badge` traducido + entidad en `text-xs text-ink-muted` |
| Aportado neto | `netContributedCents` | Derecha | `formatCentsToEur` + `tabular-nums text-ink-secondary` |
| Valor actual | `currentValueCents` + badge `"Est."` si `isEstimated` | Derecha | `formatCentsToEur` + `tabular-nums font-semibold` |
| Ganancia | `gainLossCents` + `gainLossRatio` | Derecha | `formatCentsToEur(..., { showSign: true })` + `<PercentBadge />` |
| Peso | `weightRatio` | Derecha | `formatRatioToPercent` (`tabular-nums text-ink-secondary`) o `"—"` |
| Acciones | `vehicle.id` | Derecha | Botón rápido *"Valorar"* (`ValuationDrawer`) + menú (*Ver ficha*, *Editar*, *Archivar/Reactivar*, *Eliminar*) |

#### 4. Flujos de interacción y estado
1. **Valorar desde Cartera o Ficha:** Pulsar *"Valorar"* → abre `ValuationDrawer` precargado con el mes actual (o el mes seleccionado al editar) → valida Zod → `PUT /api/valuations/:vehicleId/:yearMonth` → invalida `portfolioKeys.all` y `vehiclesKeys.all` → KPIs, tabla y gráficas se actualizan al instante.
2. **Eliminar valoración errónea (en `/portfolio/:id`):** Pulsar *"Eliminar"* en una fila de valoraciones → `ConfirmDialog` (`variant="destructive"`) → `DELETE /api/valuations/:vehicleId/:yearMonth` → invalida `portfolioKeys.all` y `vehiclesKeys.all` → el punto pasa automáticamente a *carry-forward* (punto hueco).
3. **Cambio de rango temporal:** Pulsar `6M | 1A | Todo` en `ChartRangeSelector` → recarga la serie histórica correspondiente.

#### 5. Estados obligatorios de UI
- **Loading:** `KpiCard` en modo `isLoading`, `Skeleton` en `ChartCard` y `TableSkeleton` en `DataTableCard`.
- **Empty:** Sin vehículos en `/portfolio` → `EmptyState` con CTA **"+ Añadir primer vehículo"**; en `/portfolio/:id` sin valoraciones explícitas → `EmptyState` con CTA **"+ Registrar primera valoración"**.
- **Error de API:** `InlineBanner` variante `error` con `error.message` y botón *"Reintentar"*; si `/portfolio/:id` devuelve `404`, estado dedicado *"Vehículo no encontrado"* con enlace de vuelta a `/portfolio`.
- **Validación:** Errores inline Zod en `ValuationDrawer` (`totalValueCents < 0`, `yearMonth` inválido o anterior a `startMonth`).

---

## 5. Plan TDD obligatorio (Red → Green → Refactor)

### Sesión `S12` (Backend Escrituras — Vitest + SQLite `:memory:` con migraciones reales)
1. **Ciclo TDD 1 — `UpsertValuation` y sincronización informativa (`valuations.use-cases.test.ts`):**
   - Guardar valoración del mes más reciente (`2026-11`) con `infoUnits: "15.5"` e `infoUnitPriceCents: 10000` → persiste en `valuations` **y** sincroniza `infoUnits`, `infoUnitPriceCents` e `infoUpdatedAt` en `vehicles` dentro de `UnitOfWork`.
   - Guardar valoración retroactiva (`2026-09`) cuando ya existe `2026-11` → persiste en `valuations` pero **NO sobrescribe** los campos informativos actuales de `vehicles`.
   - Rechazar `yearMonth < vehicle.startMonth` con `ValidationError` (`400`) y vehículo de otro `userId` con `NotFoundError` (`404`).
   - Test de rollback: fallo forzado al sincronizar `vehicles` revierte también el `upsert` en `valuations`.
2. **Ciclo TDD 2 — `DeleteValuation` y rutas HTTP (`valuations.routes.test.ts`):**
   - `PUT /api/valuations/:vehicleId/:yearMonth` → `200` con `ValuationDtoSchema`; `totalValueCents: -1` → `400`.
   - `DELETE /api/valuations/:vehicleId/:yearMonth` → `204`; repetir borrado → `404`.

### Sesión `S13` (Backend Complejo #2 — Vitest puro + integración SQLite `:memory:`)
3. **Ciclo TDD 3 — `PortfolioCalculator` puro (`src/domain/services/__tests__/PortfolioCalculator.test.ts`):**
   - **Carry-forward:** Vehículo creado en `2026-09` con `initialValueCents = 100000`, valorado en `2026-10` a `110000`, sin valoración en `2026-11` → en `2026-11` devuelve `totalValueCents = 110000` con `isEstimated = true`.
   - **Traspasos neutros (invariante crítico):** Cartera con Fondo A (`initial = 100000`) y Fondo B (`initial = 0`). Se registra `switch` de `40000` de A → B. En individual: A tiene `netContributed = 60000`, B tiene `netContributed = 40000`. En global: `netContributedCents` sigue siendo exactamente **`100000`** (impacto `0`).
   - **Venta parcial y total:** `buy` suma a `netContributed`, `sell` resta; si `netContributed <= 0`, `gainLossRatio` es `null` (sin `Infinity` ni `NaN`).
   - **Series históricas (Gráficas 3 y 4):** sin ceros anteriores a `startMonth`, `monthlyChangeCents` exacto en Gráfica 4, `isEstimated` exacto por mes y recorte `6m` / `1y` / `all`.
4. **Ciclo TDD 4 — `GetPortfolioOverview`, `GetVehicleDetail` y rutas HTTP (`portfolio.routes.test.ts`):**
   - Integración en SQLite `:memory:` con 2 vehículos (uno activo y uno vendido totalmente y archivado), `buy`, `switch`, `sell` y valoraciones → `GET /api/portfolio` devuelve KPIs globales coherentes y `GET /api/portfolio/:id` devuelve posición, serie, valoraciones y movimientos vinculados.
   - `GET /api/portfolio/:id` con ID ajeno o inexistente → `404 NOT_FOUND`.

### Sesión `S14` (Frontend — Vitest + Testing Library)
5. **Ciclo TDD 5 — `KpiCard` y `ValuationDrawer` (`src/ui/features/portfolio/__tests__/`):**
   - `KpiCard`: muestra skeleton cuando `isLoading={true}`, renderiza valor con `tabular-nums` y aplica tono positivo/negativo correctamente.
   - `ValuationDrawer`: el botón **"Usar Uds × Precio"** rellena `totalValueCents` solo al pulsarlo; impide enviar valores negativos o `yearMonth` inválido.

---

## 6. Criterio de aceptación (DoD)

### Cierre de Sesión `S12` (Commit 1: `feat(s12-spec06): valoraciones mensuales y sincronizacion informativa`)
- [ ] Ciclo TDD completado en `UpsertValuation` (con rollback `UnitOfWork` y regla de no sobrescribir info en meses pasados), `DeleteValuation` y rutas `/api/valuations/*`.
- [ ] `src/ui/` no modificado; `pnpm verify` pasa en verde sin patrones prohibidos.

### Cierre de Sesión `S13` (Commit 2: `feat(s13-spec06): portfolio-calculator, cartera global y ficha de vehiculo`)
- [ ] `PortfolioCalculator` 100% puro con `Money`/`YearMonth`, traspasos neutros, *carry-forward* y series de Gráficas 3 y 4 verificados en verde.
- [ ] `GetPortfolioOverview`, `GetVehicleDetail` y rutas `/api/portfolio` en verde sobre SQLite `:memory:`.
- [ ] `src/ui/` no modificado; `pnpm verify` pasa en verde sin patrones prohibidos.

### Cierre de Sesión `S14` (Commit 3: `feat(s14-spec06): cartera completa, valoraciones, ficha de vehiculo y graficas`)
- [ ] `KpiCard` creado en `src/ui/components/` y reutilización íntegra de `ChartCard`, `ChartTooltip`, `ChartRangeSelector`, `DataTableCard`, `TransactionTypeBadge` y `ConfirmDialog`.
- [ ] `/portfolio` y `/portfolio/:id` conectadas a la API real, mostrando puntos huecos en *carry-forward* y respetando `docs/design/design.md` y `docs/design/screens/04-portfolio.png`.
- [ ] Verificados manualmente en `pnpm dev`: registro de valoración, sincronización de datos informativos, navegación a ficha individual, borrado de valoración y recálculo en vivo de KPIs y gráficas.
- [ ] `pnpm verify` pasa en verde sin patrones prohibidos.