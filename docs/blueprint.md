# Blueprint Técnico y Glosario Único (`docs/blueprint.md`)

> **Regla para agentes de IA:** Prohibido renombrar tablas, columnas, enums, códigos de error o rutas base definidos en este documento. Cualquier Spec (`00`–`11`) debe alinearse 1:1 con este glosario.

---

## 1. Roadmap de las 12 Specs y Plan de Sesiones Híbridas (`S01`–`S25`)

Cada Spec se construye como un **corte vertical** (Contrato Zod → Backend + Tests → Frontend conectado a la API real). Las Specs `04`, `06`, `07` y `10` aíslan sus casos de uso complejos en una subsesión dedicada (`A1` / `A2`) para facilitar la auditoría de cálculos y rollbacks de `UnitOfWork`.

| Spec | Archivo en `docs/specs/` | Sesiones | Casos de uso / Alcance principal | Captura Stitch |
|---|---|---|---|---|
| **00** | `00-bootstrap-and-guardrails.md` | `S01` | Bootstrap, `eslint-plugin-boundaries`, seguridad OWASP + `/api/auth/bootstrap`, Tailwind v4, `/api/health`, `AppShell` y 6 componentes UI base. | `01-dashboard.png` |
| **01** | `01-domain-core-and-db.md` | `S02` | `Money`, `YearMonth`, `DomainError`, `Clock`, puertos `async`, `schema.ts` (7 tablas), migración inicial y `UnitOfWork`. | — |
| **02** | `02-accounts-catalog.md` | `S03` (A), `S04` (B) | `ListAccounts`, `CreateAccount`, `UpdateAccount`, `ArchiveAccount`, `UnarchiveAccount`, `DeleteAccount` + Catálogo en `/accounts`. | `03-accounts-flow.png` |
| **03** | `03-vehicles-catalog.md` | `S05` (A), `S06` (B) | `ListVehicles`, `CreateVehicle`, `UpdateVehicle`, `ArchiveVehicle`, `UnarchiveVehicle`, `DeleteVehicle` + Catálogo en `/portfolio`. | `04-portfolio.png` |
| **04** | `04-capital-transactions.md` | `S07` (A1), `S08` (A2), `S09` (B) | **A1:** `RecordTransaction` (+ Venta Total atómica). **A2:** `ListTransactions`, `UpdateTransaction`, `DeleteTransaction`. **B:** `/transactions`. | `05-transactions.png` |
| **05** | `05-monthly-flows-and-balances.md` | `S10` (A), `S11` (B) | `BalanceCalculator`, `GetMonthlyFlows`, `GetMonthlyFlowsHistory`, `UpsertMonthlyFlow` + Flujo en `/accounts` + gráfica Ingresos/Gastos/Ahorro. | `03-accounts-flow.png` |
| **06** | `06-portfolio-and-valuations.md` | `S12` (A1), `S13` (A2), `S14` (B) | **A1:** `UpsertValuation`, `DeleteValuation`. **A2:** `PortfolioCalculator`, `GetPortfolioOverview`, `GetVehicleDetail`. **B:** `/portfolio` y `/portfolio/:id` + 2 gráficas. | `04-portfolio.png` |
| **07** | `07-monthly-close-wizard.md` | `S15` (A1), `S16` (A2), `S17` (B) | **A1:** `GetMonthlyCloseDraft`, `PreviewMonthlyClose` (±25%), `SaveMonthlyCloseDraft`. **A2:** `ExecuteMonthlyClose`, `CloseEmptyMonth`. **B:** `/monthly-close` + promoción `components/domain/`. | `02-monthly-close.png` |
| **08** | `08-annual-goals.md` | `S18` (A), `S19` (B) | `GoalCalculator`, `GetAnnualGoals`, `CreateGoal`, `UpdateGoal`, `DeleteGoal` + `/goals` (`ProgressBarWithPace`). | `06-goals.png` |
| **09** | `09-dashboard.md` | `S20` (A), `S21` (B) | `DistributionCalculator`, `GetDashboardSnapshot` + Dashboard `/` (4 KPIs, gráfica Patrimonio Neto, distribución, pulso objetivos, cuentas). | `01-dashboard.png` |
| **10** | `10-settings-and-backup.md` | `S22` (A1), `S23` (A2), `S24` (B) | **A1:** `GetSettings`, `UpdateSettings`, `ExportBackupJson`, `LoadDemoData`, `ResetAppData`. **A2:** `PreviewBackupImport`, `ImportBackupJson`. **B:** `/settings`. | `07-settings.png` |
| **11** | `11-local-runtime-and-e2e.md` | `S25` | Servidor único Hono + `dist/web`, `POST /api/shutdown`, `scripts/start-app.ps1`, botón apagar en sidebar y suite Playwright E2E. | `01-dashboard.png` |

