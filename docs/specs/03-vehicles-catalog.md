# Spec 03 — Catálogo de Vehículos de Inversión (`S05` y `S06`)

> **Sesiones asignadas:**
> - `S05` (Parte A — Backend y API REST): `feat(s05-spec03): catalogo de vehiculos backend y api rest`
> - `S06` (Parte B — Frontend): `feat(s06-spec03): catalogo de vehiculos interfaz de usuario`
> **Referencia visual (`S06`):** `docs/design/design.md` (secciones 2, 3, 4 y 8) + `docs/design/screens/04-portfolio.png`.

---

## 1. Objetivo y dependencias

- **Depende de:** `Spec 00`, `Spec 01` y `Spec 02` (en `S06` reutiliza `DataTableCard` y `ConfirmDialog` creados en `S04`).
- **Objetivo:** Implementar el catálogo y ciclo de vida completo de los vehículos de inversión (`fund`, `etf`, `stock`, `pension_plan`) mediante 6 casos de uso (`ListVehicles`, `CreateVehicle`, `UpdateVehicle`, `ArchiveVehicle`, `UnarchiveVehicle`, `DeleteVehicle`), su repositorio Drizzle real, sus endpoints REST en Hono y la vista base de tabla, buscador, filtros y drawer de creación/edición en `/portfolio`.
- **Fuera de alcance de esta Spec:** KPIs globales de cartera (`KpiCard`), rentabilidad/ganancia no realizada, registro de valoraciones mensuales (`ValuationDrawer`), gráfica global de evolución y ficha detallada `/portfolio/:id` (todo ello corresponde a la `Spec 06`).

---

## 2. Reglas de negocio e invariantes

1. **Aislamiento por usuario (`userId`):** Toda consulta y mutación en `DrizzleVehicleRepository` filtra obligatoriamente por `user_id = userId`. Acceder a un `vehicleId` inexistente o de otro usuario lanza `NotFoundError` (`404`).
2. **Validación de campos:**
   - `name`: obligatorio tras `trim()`, entre `1` y `100` caracteres.
   - `isinOrTicker`: opcional (`string | null`), si se informa tras `trim()`, entre `1` y `24` caracteres (normalizado a mayúsculas en dominio).
   - `type`: enum cerrado `VehicleType` (`fund | etf | stock | pension_plan`).
   - `institution`: obligatorio tras `trim()`, entre `1` y `80` caracteres.
   - `initialValueCents`: entero en céntimos **mayor o igual a `0`** (`Money.fromCents`, un vehículo de inversión no admite valor negativo).
   - `startMonth`: `YearMonth` válido (`YYYY-MM`).
3. **Campos informativos opcionales (`infoUnits`, `infoUnitPriceCents`, `infoUpdatedAt`):**
   - Son **estrictamente informativos**: el backend **nunca** sobrescribe ni recalcula `initialValueCents` ni `currentValueCents` a partir de `infoUnits × infoUnitPriceCents`.
   - `infoUnits`: cadena decimal exacta positiva (`TEXT` en SQLite, formato `^\d+(\.\d{1,8})?$`, ej. `"12.3456"`) o `null`.
   - `infoUnitPriceCents`: entero en céntimos `>= 0` o `null`.
   - `infoUpdatedAt`: se actualiza automáticamente a `clock.nowIso()` cuando en alta o edición se establece o modifica `infoUnits` o `infoUnitPriceCents`; si ambos pasan a `null`, `infoUpdatedAt` pasa a `null`.
4. **Valor actual calculado (`currentValueCents`):**
   - Si existen filas en `valuations` para `(userId, vehicleId)`, toma el `total_value_cents` de la valoración con el `year_month` más reciente (*carry-forward*).
   - Si no existen valoraciones todavía, `currentValueCents === initialValueCents`.
   - Así el *Zero-Balance Gate* permanece exacto también cuando entren las valoraciones en `Spec 06` y la Venta Total en `Spec 04`.
