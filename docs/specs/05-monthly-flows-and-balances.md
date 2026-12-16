# Spec 05 — Flujos Mensuales, Saldos en Cascada y Gráfica de Ahorro (`S10` y `S11`)

> **Sesiones asignadas:**
> - `S10` (Parte A — Backend y API REST): `feat(s10-spec05): balance-calculator, flujos mensuales e historico`
> - `S11` (Parte B — Frontend): `feat(s11-spec05): flujo mensual y grafica ingresos gastos ahorro`
> **Referencia visual (`S11`):** `docs/design/design.md` (secciones 2, 3, 4, 7 y 8) + `docs/design/screens/03-accounts-flow.png`.

---

## 1. Objetivo y dependencias

- **Depende de:** `Spec 00`, `Spec 01`, `Spec 02` (`DrizzleAccountRepository`) y `Spec 04` (`DrizzleCapitalTransactionRepository`).
- **Objetivo:** Implementar el servicio puro de dominio `BalanceCalculator` (cálculo determinista en cascada de saldos mensuales por cuenta), los 3 casos de uso de flujo mensual (`GetMonthlyFlows`, `GetMonthlyFlowsHistory`, `UpsertMonthlyFlow`), su repositorio Drizzle real, sus rutas REST en Hono y la pestaña **Flujo Mensual** en `/accounts` (incluyendo edición en línea, popover *"Cuadrar saldo"* y la **Gráfica 2 — Ingresos, Gastos y Ahorro**), donde nacen 5 componentes compartidos (`MonthNavigator`, `InlineMoneyCell`, `ChartCard`, `ChartTooltip`, `ChartRangeSelector`).
- **Fuera de alcance de esta Spec:** Asistente de cierre mensual paso a paso (`is_closed = true` masivo y detector de erratas ±25%, que corresponden a la `Spec 07`) y promoción de `ReconcilePopover` a `src/ui/components/domain/` (se realiza en `Spec 07`, pero se diseñan sus *props* limpias desde ahora).

---

## 2. Reglas de negocio e invariantes

1. **Aislamiento por usuario (`userId`):** Todas las consultas y escrituras filtran obligatoriamente por `user_id = userId`. Consultar o editar un `accountId` inexistente o ajeno lanza `NotFoundError` (`404`).
2. **Fórmula en cascada de `BalanceCalculator` (100% pura con `Money` y `YearMonth`):**
   - Para una cuenta `a` y un mes objetivo `m` (siempre `m >= a.startMonth`):
     - Si `m === a.startMonth`: `openingBalanceCents = a.initialBalanceCents`.
     - Si `m > a.startMonth`: `openingBalanceCents = closingBalanceCents(m - 1)`.
     - En cada mes `k` desde `a.startMonth` hasta `m`:
       - `incomeCents` = `flow[k]?.incomeCents ?? 0`
       - `expenseCents` = `flow[k]?.expenseCents ?? 0`
       - `adjustmentCents` = `flow[k]?.adjustmentCents ?? 0`
       - `netCapitalMovementsCents` = $\sum(\text{tx en } k \text{ con } targetAccountId = a) - \sum(\text{tx en } k \text{ con } sourceAccountId = a)$
       - `closingBalanceCents = openingBalanceCents + incomeCents - expenseCents + netCapitalMovementsCents + adjustmentCents`
       - `isClosed` = `flow[k]?.isClosed ?? false`
   - **Nota sobre saldos actuales en `Spec 02`:** El cálculo de saldo acumulado de `BalanceCalculator` es consistente con `AccountRepository.getCurrentBalanceCents`.
3. **Visibilidad de cuentas en un `yearMonth` (`GetMonthlyFlows`):**
   - Una cuenta aparece en la tabla del mes `m` si `m >= a.startMonth` **y** cumple al menos una de estas condiciones:
     - Está activa (`archivedAt === null`), **o**
     - Fue archivada en un mes `>= m` (`YearMonth.fromIsoDate(archivedAt.slice(0, 10)) >= m`), **o**
     - Tiene al menos una fila en `monthly_flows` o una transacción en `capital_transactions` en el mes `m`.
