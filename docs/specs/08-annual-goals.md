# Spec 08 — Objetivos y Previsiones Anuales (`S18` y `S19`)

> **Sesiones asignadas:**
> - `S18` (Parte A — Backend y API REST): `feat(s18-spec08): goal-calculator y crud de objetivos anuales`
> - `S19` (Parte B — Frontend): `feat(s19-spec08): objetivos anuales y componente progress-bar-with-pace`
> **Referencia visual (`S19`):** `docs/design/design.md` (secciones 2, 3, 4 y 8) + `docs/design/screens/06-goals.png`.

---

## 1. Objetivo y dependencias

- **Depende de:** `Spec 00`, `Spec 01`, `Spec 02` (`DrizzleAccountRepository`), `Spec 03` (`DrizzleVehicleRepository`), `Spec 04` (`DrizzleCapitalTransactionRepository`), `Spec 05` (`BalanceCalculator`, `DrizzleMonthlyFlowRepository`) y `Spec 06` (`PortfolioCalculator`, `DrizzleValuationRepository`).
- **Objetivo:** Implementar el motor puro de evaluación de objetivos anuales (`GoalCalculator`), los 4 casos de uso del módulo (`GetAnnualGoals`, `CreateGoal`, `UpdateGoal`, `DeleteGoal`), su repositorio Drizzle real (`DrizzleAnnualGoalRepository`), las rutas REST `/api/goals` y la pantalla `/goals` con selector de año, tarjetas con semáforo de ritmo y el nuevo componente compartido `ProgressBarWithPace` (que será reutilizado en el Dashboard de la `Spec 09`).
- **Fuera de alcance de esta Spec:** Bloque resumido *"Pulso de objetivos"* en el Dashboard principal (se ensambla en la `Spec 09` reutilizando `GoalCalculator` y `ProgressBarWithPace`).

---

## 2. Reglas de negocio e invariantes

1. **Aislamiento por usuario (`userId`):** Todas las consultas y mutaciones filtran obligatoriamente por `user_id = userId`. Acceder a un `goalId` inexistente o de otro usuario lanza `NotFoundError` (`404`).
2. **Validación de campos y matriz de compatibilidad (`type` × `scope`):**
   - `year`: entero entre `2000` y `2100`.
   - `name`: texto obligatorio tras `trim()`, entre `1` y `100` caracteres.
   - `targetCents`: entero en céntimos **estrictamente mayor que `0`**.
   - `priorAccumulatedCents`: entero en céntimos **mayor o igual a `0`**. En `type === "net_worth_target"` debe ser obligatoriamente `0` (el patrimonio ya es un saldo acumulado y sumarle un previo duplicaría el importe).
   - **Matriz cerrada de compatibilidad:**
     | `type` | `scope` permitidos | Regla de `scopeIds` |
     |---|---|---|
     | `annual_savings` | `global`, `accounts`, `vehicles`, `vehicle_types` | `[]` si `global`; ≥ 1 elemento válido en los demás casos |
     | `net_worth_target` | `global`, `accounts`, `vehicles`, `vehicle_types` | `[]` si `global`; ≥ 1 elemento válido en los demás casos |
     | `spending_cap` | `global`, `accounts` *(prohibido `vehicles` y `vehicle_types`)* | `[]` si `global`; ≥ 1 UUID de cuenta si `accounts` |
   - Cuando `scope === "accounts"` o `scope === "vehicles"`, validar que todos los IDs de `scopeIds` existen y pertenecen a `userId` (`NotFoundError` si falta alguno). Cuando `scope === "vehicle_types"`, validar que todos los elementos pertenecen al enum `VehicleType` (`ValidationError` si no).
3. **Referencia temporal del año `Y` (`GoalCalculator` — usando `Clock`):**
   - Sea `nowYm = clock.currentYearMonth()`:
     - Si `Y < nowYm.year`: año pasado → `monthsElapsed = 12`, `expectedPaceRatio = 1`, `cutoffMonth = YearMonth.of(Y, 12)`.
     - Si `Y === nowYm.year`: año en curso → `monthsElapsed = nowYm.month` (`1..12`), `expectedPaceRatio = monthsElapsed / 12`, `cutoffMonth = nowYm`.
     - Si `Y > nowYm.year`: año futuro → `monthsElapsed = 0`, `expectedPaceRatio = 0`, `cutoffMonth = YearMonth.of(Y, 1)`.
