# Spec 09 — Dashboard Principal y Distribución Patrimonial (`S20` y `S21`)

> **Sesiones asignadas:**
> - `S20` (Parte A — Backend y API REST): `feat(s20-spec09): distribution-calculator y endpoint dashboard snapshot`
> - `S21` (Parte B — Frontend): `feat(s21-spec09): pantalla dashboard principal y grafica patrimonio neto`
> **Referencia visual (`S21`):** `docs/design/design.md` (secciones 2, 3, 4, 7 y 8) + `docs/design/screens/01-dashboard.png`.

---

## 1. Objetivo y dependencias

- **Depende de:** `Spec 00` a `Spec 08` (compone `BalanceCalculator`, `PortfolioCalculator`, `GoalCalculator` y los repositorios ya implementados; en `S21` ensambla `KpiCard`, `ChartCard`, `ChartTooltip`, `ChartRangeSelector`, `DataTableCard`, `ProgressBarWithPace`, `PercentBadge`, `InlineBanner` y `EmptyState`).
- **Objetivo:** Implementar el servicio puro `DistributionCalculator` (distribución patrimonial por tipo de activo y por entidad financiera), el caso de uso compuesto `GetDashboardSnapshot` (cero fórmulas duplicadas), la ruta `GET /api/dashboard` y la pantalla principal `/` con sus **4 KPIs**, la **Gráfica 1 — Evolución del Patrimonio Neto** (área apilada Liquidez + Cartera), el bloque de **Distribución Patrimonial** con selector *Tipo / Entidad*, el **Pulso de Objetivos** (top 4) y el **Resumen de Cuentas**.
- **Fuera de alcance de esta Spec:** Crear nuevos componentes compartidos en `src/ui/components/` (en `Spec 09` ya existen todos), crear nuevas tablas SQLite o realizar escrituras en base de datos (es una Spec 100% de lectura y composición).

---

## 2. Reglas de negocio e invariantes

1. **Aislamiento por usuario (`userId`):** Todas las consultas a repositorios filtran obligatoriamente por `user_id = userId`.
2. **Cero duplicación de fórmulas financieras:**
   - `GetDashboardSnapshot` **prohíbe** reimplementar lógica de saldos, *carry-forward*, traspasos neutros o progreso de objetivos. Debe delegar obligatoriamente en `BalanceCalculator`, `PortfolioCalculator`, `GoalCalculator` y `DistributionCalculator`.
3. **Mes de referencia (`asOfMonth`):**
   - Siempre se fija en `clock.currentYearMonth()`.
4. **Cálculo de los 4 KPIs superiores:**
   - **KPI 1 — Patrimonio Neto:**
     - `netWorthCents = liquidityCents + portfolioCents` (operado con `Money`).
     - Comparativa mensual (*MoM*): compara `netWorthCents(asOfMonth)` contra `netWorthCents(asOfMonth.previous())`, devolviendo `netWorthMoMDeltaCents` y `netWorthMoMDeltaRatio` (`null` si el patrimonio del mes previo era `<= 0` o no existía historial previo).
     - `hasEstimatedValues`: `true` si el mes en curso no está cerrado en `monthly_flows` o si `PortfolioCalculator` reporta posiciones estimadas por *carry-forward*.
   - **KPI 2 — Liquidez total:**
     - `liquidityCents` = suma de `closingBalanceCents` de todas las cuentas visibles en `asOfMonth` (vía `BalanceCalculator`).
     - `liquidityShareRatio`: `Money.fromCents(liquidityCents).ratioTo(Money.fromCents(netWorthCents))` (`null` si `netWorthCents <= 0` o `liquidityCents < 0`).
   - **KPI 3 — Cartera de inversiones:**
     - `portfolioCents`, `portfolioGainLossCents` y `portfolioGainLossRatio` obtenidos directamente de `PortfolioCalculator` a `asOfMonth`.
   - **KPI 4 — Ahorro del mes:**
     - Toma el ahorro operativo (`incomeCents - expenseCents`) y `savingsRateRatio` del mes `asOfMonth` si ya existen registros en `monthly_flows` para ese mes; si `asOfMonth` aún no tiene registros, toma el **último mes cerrado** disponible (devolviendo `savingsReferenceMonth` e `isSavingsMonthClosed` para que la UI muestre claramente de qué mes es la cifra, p. ej. *"Noviembre 2026"*). Si no existe ningún flujo todavía, devuelve `0` y `savingsReferenceMonth = null`.