---

## 2. Convenciones Globales de Nomenclatura y Tipos

- **Identificadores:** UUID v4 (`TEXT` en SQLite, `string` en TypeScript).
- **Usuario local:** Columna `user_id` obligatoria en las 7 tablas (`DEFAULT 'local-user'`). En backend, `sessionAuthMiddleware` inyecta `LOCAL_USER_ID = "local-user"` en el contexto HTTP (`c.get("userId")`) y se pasa como primer parámetro `userId` a todos los casos de uso y repositorios.
- **Dinero:** Siempre `INTEGER` en SQLite con sufijo `*_cents` y `number` entero en dominio/DTO con sufijo `*Cents`. Prohibido `REAL` o coma flotante.
- **Periodos y fechas:**
  - `year_month` / `yearMonth`: cadena `YYYY-MM` (ej. `"2026-11"`).
  - `date`: cadena ISO sin hora `YYYY-MM-DD` (ej. `"2026-11-05"`).
  - Timestamps (`created_at`, `updated_at`, `archived_at`, `info_updated_at`, `last_backup_at`): cadena ISO 8601 UTC (`YYYY-MM-DDTHH:mm:ss.sssZ`).
- **Unidades informativas de vehículos:** `info_units` se guarda como `TEXT` decimal exacto (ej. `"12.3456"`) para evitar imprecisiones binarias y solo tiene carácter informativo.
- **Booleanos SQLite:** `INTEGER` (`mode: "boolean"` en Drizzle: `0` / `1`).

---

## 3. Glosario Único de las 7 Tablas SQLite (`schema.ts`)

### 3.1 `accounts` (Cuentas bancarias y efectivo)
| Columna SQL (`snake_case`) | Propiedad Dominio/DTO (`camelCase`) | Tipo SQLite | Restricciones |
|---|---|---|---|
| `id` | `id` | `TEXT` | `PRIMARY KEY` |
| `user_id` | `userId` | `TEXT` | `NOT NULL` |
| `name` | `name` | `TEXT` | `NOT NULL` |
| `institution` | `institution` | `TEXT` | `NOT NULL` |
| `type` | `type` | `TEXT` | `NOT NULL` (`AccountType`) |
| `initial_balance_cents` | `initialBalanceCents` | `INTEGER` | `NOT NULL DEFAULT 0` |
| `start_month` | `startMonth` | `TEXT` | `NOT NULL` (`YYYY-MM`) |
| `archived_at` | `archivedAt` | `TEXT` | `NULL` |
| `created_at` | `createdAt` | `TEXT` | `NOT NULL` |
| `updated_at` | `updatedAt` | `TEXT` | `NOT NULL` |

### 3.2 `monthly_flows` (Flujo mensual agregado por cuenta)
| Columna SQL (`snake_case`) | Propiedad Dominio/DTO (`camelCase`) | Tipo SQLite | Restricciones |
|---|---|---|---|
| `id` | `id` | `TEXT` | `PRIMARY KEY` |
| `user_id` | `userId` | `TEXT` | `NOT NULL` |
| `account_id` | `accountId` | `TEXT` | `NOT NULL`, `FK -> accounts(id)` |
| `year_month` | `yearMonth` | `TEXT` | `NOT NULL` (`YYYY-MM`) |
| `income_cents` | `incomeCents` | `INTEGER` | `NOT NULL DEFAULT 0` |
| `expense_cents` | `expenseCents` | `INTEGER` | `NOT NULL DEFAULT 0` |
| `adjustment_cents` | `adjustmentCents` | `INTEGER` | `NOT NULL DEFAULT 0` |
| `is_closed` | `isClosed` | `INTEGER` | `NOT NULL DEFAULT 0` (boolean) |
| `updated_at` | `updatedAt` | `TEXT` | `NOT NULL` |

