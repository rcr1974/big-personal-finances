# Spec 02 — Catálogo de Cuentas Bancarias (`S03` y `S04`)

> **Sesiones asignadas:**
> - `S03` (Parte A — Backend y API REST): `feat(s03-spec02): catalogo de cuentas backend y api rest`
> - `S04` (Parte B — Frontend): `feat(s04-spec02): catalogo de cuentas interfaz de usuario`
> **Referencia visual (`S04`):** `docs/design/design.md` (secciones 2, 3, 4 y 8) + `docs/design/screens/03-accounts-flow.png`.

---

## 1. Objetivo y dependencias

- **Depende de:** `Spec 00` (`00-bootstrap-and-guardrails.md`) y `Spec 01` (`01-domain-core-and-db.md`).
- **Objetivo:** Implementar el ciclo de vida completo de las cuentas bancarias y de efectivo (`checking`, `savings`, `cash`, `broker_cash`) mediante 6 casos de uso (`ListAccounts`, `CreateAccount`, `UpdateAccount`, `ArchiveAccount`, `UnarchiveAccount`, `DeleteAccount`), su repositorio Drizzle real, sus rutas REST en Hono y la pestaña **Catálogo de Cuentas** dentro de `/accounts`, donde además nacen los componentes compartidos `DataTableCard` y `ConfirmDialog`.
- **Fuera de alcance de esta Spec:** Edición de flujos mensuales (`monthly_flows`), cálculo en cascada mes a mes, popover *"Cuadrar saldo"* y gráfica de Ingresos/Gastos (todo ello corresponde a la `Spec 05`). La pestaña *"Flujo Mensual"* en `/accounts` existirá en la barra de pestañas pero mostrará un placeholder limpio hasta la `Spec 05`.

---

## 2. Reglas de negocio e invariantes

1. **Aislamiento por usuario (`userId`):** Todas las consultas y mutaciones en `DrizzleAccountRepository` filtran obligatoriamente por `user_id = userId`. Acceder a un `accountId` inexistente o de otro usuario lanza `NotFoundError` (`404`).
2. **Validación de campos:**
   - `name`: texto obligatorio tras `trim()`, entre `1` y `80` caracteres.
   - `institution`: texto obligatorio tras `trim()`, entre `1` y `80` caracteres.
   - `type`: enum cerrado `AccountType` (`checking | savings | cash | broker_cash`).
   - `initialBalanceCents`: entero seguro en céntimos (`Money.fromCents`), puede ser positivo, cero o negativo (ej. descubierto inicial).
   - `startMonth`: `YearMonth` válido (`YYYY-MM`).
3. **Saldo calculado (`currentBalanceCents`):**
   - El saldo actual de una cuenta es determinista: `initialBalanceCents` más los flujos netos en `monthly_flows` (`income - expense + adjustment`) más las entradas de `capital_transactions` (`target_account_id = id`) menos las salidas (`source_account_id = id`).
   - En `Spec 02` (mientras no existan flujos ni transacciones), `currentBalanceCents === initialBalanceCents`, pero la consulta/cálculo ya debe contemplar las tablas reales para que el *Zero-Balance Gate* siga siendo exacto cuando entren las Specs `04` y `05`.
4. **Zero-Balance Gate al archivar (`ArchiveAccount`):**
   - **Prohibido archivar** una cuenta cuyo `currentBalanceCents !== 0`. Debe lanzar `ZeroBalanceRequiredError` (`409 ZERO_BALANCE_REQUIRED`) indicando el saldo pendiente en `details: { currentBalanceCents }`.
   - Si la cuenta ya está archivada (`archivedAt !== null`), la operación es idempotente o lanza `ConflictError` según convenga: en este MVP será **idempotente** (devuelve la cuenta tal cual sin modificar `archivedAt`).
5. **Desarchivado (`UnarchiveAccount`):**
   - Restablece `archivedAt = null` y actualiza `updatedAt = clock.nowIso()`. Operación idempotente si ya estaba activa.