4. **Fórmula de progreso real (`currentCents`) por tipo y ámbito:**
   - **`annual_savings` (Flujo acumulado en el año `Y` + `priorAccumulatedCents`):**
     - `global`: $\sum (\text{incomeCents} - \text{expenseCents})$ de todas las cuentas en los meses `Y-01 .. cutoffMonth` + `priorAccumulatedCents`.
     - `accounts`: $\sum (\text{incomeCents} - \text{expenseCents})$ solo de las cuentas en `scopeIds` en `Y-01 .. cutoffMonth` + `priorAccumulatedCents`.
     - `vehicles` / `vehicle_types`: aportaciones netas a los vehículos del ámbito durante `Y-01 .. cutoffMonth`: $\sum \text{buy}_{\to v} + \sum \text{switch}_{\to v} - \sum \text{sell}_{v \to} - \sum \text{switch}_{v \to}$ + `priorAccumulatedCents`.
   - **`net_worth_target` (Foto de stock a `cutoffMonth`):**
     - `global`: `liquidityCents(cutoffMonth) + portfolioCents(cutoffMonth)` (compuesto con `BalanceCalculator` + `PortfolioCalculator`).
     - `accounts`: suma de `closingBalanceCents` a `cutoffMonth` de las cuentas en `scopeIds`.
     - `vehicles` / `vehicle_types`: suma de `currentValueCents` (con *carry-forward*) a `cutoffMonth` de los vehículos del ámbito.
   - **`spending_cap` (Gasto acumulado en el año `Y` + `priorAccumulatedCents`):**
     - `global`: $\sum \text{expenseCents}$ de todas las cuentas en `Y-01 .. cutoffMonth` + `priorAccumulatedCents`.
     - `accounts`: $\sum \text{expenseCents}$ solo de las cuentas en `scopeIds` en `Y-01 .. cutoffMonth` + `priorAccumulatedCents`.
5. **Ratios, proyección lineal y semáforo (`GoalStatus`):**
   - `progressRatio = Money.fromCents(currentCents).ratioTo(Money.fromCents(targetCents))` (nunca `null` porque `targetCents > 0`).
   - `remainingCents = Math.max(0, targetCents - currentCents)` (para `spending_cap`, margen restante antes de superar el techo; para acumulación, lo que falta para alcanzar la meta).
   - `projectedYearEndCents`:
     - Para `annual_savings` y `spending_cap`: si `monthsElapsed === 0` → `null`; si `monthsElapsed === 12` → `currentCents`; si `1 <= monthsElapsed <= 11` → `Math.round((currentCents * 12) / monthsElapsed)`.
     - Para `net_worth_target` → `null` (no se extrapola linealmente el valor de mercado).
   - **Reglas de semáforo (`status`) con margen de tolerancia `±0.05` (±5%):**
     - Para `annual_savings` y `net_worth_target`:
       - `progressRatio >= 1` → `"completed"`
       - `progressRatio >= expectedPaceRatio + 0.05` → `"ahead"`
       - `progressRatio >= expectedPaceRatio - 0.05` → `"on_track"`
       - En otro caso → `"behind"`
     - Para `spending_cap` (lógica inversa — gastar menos es mejor):
       - `progressRatio > 1` → `"exceeded"`
       - `progressRatio >= 0.90 || progressRatio >= expectedPaceRatio + 0.05` → `"warning"`
       - `progressRatio <= expectedPaceRatio - 0.05` → `"ahead"`
       - En otro caso → `"on_track"`
6. **Ordenación en `GetAnnualGoals`:**
   - Ordenar los objetivos por `createdAt ASC` (y proporcionar resumen global del año: total objetivos, completados/en ritmo y en alerta/atrasados).

---

## 3. Contratos compartidos (`src/shared/contracts/goals.contract.ts`)