4. **Reglas de escritura en `UpsertMonthlyFlow`:**
   - `incomeCents >= 0`, `expenseCents >= 0` (enteros en céntimos). `adjustmentCents` puede ser positivo, cero o negativo (entero en céntimos).
   - **Bloqueo anterior al inicio:** Si `yearMonth < account.startMonth`, lanza `ValidationError` (`400`) impidiendo registrar flujos previos al alta de la cuenta.
   - **Preservación de `isClosed`:** Si la fila ya existía con `isClosed = true`, editarla desde `/accounts` **conserva `isClosed = true`** (no reabre el mes silenciosamente). Si es una fila nueva, se crea con `isClosed = false`.
   - **Detección de ediciones retroactivas (`warnings[]`):** Al guardar el flujo del mes `m`, el caso de uso comprueba si existen filas de esa misma cuenta en meses posteriores `m' > m` con `adjustmentCents !== 0`. Por cada mes posterior con ajuste previo, añade una advertencia no bloqueante en `warnings[]` (`code: "LATER_ADJUSTMENTS_AFFECTED"`) para que la UI avise al usuario de que el arrastre ha desplazado meses ya cuadrados.
5. **Serie histórica de Ingresos, Gastos y Ahorro (`GetMonthlyFlowsHistory` — Gráfica 2):**
   - Parámetro `range`: `6m` (últimos 6 meses), `1y` (últimos 12 meses, por defecto) o `all` (desde el primer mes con registros en `monthly_flows`).
   - **Sin relleno de ceros previos:** Nunca genera puntos anteriores al primer mes con al menos una fila en `monthly_flows`. Si no hay datos, devuelve `points: []`.
   - Para cada mes `k` en la ventana:
     - `incomeCents` = suma de `incomeCents` de todas las cuentas en `k`.
     - `expenseCents` = suma de `expenseCents` de todas las cuentas en `k`.
     - `netSavingsCents = incomeCents - expenseCents` (ahorro operativo puro: excluye traspasos/transferencias internas y ajustes de cuadre).
     - `savingsRateRatio` = `Money.fromCents(netSavingsCents).ratioTo(Money.fromCents(incomeCents))` (`null` si `incomeCents === 0`).
     - `isClosed` = `true` si existen flujos en `k` y todos tienen `isClosed === true`; `false` en caso contrario.

---

## 3. Contratos compartidos (`src/shared/contracts/monthly-flows.contract.ts`)