5. **Serie histórica — Gráfica 1 (`netWorthHistory`):**
   - Rango `range`: `6m` (últimos 6 meses), `1y` (últimos 12 meses, por defecto) o `all` (desde el primer `startMonth` entre todas las cuentas y vehículos del usuario).
   - **Sin relleno de ceros previos:** si el usuario no tiene cuentas ni vehículos, devuelve `[]`; si los tiene, empieza en el menor `startMonth` existente y termina en `asOfMonth`.
   - Para cada mes `m` de la serie:
     - `liquidityCents`: suma de `closingBalanceCents` en `m` (vía `BalanceCalculator`).
     - `portfolioCents`: valor total de cartera en `m` (vía `PortfolioCalculator`).
     - `netWorthCents`: `liquidityCents + portfolioCents` (con `Money`).
     - `isEstimated`: `true` si `m` no está cerrado en cuentas **o** tiene valoraciones estimadas en cartera.
6. **Distribución patrimonial (`DistributionCalculator` — 100% puro en `src/domain/services/`):**
   - Calcula ambas agrupaciones en la misma respuesta para que el cambio *Por tipo / Por entidad* en UI sea instantáneo sin llamadas HTTP extra:
     - **`byAssetType`:** agrupa activos con saldo/valor estrictamente positivo (`> 0`) en hasta 5 categorías: `"liquidity"` (suma de cuentas con saldo positivo) y los 4 `VehicleType` (`"fund"`, `"etf"`, `"stock"`, `"pension_plan"`).
     - **`byInstitution`:** agrupa cuentas con saldo positivo y vehículos con valor positivo por `institution` (agrupando tras `trim()`).
   - **Regla de porcentajes limpios:** excluye cuentas en descubierto (`closingBalanceCents <= 0`) y vehículos a `0,00 €` de los segmentos de distribución para que `shareRatio` sume siempre `1.0` (`100%`) sin porciones negativas. Cada lista se ordena por `amountCents DESC`.
7. **Pulso de Objetivos (`goalsPulse`):**
   - Evalúa los objetivos del año `asOfMonth.year` vía `GoalCalculator`.
   - Selecciona un máximo de **4 objetivos** priorizados por urgencia de atención:
     1. `"exceeded"`, `"warning"`, `"behind"`
     2. `"on_track"`, `"ahead"`
     3. `"completed"`
     *(a igualdad de prioridad, ordenados por `createdAt ASC`)*.
   - Incluye `totalGoalsCount` para mostrar enlace *"Ver todos ({totalGoalsCount})"* hacia `/goals`.
8. **Resumen de Cuentas (`accountsSummary`):**
   - Lista las cuentas activas (`archivedAt === null`) visibles en `asOfMonth`, ordenadas por `closingBalanceCents DESC`.
9. **Aviso de cierre mensual pendiente (`pendingCloseMonth`):**
   - Si el usuario tiene cuentas o vehículos con `startMonth <= asOfMonth.previous()` y `asOfMonth.previous()` no está cerrado (`isClosed === false`), devuelve `pendingCloseMonth = asOfMonth.previous().toString()` para mostrar un recordatorio discreto con acceso directo a `/monthly-close`; en caso contrario devuelve `null`.

---

## 3. Contratos compartidos (`src/shared/contracts/dashboard.contract.ts`)

