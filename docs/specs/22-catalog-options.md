# Spec 22 — Catálogos Configurables de Tipos de Cuenta y Vehículo (`S65`–`S69`)

> **Sesiones asignadas:**
> - `S65` (Parte A1 — Dominio, Esquema SQLite `0009`, Repositorio Drizzle, Casos de Uso CRUD y Endpoints `/api/settings/catalog-options`): `feat(s65-spec22): dominio, persistencia 0009, crud y api de catalogos configurables`
> - `S66` (Parte A2 — Contratos Abiertos `AccountType`/`VehicleType`, Validación en Casos de Uso de Escritura y Etiquetas Dinámicas en Calculadoras e Informes): `feat(s66-spec22): validacion de catalogos en escrituras y etiquetas dinamicas en dominio`
> - `S67` (Parte A3 — Backup `schemaVersion: 8`, Retrocompatibilidad `v1`–`v7`, `BackupIntegrityValidator`, `LoadDemoData` y `ResetAppData`): `feat(s67-spec22): backup v8 retrocompatible, validador de integridad y reset/demo`
> - `S68` (Parte B1 — Capa API UI, Helpers `catalog-labels` y Gestión de Catálogos en Ajustes `/settings`): `feat(s68-spec22): hooks de catalogos y gestion en pantalla de ajustes`
> - `S69` (Parte B2 — Conexión Dinámica en Todas las Pantallas Consumidoras, `Doc-Sync`, `sample-data` `v8` y Playwright E2E): `feat(s69-spec22): selectores dinamicos en toda la ui, doc-sync, sample-data v8 y e2e`
>
> **Referencias visuales (`S68`–`S69`):** `docs/design/design.md` + `docs/design/screens/07-settings.png` (nueva tarjeta `Catálogos de tipos` entre *Preferencias* y *Copia de seguridad*).

---

## 1. Objetivo y alcance

- **Depende de:** `Spec 00` (seguridad OWASP, `sessionAuthMiddleware`, `X-Cierre-Client: web`), `Spec 01` (`DomainError`, `Clock`, `UnitOfWork`), `Spec 02`–`Spec 10` (Cuentas, Vehículos, Objetivos, Dashboard, Ajustes y Backup), `Spec 12`–`Spec 15` (Análisis y Watchlist), `Spec 16` (Cubos), `Spec 20` (Informes) y `Spec 21` (Test de estrés).
- **Objetivo:** Permitir al usuario gestionar desde **Ajustes y Datos (`/settings`)** las opciones de los selectores puramente descriptivos, resolviendo de inmediato la necesidad de disponer de **«Cartera de fondos» (`fund_portfolio`)** y de añadir, renombrar, reordenar u ocultar futuras clasificaciones sin modificar código ni comprometer la integridad histórica:
  1. **Catálogos mantenibles (`catalog_options`):**
     - **`Tipos de cuenta` (`account_type`):** 4 semillas del sistema (`checking` / *Corriente*, `savings` / *Remunerada*, `cash` / *Efectivo*, `broker_cash` / *Efectivo Bróker*) + opciones personalizadas.
     - **`Tipos de vehículo` (`vehicle_type`):** 5 semillas del sistema (`fund` / *Fondo de inversión*, `fund_portfolio` / *Cartera de fondos* [`Cartera`], `etf` / *ETF*, `stock` / *Acción*, `pension_plan` / *Plan de pensiones*) + opciones personalizadas.
     - Los tipos de vehículo aplican automáticamente a **Cartera (`/portfolio`)**, **Objetivos (`vehicle_types`)**, **Análisis histórico (`/analysis`)**, **Watchlist (`/watchlist`)**, **Cubos (`/buckets`)**, **Test de estrés (`/stress-test`)** e **Informes (`/reports`)**.
  2. **Enums que permanecen estrictamente cerrados en código (Anti-Scope):**
     - `TransactionType` (`transfer`, `buy`, `sell`, `switch`), `GoalType`, `GoalScope`, `PatrimonialBucket`, `WatchlistLinkProvider`, `ReturnSource`, `StressTestProxyKey` y el resto de enums con ramificación estructural en calculadoras o reglas contables.
     - El tipo especial **`"index"` (*Índice de referencia*)** en Análisis y Watchlist permanece reservado e inmutable en el sistema (no editable ni ocultable desde Ajustes).

---