```ts
import { z } from "zod";
import { CentsSchema, YearMonthSchema } from "./common.contract";
import { AccountTypeSchema } from "./enums.contract";

export const ChartRangeSchema = z.enum(["6m", "1y", "all"]);
export type ChartRange = z.infer<typeof ChartRangeSchema>;

export const NonNegativeFlowCentsSchema = CentsSchema.min(
  0,
  "El importe no puede ser negativo",
);

export const MonthlyFlowRowDtoSchema = z.object({
  accountId: z.string().uuid(),
  accountName: z.string().min(1),
  institution: z.string().min(1),
  accountType: AccountTypeSchema,
  isArchived: z.boolean(),
  yearMonth: YearMonthSchema,
  openingBalanceCents: CentsSchema,
  incomeCents: NonNegativeFlowCentsSchema,
  expenseCents: NonNegativeFlowCentsSchema,
  netCapitalMovementsCents: CentsSchema,
  adjustmentCents: CentsSchema,
  closingBalanceCents: CentsSchema,
  isClosed: z.boolean(),
});

export type MonthlyFlowRowDto = z.infer<typeof MonthlyFlowRowDtoSchema>;

export const GetMonthlyFlowsQuerySchema = z.object({
  yearMonth: YearMonthSchema,
});

export const GetMonthlyFlowsResponseSchema = z.object({
  yearMonth: YearMonthSchema,
  rows: z.array(MonthlyFlowRowDtoSchema),
  totals: z.object({
    openingBalanceCents: CentsSchema,
    incomeCents: NonNegativeFlowCentsSchema,
    expenseCents: NonNegativeFlowCentsSchema,
    netCapitalMovementsCents: CentsSchema,
    adjustmentCents: CentsSchema,
    closingBalanceCents: CentsSchema,
    netSavingsCents: CentsSchema,
    savingsRateRatio: z.number().nullable(),
  }),
  isMonthClosed: z.boolean(),
});

export type GetMonthlyFlowsResponseDto = z.infer<typeof GetMonthlyFlowsResponseSchema>;

export const UpsertMonthlyFlowInputSchema = z.object({
  incomeCents: NonNegativeFlowCentsSchema,
  expenseCents: NonNegativeFlowCentsSchema,
  adjustmentCents: CentsSchema,
});

export type UpsertMonthlyFlowInput = z.infer<typeof UpsertMonthlyFlowInputSchema>;

export const RetroactiveWarningSchema = z.object({
  code: z.literal("LATER_ADJUSTMENTS_AFFECTED"),
  yearMonth: YearMonthSchema,
  message: z.string().min(1),
});

export type RetroactiveWarningDto = z.infer<typeof RetroactiveWarningSchema>;

export const UpsertMonthlyFlowResponseSchema = z.object({
  row: MonthlyFlowRowDtoSchema,
  warnings: z.array(RetroactiveWarningSchema),
});

export type UpsertMonthlyFlowResponseDto = z.infer<typeof UpsertMonthlyFlowResponseSchema>;

export const GetMonthlyFlowsHistoryQuerySchema = z.object({
  range: ChartRangeSchema.optional().default("1y"),
});

export const MonthlyFlowHistoryPointSchema = z.object({
  yearMonth: YearMonthSchema,
  incomeCents: NonNegativeFlowCentsSchema,
  expenseCents: NonNegativeFlowCentsSchema,
  netSavingsCents: CentsSchema,
  savingsRateRatio: z.number().nullable(),
  isClosed: z.boolean(),
});

export type MonthlyFlowHistoryPointDto = z.infer<typeof MonthlyFlowHistoryPointSchema>;

export const GetMonthlyFlowsHistoryResponseSchema = z.object({
  range: ChartRangeSchema,
  points: z.array(MonthlyFlowHistoryPointSchema),
});

export type GetMonthlyFlowsHistoryResponseDto = z.infer<typeof GetMonthlyFlowsHistoryResponseSchema>;
```

---

## 4. Plan por capas hexagonales

### Parte A — Sesión `S10` (Backend y API REST)

#### 4.1 `src/domain/`
- `services/BalanceCalculator.ts`: Servicio 100% puro (sin I/O) con métodos deterministas:
  - `calculateAccountMonth(account, flows, transactions, targetMonth)` → devuelve saldos exactos (`openingBalanceCents`, `netCapitalMovementsCents`, `closingBalanceCents`, etc.).
  - `calculateAllAccountsForMonth(accounts, flows, transactions, targetMonth)` → filtra cuentas visibles en `targetMonth`, calcula cada fila y compone `totals` (usando `Money` y `Money.ratioTo`).
  - `calculateMonthlyHistory(flows, range, asOfMonth)` → construye la serie cronológica sin ceros iniciales anteriores al primer mes con datos.
- `ports/repositories.ts`: Completar en `MonthlyFlowRepository` los métodos `async`:
  - `findAllByUser(userId): Promise<MonthlyFlow[]>`
  - `findByAccountAndMonth(userId, accountId, yearMonth): Promise<MonthlyFlow | null>`
  - `findByAccountUpToMonth(userId, accountId, yearMonth): Promise<MonthlyFlow[]>`
  - `findLaterAdjustedMonths(userId, accountId, afterYearMonth): Promise<YearMonthString[]>`
  - `upsert(flow: MonthlyFlow): Promise<void>`

