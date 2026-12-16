# Spec 04 — Movimientos de Capital y Venta Total Atómica (`S07`, `S08` y `S09`)

> **Sesiones asignadas:**
> - `S07` (Parte A1 — Backend Complejo #1): `feat(s07-spec04): record-transaction y venta total atomica`
> - `S08` (Parte A2 — Backend CRUD): `feat(s08-spec04): listado, edicion y borrado de transacciones`
> - `S09` (Parte B — Frontend): `feat(s09-spec04): movimientos de capital interfaz de usuario`
> **Referencia visual (`S09`):** `docs/design/design.md` (secciones 2, 3, 4 y 8) + `docs/design/screens/05-transactions.png`.

---

## 1. Objetivo y dependencias

- **Depende de:** `Spec 00`, `Spec 01`, `Spec 02` (`DrizzleAccountRepository`) y `Spec 03` (`DrizzleVehicleRepository`).
- **Objetivo:** Implementar el libro de movimientos de capital (`transfer`, `buy`, `sell`, `switch`) mediante 4 casos de uso (`RecordTransaction`, `ListTransactions`, `UpdateTransaction`, `DeleteTransaction`), garantizando atomicidad completa en la **Venta Total** vía `UnitOfWork`, y construir la pantalla `/transactions` donde nace el componente compartido `TransactionTypeBadge`.
- **Fuera de alcance de esta Spec:** Recálculo de rentabilidad de cartera (`PortfolioCalculator`, Spec 06), flujo mensual en cascada (`BalanceCalculator`, Spec 05) y promoción de `TransactionDrawer` a `src/ui/components/domain/` (se realiza en Spec 07; no obstante, diseñar sus *props* limpias para facilitar esa promoción).

---

## 2. Reglas de negocio e invariantes

1. **Aislamiento por usuario (`userId`):** Todas las consultas, validaciones de entidades referenciadas y mutaciones filtran obligatoriamente por `user_id = userId`. Referenciar una cuenta o vehículo inexistente o de otro usuario lanza `NotFoundError` (`404`).
2. **Importe y fecha:**
   - `amountCents`: entero en céntimos **estrictamente mayor que `0`** (`Money.fromCents(n)` y `n > 0`). Cero o negativos lanzan `ValidationError` (`400`).
   - `date`: fecha ISO válida `YYYY-MM-DD` (comprobando fecha real de calendario, rechazando p. ej. `"2026-02-30"`).
   - `yearMonth`: siempre derivado automáticamente en dominio desde `date` (`YearMonth.fromIsoDate(date)`). Nunca se confía en un `yearMonth` enviado por el cliente.
   - `notes`: opcional (`string | null`), máximo `500` caracteres tras `trim()`.
3. **Matriz estricta de participantes por `type`:**
   | `type` | Origen obligatorio | Destino obligatorio | Campos obligatoriamente `null` | Regla adicional |
   |---|---|---|---|---|
   | `transfer` | `sourceAccountId` | `targetAccountId` | `sourceVehicleId`, `targetVehicleId` | `sourceAccountId !== targetAccountId`; `isFullLiquidation === false` |
   | `buy` | `sourceAccountId` | `targetVehicleId` | `targetAccountId`, `sourceVehicleId` | `isFullLiquidation === false` |
   | `sell` | `sourceVehicleId` | `targetAccountId` | `sourceAccountId`, `targetVehicleId` | `isFullLiquidation` booleano (por defecto `false`) |
   | `switch` | `sourceVehicleId` | `targetVehicleId` | `sourceAccountId`, `targetAccountId` | `sourceVehicleId !== targetVehicleId`; `isFullLiquidation === false` |
   - Cualquier combinación fuera de esta matriz lanza `ValidationError` (`400`).
4. **Protección frente a entidades archivadas (`RecordTransaction`):**
   - No se permite registrar una transacción nueva referenciando una cuenta o vehículo con `archivedAt !== null` (lanza `ConflictError` `409` indicando que debe reactivarse primero).
5. **Venta Total atómica (`type === "sell"` y `isFullLiquidation === true`):**
   - Ejecutada íntegramente dentro de `unitOfWork.run(async (repos) => ...)` usando **solo** los `repos` recibidos en el callback:
     1. **Registrar la transacción** en `capital_transactions` (`type = "sell"`, `sourceVehicleId`, `targetAccountId`, `amountCents`, `isFullLiquidation = true`). *(El abono en la cuenta destino queda reflejado automáticamente porque el saldo calculado de cuentas suma las entradas de `capital_transactions`).*
     2. **Valorar el vehículo a `0,00 €`** haciendo *upsert* en `valuations` para `(userId, sourceVehicleId, yearMonth)` con `totalValueCents = 0`, `infoUnits = null`, `infoUnitPriceCents = null`, `updatedAt = clock.nowIso()`.
     3. **Archivar el vehículo** en `vehicles` actualizando `archivedAt = clock.nowIso()`, `infoUnits = null`, `infoUnitPriceCents = null`, `infoUpdatedAt = null`, `updatedAt = clock.nowIso()`.
   - Si cualquiera de los 3 pasos falla, SQLite revierte la transacción completa (cero filas parciales).
6. **Edición y borrado (`UpdateTransaction` / `DeleteTransaction` — Sesión `S08`):**
   - `UpdateTransaction`: permite editar `date` (recalculando `yearMonth`), `type`, cuentas/vehículos, `amountCents` y `notes`, revalidando la matriz de participantes y existencia de entidades. El flag `isFullLiquidation` **no es editable** por `PATCH` para evitar estados inconsistentes en `valuations`/`vehicles`.
   - `DeleteTransaction`: borrado físico por `(userId, id)`. No desarchiva vehículos ni elimina valoraciones automáticamente (cada acción histórica posterior es explícita).
7. **Ordenación y enriquecimiento en `ListTransactions` (`S08`):**
   - Filtros combinables: `fromDate` (`date >= fromDate`), `toDate` (`date <= toDate`), `type`, `accountId` (coincide con `sourceAccountId` **o** `targetAccountId`), `vehicleId` (coincide con `sourceVehicleId` **o** `targetVehicleId`).
   - Ordenación: `date DESC`, y a igualdad de fecha `createdAt DESC`.
   - Cada fila devuelta incluye los nombres legibles (`sourceAccountName`, `targetAccountName`, `sourceVehicleName`, `targetVehicleName`) resueltos por `JOIN` en servidor para evitar consultas extra en UI incluso si la entidad fue archivada.

---

## 3. Contratos compartidos (`src/shared/contracts/transactions.contract.ts`)

```ts
import { z } from "zod";
import { CentsSchema, IsoDateSchema, YearMonthSchema } from "./common.contract";
import { TransactionTypeSchema } from "./enums.contract";

export const PositiveCentsSchema = CentsSchema.min(
  1,
  "El importe debe ser mayor que 0,00 €",
);

export const TransactionDtoSchema = z.object({
  id: z.string().uuid(),
  date: IsoDateSchema,
  yearMonth: YearMonthSchema,
  type: TransactionTypeSchema,
  sourceAccountId: z.string().uuid().nullable(),
  sourceAccountName: z.string().nullable(),
  targetAccountId: z.string().uuid().nullable(),
  targetAccountName: z.string().nullable(),
  sourceVehicleId: z.string().uuid().nullable(),
  sourceVehicleName: z.string().nullable(),
  targetVehicleId: z.string().uuid().nullable(),
  targetVehicleName: z.string().nullable(),
  amountCents: PositiveCentsSchema,
  isFullLiquidation: z.boolean(),
  notes: z.string().nullable(),
  createdAt: z.string().datetime(),
});

export type TransactionDto = z.infer<typeof TransactionDtoSchema>;

export const ListTransactionsQuerySchema = z.object({
  fromDate: IsoDateSchema.optional(),
  toDate: IsoDateSchema.optional(),
  type: TransactionTypeSchema.optional(),
  accountId: z.string().uuid().optional(),
  vehicleId: z.string().uuid().optional(),
});

export type ListTransactionsQuery = z.infer<typeof ListTransactionsQuerySchema>;

export const ListTransactionsResponseSchema = z.object({
  transactions: z.array(TransactionDtoSchema),
  totalCount: z.number().int().min(0),
});

export type ListTransactionsResponseDto = z.infer<typeof ListTransactionsResponseSchema>;

const TransactionBasePayloadSchema = z.object({
  date: IsoDateSchema,
  type: TransactionTypeSchema,
  sourceAccountId: z.string().uuid().nullable().optional().transform((v) => v ?? null),
  targetAccountId: z.string().uuid().nullable().optional().transform((v) => v ?? null),
  sourceVehicleId: z.string().uuid().nullable().optional().transform((v) => v ?? null),
  targetVehicleId: z.string().uuid().nullable().optional().transform((v) => v ?? null),
  amountCents: PositiveCentsSchema,
  isFullLiquidation: z.boolean().optional().default(false),
  notes: z
    .string()
    .trim()
    .max(500, "Máximo 500 caracteres")
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
});

export const RecordTransactionInputSchema = TransactionBasePayloadSchema.superRefine(
  (data, ctx) => {
    if (data.isFullLiquidation && data.type !== "sell") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["isFullLiquidation"],
        message: "La liquidación total solo aplica a ventas/reembolsos",
      });
    }
    if (data.type === "transfer") {
      if (!data.sourceAccountId || !data.targetAccountId) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Requiere cuenta origen y cuenta destino" });
      } else if (data.sourceAccountId === data.targetAccountId) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["targetAccountId"], message: "La cuenta destino debe ser distinta de la origen" });
      }
      if (data.sourceVehicleId || data.targetVehicleId) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Una transferencia no puede incluir vehículos" });
      }
    }
    if (data.type === "buy") {
      if (!data.sourceAccountId || !data.targetVehicleId) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Requiere cuenta origen y vehículo destino" });
      }
      if (data.targetAccountId || data.sourceVehicleId) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Una compra solo admite cuenta origen y vehículo destino" });
      }
    }
    if (data.type === "sell") {
      if (!data.sourceVehicleId || !data.targetAccountId) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Requiere vehículo origen y cuenta destino" });
      }
      if (data.sourceAccountId || data.targetVehicleId) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Una venta solo admite vehículo origen y cuenta destino" });
      }
    }
    if (data.type === "switch") {
      if (!data.sourceVehicleId || !data.targetVehicleId) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Requiere vehículo origen y vehículo destino" });
      } else if (data.sourceVehicleId === data.targetVehicleId) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["targetVehicleId"], message: "El vehículo destino debe ser distinto del origen" });
      }
      if (data.sourceAccountId || data.targetAccountId) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Un traspaso no puede incluir cuentas bancarias" });
      }
    }
  },
);

export type RecordTransactionInput = z.infer<typeof RecordTransactionInputSchema>;

export const UpdateTransactionInputSchema = z
  .object({
    date: IsoDateSchema.optional(),
    type: TransactionTypeSchema.optional(),
    sourceAccountId: z.string().uuid().nullable().optional(),
    targetAccountId: z.string().uuid().nullable().optional(),
    sourceVehicleId: z.string().uuid().nullable().optional(),
    targetVehicleId: z.string().uuid().nullable().optional(),
    amountCents: PositiveCentsSchema.optional(),
    notes: z
      .string()
      .trim()
      .max(500, "Máximo 500 caracteres")
      .nullable()
      .optional()
      .transform((v) => (v === undefined ? undefined : v && v.length > 0 ? v : null)),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Debe proporcionar al menos un campo para actualizar",
  });

export type UpdateTransactionInput = z.infer<typeof UpdateTransactionInputSchema>;
```

---

## 4. Plan por capas hexagonales

### Parte A1 — Sesión `S07` (Backend Complejo #1: `RecordTransaction` y Venta Total atómica)

#### 4.1 `src/domain/`
- `entities/CapitalTransaction.ts`: Reglas puras de construcción y validación de la matriz de participantes (`validateTransactionParticipants`), validación de fecha real de calendario y derivación de `YearMonth.fromIsoDate(date)`.
- `ports/repositories.ts`: Confirmar/añadir métodos `async` necesarios en:
  - `CapitalTransactionRepository`: `save(tx)`, `findById(userId, id)`.
  - `ValuationRepository`: `upsert(valuation)` (necesario aquí para valorar a `0,00 €` en la Venta Total; se ampliará en `Spec 06`).

#### 4.2 `src/application/use-cases/transactions/RecordTransaction.ts`
- Valida reglas de dominio (`Money`, fecha real, matriz de participantes).
- Ejecuta dentro de `unitOfWork.run(async (repos) => ...)`:
  1. Verifica existencia (404) y estado activo (`archivedAt === null`, 409) de las cuentas/vehículos implicados usando `repos.accounts` y `repos.vehicles`.
  2. Persiste la transacción con `repos.transactions.save(...)`.
  3. Si `type === "sell" && isFullLiquidation === true`:
     - Ejecuta `repos.valuations.upsert(...)` con `totalValueCents: 0`, `infoUnits: null`, `infoUnitPriceCents: null`.
     - Actualiza el vehículo vía `repos.vehicles.update(...)` con `archivedAt: clock.nowIso()`, `infoUnits: null`, `infoUnitPriceCents: null`, `infoUpdatedAt: null`.
  4. Devuelve el `TransactionDto` enriquecido con los nombres de cuenta/vehículo ya cargados.

#### 4.3 `src/infrastructure/` (en `S07`)
- `persistence/drizzle/mappers/transaction.mapper.ts` y `valuation.mapper.ts` (mínimo para `upsert`).
- `persistence/drizzle/repositories/DrizzleCapitalTransactionRepository.ts` (`save`, `findById`).
- `persistence/drizzle/repositories/DrizzleValuationRepository.ts` (`upsert` con `onConflictDoUpdate` sobre `(user_id, vehicle_id, year_month)`).
- Actualizar `DrizzleUnitOfWork` para inyectar `accounts`, `vehicles`, `transactions` y `valuations` vinculados al mismo objeto `tx` de Drizzle.
- `http/routes/transactions.routes.ts`: montar `POST /api/transactions` (`201`, `TransactionDtoSchema`).
- Registrar en `di/container.ts` y `http/server.ts`.

---

### Parte A2 — Sesión `S08` (Backend CRUD: `ListTransactions`, `UpdateTransaction`, `DeleteTransaction`)

#### 4.4 `src/application/use-cases/transactions/` (3 casos de uso)
1. `ListTransactions.ts`: Consulta filtrada (`fromDate`, `toDate`, `type`, `accountId`, `vehicleId`), ordenada por `date DESC, createdAt DESC`, devolviendo `transactions` enriquecidos y `totalCount`.
2. `UpdateTransaction.ts`: Recupera transacción (404), combina campos editados con los actuales, recalcula `yearMonth` si cambió `date`, revalida matriz de participantes y existencia de entidades referenciadas, persiste y devuelve `TransactionDto`.
3. `DeleteTransaction.ts`: Recupera transacción (404) y la elimina físicamente.

#### 4.5 `src/infrastructure/` (en `S08`)
- Ampliar `DrizzleCapitalTransactionRepository.ts` con `findAllWithNames(userId, filters)`, `update(tx)` y `delete(userId, id)`.
- Ampliar `http/routes/transactions.routes.ts` con:
  - `GET /api/transactions` (`200`, `ListTransactionsResponseSchema`)
  - `PATCH /api/transactions/:id` (`200`, `TransactionDtoSchema`)
  - `DELETE /api/transactions/:id` (`204`, sin cuerpo)
- Registrar los 3 casos de uso en `di/container.ts`.

---

### Parte B — Sesión `S09` (Frontend conectado a la API real)

#### 1. Ruta y Layout
- **Ruta:** `/transactions` (`src/ui/features/transactions/TransactionsPage.tsx`).
- **Referencia visual:** `docs/design/design.md` (secciones 2, 3, 4 y 8) + `docs/design/screens/05-transactions.png`.
- **Estructura:**
  - Cabecera con `h1` (*"Movimientos de Capital"*) y botón primario **"+ Nuevo movimiento"** (`bg-brand text-white`).
  - Barra de filtros: selector de tipo (*Todos*, *Transferencia*, *Compra*, *Venta*, *Traspaso*), desplegable de *Cuenta*, desplegable de *Vehículo*, rango de fechas (`Desde` / `Hasta`) y botón *"Limpiar filtros"*.
  - Tabla principal en `DataTableCard` (orden cronológico descendente).

#### 2. Árbol de componentes (3 niveles — auditar `src/ui/components/` antes de crear)
- **Nivel 1 (`src/ui/components/ui/`):** Reutilizar primitivos existentes (añadir `checkbox.tsx` o `textarea.tsx` solo si no existen).
- **Nivel 2a (`src/ui/components/` — Nace en Spec 04 según sección 8.2 de `design.md`):**
  - `TransactionTypeBadge.tsx`: Recibe `type: TransactionType` y renderiza pill semántica en español (`Transferencia`, `Compra`, `Venta`, `Traspaso`) con icono Lucide discreto.
- **Nivel 3 (`src/ui/features/transactions/`):**
  - `TransactionsPage.tsx`: Cabecera, barra de filtros, `DataTableCard` y coordinación de `TransactionDrawer` + `ConfirmDialog`.
  - `TransactionDrawer.tsx`: Formulario dinámico sobre `DrawerShell` + React Hook Form + Zod (`RecordTransactionInputSchema` / `UpdateTransactionInputSchema`).
    - Selector de tipo en pestañas/botones segmentados (`Transferencia`, `Compra`, `Venta`, `Traspaso`) que muestra únicamente el par Origen/Destino válido para ese tipo.
    - Cuando `type === "sell"` y está en modo creación: muestra el switch/checkbox destacado **"Liquidación total"** con aviso `InlineBanner` informativo (*"Al guardar, se valorará el vehículo a 0,00 € en este mes y se archivará automáticamente"*).
    - Diseñar *props* limpias (`open`, `onOpenChange`, `transaction?: TransactionDto | null`, `defaultDate?: string`, `onSuccess?: () => void`) para promoverlo sin fricción a `src/ui/components/domain/` en la Spec 07.
- **Capa API (`src/ui/api/transactions.api.ts`):**
  - `transactionsKeys = { all: ["transactions"] as const, list: (filters: ListTransactionsQuery) => ["transactions", filters] as const }`
  - Hooks: `useTransactions(filters)`, `useRecordTransaction()`, `useUpdateTransaction()`, `useDeleteTransaction()`.
  - **Invalidaciones obligatorias tras cualquier mutación:** `transactionsKeys.all`, `accountsKeys.all` y `vehiclesKeys.all`.

#### 3. Mapeo DTO → UI (`TransactionDto`)
| Columna | Campos DTO | Alineación | Formateador / Estilo Tailwind |
|---|---|---|---|
| Fecha | `date` | Izquierda | Formato `es-ES` (`05/11/2026`), `tabular-nums text-ink-secondary` |
| Tipo | `type` + pill `"Liquidación total"` si `isFullLiquidation` | Izquierda | `<TransactionTypeBadge type={tx.type} />` |
| Origen → Destino | `sourceAccountName` / `sourceVehicleName` → `targetAccountName` / `targetVehicleName` | Izquierda | `font-medium text-ink-primary` con flecha `ArrowRight` de Lucide |
| Notas | `notes` | Izquierda | `text-xs text-ink-muted truncate max-w-[220px]` (o `"—"`) |
| Importe | `amountCents` | Derecha | `formatCentsToEur` + `tabular-nums font-semibold` |
| Acciones | `id` | Derecha | *Editar*, *Eliminar* |

#### 4. Flujos de interacción y estado
1. **Registrar movimiento:** Pulsar *"+ Nuevo movimiento"* → elegir tipo (cambia los selectores origen/destino mostrando solo cuentas/vehículos activos) → validar Zod → `POST /api/transactions` → invalida `transactions`, `accounts` y `vehicles` → toast de confirmación (si fue liquidación total: *"Venta registrada y vehículo archivado a 0,00 €"*).
2. **Editar movimiento:** Pulsar *"Editar"* → abre `TransactionDrawer` precargado (sin permitir alternar `isFullLiquidation`) → `PATCH /api/transactions/:id` → invalida cachés → toast.
3. **Eliminar movimiento:** Pulsar *"Eliminar"* → abre `ConfirmDialog` (`variant="destructive"`) → `DELETE /api/transactions/:id` → invalida cachés → toast.

#### 5. Estados obligatorios de UI
- **Loading:** `TableSkeleton` en `DataTableCard`.
- **Empty:** Dos variantes: sin movimientos registrados (*"Aún no hay movimientos de capital"* + CTA **"+ Registrar primer movimiento"**) y sin coincidencias con los filtros (*"No hay movimientos con estos filtros"* + botón *"Limpiar filtros"*).
- **Error de API:** `InlineBanner` variante `error` mostrando `error.message` y botón *"Reintentar"*.
- **Validación:** Errores inline de Zod en `TransactionDrawer` (importe `<= 0`, origen igual a destino, fecha inválida).

---

## 5. Plan TDD obligatorio (Red → Green → Refactor)

### Sesión `S07` (Backend Complejo #1 — Vitest + SQLite `:memory:` con migraciones reales)
1. **Ciclo TDD 1 — Validación de matriz y fecha (`transactions.contract.test.ts`):**
   - Rechazar `amountCents <= 0`, fechas inexistentes (`"2026-02-30"`), `transfer` con `sourceAccountId === targetAccountId`, `switch` con `sourceVehicleId === targetVehicleId`, y `isFullLiquidation: true` en tipos distintos de `sell`.
2. **Ciclo TDD 2 — `RecordTransaction` estándar (`record-transaction.use-case.test.ts` sobre SQLite `:memory:`):**
   - Registrar los 4 tipos (`transfer`, `buy`, `sell`, `switch`) verificando derivación automática de `yearMonth` y persistencia exacta.
   - Rechazar con `NotFoundError` si alguna cuenta/vehículo no existe o pertenece a otro `userId`.
   - Rechazar con `ConflictError` si alguna cuenta o vehículo implicado está archivado.
   - Verificar que registrar una `transfer` actualiza inmediatamente el `currentBalanceCents` devuelto por `AccountRepository` (resta en origen, suma en destino) y activa `hasHistory = true`.
3. **Ciclo TDD 3 — Venta Total atómica y Rollback real (`record-transaction-liquidation.test.ts`):**
   - **Caso feliz:** `sell` con `isFullLiquidation: true` en `"2026-11-15"` sobre vehículo con valor `10.000,00 €` → en una sola transacción: 1) existe la fila en `capital_transactions`, 2) existe valoración en `valuations` para `"2026-11"` con `total_value_cents = 0` e `info_units = null`, 3) el vehículo queda archivado (`archived_at !== null`) y su `currentValueCents === 0`, 4) la cuenta destino refleja el abono.
   - **Test obligatorio de Rollback:** Forzar un fallo en el último paso dentro de `UnitOfWork` (ej. inyectando un fallo controlado al archivar el vehículo tras insertar la transacción y la valoración) → comprobar que en SQLite hay **`0` transacciones**, **`0` valoraciones** y el vehículo sigue **activo** sin cambios.
