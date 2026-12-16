# Spec 01 — Núcleo de Dominio, Puertos Async y Persistencia SQLite (`S02`)

> **Sesión asignada:** `S02` (1 commit único: `feat(s02-spec01): dominio core, puertos async, esquema sqlite y unit-of-work`)
> **Referencia visual:** Sin cambios en `src/ui/` en esta Spec.

---

## 1. Objetivo y dependencias

- **Depende de:** `Spec 00` (`00-bootstrap-and-guardrails.md`).
- **Objetivo:** Construir el núcleo puro de dominio (`Money`, `YearMonth`, jerarquía `DomainError`, entidades y puertos `async`), definir el esquema completo de las **7 tablas SQLite** en Drizzle ORM con su migración inicial, implementar el cliente de base de datos (modo archivo local + `:memory:` para tests) con `PRAGMA foreign_keys = ON`, implementar el patrón `UnitOfWork` transaccional y conectar el mapeo `DomainError → HTTP` en Hono.
- **Fuera de alcance de esta Spec:** Casos de uso en `src/application/`, implementaciones CRUD de los 7 repositorios (se implementan progresivamente en sus Specs correspondientes), endpoints HTTP de negocio y cambios en `src/ui/`.

---

## 2. Reglas de negocio e invariantes

1. **Value Object `Money` (`src/domain/value-objects/Money.ts`):**
   - Inmutable; almacena únicamente `cents: number` validado con `Number.isSafeInteger(cents)`.
   - Lanza `ValidationError` si recibe decimales, `NaN`, `Infinity` o supera `MAX_SAFE_INTEGER`.
   - Operaciones puras: `Money.fromCents(n)`, `Money.zero()`, `add(other)`, `subtract(other)`, `negate()`, `abs()`, `isZero()`, `isPositive()`, `isNegative()`, `equals(other)`, `compareTo(other)`.
   - División segura para ratios: `ratioTo(denominator: Money): number | null` (devuelve `null` si `denominator.isZero()`, nunca `Infinity` ni `NaN`).
2. **Value Object `YearMonth` (`src/domain/value-objects/YearMonth.ts`):**
   - Inmutable; formato estricto `YYYY-MM` (`month` entre `1` y `12`). Lanza `ValidationError` ante cadenas inválidas (`"2026-13"`, `"2026-00"`, `"26-01"`).
   - Constructores: `YearMonth.parse(raw)`, `YearMonth.of(year, month)`, `YearMonth.fromIsoDate("YYYY-MM-DD")`.
   - Operaciones: `next()`, `previous()` (gestionando saltos de año `2026-12 -> 2027-01` y `2026-01 -> 2025-12`), `compareTo(other)`, `isBefore(other)`, `isAfter(other)`, `equals(other)`, `rangeTo(end)` (lista inclusiva de meses; lanza `ValidationError` si `end` es anterior a `this`), `toString()`.
3. **Jerarquía de errores de dominio (`src/domain/errors/DomainError.ts`):**
   - Clase abstracta base `DomainError(code: string, message: string, details?: Record<string, unknown>)`.
   - Subclases cerradas y su código HTTP asociado en `error-handler.ts`:
     - `ValidationError` → HTTP `400` (código por defecto `VALIDATION_ERROR`).
     - `NotFoundError` → HTTP `404` (`NOT_FOUND`).
     - `ZeroBalanceRequiredError` → HTTP `409` (`ZERO_BALANCE_REQUIRED`).
     - `HistoryExistsError` → HTTP `409` (`HISTORY_EXISTS`).
     - `ConflictError` → HTTP `409` (`CONFLICT`).
4. **Determinismo temporal (`Clock`):**
   - Prohibido llamar a `new Date()` o `Date.now()` dentro de `src/domain/` o `src/application/`. Toda consulta de fecha actual pasa por el puerto `Clock`.