```ts
import { z } from "zod";
import { CentsSchema } from "./common.contract";
import {
  GoalScopeSchema,
  GoalStatusSchema,
  GoalTypeSchema,
  VehicleTypeSchema,
} from "./enums.contract";
import { NonNegativeCentsSchema } from "./vehicles.contract";

export const GoalYearSchema = z.coerce
  .number()
  .int("El año debe ser un número entero")
  .min(2000, "Año mínimo 2000")
  .max(2100, "Año máximo 2100");

export const GoalTargetCentsSchema = CentsSchema.min(
  1,
  "El importe objetivo debe ser mayor que 0,00 €",
);

export const GoalDtoSchema = z.object({
  id: z.string().uuid(),
  year: z.number().int(),
  name: z.string().min(1),
  type: GoalTypeSchema,
  scope: GoalScopeSchema,
  scopeIds: z.array(z.string()),
  scopeLabels: z.array(z.string()),
  targetCents: GoalTargetCentsSchema,
  priorAccumulatedCents: NonNegativeCentsSchema,
  currentCents: CentsSchema,
  remainingCents: NonNegativeCentsSchema,
  progressRatio: z.number(),
  expectedPaceRatio: z.number(),
  projectedYearEndCents: CentsSchema.nullable(),
  status: GoalStatusSchema,
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type GoalDto = z.infer<typeof GoalDtoSchema>;

export const GetAnnualGoalsQuerySchema = z.object({
  year: GoalYearSchema.optional(),
});

export const GetAnnualGoalsResponseSchema = z.object({
  year: z.number().int(),
  monthsElapsed: z.number().int().min(0).max(12),
  expectedPaceRatio: z.number().min(0).max(1),
  goals: z.array(GoalDtoSchema),
  summary: z.object({
    totalCount: z.number().int().min(0),
    onTrackOrCompletedCount: z.number().int().min(0),
    attentionNeededCount: z.number().int().min(0),
  }),
});

export type GetAnnualGoalsResponseDto = z.infer<typeof GetAnnualGoalsResponseSchema>;

const GoalFieldsSchema = z.object({
  year: GoalYearSchema,
  name: z.string().trim().min(1, "El nombre es obligatorio").max(100, "Máximo 100 caracteres"),
  type: GoalTypeSchema,
  scope: GoalScopeSchema,
  scopeIds: z.array(z.string()).default([]),
  targetCents: GoalTargetCentsSchema,
  priorAccumulatedCents: NonNegativeCentsSchema.default(0),
});

function validateGoalCompatibility(
  data: {
    type: z.infer<typeof GoalTypeSchema>;
    scope: z.infer<typeof GoalScopeSchema>;
    scopeIds: string[];
    priorAccumulatedCents: number;
  },
  ctx: z.RefinementCtx,
): void {
  if (data.type === "spending_cap" && (data.scope === "vehicles" || data.scope === "vehicle_types")) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["scope"],
      message: "Un techo de gasto solo puede aplicarse a ámbito global o cuentas bancarias",
    });
  }
  if (data.type === "net_worth_target" && data.priorAccumulatedCents !== 0) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["priorAccumulatedCents"],
      message: "Una meta de patrimonio no admite acumulado previo a la app",
    });
  }
  if (data.scope === "global" && data.scopeIds.length > 0) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["scopeIds"],
      message: "El ámbito global no debe incluir elementos seleccionados",
    });
  }
  if (data.scope !== "global" && data.scopeIds.length === 0) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["scopeIds"],
      message: "Debe seleccionar al menos un elemento para este ámbito",
    });
  }
  if (data.scope === "vehicle_types") {
    const invalid = data.scopeIds.some((id) => !VehicleTypeSchema.safeParse(id).success);
    if (invalid) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["scopeIds"],
        message: "Contiene tipos de vehículo no válidos",
      });
    }
  }
}

export const CreateGoalInputSchema = GoalFieldsSchema.superRefine(validateGoalCompatibility);
export type CreateGoalInput = z.infer<typeof CreateGoalInputSchema>;

export const UpdateGoalInputSchema = z
  .object({
    year: GoalYearSchema.optional(),
    name: z.string().trim().min(1, "El nombre es obligatorio").max(100, "Máximo 100 caracteres").optional(),
    type: GoalTypeSchema.optional(),
    scope: GoalScopeSchema.optional(),
    scopeIds: z.array(z.string()).optional(),
    targetCents: GoalTargetCentsSchema.optional(),
    priorAccumulatedCents: NonNegativeCentsSchema.optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Debe proporcionar al menos un campo para actualizar",
  });

export type UpdateGoalInput = z.infer<typeof UpdateGoalInputSchema>;
```

---

## 4. Plan por capas hexagonales

### Parte A — Sesión `S18` (Backend y API REST)

#### 4.1 `src/domain/`
- `services/GoalCalculator.ts`: Servicio 100% puro (sin I/O) que compone `BalanceCalculator` y `PortfolioCalculator` junto a `Money` y `YearMonth`:
  - `calculateGoalProgress(goal, context: { accounts, flows, vehicles, valuations, transactions, currentYearMonth })` → devuelve `{ currentCents, remainingCents, progressRatio, expectedPaceRatio, projectedYearEndCents, status, scopeLabels }`.
  - `evaluateAnnualGoals(goals, year, context)` → devuelve `GetAnnualGoalsResponseDto` completo.