```ts
import { z } from "zod";
import { CentsSchema, YearMonthSchema } from "./common.contract";
import { AccountTypeSchema } from "./enums.contract";
import { GoalDtoSchema } from "./goals.contract";
import { ChartRangeSchema } from "./monthly-flows.contract";
import { NonNegativeCentsSchema } from "./vehicles.contract";

export const GetDashboardQuerySchema = z.object({
  range: ChartRangeSchema.optional().default("1y"),
});

export type GetDashboardQuery = z.infer<typeof GetDashboardQuerySchema>;

export const NetWorthHistoryPointSchema = z.object({
  yearMonth: YearMonthSchema,
  liquidityCents: CentsSchema,
  portfolioCents: NonNegativeCentsSchema,
  netWorthCents: CentsSchema,
  isEstimated: z.boolean(),
});

export type NetWorthHistoryPointDto = z.infer<typeof NetWorthHistoryPointSchema>;

export const DistributionSliceSchema = z.object({
  key: z.string().min(1),
  label: z.string().min(1),
  amountCents: NonNegativeCentsSchema,
  shareRatio: z.number().min(0).max(1),
});

export type DistributionSliceDto = z.infer<typeof DistributionSliceSchema>;

export const DashboardAccountSummarySchema = z.object({
  accountId: z.string().uuid(),
  name: z.string().min(1),
  institution: z.string().min(1),
  type: AccountTypeSchema,
  closingBalanceCents: CentsSchema,
  isClosed: z.boolean(),
});

export type DashboardAccountSummaryDto = z.infer<typeof DashboardAccountSummarySchema>;

export const GetDashboardSnapshotResponseSchema = z.object({
  asOfMonth: YearMonthSchema,
  range: ChartRangeSchema,
  hasData: z.boolean(),
  pendingCloseMonth: YearMonthSchema.nullable(),
  kpis: z.object({
    netWorthCents: CentsSchema,
    netWorthMoMDeltaCents: CentsSchema.nullable(),
    netWorthMoMDeltaRatio: z.number().nullable(),
    hasEstimatedValues: z.boolean(),
    liquidityCents: CentsSchema,
    liquidityShareRatio: z.number().nullable(),
    portfolioCents: NonNegativeCentsSchema,
    portfolioGainLossCents: CentsSchema,
    portfolioGainLossRatio: z.number().nullable(),
    monthlySavingsCents: CentsSchema,
    savingsRateRatio: z.number().nullable(),
    savingsReferenceMonth: YearMonthSchema.nullable(),
    isSavingsMonthClosed: z.boolean(),
  }),
  netWorthHistory: z.array(NetWorthHistoryPointSchema),
  distribution: z.object({
    totalPositiveAssetsCents: NonNegativeCentsSchema,
    byAssetType: z.array(DistributionSliceSchema),
    byInstitution: z.array(DistributionSliceSchema),
  }),
  goalsPulse: z.object({
    year: z.number().int(),
    totalGoalsCount: z.number().int().min(0),
    topGoals: z.array(GoalDtoSchema).max(4),
  }),
  accountsSummary: z.array(DashboardAccountSummarySchema),
});

export type GetDashboardSnapshotResponseDto = z.infer<
  typeof GetDashboardSnapshotResponseSchema
>;
```

---

## 4. Plan por capas hexagonales

### Parte A — Sesión `S20` (Backend y API REST)

#### 4.1 `src/domain/services/DistributionCalculator.ts`
Servicio 100% puro (sin I/O, usando `Money`):
- `calculateDistribution(accountBalances, vehicleValues)`:
  - Construye `byAssetType` con etiquetas en español (`"Liquidez"`, `"Fondos de inversión"`, `"ETFs"`, `"Acciones"`, `"Planes de pensiones"`) y `byInstitution`.
  - Excluye importes `<= 0`, ordena descendente por `amountCents` y calcula `shareRatio` exacto con `Money.ratioTo`.
- Método auxiliar puro (en `GoalCalculator` o `DashboardComposer`) para priorizar y recortar el top 4 de objetivos.

#### 4.2 `src/application/use-cases/dashboard/GetDashboardSnapshot.ts`
- Carga en paralelo (`Promise.all`) para `userId`: cuentas (`includeArchived: true`), flujos mensuales, vehículos (`includeArchived: true`), valoraciones, transacciones y objetivos del año `asOfMonth.year`.
- Si no hay ni cuentas ni vehículos, devuelve inmediatamente un snapshot vacío coherente (`hasData: false`, ceros y arrays vacíos) sin fallar.
- Compone:
  1. `BalanceCalculator` (saldos en `asOfMonth`, mes previo, serie histórica y ahorro de referencia).
  2. `PortfolioCalculator` (valor actual, ganancia, posiciones y serie histórica).
  3. `DistributionCalculator` (reparto por tipo y por entidad a `asOfMonth`).
  4. `GoalCalculator` (evaluación del año actual + priorización top 4).