5. **Integridad SQLite (`client.ts` y `schema.ts`):**
   - Toda conexión ejecuta `PRAGMA foreign_keys = ON;` al inicializarse (tanto en disco `data/finanzas.db` como en `:memory:`).
   - En modo archivo se activa `PRAGMA journal_mode = WAL;` y se crea el directorio `data/` si no existe.
   - Sin columnas `REAL` en SQLite: todos los importes son `INTEGER` (`*_cents`) y el campo informativo `info_units` se almacena como `TEXT` decimal exacto (ej. `"12.3456"`).
   - Índices únicos obligatorios: `(user_id, account_id, year_month)` en `monthly_flows` y `(user_id, vehicle_id, year_month)` en `valuations`.
6. **Atomicidad (`UnitOfWork`):**
   - `unitOfWork.run(async (repos) => ...)` abre una transacción SQLite real. Cualquier excepción lanzada dentro del callback revierte el 100% de las escrituras ejecutadas en esa transacción.

---

## 3. Contratos compartidos (`src/shared/contracts/`)

### `src/shared/contracts/enums.contract.ts`
Fuente única de verdad para los 6 enums cerrados de `docs/blueprint.md` (importados por `domain`, `infrastructure` y `ui`):

```ts
import { z } from "zod";

export const AccountTypeSchema = z.enum(["checking", "savings", "cash", "broker_cash"]);
export type AccountType = z.infer<typeof AccountTypeSchema>;

export const VehicleTypeSchema = z.enum(["fund", "etf", "stock", "pension_plan"]);
export type VehicleType = z.infer<typeof VehicleTypeSchema>;

export const TransactionTypeSchema = z.enum(["transfer", "buy", "sell", "switch"]);
export type TransactionType = z.infer<typeof TransactionTypeSchema>;

export const GoalTypeSchema = z.enum([
  "annual_savings",
  "net_worth_target",
  "spending_cap",
]);
export type GoalType = z.infer<typeof GoalTypeSchema>;

export const GoalScopeSchema = z.enum([
  "global",
  "accounts",
  "vehicles",
  "vehicle_types",
]);
export type GoalScope = z.infer<typeof GoalScopeSchema>;

export const GoalStatusSchema = z.enum([
  "completed",
  "ahead",
  "on_track",
  "behind",
  "warning",
  "exceeded",
]);
export type GoalStatus = z.infer<typeof GoalStatusSchema>;
```

---

## 4. Plan por capas hexagonales

### 4.1 `src/domain/`
- `value-objects/Money.ts` y `value-objects/YearMonth.ts`.
- `errors/DomainError.ts`.
- `entities/`: Tipos inmutables de dominio (`readonly`) alineados 1:1 con el glosario `camelCase` de `docs/blueprint.md` (todos los importes terminan en `Cents: number` y toda entidad incluye `userId: string`):
  - `Account.ts`, `MonthlyFlow.ts`, `Vehicle.ts`, `Valuation.ts`, `CapitalTransaction.ts`, `AnnualGoal.ts`, `AppSettings.ts`.
- `ports/Clock.ts`:
  ```ts
  export interface Clock {
    now(): Date;
    nowIso(): string;
    todayIso(): string;
    currentYearMonth(): YearMonth;
  }
  ```
- `ports/repositories.ts`: Interfaces `async` (`Promise<...>`) para los 7 repositorios con `userId: string` obligatorio como primer parámetro en cada método:
  - `AccountRepository`, `MonthlyFlowRepository`, `VehicleRepository`, `ValuationRepository`, `CapitalTransactionRepository`, `AnnualGoalRepository`, `AppSettingsRepository`.
  - *(Nota: en Spec 01 se definen las firmas base de consulta/escritura esenciales y cada Spec posterior podrá ampliar métodos específicos sin romper contratos existentes).*