- **Índice único obligatorio:** `UNIQUE(user_id, account_id, year_month)`.

### 3.3 `vehicles` (Vehículos de inversión)
| Columna SQL (`snake_case`) | Propiedad Dominio/DTO (`camelCase`) | Tipo SQLite | Restricciones |
|---|---|---|---|
| `id` | `id` | `TEXT` | `PRIMARY KEY` |
| `user_id` | `userId` | `TEXT` | `NOT NULL` |
| `name` | `name` | `TEXT` | `NOT NULL` |
| `isin_or_ticker` | `isinOrTicker` | `TEXT` | `NULL` |
| `type` | `type` | `TEXT` | `NOT NULL` (`VehicleType`) |
| `institution` | `institution` | `TEXT` | `NOT NULL` |
| `initial_value_cents` | `initialValueCents` | `INTEGER` | `NOT NULL DEFAULT 0` |
| `start_month` | `startMonth` | `TEXT` | `NOT NULL` (`YYYY-MM`) |
| `info_units` | `infoUnits` | `TEXT` | `NULL` (decimal exacto informativo) |
| `info_unit_price_cents` | `infoUnitPriceCents` | `INTEGER` | `NULL` (informativo) |
| `info_updated_at` | `infoUpdatedAt` | `TEXT` | `NULL` |
| `archived_at` | `archivedAt` | `TEXT` | `NULL` |
| `created_at` | `createdAt` | `TEXT` | `NOT NULL` |
| `updated_at` | `updatedAt` | `TEXT` | `NOT NULL` |

### 3.4 `valuations` (Valoraciones mensuales de vehículos)
| Columna SQL (`snake_case`) | Propiedad Dominio/DTO (`camelCase`) | Tipo SQLite | Restricciones |
|---|---|---|---|
| `id` | `id` | `TEXT` | `PRIMARY KEY` |
| `user_id` | `userId` | `TEXT` | `NOT NULL` |
| `vehicle_id` | `vehicleId` | `TEXT` | `NOT NULL`, `FK -> vehicles(id)` |
| `year_month` | `yearMonth` | `TEXT` | `NOT NULL` (`YYYY-MM`) |
| `total_value_cents` | `totalValueCents` | `INTEGER` | `NOT NULL` |
| `info_units` | `infoUnits` | `TEXT` | `NULL` |
| `info_unit_price_cents` | `infoUnitPriceCents` | `INTEGER` | `NULL` |
| `updated_at` | `updatedAt` | `TEXT` | `NOT NULL` |

- **Índice único obligatorio:** `UNIQUE(user_id, vehicle_id, year_month)`.

### 3.5 `capital_transactions` (Movimientos de capital)
| Columna SQL (`snake_case`) | Propiedad Dominio/DTO (`camelCase`) | Tipo SQLite | Restricciones |
|---|---|---|---|
| `id` | `id` | `TEXT` | `PRIMARY KEY` |
| `user_id` | `userId` | `TEXT` | `NOT NULL` |
| `date` | `date` | `TEXT` | `NOT NULL` (`YYYY-MM-DD`) |
| `year_month` | `yearMonth` | `TEXT` | `NOT NULL` (derivado de `date`) |
| `type` | `type` | `TEXT` | `NOT NULL` (`TransactionType`) |
| `source_account_id` | `sourceAccountId` | `TEXT` | `NULL`, `FK -> accounts(id)` |
| `target_account_id` | `targetAccountId` | `TEXT` | `NULL`, `FK -> accounts(id)` |
| `source_vehicle_id` | `sourceVehicleId` | `TEXT` | `NULL`, `FK -> vehicles(id)` |
| `target_vehicle_id` | `targetVehicleId` | `TEXT` | `NULL`, `FK -> vehicles(id)` |
| `amount_cents` | `amountCents` | `INTEGER` | `NOT NULL` (estrictamente positivo) |
| `is_full_liquidation` | `isFullLiquidation` | `INTEGER` | `NOT NULL DEFAULT 0` (boolean) |
| `notes` | `notes` | `TEXT` | `NULL` |
| `created_at` | `createdAt` | `TEXT` | `NOT NULL` |