#### 4.2 `src/application/use-cases/accounts/` (3 casos de uso)
1. `GetMonthlyFlows.ts`: Carga cuentas del usuario (`includeArchived: true`), sus `monthly_flows` y `capital_transactions` hasta `yearMonth`, y delega el cálculo en `BalanceCalculator.calculateAllAccountsForMonth`.
2. `GetMonthlyFlowsHistory.ts`: Carga `monthly_flows` del usuario, determina el mes ancla (`asOfMonth` = último mes con datos o `clock.currentYearMonth()`) y delega en `BalanceCalculator.calculateMonthlyHistory`.
3. `UpsertMonthlyFlow.ts`: Valida existencia de cuenta (`404`) y `yearMonth >= account.startMonth` (`400`), recupera `isClosed` previo si existía, ejecuta `monthlyFlows.upsert(...)`, busca meses posteriores con ajuste (`findLaterAdjustedMonths`), recalcula la fila resultante con `BalanceCalculator` y devuelve `{ row, warnings }`.

#### 4.3 `src/infrastructure/`
- `persistence/drizzle/mappers/monthly-flow.mapper.ts`: Conversión fila SQLite ↔ entidad `MonthlyFlow`.
- `persistence/drizzle/repositories/DrizzleMonthlyFlowRepository.ts`: Implementación con Drizzle ORM (`onConflictDoUpdate` sobre `(user_id, account_id, year_month)`), filtrando siempre por `user_id`.
- Actualizar `DrizzleUnitOfWork` para exponer `monthlyFlows` en `TransactionalRepositories`.
- `http/routes/monthly-flows.routes.ts`:
  - `GET /api/monthly-flows` (`200`, `GetMonthlyFlowsResponseSchema`)
  - `GET /api/monthly-flows/history` (`200`, `GetMonthlyFlowsHistoryResponseSchema`)
  - `PUT /api/monthly-flows/:accountId/:yearMonth` (`200`, `UpsertMonthlyFlowResponseSchema`)
- Registrar en `di/container.ts` y `http/server.ts`.

---

### Parte B — Sesión `S11` (Frontend conectado a la API real)

#### 1. Ruta y Layout
- **Ruta:** `/accounts` (`src/ui/features/accounts/AccountsPage.tsx`), activando plenamente la pestaña **Flujo Mensual** (pasa a ser la pestaña activa por defecto al entrar en `/accounts`, manteniendo **Catálogo de Cuentas** al lado).
- **Referencia visual:** `docs/design/design.md` (secciones 2, 3, 4, 7 y 8) + `docs/design/screens/03-accounts-flow.png`.
- **Estructura de la pestaña Flujo Mensual:**
  - Barra superior con `MonthNavigator` (`< Noviembre 2026 >`) a la izquierda y badge de estado del mes (*"Mes cerrado"* en verde o *"Mes abierto"* en neutro) + resumen compacto de *Ahorro neto* y *Tasa de ahorro* (`PercentBadge`) a la derecha.
  - Banner opcional (`InlineBanner` variante `warning`) si el último guardado devolvió `warnings` por meses posteriores con ajustes.
  - Tabla de flujo mensual en `DataTableCard` con fila de totales en el pie (`tfoot`).
  - Debajo de la tabla: **Gráfica 2 — Evolución de Ingresos, Gastos y Ahorro** dentro de `ChartCard` con `ChartRangeSelector` (`6M | 1A | Todo`).