6. **Borrado físico protegido (`DeleteAccount`):**
   - Una cuenta tiene historial (`hasHistory = true`) si existe al menos 1 registro en `monthly_flows` con `account_id = id` **o** al menos 1 registro en `capital_transactions` donde `source_account_id = id` o `target_account_id = id`.
   - Si `hasHistory === true`, **prohibido borrar físicamente**: lanza `HistoryExistsError` (`409 HISTORY_EXISTS`). El usuario deberá llevarla a `0,00 €` y archivarla.
   - Si `hasHistory === false`, elimina físicamente la fila de `accounts`.
7. **Ordenación en listado (`ListAccounts`):**
   - Por defecto `includeArchived = false` (solo activas). Si `includeArchived = true`, devuelve activas primero y archivadas al final, ordenadas alfabéticamente por `institution` y luego por `name`.

---

## 3. Contratos compartidos (`src/shared/contracts/accounts.contract.ts`)

```ts
import { z } from "zod";
import { CentsSchema, YearMonthSchema } from "./common.contract";
import { AccountTypeSchema } from "./enums.contract";

export const AccountDtoSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1),
  institution: z.string().min(1),
  type: AccountTypeSchema,
  initialBalanceCents: CentsSchema,
  currentBalanceCents: CentsSchema,
  startMonth: YearMonthSchema,
  hasHistory: z.boolean(),
  archivedAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type AccountDto = z.infer<typeof AccountDtoSchema>;

export const ListAccountsQuerySchema = z.object({
  includeArchived: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => v === "true"),
});

export const ListAccountsResponseSchema = z.object({
  accounts: z.array(AccountDtoSchema),
  totalActiveBalanceCents: CentsSchema,
});

export type ListAccountsResponseDto = z.infer<typeof ListAccountsResponseSchema>;

export const CreateAccountInputSchema = z.object({
  name: z.string().trim().min(1, "El nombre es obligatorio").max(80, "Máximo 80 caracteres"),
  institution: z.string().trim().min(1, "La entidad es obligatoria").max(80, "Máximo 80 caracteres"),
  type: AccountTypeSchema,
  initialBalanceCents: CentsSchema,
  startMonth: YearMonthSchema,
});

export type CreateAccountInput = z.infer<typeof CreateAccountInputSchema>;

export const UpdateAccountInputSchema = z
  .object({
    name: z.string().trim().min(1, "El nombre es obligatorio").max(80, "Máximo 80 caracteres").optional(),
    institution: z.string().trim().min(1, "La entidad es obligatoria").max(80, "Máximo 80 caracteres").optional(),
    type: AccountTypeSchema.optional(),
    initialBalanceCents: CentsSchema.optional(),
    startMonth: YearMonthSchema.optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Debe proporcionar al menos un campo para actualizar",
  });

export type UpdateAccountInput = z.infer<typeof UpdateAccountInputSchema>;
```

---

## 4. Plan por capas hexagonales

### Parte A — Sesión `S03` (Backend y API REST)

#### 4.1 `src/domain/`
- `ports/repositories.ts`: Confirmar/completar en `AccountRepository` los métodos `async`:
  - `findAll(userId, options: { includeArchived: boolean }): Promise<Account[]>`
  - `findById(userId, id): Promise<Account | null>`
  - `save(account: Account): Promise<void>` (creación)
  - `update(account: Account): Promise<void>`
  - `delete(userId, id): Promise<void>`
  - `hasHistory(userId, id): Promise<boolean>`
  - `getCurrentBalanceCents(userId, id): Promise<number>` (o mapa por `accountId` para evitar N+1 en `ListAccounts`).
- `entities/Account.ts`: Factorías/reglas puras de creación y validación usando `Money` y `YearMonth`.