### 3.6 `annual_goals` (Objetivos y previsiones anuales)
| Columna SQL (`snake_case`) | Propiedad Dominio/DTO (`camelCase`) | Tipo SQLite | Restricciones |
|---|---|---|---|
| `id` | `id` | `TEXT` | `PRIMARY KEY` |
| `user_id` | `userId` | `TEXT` | `NOT NULL` |
| `year` | `year` | `INTEGER` | `NOT NULL` (ej. `2026`) |
| `name` | `name` | `TEXT` | `NOT NULL` |
| `type` | `type` | `TEXT` | `NOT NULL` (`GoalType`) |
| `scope` | `scope` | `TEXT` | `NOT NULL` (`GoalScope`) |
| `scope_ids_json` | `scopeIdsJson` | `TEXT` | `NOT NULL DEFAULT '[]'` (JSON array de IDs o `VehicleType`) |
| `target_cents` | `targetCents` | `INTEGER` | `NOT NULL` (estrictamente positivo) |
| `prior_accumulated_cents` | `priorAccumulatedCents` | `INTEGER` | `NOT NULL DEFAULT 0` |
| `created_at` | `createdAt` | `TEXT` | `NOT NULL` |
| `updated_at` | `updatedAt` | `TEXT` | `NOT NULL` |

### 3.7 `app_settings` (Preferencias del usuario local)
| Columna SQL (`snake_case`) | Propiedad Dominio/DTO (`camelCase`) | Tipo SQLite | Restricciones |
|---|---|---|---|
| `user_id` | `userId` | `TEXT` | `PRIMARY KEY` |
| `currency` | `currency` | `TEXT` | `NOT NULL DEFAULT 'EUR'` |
| `anomaly_threshold_pct` | `anomalyThresholdPct` | `INTEGER` | `NOT NULL DEFAULT 25` (`5`–`100`) |
| `anomaly_alerts_enabled` | `anomalyAlertsEnabled` | `INTEGER` | `NOT NULL DEFAULT 1` (boolean) |
| `last_backup_at` | `lastBackupAt` | `TEXT` | `NULL` |
| `updated_at` | `updatedAt` | `TEXT` | `NOT NULL` |

---

## 4. Enums Cerrados y Etiquetas UI (`es-ES`)

| Enum (`enums.contract.ts`) | Valores exactos | Etiquetas en UI (`es-ES`) |
|---|---|---|
| `AccountType` | `checking`, `savings`, `cash`, `broker_cash` | Corriente, Remunerada, Efectivo, Efectivo Bróker |
| `VehicleType` | `fund`, `etf`, `stock`, `pension_plan` | Fondo de inversión, ETF, Acción, Plan de pensiones |
| `TransactionType` | `transfer`, `buy`, `sell`, `switch` | Transferencia, Compra / Aportación, Venta / Reembolso, Traspaso |
| `GoalType` | `annual_savings`, `net_worth_target`, `spending_cap` | Ahorro / Aportaciones anuales, Meta de patrimonio / colchón, Techo de gasto |
| `GoalScope` | `global`, `accounts`, `vehicles`, `vehicle_types` | Global, Cuentas concretas, Vehículos concretos, Tipos de vehículo |
| `GoalStatus` | `completed`, `ahead`, `on_track`, `behind`, `warning`, `exceeded` | Completado, Adelantado, En ritmo, Atrasado, En alerta, Superado |

---

## 5. Contratos Base de API REST (`/api/*`)