- Devuelve `GetDashboardSnapshotResponseDto`.

#### 4.3 `src/infrastructure/`
- `http/routes/dashboard.routes.ts`:
  - `GET /api/dashboard` (`200`, validando query con `GetDashboardQuerySchema` y respuesta con `GetDashboardSnapshotResponseSchema`).
- Registrar `GetDashboardSnapshot` y montar `/api/dashboard` en `di/container.ts` y `http/server.ts`.

---

### Parte B — Sesión `S21` (Frontend conectado a la API real — Ensamblaje puro)

#### 1. Ruta y Layout
- **Ruta:** `/` (`src/ui/features/dashboard/DashboardPage.tsx`, sustituyendo el placeholder inicial de Spec 00).
- **Referencia visual:** `docs/design/design.md` (secciones 2, 3, 4, 7 y 8) + `docs/design/screens/01-dashboard.png`.
- **Estructura vertical (fiel a `01-dashboard.png`):**
  1. **Cabecera:** `h1` (*"Resumen Patrimonial"*), subtítulo con el mes de referencia (`formatYearMonthLong(asOfMonth)`) y botón CTA **"Ir a Cierre Mensual"** si `pendingCloseMonth !== null` (junto a un `InlineBanner` discreto informativo).
  2. **Fila de 4 KPIs** (`grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4`): 4 instancias de `KpiCard`.
  3. **Bloque analítico central** (`grid-cols-1 xl:grid-cols-3 gap-6`):
     - Izquierda (2 columnas): **Gráfica 1 — Evolución del Patrimonio Neto** (`NetWorthChart` dentro de `ChartCard` con `ChartRangeSelector`).
     - Derecha (1 columna): **Distribución Patrimonial** (`DistributionCard` con toggle segmentado *Por tipo | Por entidad*).
  4. **Bloque operativo inferior** (`grid-cols-1 xl:grid-cols-2 gap-6`):
     - Izquierda: **Pulso de Objetivos** (`GoalsPulseCard` con hasta 4 objetivos usando `<ProgressBarWithPace compact />` y enlace *"Ver todos →"* a `/goals`).
     - Derecha: **Cuentas Activas** (`AccountsSummaryCard` sobre `DataTableCard` con enlace *"Ver flujo →"* a `/accounts`).

#### 2. Árbol de componentes (3 niveles — auditoría estricta de cero duplicación)
- **Nivel 1 (`src/ui/components/ui/`):** Reutilizar primitivos existentes (sin añadir nuevos salvo que falte algún primitivo básico).
- **Nivel 2a (`src/ui/components/`):** **Ninguno nuevo en Spec 09.** Reutilizar obligatoriamente `KpiCard`, `ChartCard`, `ChartTooltip`, `ChartRangeSelector`, `DataTableCard`, `ProgressBarWithPace`, `PercentBadge`, `InlineBanner`, `EmptyState` y `TableSkeleton`.
- **Nivel 3 (`src/ui/features/dashboard/`):**
  - `DashboardPage.tsx`: Orquesta `useDashboardSnapshot(range)` y el grid principal.
  - `NetWorthChart.tsx`: Recharts `ResponsiveContainer` + `AreaChart` apilado dentro de `ChartCard` (sección 7 de `design.md`):
    - Área inferior `liquidityCents` (`--color-positive` suave) + área superior `portfolioCents` (`--color-brand`) apiladas (`stackId="netWorth"`).
    - Eje Y con `formatCentsCompactEur`, eje X con `formatYearMonthShort`, `ChartTooltip` mostrando `netWorthCents`, `liquidityCents`, `portfolioCents` y aviso *"(mes abierto / estimado)"* cuando `isEstimated === true`.
  - `DistributionCard.tsx`: Tarjeta con toggle *Por tipo / Por entidad* y lista de barras horizontales proporcionales limpias (o `PieChart` donut minimalista Recharts + leyenda tabular con importe en `€` y `%`, siguiendo `01-dashboard.png`).
  - `GoalsPulseCard.tsx`: Lista compacta de hasta 4 objetivos reutilizando `ProgressBarWithPace` (`compact={true}`) y estado vacío con enlace a `/goals`.
  - `AccountsSummaryCard.tsx`: Tabla compacta de cuentas activas sobre `DataTableCard` con enlace a `/accounts`.