- `ports/UnitOfWork.ts`:
  ```ts
  export interface TransactionalRepositories {
    accounts: AccountRepository;
    monthlyFlows: MonthlyFlowRepository;
    vehicles: VehicleRepository;
    valuations: ValuationRepository;
    transactions: CapitalTransactionRepository;
    goals: AnnualGoalRepository;
    settings: AppSettingsRepository;
  }

  export interface UnitOfWork {
    run<T>(work: (repos: TransactionalRepositories) => Promise<T>): Promise<T>;
  }
  ```

### 4.2 `src/application/`
- Sin casos de uso nuevos en esta Spec (mantener `.gitkeep` en `src/application/use-cases/`).

### 4.3 `src/infrastructure/`
- `persistence/drizzle/schema.ts`: Declaración completa con `drizzle-orm/sqlite-core` de las **7 tablas exactas** de `docs/blueprint.md`:
  1. `accounts` (`id` PK, `user_id`, `name`, `institution`, `type`, `initial_balance_cents`, `start_month`, `archived_at`, `created_at`, `updated_at`).
  2. `monthly_flows` (`id` PK, `user_id`, `account_id` FK → `accounts.id`, `year_month`, `income_cents`, `expense_cents`, `adjustment_cents`, `is_closed` boolean integer, `updated_at`, `uniqueIndex` en `(user_id, account_id, year_month)`).
  3. `vehicles` (`id` PK, `user_id`, `name`, `isin_or_ticker`, `type`, `institution`, `initial_value_cents`, `start_month`, `info_units` text nullable, `info_unit_price_cents` integer nullable, `info_updated_at`, `archived_at`, `created_at`, `updated_at`).
  4. `valuations` (`id` PK, `user_id`, `vehicle_id` FK → `vehicles.id`, `year_month`, `total_value_cents`, `info_units` text nullable, `info_unit_price_cents` integer nullable, `updated_at`, `uniqueIndex` en `(user_id, vehicle_id, year_month)`).
  5. `capital_transactions` (`id` PK, `user_id`, `date`, `year_month`, `type`, `source_account_id` FK nullable → `accounts.id`, `target_account_id` FK nullable → `accounts.id`, `source_vehicle_id` FK nullable → `vehicles.id`, `target_vehicle_id` FK nullable → `vehicles.id`, `amount_cents`, `is_full_liquidation` boolean integer, `notes`, `created_at`).
  6. `annual_goals` (`id` PK, `user_id`, `year`, `name`, `type`, `scope`, `scope_ids_json`, `target_cents`, `prior_accumulated_cents`, `created_at`, `updated_at`).
  7. `app_settings` (`user_id` PK, `currency` default `'EUR'`, `anomaly_threshold_pct` default `25`, `anomaly_alerts_enabled` default `true`, `last_backup_at`, `updated_at`).
- `drizzle.config.ts` en raíz + carpeta de migraciones `drizzle/` + scripts en `package.json`: `"db:generate": "drizzle-kit generate"`, `"db:migrate": "tsx src/infrastructure/persistence/drizzle/migrate.ts"`.
- `persistence/drizzle/client.ts`:
  - `createDatabase(url: string)` usando `@libsql/client` + `drizzle(client, { schema })`.
  - Ejecuta `PRAGMA foreign_keys = ON` siempre y `PRAGMA journal_mode = WAL` cuando `url !== ":memory:"`.
  - `runMigrations(db)` aplicando las migraciones reales de `drizzle/` (usado tanto en arranque de producción como en cada test de integración `:memory:`).
  - Método `close()` para cierre limpio de conexión.
- `persistence/drizzle/unit-of-work.ts`:
  - `DrizzleUnitOfWork` recibiendo `db` y una fábrica `(tx) => TransactionalRepositories` (en Spec 01 permite inyectar una fábrica parcial o de pruebas para verificar commit/rollback real sobre SQLite `:memory:`, y en Specs `02`–`10` conectará los repositorios reales).
- `clock/SystemClock.ts`: Implementación real de `Clock`.
- `http/error-handler.ts`: Ampliar el middleware global para mapear `DomainError` (`ValidationError` → `400`, `NotFoundError` → `404`, `ZeroBalanceRequiredError` / `HistoryExistsError` / `ConflictError` → `409`) al formato `ApiErrorSchema`.
- `di/container.ts`: Contenedor inicial que instancia `db`, `clock` y expone `close()`.