### 5.1 Formato estándar de errores (`ApiErrorSchema`)
Todas las respuestas `4xx` / `5xx` devuelven JSON con `{ code, message, details? }` (nunca `err.stack` ni errores crudos de SQLite):
- `400` → `VALIDATION_ERROR` (fallo de Zod o `ValidationError` de dominio).
- `401` → `UNAUTHORIZED` (cookie `cierre_session` ausente o inválida).
- `403` → `FORBIDDEN` (`Host` inválido, `Origin` no permitido o ausencia de `X-Cierre-Client: web`).
- `404` → `NOT_FOUND` (`NotFoundError` o ruta `/api/*` inexistente).
- `409` → `ZERO_BALANCE_REQUIRED` | `HISTORY_EXISTS` | `CONFLICT`.
- `413` → `PAYLOAD_TOO_LARGE` (body superior al `bodyLimit` permitido).
- `500` → `INTERNAL_ERROR`.

### 5.2 Mapa completo de endpoints por Spec

| Spec | Método y Ruta | Caso de uso / Acción | Notas / Query params |
|---|---|---|---|
| **00** | `GET /api/health` | Infraestructura | Exenta de cookie; devuelve estado, versión y timestamp. |
| **00** | `POST /api/auth/bootstrap` | Infraestructura | Exenta de cookie (exige `Host`/`Origin` locales + `X-Cierre-Client: web`); responde `204` y emite cookie `cierre_session` (`HttpOnly; SameSite=Strict`). |
| **02** | `GET /api/accounts` | `ListAccounts` | `?includeArchived=true\|false` |
| **02** | `POST /api/accounts` | `CreateAccount` | HTTP `201`. |
| **02** | `PATCH /api/accounts/:id` | `UpdateAccount` | — |
| **02** | `POST /api/accounts/:id/archive` | `ArchiveAccount` | Valida saldo `0,00 €` (`409`). |
| **02** | `POST /api/accounts/:id/unarchive` | `UnarchiveAccount` | — |
| **02** | `DELETE /api/accounts/:id` | `DeleteAccount` | Bloqueado si `hasHistory` (`409`). |
| **03** | `GET /api/vehicles` | `ListVehicles` | `?search=&type=&institution=&includeArchived=` |
| **03** | `POST /api/vehicles` | `CreateVehicle` | HTTP `201`. |
| **03** | `PATCH /api/vehicles/:id` | `UpdateVehicle` | — |
| **03** | `POST /api/vehicles/:id/archive` | `ArchiveVehicle` | Valida valor `0,00 €` (`409`). |
| **03** | `POST /api/vehicles/:id/unarchive` | `UnarchiveVehicle` | — |
| **03** | `DELETE /api/vehicles/:id` | `DeleteVehicle` | Bloqueado si `hasHistory` (`409`). |
| **04** | `GET /api/transactions` | `ListTransactions` | `?fromDate=&toDate=&type=&accountId=&vehicleId=` |
| **04** | `POST /api/transactions` | `RecordTransaction` | HTTP `201`; atómico (`UnitOfWork`). |
| **04** | `PATCH /api/transactions/:id` | `UpdateTransaction` | Recalcula `yearMonth` si cambia `date`. |
| **04** | `DELETE /api/transactions/:id` | `DeleteTransaction` | HTTP `204`. |
| **05** | `GET /api/monthly-flows` | `GetMonthlyFlows` | `?yearMonth=YYYY-MM` |
| **05** | `GET /api/monthly-flows/history` | `GetMonthlyFlowsHistory` | `?range=6m\|1y\|all` (Gráfica 2). |
| **05** | `PUT /api/monthly-flows/:accountId/:yearMonth` | `UpsertMonthlyFlow` | Devuelve fila actualizada + `warnings[]`. |
| **06** | `GET /api/portfolio` | `GetPortfolioOverview` | `?asOfMonth=YYYY-MM&range=6m\|1y\|all&includeArchived=true\|false` (KPIs + Gráfica 3). |
| **06** | `GET /api/portfolio/:id` | `GetVehicleDetail` | `?asOfMonth=YYYY-MM&range=6m\|1y\|all` (Ficha + Gráfica 4). |
| **06** | `PUT /api/valuations/:vehicleId/:yearMonth` | `UpsertValuation` | Atómico (`UnitOfWork`); sincroniza info en `vehicles`. |
| **06** | `DELETE /api/valuations/:vehicleId/:yearMonth` | `DeleteValuation` | HTTP `204`. |
| **07** | `GET /api/monthly-close/draft` | `GetMonthlyCloseDraft` | `?yearMonth=YYYY-MM` (opcional; si falta, sugiere el siguiente). |
| **07** | `POST /api/monthly-close/preview` | `PreviewMonthlyClose` | Simula cierre + detector erratas ±25% sin escribir en BD. |
| **07** | `PUT /api/monthly-close/draft` | `SaveMonthlyCloseDraft` | Atómico (`isClosed = false`). |
| **07** | `POST /api/monthly-close/execute` | `ExecuteMonthlyClose` | Atómico (`isClosed = true`). |
| **07** | `POST /api/monthly-close/close-empty` | `CloseEmptyMonth` | Atómico; cierra mes saltado sin actividad. |
| **08** | `GET /api/goals` | `GetAnnualGoals` | `?year=2026` |
| **08** | `POST /api/goals` | `CreateGoal` | HTTP `201`. |
| **08** | `PATCH /api/goals/:id` | `UpdateGoal` | — |
| **08** | `DELETE /api/goals/:id` | `DeleteGoal` | HTTP `204`. |
| **09** | `GET /api/dashboard` | `GetDashboardSnapshot` | `?range=6m\|1y\|all` (KPIs + Gráfica 1 + distribución + objetivos). |
| **10** | `GET /api/settings` | `GetSettings` | Devuelve defaults si aún no existe registro. |
| **10** | `PATCH /api/settings` | `UpdateSettings` | — |
| **10** | `GET /api/backup/export` | `ExportBackupJson` | Devuelve JSON `schemaVersion: 1` y actualiza `lastBackupAt`. |
| **10** | `POST /api/backup/preview` | `PreviewBackupImport` | `bodyLimit` específico `10 MB`; valida Zod + FKs sin escribir en BD. |
| **10** | `POST /api/backup/import` | `ImportBackupJson` | `bodyLimit` específico `10 MB`; reemplazo atómico de las 7 tablas (`UnitOfWork`). |
| **10** | `POST /api/settings/demo-data` | `LoadDemoData` | Escenario determinista completo (`UnitOfWork`). |
| **10** | `POST /api/settings/reset` | `ResetAppData` | Borrado total atómico (`UnitOfWork`). |
| **11** | `POST /api/shutdown` | Infraestructura | Cierra HTTP y SQLite limpiamente. |