4. **Ciclo TDD 4 — Ruta HTTP `POST /api/transactions` (`transactions.routes.test.ts`):**
   - `201` con `TransactionDtoSchema`; `400 VALIDATION_ERROR` en matriz inválida; `404 NOT_FOUND` en entidad ajena; `409 CONFLICT` en entidad archivada.

### Sesión `S08` (Backend CRUD — Vitest + SQLite `:memory:`)
5. **Ciclo TDD 5 — `ListTransactions`, `UpdateTransaction` y `DeleteTransaction` (`transactions-crud.use-cases.test.ts`):**
   - `ListTransactions`: probar filtros combinados (`fromDate`/`toDate`, `type`, `accountId` coincidiendo en origen o destino, `vehicleId` coincidiendo en origen o destino), orden `date DESC` y resolución de nombres.
   - `UpdateTransaction`: al cambiar `date` de `"2026-10-20"` a `"2026-11-02"`, `yearMonth` cambia automáticamente a `"2026-11"`; rechazar combinaciones inválidas de participantes.
   - `DeleteTransaction`: elimina la fila y devuelve `NotFoundError` si ya no existe o es de otro `userId`.
6. **Ciclo TDD 6 — Rutas HTTP `GET`, `PATCH`, `DELETE` (`transactions.routes.test.ts`):**
   - Verificar `GET /api/transactions?...` (`200`), `PATCH /api/transactions/:id` (`200`) y `DELETE /api/transactions/:id` (`204`).