- `entities/AnnualGoal.ts`: Validación de invariantes de compatibilidad `type`/`scope`/`scopeIds`/`priorAccumulatedCents`.
- `ports/repositories.ts`: Completar en `AnnualGoalRepository` los métodos `async`:
  - `findAllByUserAndYear(userId, year): Promise<AnnualGoal[]>`
  - `findAllByUser(userId): Promise<AnnualGoal[]>`
  - `findById(userId, id): Promise<AnnualGoal | null>`
  - `save(goal: AnnualGoal): Promise<void>`
  - `update(goal: AnnualGoal): Promise<void>`
  - `delete(userId, id): Promise<void>`

#### 4.2 `src/application/use-cases/goals/` (4 casos de uso)
1. `GetAnnualGoals.ts`: Resuelve `year ?? clock.currentYearMonth().year`, carga los objetivos de ese año junto a cuentas, flujos, vehículos, valoraciones y transacciones del usuario, y delega en `GoalCalculator.evaluateAnnualGoals`.
2. `CreateGoal.ts`: Valida compatibilidad en dominio y existencia de `scopeIds` (cuentas o vehículos del usuario), persiste el objetivo (serializando `scopeIds` en `scope_ids_json`) y devuelve el `GoalDto` ya evaluado con `GoalCalculator`.
3. `UpdateGoal.ts`: Recupera objetivo (`404`), fusiona campos editados con los existentes, revalida compatibilidad y existencia de `scopeIds`, persiste y devuelve el `GoalDto` reevaluado.
4. `DeleteGoal.ts`: Recupera objetivo (`404`) y lo elimina físicamente.

#### 4.3 `src/infrastructure/`
- `persistence/drizzle/mappers/goal.mapper.ts`: Conversión fila SQLite (`scope_ids_json` ↔ `string[]`) ↔ entidad `AnnualGoal`.
- `persistence/drizzle/repositories/DrizzleAnnualGoalRepository.ts`: Implementación con Drizzle ORM filtrando siempre por `user_id`.
- Actualizar `DrizzleUnitOfWork` para exponer `goals` en `TransactionalRepositories`.
- `http/routes/goals.routes.ts`:
  - `GET /api/goals` (`200`, `GetAnnualGoalsResponseSchema`)
  - `POST /api/goals` (`201`, `GoalDtoSchema`)
  - `PATCH /api/goals/:id` (`200`, `GoalDtoSchema`)
  - `DELETE /api/goals/:id` (`204`, sin cuerpo)
- Registrar en `di/container.ts` y `http/server.ts`.

---

### Parte B — Sesión `S19` (Frontend conectado a la API real)

#### 1. Ruta y Layout
- **Ruta:** `/goals` (`src/ui/features/goals/GoalsPage.tsx`).
- **Referencia visual:** `docs/design/design.md` (secciones 2, 3, 4 y 8) + `docs/design/screens/06-goals.png`.
- **Estructura:**
  - Cabecera con `h1` (*"Objetivos Anuales"*), selector de año (`< 2026 >`) y botón primario **"+ Nuevo objetivo"** (`bg-brand text-white`).
  - Fila compacta de resumen del año (`monthsElapsed / 12` meses transcurridos, ritmo esperado en `%`, conteo de objetivos *En ritmo/Completados* vs *Requieren atención*).
  - Grid de tarjetas de objetivos (`grid-cols-1 lg:grid-cols-2 gap-4`), cada una mostrando tipo, ámbito (`scopeLabels`), semáforo (`GoalStatus`), `ProgressBarWithPace`, importes `actual / objetivo`, restante y proyección de cierre de año (cuando aplique).

#### 2. Árbol de componentes (3 niveles — auditar `src/ui/components/` antes de crear)
- **Nivel 1 (`src/ui/components/ui/`):** Reutilizar primitivos existentes (`dialog`, `button`, `input`, `select`, `badge`, `checkbox`, `dropdown-menu`, `skeleton`).
- **Nivel 2a (`src/ui/components/` — Nace en Spec 08 según sección 8.2 de `design.md`):**
  - `ProgressBarWithPace.tsx`: Barra de progreso horizontal accesible (`role="progressbar"`) con:
    - Relleno clamped a `0%–100%` coloreado según `status` (`completed`/`ahead` → `bg-positive`, `on_track` → `bg-brand`, `behind`/`warning` → `bg-warning`, `exceeded` → `bg-negative`).
    - **Marca vertical de ritmo esperado** (`expectedPaceRatio` entre `0` y `1`, posicionada en `left: ${expectedPaceRatio * 100}%`) con `title` / tooltip accesible (*"Ritmo esperado: 75%"*).
    - Variante opcional `compact?: boolean` para reutilizarla en el Dashboard (`Spec 09`).