5. **Zero-Balance Gate al archivar (`ArchiveVehicle`):**
   - **Prohibido archivar** un vehículo cuyo `currentValueCents !== 0`. Lanza `ZeroBalanceRequiredError` (`409 ZERO_BALANCE_REQUIRED`) con `details: { currentValueCents }`.
   - Si ya estaba archivado (`archivedAt !== null`), la operación es **idempotente**.
6. **Desarchivado (`UnarchiveVehicle`):**
   - Limpia `archivedAt = null` y actualiza `updatedAt = clock.nowIso()`. Idempotente si ya estaba activo.
7. **Borrado físico protegido (`DeleteVehicle`):**
   - Un vehículo tiene historial (`hasHistory = true`) si existe al menos 1 fila en `valuations` con `vehicle_id = id` **o** al menos 1 fila en `capital_transactions` con `source_vehicle_id = id` o `target_vehicle_id = id`.
   - Si `hasHistory === true`, lanza `HistoryExistsError` (`409 HISTORY_EXISTS`).
   - Si `hasHistory === false`, elimina físicamente la fila de `vehicles`.
8. **Filtrado y ordenación en `ListVehicles`:**
   - Filtros combinables: `search` (coincidencia parcial *case-insensitive* en `name` o `isinOrTicker`), `type` (`VehicleType`), `institution` (coincidencia exacta) e `includeArchived` (por defecto `false`).
   - Ordenación: activos primero, archivados al final; dentro de cada grupo ordenados alfabéticamente por `name`.
   - Devuelve también `availableInstitutions: string[]` (entidades distintas del usuario ordenadas alfabéticamente) para poblar el selector de filtro en UI sin consultas extra.

---

## 3. Contratos compartidos (`src/shared/contracts/vehicles.contract.ts`)

```ts
import { z } from "zod";
import { CentsSchema, YearMonthSchema } from "./common.contract";
import { VehicleTypeSchema } from "./enums.contract";

export const InfoUnitsSchema = z
  .string()
  .trim()
  .regex(/^\d+(\.\d{1,8})?$/, "Formato decimal inválido (ej. 12.3456)");

export const NonNegativeCentsSchema = CentsSchema.min(
  0,
  "El importe no puede ser negativo",
);

export const VehicleDtoSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1),
  isinOrTicker: z.string().nullable(),
  type: VehicleTypeSchema,
  institution: z.string().min(1),
  initialValueCents: NonNegativeCentsSchema,
  currentValueCents: NonNegativeCentsSchema,
  startMonth: YearMonthSchema,
  infoUnits: z.string().nullable(),
  infoUnitPriceCents: NonNegativeCentsSchema.nullable(),
  infoUpdatedAt: z.string().datetime().nullable(),
  hasHistory: z.boolean(),
  archivedAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type VehicleDto = z.infer<typeof VehicleDtoSchema>;

export const ListVehiclesQuerySchema = z.object({
  search: z.string().trim().optional(),
  type: VehicleTypeSchema.optional(),
  institution: z.string().trim().optional(),
  includeArchived: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => v === "true"),
});

export type ListVehiclesQuery = z.infer<typeof ListVehiclesQuerySchema>;

export const ListVehiclesResponseSchema = z.object({
  vehicles: z.array(VehicleDtoSchema),
  totalActiveValueCents: NonNegativeCentsSchema,
  availableInstitutions: z.array(z.string()),
});

export type ListVehiclesResponseDto = z.infer<typeof ListVehiclesResponseSchema>;

export const CreateVehicleInputSchema = z.object({
  name: z.string().trim().min(1, "El nombre es obligatorio").max(100, "Máximo 100 caracteres"),
  isinOrTicker: z
    .string()
    .trim()
    .max(24, "Máximo 24 caracteres")
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v.toUpperCase() : null)),
  type: VehicleTypeSchema,
  institution: z.string().trim().min(1, "La entidad es obligatoria").max(80, "Máximo 80 caracteres"),
  initialValueCents: NonNegativeCentsSchema,
  startMonth: YearMonthSchema,
  infoUnits: InfoUnitsSchema.nullable().optional().transform((v) => v ?? null),
  infoUnitPriceCents: NonNegativeCentsSchema.nullable().optional().transform((v) => v ?? null),
});

export type CreateVehicleInput = z.infer<typeof CreateVehicleInputSchema>;

export const UpdateVehicleInputSchema = z
  .object({
    name: z.string().trim().min(1, "El nombre es obligatorio").max(100, "Máximo 100 caracteres").optional(),
    isinOrTicker: z
      .string()
      .trim()
      .max(24, "Máximo 24 caracteres")
      .nullable()
      .optional()
      .transform((v) => (v === undefined ? undefined : v && v.length > 0 ? v.toUpperCase() : null)),
    type: VehicleTypeSchema.optional(),
    institution: z.string().trim().min(1, "La entidad es obligatoria").max(80, "Máximo 80 caracteres").optional(),
    initialValueCents: NonNegativeCentsSchema.optional(),
    startMonth: YearMonthSchema.optional(),
    infoUnits: InfoUnitsSchema.nullable().optional(),
    infoUnitPriceCents: NonNegativeCentsSchema.nullable().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Debe proporcionar al menos un campo para actualizar",
  });

export type UpdateVehicleInput = z.infer<typeof UpdateVehicleInputSchema>;
```