### Sesión `S09` (Frontend — Vitest + Testing Library)
7. **Ciclo TDD 7 — `TransactionTypeBadge` y `TransactionDrawer` (`src/ui/features/transactions/__tests__/`):**
   - Al cambiar el tipo en `TransactionDrawer` de `Transferencia` a `Compra`, `Venta` y `Traspaso`, cambian los selectores Origen/Destino visibles.
   - El control **"Liquidación total"** aparece **únicamente** cuando `type === "sell"` en modo creación y muestra el aviso informativo al activarlo.
   - Impide enviar si `amountCents <= 0` o si origen y destino coinciden en `transfer` / `switch`.

---

## 6. Criterio de aceptación (DoD)

### Cierre de Sesión `S07` (Commit 1: `feat(s07-spec04): record-transaction y venta total atomica`)
- [ ] Ciclo TDD completado en `RecordTransaction`, Venta Total atómica y test de rollback real en SQLite `:memory:`.
- [ ] `src/ui/` no modificado; `pnpm verify` pasa en verde sin patrones prohibidos.

### Cierre de Sesión `S08` (Commit 2: `feat(s08-spec04): listado, edicion y borrado de transacciones`)
- [ ] `ListTransactions` (con nombres resueltos y filtros combinados), `UpdateTransaction` (recálculo de `yearMonth`) y `DeleteTransaction` cubiertos por tests en verde.
- [ ] `src/ui/` no modificado; `pnpm verify` pasa en verde sin patrones prohibidos.

### Cierre de Sesión `S09` (Commit 3: `feat(s09-spec04): movimientos de capital interfaz de usuario`)
- [ ] `TransactionTypeBadge` creado en `src/ui/components/` y reutilización de `DataTableCard`, `ConfirmDialog`, `DrawerShell` y `MoneyInput`.
- [ ] Pantalla `/transactions` conectada a la API real, respetando `docs/design/design.md` y `docs/design/screens/05-transactions.png`.
- [ ] Verificados manualmente en `pnpm dev`: registro de los 4 tipos, Venta Total atómica (comprobando que el vehículo pasa a archivado y `0,00 €` en `/portfolio` y la cuenta sube en `/accounts`), filtros, edición y borrado.
- [ ] `pnpm verify` pasa en verde sin patrones prohibidos.