- **Nivel 3 (`src/ui/features/goals/`):**
  - `GoalsPage.tsx`: Selector de año, resumen y grid de `GoalCard`s + gestión de `GoalModal` y `ConfirmDialog`.
  - `GoalCard.tsx`: Tarjeta individual de objetivo componiendo `ProgressBarWithPace`, `PercentBadge` / pill de estado traducido y menú *Editar* / *Eliminar*.
  - `GoalModal.tsx`: Modal crear/editar objetivo sobre `Dialog` (o `DrawerShell` si se prefiere consistencia lateral, respetando la jerarquía de `06-goals.png`) + React Hook Form + Zod (`CreateGoalInputSchema`):
    - Al seleccionar `type === "spending_cap"`, deshabilita u oculta los ámbitos `vehicles` y `vehicle_types`.
    - Al seleccionar `type === "net_worth_target"`, oculta `priorAccumulatedCents` y lo fija en `0`.
    - Cuando `scope !== "global"`, renderiza multiselección de cuentas activas, vehículos activos o los 4 `VehicleType`.
- **Capa API (`src/ui/api/goals.api.ts`):**
  - `goalsKeys = { all: ["goals"] as const, byYear: (year: number) => ["goals", year] as const }`
  - Hooks: `useAnnualGoals(year)`, `useCreateGoal()`, `useUpdateGoal()`, `useDeleteGoal()`.
  - **Invalidaciones obligatorias tras mutación:** `goalsKeys.all`.

#### 3. Mapeo DTO → UI (`GoalDto`)
| Elemento en `GoalCard` | Campo DTO | Formateador / Estilo Tailwind |
|---|---|---|
| Cabecera | `name` + `type` + `scopeLabels` | `font-semibold text-ink-primary` + pills sutiles `text-xs text-ink-muted` |
| Semáforo | `status` | Pill semántica traducida (`Completado`, `Adelantado`, `En ritmo`, `Atrasado`, `En alerta`, `Superado`) |
| Progreso visual | `progressRatio`, `expectedPaceRatio`, `status` | `<ProgressBarWithPace ... />` |
| Importe actual / meta | `currentCents`, `targetCents` | `"{formatCentsToEur(currentCents)} de {formatCentsToEur(targetCents)}"` (`tabular-nums`) |
| Porcentaje | `progressRatio` | `formatRatioToPercent(progressRatio)` (`tabular-nums font-semibold`) |
| Pie de tarjeta | `remainingCents`, `projectedYearEndCents` | Si `spending_cap`: *"Margen disponible: {remaining}"*; si acumulación: *"Faltan: {remaining}"*. Si `projectedYearEndCents !== null`: *"Proyección anual: {projected}"* |

#### 4. Flujos de interacción y estado
1. **Cambio de año:** Pulsar `<` o `>` en el selector de año recarga `GET /api/goals?year=...`.
2. **Crear / Editar objetivo:** Pulsar *"+ Nuevo objetivo"* o *"Editar"* → abre `GoalModal` → valida compatibilidad Zod → `POST /api/goals` o `PATCH /api/goals/:id` → invalida `goalsKeys.all` → cierra modal + toast.
3. **Eliminar objetivo:** Pulsar *"Eliminar"* → `ConfirmDialog` (`variant="destructive"`) → `DELETE /api/goals/:id` → invalida `goalsKeys.all` + toast.

#### 5. Estados obligatorios de UI
- **Loading:** Grid de tarjetas `Skeleton` mientras carga `useAnnualGoals`.
- **Empty:** `EmptyState` con icono de diana (`Target`), texto *"Aún no has definido objetivos para {year}"* y botón CTA **"+ Crear primer objetivo"**.
- **Error de API:** `InlineBanner` variante `error` con `error.message` y botón *"Reintentar"*.
- **Validación:** Errores inline de Zod en `GoalModal` (`targetCents <= 0`, `scopeIds` vacío cuando `scope !== "global"`, incompatibilidad `spending_cap` con vehículos).

---

## 5. Plan TDD obligatorio (Red → Green → Refactor)