---

## 4. Plan por capas hexagonales

### Parte A — Sesión `S05` (Backend y API REST)

#### 4.1 `src/domain/`
- `ports/repositories.ts`: Completar en `VehicleRepository` los métodos `async`:
  - `findAll(userId, filters: { search?: string; type?: VehicleType; institution?: string; includeArchived: boolean }): Promise<Vehicle[]>`
  - `findDistinctInstitutions(userId): Promise<string[]>`
  - `findById(userId, id): Promise<Vehicle | null>`
  - `save(vehicle: Vehicle): Promise<void>`
  - `update(vehicle: Vehicle): Promise<void>`
  - `delete(userId, id): Promise<void>`
  - `hasHistory(userId, id): Promise<boolean>`
  - `getCurrentValueCents(userId, id): Promise<number>` (y versión por lote `getCurrentValuesMap(userId)` para evitar N+1 en `ListVehicles`).
- `entities/Vehicle.ts`: Reglas puras de creación, actualización y cálculo de `infoUpdatedAt` (usando `Money`, `YearMonth` y `Clock`).

#### 4.2 `src/application/use-cases/vehicles/` (6 casos de uso)
1. `ListVehicles.ts`: Aplica filtros, obtiene `currentValueCents` y `hasHistory`, calcula `totalActiveValueCents` (solo activos con `Money`) y devuelve `availableInstitutions`.
2. `CreateVehicle.ts`: Genera UUID, valida dominio (`initialValueCents >= 0`, `YearMonth`), asigna `infoUpdatedAt` si hay datos informativos, guarda y devuelve `VehicleDto`.
3. `UpdateVehicle.ts`: Busca vehículo (404), aplica cambios parciales, recalcula `infoUpdatedAt` según correspondencia de campos informativos y devuelve `VehicleDto`.
4. `ArchiveVehicle.ts`: Busca vehículo (404), valida `currentValueCents === 0` (`ZeroBalanceRequiredError` si `!== 0`), marca `archivedAt = clock.nowIso()` (idempotente si ya archivado).
5. `UnarchiveVehicle.ts`: Busca vehículo (404), limpia `archivedAt = null` y actualiza `updatedAt`.
6. `DeleteVehicle.ts`: Busca vehículo (404), comprueba `hasHistory` (`HistoryExistsError` si `true`), elimina físicamente si `false`.