## 2. Reglas de negocio, modelo de datos e invariantes

### 2.1 Tabla SQLite `catalog_options` (Migración `0009`, 21 tablas en total)
- Columnas: `id` (`TEXT PK`), `user_id` (`TEXT NOT NULL DEFAULT 'local-user'`), `catalog_type` (`TEXT NOT NULL`: `"account_type" | "vehicle_type"`), `key` (`TEXT NOT NULL`), `label` (`TEXT NOT NULL`), `normalized_label` (`TEXT NOT NULL`), `short_label` (`TEXT NOT NULL`), `sort_order` (`INTEGER NOT NULL DEFAULT 0`), `is_system` (`INTEGER BOOLEAN NOT NULL DEFAULT 0`), `is_active` (`INTEGER BOOLEAN NOT NULL DEFAULT 1`), `created_at` (`TEXT NOT NULL`), `updated_at` (`TEXT NOT NULL`).
- Índices únicos obligatorios:
  - `UNIQUE(user_id, catalog_type, key)`
  - `UNIQUE(user_id, catalog_type, normalized_label)`

### 2.2 Política de semillas, límites, ocultación y borrado
1. **Siembra idempotente:** `ListCatalogOptions`, `ResetAppData`, `LoadDemoData` y la importación de backups `v1`–`v7` garantizan la presencia de las 9 semillas base del sistema (4 de cuenta + 5 de vehículo, incluyendo `fund_portfolio` = *Cartera de fondos* / *Cartera*).
2. **Claves inmutables y seguras (`CatalogKeySchema`):**
   - Formato `^[a-z][a-z0-9_]{1,39}$` (2–40 caracteres, comenzando por letra minúscula); las claves `"index"`, `"liquidity"`, `"all"` y `"unassigned"` están reservadas y prohibidas al crear opciones personalizadas.
   - Al crear una opción personalizada, `key` se genera automáticamente como slug normalizado a partir de `label` (añadiendo sufijo numérico si colisiona con una clave existente) y nunca cambia aunque el usuario renombre `label`.
3. **Límites y unicidad:**
   - Máximo **`30` opciones por catálogo** (`MAX_CATALOG_OPTIONS_PER_TYPE = 30`, error `400 VALIDATION_ERROR` al excederlo).
   - `label`: `1..40` caracteres; `shortLabel`: `1..20` caracteres (opcional en alta; si se omite se deriva de `label`).
   - Unicidad de `normalizedLabel` (NFD + minúsculas + espacios colapsados) por `(userId, catalogType)` → `409 CONFLICT` en duplicados.
4. **Opciones de sistema (`isSystem: true`) vs. personalizadas (`isSystem: false`):**
   - **Renombrar / Reordenar / Ocultar:** permitido tanto en opciones de sistema como personalizadas, garantizando siempre **al menos 1 opción activa (`isActive: true`) por catálogo** (`400 VALIDATION_ERROR` si se intenta ocultar la última activa).
   - **Borrado físico (`DELETE`):**
     - Prohibido en opciones `isSystem: true` (`400 VALIDATION_ERROR`) y si dejase el catálogo sin opciones activas (`400 VALIDATION_ERROR`).
     - En opciones `isSystem: false`, permitido **únicamente cuando `usageCount === 0`** (`409 HISTORY_EXISTS` si tiene uso en `accounts`, `vehicles`, `annual_goals` con `scope = "vehicle_types"`, `analysis_instruments` o `watchlist_instruments`).
5. **Integridad histórica al editar registros con tipos ocultos:**
   - En altas nuevas, solo se admiten claves existentes y activas (`isActive: true`).
   - En ediciones (`UpdateAccount`, `UpdateVehicle`, `UpdateGoal`, `UpdateAnalysisInstrument`, `UpdateWatchlistInstrument`), si el registro ya poseía una clave oculta (`isActive: false`) y el usuario la mantiene, se permite guardar; si cambia a otra clave, la nueva clave debe estar activa. En UI los selectores muestran la opción oculta actual como `«Nombre (Oculto)»`.