#### 2. Árbol de componentes (3 niveles — auditar `src/ui/components/` antes de crear)
- **Nivel 1 (`src/ui/components/ui/`):** Añadir `popover.tsx` de shadcn/ui si no existe.
- **Nivel 2a (`src/ui/components/` — 5 componentes compartidos que nacen en Spec 05 según sección 8.2 de `design.md`):**
  - `MonthNavigator.tsx`: Selector `< Mes Año >` con botones anterior/siguiente (`ChevronLeft` / `ChevronRight`) y formateo `formatYearMonthLong`.
  - `InlineMoneyCell.tsx`: Celda de tabla alineada a la derecha (`tabular-nums`) que muestra el valor formateado y al hacer clic pasa a `MoneyInput` compacto; confirma con `Enter` o `onBlur`, cancela con `Escape`, muestra spinner discreto mientras guarda.
  - `ChartCard.tsx`: Contenedor estándar de gráficas (`bg-surface border border-border rounded-card shadow-card p-6`) con `title`, `subtitle`, slot `headerAction` (para `ChartRangeSelector`), altura configurable (`heightClass`, default `h-72`), estado `isLoading` (`Skeleton`) y estado `isEmpty` (`EmptyState`).
  - `ChartTooltip.tsx`: Tooltip personalizado para Recharts (`bg-surface border border-border rounded-control shadow-md p-3 text-xs tabular-nums`) con título de mes y filas etiqueta/color/valor formateado.
  - `ChartRangeSelector.tsx`: Control segmentado `6M | 1A | Todo` (`6m | 1y | all`) estilado con tokens Tailwind v4.
- **Nivel 3 (`src/ui/features/accounts/`):**
  - `MonthlyFlowTab.tsx`: Orquesta `MonthNavigator`, `DataTableCard` con `InlineMoneyCell` + `ReconcilePopover`, fila de totales, banner de `warnings` e `IncomeExpenseChart`.
  - `ReconcilePopover.tsx`: Popover *"Cuadrar saldo"* sobre `Popover` de shadcn/ui. Recibe el saldo actual calculado sin ajuste (`baseBalanceCents = openingBalanceCents + incomeCents - expenseCents + netCapitalMovementsCents`) y el `adjustmentCents` actual; el usuario introduce el **saldo real que ve en su banco** con `MoneyInput` (`allowNegative={true}`), muestra en vivo la diferencia resultante (`adjustmentCents = realBalanceCents - baseBalanceCents`) y al pulsar *"Aplicar cuadre"* llama al callback `onReconcile(newAdjustmentCents)`. *(Props limpias para promoverlo a `src/ui/components/domain/` en `Spec 07`).*
  - `IncomeExpenseChart.tsx`: Recharts `ResponsiveContainer` + `ComposedChart` dentro de `ChartCard` cumpliendo la sección 7 de `docs/design/design.md`:
    - Barras agrupadas para `incomeCents` (`--color-positive`, radio superior `4px`) y `expenseCents` (`--color-negative` / coral suave, radio superior `4px`).
    - Línea superpuesta para `netSavingsCents` (`--color-brand`, grosor `2px`).
    - Eje Y formateado con `formatCentsCompactEur`, eje X con `formatYearMonthShort`, `ChartTooltip` mostrando los 3 importes + `savingsRateRatio` formateado.
- **Capa API (`src/ui/api/monthly-flows.api.ts`):**
  - `monthlyFlowsKeys = { all: ["monthly-flows"] as const, byMonth: (ym: string) => ["monthly-flows", ym] as const, history: (range: ChartRange) => ["monthly-flows", "history", range] as const }`
  - Hooks: `useMonthlyFlows(yearMonth)`, `useMonthlyFlowsHistory(range)`, `useUpsertMonthlyFlow()`.
  - **Invalidaciones obligatorias tras `useUpsertMonthlyFlow`:** `monthlyFlowsKeys.all` y `accountsKeys.all`.