#### 4.3 `src/infrastructure/`
- `persistence/drizzle/mappers/vehicle.mapper.ts`: Conversión pura fila SQLite ↔ entidad `Vehicle`.
- `persistence/drizzle/repositories/DrizzleVehicleRepository.ts`: Implementación completa con Drizzle ORM, filtrando siempre por `user_id`.
- `http/routes/vehicles.routes.ts`:
  - `GET /api/vehicles` (`200`, `ListVehiclesResponseSchema`)
  - `POST /api/vehicles` (`201`, `VehicleDtoSchema`)
  - `PATCH /api/vehicles/:id` (`200`, `VehicleDtoSchema`)
  - `POST /api/vehicles/:id/archive` (`200`, `VehicleDtoSchema`)
  - `POST /api/vehicles/:id/unarchive` (`200`, `VehicleDtoSchema`)
  - `DELETE /api/vehicles/:id` (`204`, sin cuerpo)
- `di/container.ts` y `http/server.ts`: Registrar `DrizzleVehicleRepository`, los 6 casos de uso y montar `/api/vehicles`.

---

### Parte B — Sesión `S06` (Frontend conectado a la API real)

#### 1. Ruta y Layout
- **Ruta:** `/portfolio` (`src/ui/features/portfolio/PortfolioPage.tsx`).
- **Referencia visual:** `docs/design/design.md` + `docs/design/screens/04-portfolio.png`.
- **Estructura en Spec 03:**
  - Cabecera con `h1` (*"Cartera de Inversiones"*), resumen de *Valor total activo* (`totalActiveValueCents`) y botón primario **"+ Nuevo vehículo"** (`bg-brand text-white`).
  - Barra de filtros: campo de búsqueda por nombre/ISIN, **pills de tipo** (*Todos*, *Fondos*, *ETFs*, *Acciones*, *Planes de pensiones*), desplegable de *Entidad* (`availableInstitutions`) y switch *"Mostrar archivados"*.
  - Tabla principal usando `DataTableCard` (sin columna de ganancia ni gráficas hasta la `Spec 06`).

#### 2. Árbol de componentes (3 niveles — auditar `src/ui/components/` antes de crear)
- **Nivel 1 (`src/ui/components/ui/`):** Reutilizar primitivos existentes (`button`, `input`, `select`, `switch`, `badge`, `dropdown-menu`, `sheet`, `dialog`).
- **Nivel 2a (`src/ui/components/`):** **Ninguno nuevo en Spec 03.** Reutilizar obligatoriamente `DataTableCard`, `ConfirmDialog`, `DrawerShell`, `MoneyInput`, `EmptyState`, `InlineBanner` y `TableSkeleton`.
- **Nivel 3 (`src/ui/features/portfolio/`):**
  - `PortfolioPage.tsx`: Cabecera, barra de filtros (estado de filtros conectado a `useVehicles`) y tabla de catálogo.
  - `VehicleDrawer.tsx`: Formulario crear/editar vehículo sobre `DrawerShell` + React Hook Form + Zod (`CreateVehicleInputSchema` / `UpdateVehicleInputSchema`). Incluye sección plegable o diferenciada *"Datos informativos (opcionales)"* con:
    - Input decimal para `infoUnits` (acepta coma o punto en UI y normaliza a punto decimal exacto antes de enviar).
    - `MoneyInput` para `infoUnitPriceCents` (`allowNegative={false}`).
    - Botón auxiliar explícito **"Usar Uds × Precio"** (habilitado solo si ambos campos informativos tienen valor válido): calcula el producto redondeado al céntimo más cercano (`computeInformativeTotalCents` en `src/ui/features/portfolio/utils.ts` sin coma flotante imprecisa) y rellena `initialValueCents` únicamente cuando el usuario lo pulsa, manteniendo el campo totalmente editable.