- **Capa API (`src/ui/api/dashboard.api.ts`):**
  - `dashboardKeys = { all: ["dashboard"] as const, snapshot: (range: ChartRange) => ["dashboard", range] as const }`
  - Hook `useDashboardSnapshot(range)` (`staleTime: 0` para reflejar siempre al instante cualquier cambio hecho en otras pantallas al volver a `/`).

#### 3. Mapeo DTO → UI (4 `KpiCard`s principales)
| Tarjeta KPI | Campos DTO | Formateador / Badge |
|---|---|---|
| **Patrimonio Neto** | `netWorthCents`, `netWorthMoMDeltaCents`, `netWorthMoMDeltaRatio`, `hasEstimatedValues` | `formatCentsToEur` + `<PercentBadge />` MoM + subtítulo `"vs. mes anterior"` (y pill `"Est."` si `hasEstimatedValues`) |
| **Liquidez** | `liquidityCents`, `liquidityShareRatio` | `formatCentsToEur` + subtítulo `"{formatRatioToPercent(liquidityShareRatio)} del patrimonio"` |
| **Cartera** | `portfolioCents`, `portfolioGainLossCents`, `portfolioGainLossRatio` | `formatCentsToEur` + `<PercentBadge />` de rentabilidad + ganancia firmada en subtítulo |
| **Ahorro del mes** | `monthlySavingsCents`, `savingsRateRatio`, `savingsReferenceMonth` | `formatCentsToEur(..., { showSign: true })` + `<PercentBadge />` tasa de ahorro + subtítulo con `formatYearMonthLong(savingsReferenceMonth)` |

#### 4. Flujos de interacción y estado
1. **Cambio de rango en Gráfica 1:** Pulsar `6M | 1A | Todo` en `ChartRangeSelector` → actualiza `range` y consulta `GET /api/dashboard?range=...`.
2. **Alternar vista de distribución:** Pulsar *Por tipo* o *Por entidad* en `DistributionCard` cambia el array renderizado (`byAssetType` vs `byInstitution`) en memoria sin nueva petición HTTP.
3. **Navegación rápida:** Enlaces directos desde el banner pendiente (`/monthly-close`), *Pulso de Objetivos* (`/goals`) y *Cuentas Activas* (`/accounts`).

#### 5. Estados obligatorios de UI
- **Loading:** 4 `KpiCard` en `isLoading`, `ChartCard` en `isLoading`, skeletons en distribución/objetivos y `TableSkeleton` en cuentas.
- **Empty (usuario nuevo sin datos, `hasData === false`):** `EmptyState` de bienvenida con dos acciones claras: **"+ Añadir primera cuenta"** (`/accounts`) y **"Ir a Ajustes para cargar datos demo"** (`/settings`, que se activará en `Spec 10`).
- **Error de API:** `InlineBanner` variante `error` mostrando `error.message` y botón *"Reintentar"* (`refetch`).
- **Validación:** Validación Zod de `GetDashboardSnapshotResponseSchema` en `apiFetch` (sin formularios editables en esta pantalla).

---

## 5. Plan TDD obligatorio (Red → Green → Refactor)

### Sesión `S20` (Backend — Vitest + SQLite `:memory:` con migraciones reales)
1. **Ciclo TDD 1 — `DistributionCalculator` puro (`src/domain/services/__tests__/DistributionCalculator.test.ts`):**
   - Combina 2 cuentas (una con `+10.000 €`, otra en descubierto `-500 €`) y 2 vehículos (Fondo `+20.000 €` en MyInvestor, ETF `+10.000 €` en MyInvestor) → `totalPositiveAssetsCents = 4000000` (`40.000 €`, excluye el descubierto de la tarta).
   - `byAssetType`: Fondo `50%`, Liquidez `25%`, ETF `25%` (suma exacta `1.0`).
   - `byInstitution`: MyInvestor `75%`, banco de la cuenta `25%`.
   - Sin activos positivos → devuelve `totalPositiveAssetsCents = 0`, `byAssetType: []`, `byInstitution: []`.