#### 3. Mapeo DTO → UI (`MonthlyFlowRowDto` y `totals`)
| Columna | Campo DTO | Alineación | Formateador / Interacción |
|---|---|---|---|
| Cuenta | `accountName` + `institution` (`text-xs text-ink-muted`) | Izquierda | `font-medium text-ink-primary` |
| Saldo inicial | `openingBalanceCents` | Derecha | `formatCentsToEur` + `tabular-nums text-ink-secondary` |
| Ingresos | `incomeCents` | Derecha | `<InlineMoneyCell allowNegative={false} ... />` |
| Gastos | `expenseCents` | Derecha | `<InlineMoneyCell allowNegative={false} ... />` |
| Mov. Capital | `netCapitalMovementsCents` | Derecha | `formatCentsToEur(..., { showSign: true })` (solo lectura, enlace discreto a `/transactions`) |
| Ajuste | `adjustmentCents` | Derecha | `formatCentsToEur(..., { showSign: true })` (si `!== 0`, resaltado en `text-warning`) + botón icono *"Cuadrar saldo"* que abre `ReconcilePopover` |
| Saldo final | `closingBalanceCents` | Derecha | `formatCentsToEur` + `tabular-nums font-semibold` (`text-negative` si `< 0`) |

#### 4. Flujos de interacción y estado
1. **Navegación temporal:** Pulsar `<` o `>` en `MonthNavigator` cambia `yearMonth` y recarga `GET /api/monthly-flows?yearMonth=...`.
2. **Edición en línea:** Hacer clic en *Ingresos* o *Gastos* → editar cantidad en `InlineMoneyCell` → confirmar con `Enter`/`blur` → `PUT /api/monthly-flows/:accountId/:yearMonth` → invalida `monthlyFlowsKeys.all` y `accountsKeys.all`. Si `warnings.length > 0`, muestra `InlineBanner` amarillo listando los meses afectados.
3. **Cuadrar saldo real:** Pulsar *"Cuadrar"* en una fila → abrir `ReconcilePopover` → escribir el saldo real del banco → pulsar *"Aplicar cuadre"* → envía `PUT` conservando `incomeCents`/`expenseCents` y actualizando `adjustmentCents` → el *Saldo final* coincide exactamente con el banco.
4. **Cambio de rango en gráfica:** Pulsar `6M`, `1A` o `Todo` en `ChartRangeSelector` → recarga `GET /api/monthly-flows/history?range=...`.

#### 5. Estados obligatorios de UI
- **Loading:** `TableSkeleton` en `DataTableCard` y `Skeleton` en `ChartCard`.
- **Empty:** Si no hay cuentas visibles en el mes, `EmptyState` con CTA *"Ir al Catálogo de Cuentas"*; en la gráfica sin historial, `EmptyState` neutro *"Registra tu primer flujo mensual para ver la evolución"*.
- **Error de API:** `InlineBanner` variante `error` con `error.message` y botón *"Reintentar"*.
- **Validación:** `InlineMoneyCell` impide guardar ingresos/gastos negativos o texto inválido; `ReconcilePopover` valida que el saldo introducido sea un importe válido.

---

## 5. Plan TDD obligatorio (Red → Green → Refactor)

### Sesión `S10` (Backend — Vitest + SQLite `:memory:` con migraciones reales)
1. **Ciclo TDD 1 — `BalanceCalculator` puro (`src/domain/services/__tests__/BalanceCalculator.test.ts`):**
   - Cascada de 3 meses (`2026-09`, `2026-10`, `2026-11`) con saldo inicial, ingresos, gastos, transferencia entrante, transferencia saliente, compra a vehículo y ajuste de cuadre negativo → verificar `openingBalanceCents` y `closingBalanceCents` exactos al céntimo en cada mes.
   - Cuenta archivada en `2026-10` con saldo `0`: visible en `2026-10`, oculta en `2026-11`.
   - Cuenta con `startMonth = "2026-11"`: oculta al consultar `2026-10`.
   - `calculateMonthlyHistory`: sin relleno de ceros previos; `savingsRateRatio` es `null` cuando `incomeCents === 0`; rango `6m` recorta correctamente los últimos 6 meses.