#### 4.2 `src/application/use-cases/accounts/` (6 casos de uso)
1. `ListAccounts.ts`: Obtiene cuentas + `hasHistory` + `currentBalanceCents` y calcula `totalActiveBalanceCents` sumando solo cuentas con `archivedAt === null` usando `Money`.
2. `CreateAccount.ts`: Genera UUID (`crypto.randomUUID()`), valida `Money` y `YearMonth`, establece `createdAt`/`updatedAt` desde `Clock`, persiste y devuelve `AccountDto`.
3. `UpdateAccount.ts`: Recupera cuenta (404 si no existe), aplica cambios validados, actualiza `updatedAt` y devuelve `AccountDto`.
4. `ArchiveAccount.ts`: Recupera cuenta (404), consulta `currentBalanceCents`; si `!== 0` lanza `ZeroBalanceRequiredError`; si no está archivada establece `archivedAt = clock.nowIso()`.
5. `UnarchiveAccount.ts`: Recupera cuenta (404), limpia `archivedAt = null` y actualiza `updatedAt`.
6. `DeleteAccount.ts`: Recupera cuenta (404), verifica `hasHistory`; si es `true` lanza `HistoryExistsError`; si es `false` elimina físicamente.

#### 4.3 `src/infrastructure/`
- `persistence/drizzle/mappers/account.mapper.ts`: Conversión pura fila SQLite ↔ entidad `Account`.
- `persistence/drizzle/repositories/DrizzleAccountRepository.ts`: Implementación completa con Drizzle ORM, filtrando siempre por `user_id`.
- `http/routes/accounts.routes.ts`:
  - `GET /api/accounts` (`200`, `ListAccountsResponseSchema`)
  - `POST /api/accounts` (`201`, `AccountDtoSchema`)
  - `PATCH /api/accounts/:id` (`200`, `AccountDtoSchema`)
  - `POST /api/accounts/:id/archive` (`200`, `AccountDtoSchema`)
  - `POST /api/accounts/:id/unarchive` (`200`, `AccountDtoSchema`)
  - `DELETE /api/accounts/:id` (`204`, sin cuerpo)
- `di/container.ts` y `http/server.ts`: Registrar repositorio, los 6 casos de uso y montar `/api/accounts`.

---

### Parte B — Sesión `S04` (Frontend conectado a la API real)

#### 1. Ruta y Layout
- **Ruta:** `/accounts` (`src/ui/features/accounts/AccountsPage.tsx`).
- **Referencia visual:** `docs/design/design.md` + `docs/design/screens/03-accounts-flow.png`.
- **Estructura superior:** Cabecera con título `h1` (*"Cuentas y Flujo"*), botón primario **"+ Nueva cuenta"** (`bg-brand text-white`) y pestañas (`Tabs` de shadcn/ui):
  - Pestaña **Catálogo de Cuentas** (activa por defecto en Spec 02).
  - Pestaña **Flujo Mensual** (placeholder limpio *"Disponible en Spec 05"*).
- **Barra de herramientas del catálogo:** Switch **"Mostrar archivadas"** (`includeArchived`) a la derecha y badge resumen de *Liquidez total activa* (`totalActiveBalanceCents`).

#### 2. Árbol de componentes (3 niveles — auditar `src/ui/components/` antes de crear)
- **Nivel 1 (`src/ui/components/ui/` — shadcn/ui nuevos en Spec 02):** `dialog.tsx`, `tabs.tsx`, `select.tsx`, `switch.tsx`, `dropdown-menu.tsx`.
- **Nivel 2a (`src/ui/components/` — Nacen en Spec 02 según sección 8.2 de `design.md`):**
  - `DataTableCard.tsx`: Contenedor de tabla estándar (`bg-surface border border-border rounded-card shadow-card overflow-hidden`) con cabecera opcional, soporte de estado `isLoading` (`TableSkeleton`), estado `isEmpty` (`EmptyState`) y filas con `hover:bg-surface-hover`.
  - `ConfirmDialog.tsx`: Modal reutilizable sobre `Dialog` con `title`, `description`, `confirmLabel`, `variant?: "default" | "destructive"`, `isLoading` y callback `onConfirm`.