2. **Ciclo TDD 2 — `GetDashboardSnapshot` sobre SQLite `:memory:` (`dashboard.use-case.test.ts`):**
   - **Escenario vacío:** usuario sin cuentas ni vehículos → `hasData: false`, KPIs en `0`, `netWorthHistory: []`, `pendingCloseMonth: null`.
   - **Escenario completo multi-mes:** 2 cuentas, 2 vehículos, 3 meses de flujos/valoraciones, transacciones y 5 objetivos (1 `exceeded`, 1 `behind`, 1 `on_track`, 1 `ahead`, 1 `completed`) → verifica:
     - Coherencia exacta `netWorthCents === liquidityCents + portfolioCents` en KPIs y en cada punto de `netWorthHistory`.
     - Cálculo exacto de variación MoM y `pendingCloseMonth` cuando el mes anterior está abierto.
     - `goalsPulse.topGoals` devuelve exactamente 4 elementos priorizando `exceeded` y `behind` antes que `completed`, con `totalGoalsCount = 5`.
     - Aislamiento estricto de `userId` (datos de otro usuario no contaminan los totales).
3. **Ciclo TDD 3 — Ruta HTTP `GET /api/dashboard` (`dashboard.routes.test.ts`):**
   - `GET /api/dashboard` y `GET /api/dashboard?range=6m` devuelven `200` cumpliendo `GetDashboardSnapshotResponseSchema`.
   - `GET /api/dashboard?range=invalido` devuelve `400 VALIDATION_ERROR`.

### Sesión `S21` (Frontend — Vitest + Testing Library)
4. **Ciclo TDD 4 — `DistributionCard` y `DashboardPage` (`src/ui/features/dashboard/__tests__/`):**
   - `DistributionCard`: muestra por defecto `byAssetType`; al hacer clic en *"Por entidad"* cambia a `byInstitution` sin emitir llamadas de red adicionales.
   - `DashboardPage`: cuando `hasData === false`, renderiza el `EmptyState` de bienvenida con enlace a `/accounts`; cuando recibe datos reales, renderiza los 4 KPIs formateados en `es-ES` y el aviso de `pendingCloseMonth` si aplica.

---

## 6. Criterio de aceptación (DoD)

### Cierre de Sesión `S20` (Commit 1: `feat(s20-spec09): distribution-calculator y endpoint dashboard snapshot`)
- [ ] Ciclo TDD completado en `DistributionCalculator` puro, `GetDashboardSnapshot` sobre SQLite `:memory:` y ruta `GET /api/dashboard`.
- [ ] Cero fórmulas duplicadas: `GetDashboardSnapshot` delega en `BalanceCalculator`, `PortfolioCalculator`, `GoalCalculator` y `DistributionCalculator`.
- [ ] `src/ui/` no modificado; `pnpm verify` pasa en verde sin patrones prohibidos.

### Cierre de Sesión `S21` (Commit 2: `feat(s21-spec09): pantalla dashboard principal y grafica patrimonio neto`)
- [ ] Cero componentes compartidos duplicados en `src/ui/components/`; ensamblaje íntegro de `KpiCard`, `ChartCard`, `ChartTooltip`, `ChartRangeSelector`, `DataTableCard` y `ProgressBarWithPace`.
- [ ] Pantalla `/` conectada a la API real (cero *mocks*), respetando `docs/design/design.md` (sección 7) y `docs/design/screens/01-dashboard.png`.
- [ ] Verificados manualmente en `pnpm dev`: los 4 KPIs, selector `6M / 1A / Todo` en Gráfica 1, cambio *Por tipo / Por entidad*, top 4 de objetivos y actualización automática al volver tras editar una cuenta o valoración.
- [ ] `pnpm verify` pasa en verde sin patrones prohibidos.