2. **Ciclo TDD 2 — Casos de uso sobre SQLite `:memory:` (`monthly-flows.use-cases.test.ts`):**
   - `UpsertMonthlyFlow`: crea fila nueva (`isClosed = false`), actualiza fila existente preservando `isClosed = true`, rechaza `yearMonth < startMonth` con `ValidationError`, rechaza cuenta de otro `userId` con `NotFoundError`.
   - **Test de edición retroactiva:** Guardar `2026-11` con `adjustmentCents = 500`, luego editar `2026-10` → `UpsertMonthlyFlow` debe devolver `warnings` con `code: "LATER_ADJUSTMENTS_AFFECTED"` y `yearMonth: "2026-11"`, y `GetMonthlyFlows("2026-11")` debe reflejar el nuevo `openingBalanceCents` en cascada.
   - `GetMonthlyFlowsHistory`: agrega correctamente múltiples cuentas en el mismo mes y excluye transferencias internas del cálculo de `netSavingsCents`.
3. **Ciclo TDD 3 — Rutas HTTP Hono (`monthly-flows.routes.test.ts`):**
   - `PUT /api/monthly-flows/:accountId/:yearMonth` → `200` con `{ row, warnings }`; `incomeCents: -50` → `400 VALIDATION_ERROR`.
   - `GET /api/monthly-flows?yearMonth=2026-11` → `200` cumpliendo `GetMonthlyFlowsResponseSchema`.
   - `GET /api/monthly-flows/history?range=6m` → `200` cumpliendo `GetMonthlyFlowsHistoryResponseSchema`.

### Sesión `S11` (Frontend — Vitest + Testing Library)
4. **Ciclo TDD 4 — Componentes `MonthNavigator`, `InlineMoneyCell` y `ReconcilePopover` (`src/ui/features/accounts/__tests__/`):**
   - `MonthNavigator`: al pulsar siguiente en `"2026-12"` emite `"2027-01"`; al pulsar anterior en `"2026-01"` emite `"2025-12"`.
   - `InlineMoneyCell`: al hacer clic activa `MoneyInput`, al escribir `"2500,00"` y pulsar `Enter` emite `250000`; al pulsar `Escape` cancela sin emitir cambios.
   - `ReconcilePopover`: dado un saldo base calculado de `100000` (`1.000,00 €`), al escribir saldo real `"985,50"` (`98550`) y confirmar, emite `adjustmentCents = -1450` (`-14,50 €`).

---

## 6. Criterio de aceptación (DoD)

### Cierre de Sesión `S10` (Commit 1: `feat(s10-spec05): balance-calculator, flujos mensuales e historico`)
- [ ] Ciclo TDD completado en `BalanceCalculator` puro, los 3 casos de uso sobre SQLite `:memory:` y las rutas Hono.
- [ ] Cascada histórica, preservación de `isClosed` y `warnings` por edición retroactiva cubiertos por tests en verde.
- [ ] `src/ui/` no modificado; `pnpm verify` pasa en verde sin patrones prohibidos.

### Cierre de Sesión `S11` (Commit 2: `feat(s11-spec05): flujo mensual y grafica ingresos gastos ahorro`)
- [ ] Los 5 componentes compartidos (`MonthNavigator`, `InlineMoneyCell`, `ChartCard`, `ChartTooltip`, `ChartRangeSelector`) creados en `src/ui/components/` y reutilizables en Specs `06`, `07` y `09`.
- [ ] Pestaña *Flujo Mensual* y Gráfica 2 conectadas a la API real, respetando `docs/design/design.md` (sección 7) y `docs/design/screens/03-accounts-flow.png`.
- [ ] Verificados manualmente en `pnpm dev`: navegación de meses, edición en línea de ingresos/gastos, popover *"Cuadrar saldo"*, aviso al editar un mes anterior a uno cuadrado y selector `6M / 1A / Todo` en la gráfica.
- [ ] `pnpm verify` pasa en verde sin patrones prohibidos.