- **Nivel 3 (`src/ui/features/accounts/`):**
  - `AccountsPage.tsx`: Contenedor de pestañas y cabecera.
  - `AccountsCatalogTab.tsx`: Tabla de cuentas + toggle *"Mostrar archivadas"* + gestión de drawer y `ConfirmDialog`.
  - `AccountDrawer.tsx`: Formulario crear/editar cuenta sobre `DrawerShell` + React Hook Form + Zod (`CreateAccountInputSchema` / `UpdateAccountInputSchema`) + `MoneyInput` (con `allowNegative={true}` para saldo inicial).
- **Capa API (`src/ui/api/accounts.api.ts`):**
  - `accountsKeys = { all: ["accounts"] as const, list: (includeArchived: boolean) => ["accounts", { includeArchived }] as const }`
  - Hooks: `useAccounts(includeArchived)`, `useCreateAccount()`, `useUpdateAccount()`, `useArchiveAccount()`, `useUnarchiveAccount()`, `useDeleteAccount()`.

#### 3. Mapeo DTO → UI (`AccountDto`)
| Columna / Elemento | Campo DTO | Alineación | Formateador / Estilo Tailwind |
|---|---|---|---|
| Cuenta | `name` + pill `"Archivada"` si `archivedAt` | Izquierda | `font-medium text-ink-primary` (`opacity-60` si archivada) |
| Entidad | `institution` | Izquierda | `text-ink-secondary` |
| Tipo | `type` | Izquierda | `Badge` neutro traducido (`Corriente`, `Remunerada`, `Efectivo`, `Efectivo Bróker`) |
| Mes inicio | `startMonth` | Izquierda | `formatYearMonthShort(startMonth)` en `text-ink-muted` |
| Saldo actual | `currentBalanceCents` | Derecha | `formatCentsToEur` + `tabular-nums font-semibold` (`text-negative` si `< 0`) |
| Acciones | `id`, `archivedAt`, `hasHistory`, `currentBalanceCents` | Derecha | Menú acciones: *Editar*, *Archivar / Reactivar*, *Eliminar* (deshabilitado con tooltip si `hasHistory === true`) |

#### 4. Flujos de interacción y estado
1. **Alta / Edición:** Pulsar *"+ Nueva cuenta"* o *"Editar"* → abre `AccountDrawer` → valida con Zod → `POST /api/accounts` o `PATCH /api/accounts/:id` → invalida `accountsKeys.all` → cierra drawer + toast de confirmación.
2. **Archivar:** Pulsar *"Archivar"* → abre `ConfirmDialog` → `POST /api/accounts/:id/archive` → si devuelve `409 ZERO_BALANCE_REQUIRED`, muestra el mensaje exacto del servidor en `InlineBanner` / toast de error explicando que debe llevar el saldo a `0,00 €` primero; si éxito, invalida `accountsKeys.all`.
3. **Reactivar:** Pulsar *"Reactivar"* en cuenta archivada → `POST /api/accounts/:id/unarchive` → invalida `accountsKeys.all` + toast.
4. **Eliminar:** Solo habilitado si `hasHistory === false` → abre `ConfirmDialog` (`variant="destructive"`) → `DELETE /api/accounts/:id` → invalida `accountsKeys.all` + toast.

#### 5. Estados obligatorios de UI
- **Loading:** `TableSkeleton` dentro de `DataTableCard` mientras carga `useAccounts`.
- **Empty:** `EmptyState` con icono de banco, texto *"Aún no has añadido ninguna cuenta"* y botón CTA **"+ Añadir primera cuenta"**.
- **Error de API:** `InlineBanner` variante `error` mostrando `error.message` y botón *"Reintentar"* (`refetch`).
- **Validación:** Mensajes de error inline de Zod por campo en `AccountDrawer` (`name`, `institution`, `startMonth`, `initialBalanceCents`).