---

## 6. Contratos de Series Históricas (4 Gráficas Recharts)

Todas las series se calculan en servicios de dominio puros (`src/domain/services/`) y se devuelven ordenadas cronológicamente (`yearMonth` ascendente) sin rellenar ceros anteriores al primer mes con actividad. El selector de rango (`6m` = últimos 6 meses, `1y` = últimos 12 meses, `all` = todo) se aplica sobre `asOfMonth`.

1. **Gráfica 1 — Evolución del Patrimonio Neto (`Spec 09`, en `GET /api/dashboard`):**
   `netWorthHistory: Array<{ yearMonth, liquidityCents, portfolioCents, netWorthCents, isEstimated }>`
2. **Gráfica 2 — Ingresos, Gastos y Ahorro (`Spec 05`, en `GET /api/monthly-flows/history`):**
   `points: Array<{ yearMonth, incomeCents, expenseCents, netSavingsCents, savingsRateRatio, isClosed }>`
3. **Gráfica 3 — Evolución de Cartera (`Spec 06`, en `GET /api/portfolio`):**
   `portfolioHistory: Array<{ yearMonth, totalValueCents, netContributedCents, gainLossCents, gainLossRatio, isEstimated }>`
4. **Gráfica 4 — Histórico del Vehículo (`Spec 06`, en `GET /api/portfolio/:id`):**
   `vehicleHistory: Array<{ yearMonth, totalValueCents, netContributedCents, gainLossCents, gainLossRatio, monthlyChangeCents, isEstimated }>`