### 2.3 Contratos REST (`/api/settings/catalog-options`)
- `GET /api/settings/catalog-options` → `{ accountTypes: CatalogOptionDto[], vehicleTypes: CatalogOptionDto[] }` ordenados por `sortOrder` ascendente con `usageCount` calculado en vivo.
- `POST /api/settings/catalog-options` → HTTP `201`, alta de opción personalizada.
- `PATCH /api/settings/catalog-options/:id` → actualización parcial de `label`, `shortLabel`, `sortOrder` o `isActive`.
- `DELETE /api/settings/catalog-options/:id` → HTTP `200` `{ deleted: true }`, borrado físico protegido.
- Todas las rutas exigen `sessionAuthMiddleware`, validación `Host`/`Origin` + `X-Cierre-Client: web` y `noStoreCacheMiddleware`.

### 2.4 Backup JSON `schemaVersion: 8` (21 tablas)
- `ExportBackupJson` emite `schemaVersion: 8` incluyendo `data.catalogOptions[]` y `DataCountsSchema.catalogOptions`.
- `BackupIntegrityValidator` valida unicidad de `id`, `(catalogType, key)` y `(catalogType, normalizedLabel)`, `≥ 1` opción activa por catálogo, límite máximo de `30` por catálogo y que todas las referencias en `accounts`, `vehicles`, `goals` (`vehicle_types`), `analysisInstruments` y `watchlistInstruments` existan en el catálogo (admitiendo `"index"` en Análisis/Watchlist).
- Retrocompatibilidad completa en `PreviewBackupImport` e `ImportBackupJson` para `v1`–`v7` (autosembrando las 9 opciones base dentro de `UnitOfWork`).

---

## 3. UI y pruebas obligatorias

1. **Ajustes (`/settings`):**
   - Tarjeta `CatalogOptionsCard` con pestañas *Tipos de cuenta* / *Tipos de vehículo*, nota informativa de alcance compartido + protección de *Índice de referencia*, contador `X / 30`, modal de creación/edición con validación Zod, botones subir/bajar, ocultar/mostrar, eliminar (con tooltips explicativos cuando está deshabilitado) y `ConfirmDialog`.
   - 4 estados obligatorios: *Loading* (skeletons), *Empty* (CTA), *Error* (`InlineBanner` + Reintentar) y *Validación Zod*.
   - Mutaciones en `src/ui/api/catalog-options.api.ts` invalidando automáticamente todas las cachés consumidoras (`accounts`, `vehicles`, `portfolio`, `dashboard`, `goals`, `buckets`, `instruments`, `watchlist`, `stress-test`, `reports`).
2. **Pantallas consumidoras conectadas dinámicamente:**
   - `/accounts` (`AccountDrawer`, `AccountCatalogRow`, `MonthlyFlowTableRows`), `/` (`AccountsSummaryCard` + distribución), `/monthly-close` (`Step2AccountFlows`), `/portfolio` y `/portfolio/:id` (`VehicleDrawer`, `PortfolioFiltersBar`, `PortfolioPositionsTable`, `VehicleDetailHeader`), `/goals` (`GoalModal` ámbito `vehicle_types`), `/analysis` y `/analysis/:id` (`InstrumentFormDrawer`, tabla comparativa, batch drawer, header), `/watchlist` y `/watchlist/:id` (`WatchlistFormDrawer`, `WatchlistCatalogFiltersRow`, tabla comparativa, header), `/buckets` (`bucket-styles`, filas expandidas y asignación masiva), `/stress-test` (tablas sensibilidad/crisis y drawer de supuestos) y `/reports/executive/print` (tablas cuentas y vehículos).
3. **Cobertura de pruebas y datos sintéticos:**
   - Unitarios de dominio (`CatalogOption.test.ts`, `BackupIntegrityValidator.catalog-options.test.ts`) y formateadores (`catalog-labels.test.ts`).
   - Integración contra SQLite `:memory:` con migraciones `0000`–`0009` (`DrizzleCatalogOptionRepository.test.ts`, `catalog-options.use-case.test.ts`, `backup-v8-catalog-options.use-case.test.ts`, `settings.catalog-options.test.ts`).
   - Tests UI (`catalog-options.api.test.tsx`, `CatalogOptionsCard.test.tsx`, `VehicleDrawer.test.tsx`, `GoalModal.test.tsx`).
   - Sincronización `sample-data` (`schemaVersion: 8`, validado con `pnpm run sample-data:validate`).
   - Test Playwright E2E `e2e/catalog-options.spec.ts` cubriendo creación, uso transversal, renombrado, ocultación y round-trip Backup `v8` + Reset `BORRAR`.