---

## 5. Plan TDD obligatorio (Red → Green → Refactor)

### Sesión `S03` (Backend — Vitest + SQLite `:memory:` con migraciones reales)
1. **Ciclo TDD 1 — Contratos y entidad (`accounts.contract.test.ts`):**
   - Rechazar `name` vacío o `> 80` chars, `startMonth` inválido (`"2026-13"`), `initialBalanceCents` decimal.
2. **Ciclo TDD 2 — Casos de uso CRUD e invariantes (`accounts.use-cases.test.ts` sobre SQLite `:memory:`):**
   - `CreateAccount` + `ListAccounts`: persiste, calcula `totalActiveBalanceCents` excluyendo archivadas y respeta aislamiento de `userId`.
   - `UpdateAccount`: modifica campos, actualiza `updatedAt` y lanza `NotFoundError` si el ID no pertenece al usuario.
   - `ArchiveAccount` (*Zero-Balance Gate*): falla con `ZeroBalanceRequiredError` si `initialBalanceCents !== 0` (o si una fila en `monthly_flows` deja saldo `!== 0`); tiene éxito cuando el saldo es `0`.
   - `UnarchiveAccount`: limpia `archivedAt` y vuelve a incluir la cuenta en `ListAccounts({ includeArchived: false })`.
   - `DeleteAccount`: elimina físicamente si no tiene historial; falla con `HistoryExistsError` si existe al menos una fila en `monthly_flows` o en `capital_transactions` referenciando la cuenta.
3. **Ciclo TDD 3 — Rutas HTTP Hono (`accounts.routes.test.ts`):**
   - `POST /api/accounts` → `201` válido; payload inválido → `400 VALIDATION_ERROR`.
   - `POST /api/accounts/:id/archive` con saldo distinto de cero → `409 ZERO_BALANCE_REQUIRED` en formato `ApiErrorSchema`.
   - `DELETE /api/accounts/:id` con historial → `409 HISTORY_EXISTS`; sin historial → `204`.

### Sesión `S04` (Frontend — Vitest + Testing Library)
4. **Ciclo TDD 4 — Componentes `ConfirmDialog` y `AccountDrawer` (`src/ui/features/accounts/__tests__/`):**
   - `ConfirmDialog`: renderiza título/descripción e invoca `onConfirm` al pulsar el botón de confirmación.
   - `AccountDrawer`: impide enviar si `name` o `institution` están vacíos mostrando errores de validación; al enviar datos válidos emite `initialBalanceCents` como entero exacto en céntimos.

---

## 6. Criterio de aceptación (DoD)

### Cierre de Sesión `S03` (Commit 1: `feat(s03-spec02): catalogo de cuentas backend y api rest`)
- [ ] Ciclo TDD seguido en contratos, 6 casos de uso sobre SQLite `:memory:` y rutas Hono.
- [ ] *Zero-Balance Gate*, `HistoryExistsError` y filtro `userId` cubiertos por tests en verde.
- [ ] `src/ui/` no modificado; `pnpm verify` pasa en verde sin patrones prohibidos.

### Cierre de Sesión `S04` (Commit 2: `feat(s04-spec02): catalogo de cuentas interfaz de usuario`)
- [ ] `DataTableCard` y `ConfirmDialog` creados en `src/ui/components/` y reutilizables.
- [ ] Pantalla `/accounts` conectada a la API real (cero *mocks*), respetando `docs/design/design.md` y `docs/design/screens/03-accounts-flow.png`.
- [ ] Verificados manualmente en `pnpm dev`: alta, edición, bloqueo al archivar con saldo > 0, archivado a `0,00 €`, filtro *"Mostrar archivadas"* y borrado físico.
- [ ] `pnpm verify` pasa en verde sin patrones prohibidos.