### Sesión `S18` (Backend — Vitest + SQLite `:memory:` con migraciones reales)
1. **Ciclo TDD 1 — Contratos y matriz de compatibilidad (`goals.contract.test.ts`):**
   - Rechazar `spending_cap` con `scope: "vehicles"` o `"vehicle_types"`.
   - Rechazar `net_worth_target` con `priorAccumulatedCents > 0`.
   - Rechazar `scope: "accounts"` con `scopeIds: []` y `scope: "global"` con `scopeIds: ["..."]`.
2. **Ciclo TDD 2 — `GoalCalculator` puro (`src/domain/services/__tests__/GoalCalculator.test.ts`):**
   - **`annual_savings` (global y por vehículos):** En junio (`monthsElapsed = 6`, `expectedPaceRatio = 0.50`), meta `12.000 €`, acumulado `5.000 €` + `priorAccumulatedCents = 2.000 €` = `7.000 €` (`58,3%`) → `status = "ahead"`, `projectedYearEndCents = 1400000` (`14.000 €`).
   - **`net_worth_target`:** Meta `50.000 €`, liquidez `15.000 €` + cartera `36.000 €` = `51.000 €` → `status = "completed"`, `remainingCents = 0`, `projectedYearEndCents = null`.
   - **`spending_cap` (lógica inversa):** En junio (`expectedPaceRatio = 0.50`), techo `24.000 €`:
     - Gasto `9.000 €` (`37,5%`) → `"ahead"`.
     - Gasto `15.000 €` (`62,5%`) → `"warning"`.
     - Gasto `25.000 €` (`104,2%`) → `"exceeded"`.
   - **Años pasados y futuros:** Año pasado usa `monthsElapsed = 12` (`expectedPaceRatio = 1`); año futuro usa `monthsElapsed = 0` (`projectedYearEndCents = null`).
3. **Ciclo TDD 3 — Casos de uso sobre SQLite `:memory:` y rutas HTTP (`goals.routes.test.ts`):**
   - `CreateGoal` valida que las cuentas/vehículos de `scopeIds` existen y pertenecen a `userId` (`404` si alguno no existe).
   - `GetAnnualGoals?year=2026` evalúa en vivo flujos, transacciones y valoraciones reales de SQLite devolviendo `scopeLabels` resueltos y `summary` exacto.
   - `PATCH /api/goals/:id` (`200`) y `DELETE /api/goals/:id` (`204`); acceso a objetivo de otro usuario devuelve `404`.

### Sesión `S19` (Frontend — Vitest + Testing Library)
4. **Ciclo TDD 4 — `ProgressBarWithPace` y `GoalModal` (`src/ui/features/goals/__tests__/`):**
   - `ProgressBarWithPace`: renderiza `aria-valuenow` correcto, posiciona la marca vertical de ritmo esperado en el porcentaje exacto (`50%` para `0.5`) y aplica clase de color `bg-negative` cuando `status === "exceeded"`.
   - `GoalModal`: al elegir `spending_cap`, impide seleccionar ámbitos de vehículos; al elegir `net_worth_target`, oculta `priorAccumulatedCents`; impide enviar si `targetCents <= 0` o `scopeIds` está vacío en ámbito específico.

---

## 6. Criterio de aceptación (DoD)

### Cierre de Sesión `S18` (Commit 1: `feat(s18-spec08): goal-calculator y crud de objetivos anuales`)
- [ ] Ciclo TDD completado en `GoalCalculator` puro (3 tipos, 4 ámbitos, años pasados/actuales/futuros y lógica inversa de `spending_cap`), 4 casos de uso sobre SQLite `:memory:` y rutas `/api/goals`.
- [ ] `src/ui/` no modificado; `pnpm verify` pasa en verde sin patrones prohibidos.

### Cierre de Sesión `S19` (Commit 2: `feat(s19-spec08): objetivos anuales y componente progress-bar-with-pace`)
- [ ] `ProgressBarWithPace` creado en `src/ui/components/` (con soporte `compact` para reutilizar en Dashboard `Spec 09`).
- [ ] Pantalla `/goals` conectada a la API real, respetando `docs/design/design.md` y `docs/design/screens/06-goals.png`.
- [ ] Verificados manualmente en `pnpm dev`: creación de los 3 tipos de objetivo, marca vertical de ritmo esperado, cambio de año, edición, borrado y actualización automática tras registrar un gasto o aportación.
- [ ] `pnpm verify` pasa en verde sin patrones prohibidos.