### 4.4 `src/ui/`
- Sin cambios en esta Spec.

---

## 5. Plan TDD obligatorio (Red → Green → Refactor)

Ejecutar cada bloque escribiendo primero el test, verificando que falla con `pnpm test:run`, implementando el mínimo necesario y refactorizando:

1. **Ciclo TDD 1 — `Money` (`src/domain/value-objects/__tests__/Money.test.ts`):**
   - Acepta enteros positivos, cero y negativos; rechaza decimales (`12.5`), `NaN` e `Infinity` lanzando `ValidationError`.
   - `add`, `subtract`, `negate`, `abs`, `equals`, `compareTo` son inmutables y exactos.
   - `ratioTo` devuelve decimal correcto y `null` cuando el denominador es `Money.zero()`.
2. **Ciclo TDD 2 — `YearMonth` (`src/domain/value-objects/__tests__/YearMonth.test.ts`):**
   - Valida formato estricto `YYYY-MM` y rechaza `"2026-00"`, `"2026-13"`, `"2026-1"`.
   - `next()` de `"2026-12"` devuelve `"2027-01"`; `previous()` de `"2026-01"` devuelve `"2025-12"`.
   - `fromIsoDate("2026-11-05")` devuelve `"2026-11"`.
   - `rangeTo` genera secuencia inclusiva cruzando cambio de año y lanza `ValidationError` si `end < start`.
3. **Ciclo TDD 3 — Mapeo `DomainError → HTTP` (`src/infrastructure/http/__tests__/error-handler.test.ts`):**
   - Verificar en rutas de prueba de Hono que `ValidationError` → `400`, `NotFoundError` → `404`, `ZeroBalanceRequiredError` → `409`, `HistoryExistsError` → `409`, `ConflictError` → `409` y error no controlado → `500`, todos cumpliendo `ApiErrorSchema`.
4. **Ciclo TDD 4 — Esquema SQLite, Migraciones y `UnitOfWork` (`src/infrastructure/persistence/drizzle/__tests__/database.test.ts`):**
   - Crear BD `:memory:`, ejecutar `runMigrations(db)` y verificar que existen las 7 tablas.
   - **Foreign Keys:** intentar insertar en `monthly_flows` con un `account_id` inexistente debe fallar por restricción de clave foránea (`PRAGMA foreign_keys = ON`).
   - **Restricciones únicas:** insertar dos filas en `monthly_flows` con mismo `(user_id, account_id, year_month)` debe fallar; lo mismo en `valuations` con `(user_id, vehicle_id, year_month)`.
   - **Rollback de `UnitOfWork`:** dentro de `unitOfWork.run(...)`, insertar una cuenta válida y lanzar un error controlado después → verificar que la tabla `accounts` queda con `0` filas tras el rollback.
   - **Commit de `UnitOfWork`:** dentro de `unitOfWork.run(...)`, insertar una cuenta válida y finalizar sin error → verificar que la fila persiste en `accounts`.

---

## 6. Criterio de aceptación (DoD)

- [ ] Ciclo **TDD (Red → Green → Refactor)** completado en `Money`, `YearMonth`, `error-handler` y persistencia SQLite/`UnitOfWork`.
- [ ] `src/domain/` no importa ninguna dependencia externa (verificado por `eslint-plugin-boundaries`).
- [ ] Las 7 tablas exactas de `docs/blueprint.md` existen en `schema.ts` sin columnas `REAL` y con su migración SQL generada en `drizzle/`.
- [ ] `PRAGMA foreign_keys = ON`, índices únicos y rollback real de `UnitOfWork` verificados en Vitest sobre SQLite `:memory:`.
- [ ] `pnpm verify` (`lint` + `typecheck` + `test:run` + `build`) pasa en verde sin patrones prohibidos.