- **Capa API (`src/ui/api/vehicles.api.ts`):**
  - `vehiclesKeys = { all: ["vehicles"] as const, list: (filters: ListVehiclesQuery) => ["vehicles", filters] as const }`
  - Hooks: `useVehicles(filters)`, `useCreateVehicle()`, `useUpdateVehicle()`, `useArchiveVehicle()`, `useUnarchiveVehicle()`, `useDeleteVehicle()`.

#### 3. Mapeo DTO → UI (`VehicleDto`)
| Columna / Elemento | Campo DTO | Alineación | Formateador / Estilo Tailwind |
|---|---|---|---|
| Vehículo | `name` + `isinOrTicker` (subtítulo `text-xs text-ink-muted font-mono`) + pill `"Archivado"` si `archivedAt` | Izquierda | `font-medium text-ink-primary` (`opacity-60` si archivado) |
| Tipo | `type` | Izquierda | `Badge` neutro traducido (`Fondo de inversión`, `ETF`, `Acción`, `Plan de pensiones`) |
| Entidad | `institution` | Izquierda | `text-ink-secondary` |
| Posición informativa | `infoUnits` + `infoUnitPriceCents` | Derecha | Si ambos presentes: `"{infoUnits} uds · {formatCentsToEur(infoUnitPriceCents)}"` en `text-xs text-ink-muted tabular-nums`; si faltan: `"—"` |
| Valor actual | `currentValueCents` | Derecha | `formatCentsToEur` + `tabular-nums font-semibold` |
| Acciones | `id`, `archivedAt`, `hasHistory` | Derecha | Menú acciones: *Editar*, *Archivar / Reactivar*, *Eliminar* (deshabilitado con tooltip si `hasHistory === true`) |

#### 4. Flujos de interacción y estado
1. **Filtrado en vivo:** Cambiar buscador (con debounce ~250 ms), pulsar una pill de tipo, elegir entidad o activar *"Mostrar archivados"* → dispara `useVehicles(filters)` contra `GET /api/vehicles?...`.
2. **Alta / Edición con helper informativo:** En `VehicleDrawer`, si el usuario introduce participaciones y precio y pulsa *"Usar Uds × Precio"*, se rellena `initialValueCents`; el usuario puede ajustarlo manualmente antes de guardar → `POST /api/vehicles` o `PATCH /api/vehicles/:id` → invalida `vehiclesKeys.all` → cierra drawer + toast.
3. **Archivar:** Abre `ConfirmDialog` → `POST /api/vehicles/:id/archive` → si devuelve `409 ZERO_BALANCE_REQUIRED`, muestra el mensaje de error explicando que el valor debe ser `0,00 €`; si éxito, invalida `vehiclesKeys.all`.
4. **Reactivar / Eliminar:** Mismo patrón que `Spec 02` usando `ConfirmDialog` (`variant="destructive"` en borrado).

#### 5. Estados obligatorios de UI
- **Loading:** `TableSkeleton` dentro de `DataTableCard`.
- **Empty:** Dos variantes: sin vehículos creados (*"Aún no tienes vehículos en tu cartera"* + CTA **"+ Añadir primer vehículo"**) y sin resultados para los filtros activos (*"Ningún vehículo coincide con los filtros"* + botón *"Limpiar filtros"*).
- **Error de API:** `InlineBanner` variante `error` con `error.message` y botón *"Reintentar"*.
- **Validación:** Mensajes inline de Zod en `VehicleDrawer` (`name`, `institution`, `startMonth`, `initialValueCents`, `infoUnits`).

---

## 5. Plan TDD obligatorio (Red → Green → Refactor)

### Sesión `S05` (Backend — Vitest + SQLite `:memory:` con migraciones reales)
1. **Ciclo TDD 1 — Contratos y entidad (`vehicles.contract.test.ts`):**
   - Rechazar `initialValueCents < 0`, `infoUnits` con letras o negativos, `name` vacío.
   - Normalizar `isinOrTicker` a mayúsculas y convertir cadena vacía `""` a `null`.
2. **Ciclo TDD 2 — Casos de uso CRUD, filtros e invariantes (`vehicles.use-cases.test.ts` sobre SQLite `:memory:`):**
   - `CreateVehicle` + `ListVehicles`: persiste, filtra por `search` (nombre e ISIN *case-insensitive*), `type`, `institution` e `includeArchived`, devuelve `availableInstitutions` y suma `totalActiveValueCents` solo de activos.
   - Campos informativos: guardar `infoUnits` e `infoUnitPriceCents` **no altera** `initialValueCents` y rellena `infoUpdatedAt`; borrarlos limpia `infoUpdatedAt`.
   - `ArchiveVehicle` (*Zero-Balance Gate*): falla con `ZeroBalanceRequiredError` si `initialValueCents > 0` o si existe valoración reciente `> 0`; triunfa si `currentValueCents === 0` (por ejemplo tras una valoración a `0`).
   - `UnarchiveVehicle`: limpia `archivedAt` y vuelve a mostrar el vehículo en listado activo.
   - `DeleteVehicle`: borra físicamente si `hasHistory === false`; falla con `HistoryExistsError` si existe una valoración en `valuations` o una transacción en `capital_transactions`.
3. **Ciclo TDD 3 — Rutas HTTP Hono (`vehicles.routes.test.ts`):**
   - `POST /api/vehicles` → `201`; `initialValueCents: -100` → `400 VALIDATION_ERROR`.
   - `GET /api/vehicles?type=etf&search=msci` → `200` filtrado.
   - `POST /api/vehicles/:id/archive` con valor > 0 → `409 ZERO_BALANCE_REQUIRED`.
   - `DELETE /api/vehicles/:id` con historial → `409 HISTORY_EXISTS`; sin historial → `204`.

### Sesión `S06` (Frontend — Vitest + Testing Library)
4. **Ciclo TDD 4 — Helper `"Usar Uds × Precio"` y `VehicleDrawer` (`src/ui/features/portfolio/__tests__/`):**
   - Test unitario del helper `computeInformativeTotalCents("10.5", 12345)` → `129623` (redondeo exacto al céntimo sin drift binario).
   - `VehicleDrawer`: al rellenar `infoUnits` e `infoUnitPriceCents`, NO modifica `initialValueCents` automáticamente; solo al pulsar **"Usar Uds × Precio"** actualiza el campo de valor inicial.
   - Impide enviar con `name` o `institution` vacíos mostrando errores de validación Zod.

---

## 6. Criterio de aceptación (DoD)

### Cierre de Sesión `S05` (Commit 1: `feat(s05-spec03): catalogo de vehiculos backend y api rest`)
- [ ] Ciclo TDD completado en contratos, 6 casos de uso sobre SQLite `:memory:` y rutas Hono.
- [ ] Campos informativos verificados como estrictamente informativos; *Zero-Balance Gate*, `HistoryExistsError` y filtros combinables en verde.
- [ ] `src/ui/` no modificado; `pnpm verify` pasa en verde sin patrones prohibidos.

### Cierre de Sesión `S06` (Commit 2: `feat(s06-spec03): catalogo de vehiculos interfaz de usuario`)
- [ ] Reutilización íntegra de `DataTableCard`, `ConfirmDialog`, `DrawerShell` y `MoneyInput` (cero duplicaciones).
- [ ] Pantalla `/portfolio` conectada a la API real, respetando `docs/design/design.md` y `docs/design/screens/04-portfolio.png`.
- [ ] Verificados manualmente en `pnpm dev`: filtros por texto/tipo/entidad, botón auxiliar *"Usar Uds × Precio"*, bloqueo de archivado con valor > 0, archivado a `0,00 €` y borrado protegido.
- [ ] `pnpm verify` pasa en verde sin patrones prohibidos.