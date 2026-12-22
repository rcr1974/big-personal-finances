# Spec 15 — Watchlist: Detalle Mensual, CSV (Investing/Yahoo), Copia Atómica a Análisis, Backup v3 y E2E (`S35`–`S37`)

> **Sesiones asignadas:**
> - `S35` (Parte A1 — Backend Series Mensuales Watchlist, CSV Yahoo/Investing y Copia Atómica a Análisis): `feat(s35-spec15): series mensuales watchlist, csv yahoo y copia atomica a analisis`
> - `S36` (Parte A2 — Backend Integración Spec 10: Backup `schemaVersion: 3`, Reset y Demo Data): `feat(s36-spec15): backup v3 retrocompatible, reset y datos demo con watchlist`
> - `S37` (Parte B — Frontend Promoción Mensual/CSV, `/watchlist/:id`, Modal Copia y E2E Playwright): `feat(s37-spec15): detalle watchlist, copia a analisis, csv y e2e`
> **Referencias visuales (`S37`):** `docs/design/design.md` (secciones 2, 3, 5, 6, 7 y 8) + `docs/design/screens/12-watchlist-detail-and-copy.png`, `docs/design/screens/10-import-csv-instrument-analisis.png`, `docs/design/screens/09-mensual-instrument-analysis.png`.
>
> **Nota de alcance visual:** `12-watchlist-detail-and-copy.png` sirve como referencia de composición para la tarjeta dossier enriquecida (ISIN, Ticker, Morningstar ID, Gestora, TER, Benchmark, Descripción, Notas, Etiquetas y Enlaces externos `↗`), la cabecera con badge `En cartera` y el modal *«Copiar histórico a Análisis»*. Por coherencia estricta con la Spec 13, los 4 KPIs de `/watchlist/:id` son **`CAGR (años con datos)`**, **`Mejor año`**, **`Peor año`** y **`Años positivos`** (omitiendo `Máximo Drawdown`).

---

## 1. Objetivo y dependencias

- **Depende de:** `Spec 14` (`watchlist_instruments`, `watchlist_links`, `watchlist_tags`, `watchlist_annual_returns`, `/watchlist`), `Spec 13` (`InstrumentCsvParser`, `ReturnMath`, Regla 2B, `Backup v2`) y `Spec 11` (runtime único + Playwright E2E).
- **Objetivo:** Completar el módulo de Watchlist con granularidad mensual, importación CSV offline (Investing.com + Yahoo Finance `Adj Close` + genérico/anual), traspaso/copia atómica hacia Análisis de Cartera, respaldo íntegro en Backup JSON y verificación E2E:
  1. **Series mensuales en Watchlist (`watchlist_monthly_returns`):** espejo exacto de `instrument_monthly_returns` con derivación automática de `% var.` desde `close_price` (`BigInt` en `ReturnMath`) y precedencia **Regla 2B** (anual explícito > compuesto 12m > `N/D`).
  2. **Ampliación de `InstrumentCsvParser` (Yahoo Finance `Adj Close`):** reconocimiento de columnas `Adj Close` / `Adjusted Close` / `Cierre ajustado` (priorizándolas sobre `Close` cuando ambas coexisten en un CSV estándar de Yahoo Finance), manteniendo 100 % cero `parseFloat` y flujo en 2 fases (`preview` sin escritura → `apply` atómico).
  3. **Botón y caso de uso «Copiar histórico a Análisis» (`POST /api/watchlist/:id/copy-to-analysis`):**
     - Permite copiar las series anuales y mensuales de un instrumento de Watchlist hacia el análisis de un vehículo que el usuario tiene en Cartera (`vehicles`), dentro de una transacción atómica `UnitOfWork`, con política de conflictos configurable (`overwrite_conflicts`, `skip_conflicts`, `replace_all`) y **sin borrar nunca** el instrumento de la Watchlist.
  4. **Backup JSON `schemaVersion: 3`, Reset y Demo Data (Spec 10):**
     - Exportación `schemaVersion: 3` con las **15 tablas**; importación retrocompatible aceptando `schemaVersion: 1`, `2` y `3`.
     - `ResetAppData` borra las 15 tablas y re-siembra `MSCI World` en Análisis y Watchlist.
     - `DemoDataBuilder` añade un escenario Watchlist completo (`MSCI World`, índice adicional `S&P 500 EUR` y 3 instrumentos con fichas enriquecidas, enlaces `https://`, etiquetas y series anuales/mensuales).
  5. **Pantalla detalle `/watchlist/:id` (`12-watchlist-detail-and-copy.png`) + Promoción UI + E2E Playwright (`e2e/watchlist.spec.ts`):**
     - Promoción de `MonthlyYearChart`, `MonthlyMatrixTable`, `ManualReturnsDrawer` y `CsvImportDialog` a `src/ui/components/domain/historical/`.
     - Tarjeta dossier completa con enlaces externos seguros (`target="_blank" rel="noopener noreferrer"`), 4 KPIs, Gráfica 7 mensual, Matriz mensual, modal `CopyToAnalysisDialog` y botón `Importar CSV` en `/watchlist` y `/watchlist/:id`.

---

## 2. Reglas de negocio e invariantes

1. **Datos mensuales (`watchlist_monthly_returns`) y Regla 2B:**
   - Mismos invariantes que `Spec 13`: `close_price` (`TEXT` decimal positivo, máx. 6 decimales), `return_bps` (`INTEGER`, `-10000..1000000`), al menos uno no nulo (`ValidationError` `400`).
   - Precedencia **Regla 2B** compartida vía `InstrumentAnalyticsCalculator` en `GetWatchlistComparison` y `GetWatchlistDetail`: anual explícito > compuesto exacto de 12 meses completos > `N/D` (`missing`).
2. **Parser CSV (`InstrumentCsvParser`) con soporte `Adj Close` (Yahoo Finance):**
   - Si las cabeceras incluyen `Adj Close` / `Adjusted Close` / `Cierre ajustado` junto a `Close`, `InstrumentCsvParser` selecciona la columna `Adj Close` como precio de cierre (`closePrice`) para reflejar correctamente dividendos/splits.
   - Mantiene todos los límites OWASP existentes: máximo `5.000` filas de datos, `bodyLimit` global de `1 MB`, cero `parseFloat`, detección automática de formato (`investing_monthly`, `generic_monthly`, `annual`) y filas `N/D` ignoradas (`ignored_empty`).
3. **Copia atómica «Copiar histórico a Análisis» (`CopyWatchlistToAnalysis`):**
   - Disponible únicamente para instrumentos de Watchlist que **no sean índice/benchmark** (`type === "index"` o `isBenchmark === true` → `ConflictError` `409`).
   - Valida existencia del instrumento de Watchlist (`NotFoundError` `404`) y existencia de `targetVehicleId` en `vehicles` del usuario (`NotFoundError` `404`).
   - Ejecuta toda la operación dentro de `unitOfWork.run(async (repos) => ...)`:
     1. Busca si existe ya un registro en `analysis_instruments` con `linked_vehicle_id = targetVehicleId`.
        - Si no existe, lo crea usando `name = vehicle.name`, `isinOrTicker = vehicle.isinOrTicker ?? watchlist.isin ?? watchlist.ticker`, `type = vehicle.type`, `linkedVehicleId = vehicle.id`, `isBenchmark = false`, `benchmarkKey = null`.
     2. Copia las filas de `watchlist_annual_returns` hacia `instrument_annual_returns` y las de `watchlist_monthly_returns` hacia `instrument_monthly_returns` según `conflictPolicy`:
        - `overwrite_conflicts` *(defecto)*: inserta los periodos nuevos y sobrescribe los existentes en Análisis.
        - `skip_conflicts`: inserta solo periodos ausentes en Análisis y contabiliza los omitidos.
        - `replace_all`: borra previamente las series anual y mensual del instrumento destino en Análisis y copia íntegras las de Watchlist.
     3. Si `linkVehicle` es `true` (por defecto) y `watchlist.linkedVehicleId !== targetVehicleId`, actualiza `watchlist_instruments.linked_vehicle_id = targetVehicleId` para reflejar el badge informativo **`En cartera`**.
     4. **Preservación estricta en Watchlist:** jamás elimina el instrumento ni sus retornos de Watchlist; el usuario decide manualmente cuándo retirarlo.
   - En frontend (`CopyToAnalysisDialog`):
     - Preselecciona `matchedVehicleId` (por `linkedVehicleId` o coincidencia de ISIN) mostrando un aviso discreto *"Coincidencia detectada con vehículo en Cartera"*; permite cambiar a otro vehículo de Cartera si hay varios.
     - Si el usuario no tiene ningún vehículo en Cartera (`vehicles.length === 0`), el botón se muestra deshabilitado con explicación clara.
4. **Evolución de Backup JSON (`schemaVersion: 3`), Reset y Demo Data (Spec 10):**
   - `ExportBackupJson` emite `schemaVersion: 3` incluyendo las **15 tablas** (`watchlistInstruments`, `watchlistLinks`, `watchlistTags`, `watchlistAnnualReturns`, `watchlistMonthlyReturns` añadidas a `data`).
   - `PreviewBackupImport` e `ImportBackupJson` soportan unión discriminada **`v1 | v2 | v3`**:
     - `schemaVersion: 1`: reemplaza las 7 tablas patrimoniales y asegura `MSCI World` en Análisis y en Watchlist.
     - `schemaVersion: 2`: reemplaza las 10 tablas (patrimonio + análisis) y asegura `MSCI World` en Watchlist.
     - `schemaVersion: 3`: valida integridad referencial completa en `BackupIntegrityValidator` (FKs `instrumentId`, `benchmarkInstrumentId`, `linkedVehicleId`, unicidades, `terBps`, `SafeHttpsUrlSchema`, tope 10 enlaces / 15 tags, invariante mensual) y reemplaza atómicamente las 15 tablas en `UnitOfWork`.
   - `DataCountsSchema` incorpora `watchlistInstruments`, `watchlistLinks`, `watchlistTags`, `watchlistAnnualReturns` y `watchlistMonthlyReturns`.
   - `ResetAppData` borra todos los datos atómicamente y re-siembra `MSCI World (EUR, Acumulación)` tanto en Análisis como en Watchlist.
   - `DemoDataBuilder` añade a la demo: `MSCI World` + índice adicional `S&P 500 (EUR, Acumulación)` + 3 instrumentos en Watchlist (un fondo global coincidente por ISIN con un vehículo de Cartera para demostrar el flujo *"En cartera"* + *"Copiar a Análisis"*, un ETF/fondo con histórico mensual 2024–2026 y un fondo *quality* solo anual), con ISIN, Morningstar ID, gestora, TER, descripción, notas, etiquetas y enlaces `https://` a Morningstar/Finect/JustETF.

---

## 3. Esquema SQLite y Contratos Compartidos Adicionales

### 3.1 Nueva tabla en `schema.ts` (+ migración Drizzle `0004_*`)

- **`watchlist_monthly_returns`:** `id`, `user_id`, `instrument_id` (`FK -> watchlist_instruments(id) ON DELETE CASCADE`), `year_month` (`YYYY-MM`), `close_price` (`TEXT NULL`), `return_bps` (`INTEGER NULL`), `source` (`ReturnSource`), `updated_at`. Índice único: `UNIQUE(user_id, instrument_id, year_month)`.

### 3.2 Ampliación de `src/shared/contracts/watchlist.contract.ts`

```ts
export const WatchlistDetailResponseSchema = z.object({
  instrument: WatchlistInstrumentDtoSchema,
  availableYears: z.array(AnalysisYearSchema),
  selectedYear: AnalysisYearSchema.nullable(),
  yearRows: z.array(InstrumentDetailYearRowSchema),
  selectedYearSeries: z.array(MonthlyCellDtoSchema),
  summary: InstrumentComparisonSummarySchema,
});

export const CopyWatchlistToAnalysisInputSchema = z.object({
  targetVehicleId: z.string().uuid("Identificador de vehículo no válido"),
  conflictPolicy: CsvConflictPolicySchema.default("overwrite_conflicts"),
  linkVehicle: z.boolean().default(true),
});

export const CopyWatchlistToAnalysisResponseSchema = z.object({
  analysisInstrumentId: z.string().uuid(),
  analysisInstrumentCreated: z.boolean(),
  annualCopiedCount: z.number().int().min(0),
  annualSkippedCount: z.number().int().min(0),
  monthlyCopiedCount: z.number().int().min(0),
  monthlySkippedCount: z.number().int().min(0),
});
```

*(Reutiliza `UpsertMonthlyReturnsInputSchema`, `CsvImportPreviewInputSchema`, `CsvImportApplyInputSchema`, `CsvImportPreviewResponseSchema`, `CsvImportApplyResponseSchema`, `InstrumentDetailQuerySchema`, `MonthlyCellDtoSchema` e `InstrumentDetailYearRowSchema` desde `instruments.contract.ts` sin duplicar esquemas).*

### 3.3 Ampliación de `src/shared/contracts/backup.contract.ts` y `settings.contract.ts`

- Añadir `BackupWatchlistInstrumentSchema`, `BackupWatchlistLinkSchema`, `BackupWatchlistTagSchema`, `BackupWatchlistAnnualReturnSchema`, `BackupWatchlistMonthlyReturnSchema` y `BackupFileV3Schema` (`schemaVersion: z.literal(3)`).
- Actualizar `BackupFileSchema = z.discriminatedUnion("schemaVersion", [BackupFileV1Schema, BackupFileV2Schema, BackupFileV3Schema])`.
- Añadir los 5 contadores de Watchlist en `DataCountsSchema`.

---

## 4. Plan por sesiones (`S35`–`S37`)

### Sesión `S35` — Backend A1: Series Mensuales Watchlist, CSV Yahoo/Investing y Copia Atómica a Análisis
- **Shared:** ampliación de `watchlist.contract.ts` (`WatchlistDetailResponseSchema`, `CopyWatchlistToAnalysisInputSchema`, `CopyWatchlistToAnalysisResponseSchema`).
- **Domain:** entidad `WatchlistMonthlyReturn`, puerto `WatchlistMonthlyReturnRepository` en `repositories.ts` y `UnitOfWork.ts`, y extensión `Adj Close` en `InstrumentCsvParser`.
- **Infrastructure:** tabla `watchlist_monthly_returns` en `schema.ts` + migración Drizzle `0004_*`, `DrizzleWatchlistMonthlyReturnRepository`, registro en `container.ts` y nuevas rutas en `watchlist.routes.ts`.
- **Application + HTTP:** `GetWatchlistDetail`, `UpsertWatchlistMonthlyReturns`, `DeleteWatchlistMonthlyReturn`, `PreviewWatchlistCsvImport`, `ImportWatchlistCsv`, `CopyWatchlistToAnalysis` y actualización de `GetWatchlistComparison` para aplicar Regla 2B sobre series mensuales.

### Sesión `S36` — Backend A2: Backup `schemaVersion: 3`, Reset y Demo Data (Spec 10)
- **Shared:** `BackupFileV3Schema` (unión `v1 | v2 | v3`) y ampliación de `DataCountsSchema`.
- **Domain:** actualización de `BackupIntegrityValidator` (15 tablas, FKs, unicidades, `SafeHttpsUrlSchema`, límites de enlaces/tags) y `DemoDataBuilder` (escenario Watchlist demo completo).
- **Application:** actualización de `ExportBackupJson`, `PreviewBackupImport`, `ImportBackupJson`, `ResetAppData` y `LoadDemoData`.
- **UI menor:** actualizar resumen de contadores en `SettingsPage` para incluir el bloque de Watchlist.

### Sesión `S37` — Frontend B + E2E: Promoción Mensual/CSV, `/watchlist/:id`, Modal Copia y Playwright
- **Promoción Nivel 2b (`src/ui/components/domain/historical/`):**
  - Promover `MonthlyYearChart.tsx`, `MonthlyMatrixTable.tsx`, `ManualReturnsDrawer.tsx` y `CsvImportDialog.tsx` (aceptando callbacks/adaptadores `onPreviewCsv` y `onApplyCsv` + lista de instrumentos destino) desde `src/ui/features/analysis/`.
  - Actualizar `src/ui/features/analysis/` para consumir los componentes promovidos.
- **Integración en `/watchlist`:** activar botón `Importar CSV` en cabecera, nombre de instrumento clickable hacia `/watchlist/:id`, y acciones `Ver ficha completa`, `Copiar histórico a Análisis`, `Editar mensuales` e `Importar CSV` en el menú `⋯`.
- **Feature `src/ui/features/watchlist/`:**
  - `WatchlistDetailPage.tsx` (`/watchlist/:id`, `12-watchlist-detail-and-copy.png`): breadcrumb `← Volver a Watchlist`, cabecera con badges de tipo y `En cartera`, botones `Copiar a Análisis`, `Editar ficha`, `Editar históricos` e `Importar CSV`, tarjeta dossier completa (`WatchlistDossierCard.tsx` con ISIN, Ticker, Morningstar ID, Gestora, TER, Benchmark, Descripción, Notas, Etiquetas y Enlaces externos `target="_blank" rel="noopener noreferrer"`), 4 `KpiCard` (`CAGR`, `Mejor año`, `Peor año`, `Años positivos`), `MonthlyYearChart` (Gráfica 7) y `MonthlyMatrixTable`.
  - `CopyToAnalysisDialog.tsx`: selector de vehículo de Cartera con preselección automática (`matchedVehicleId`), banner informativo de preservación en Watchlist, selector de `conflictPolicy` (3 tarjetas radio) y confirmación atómica con invalidación de caché de `["instruments"]` y `["watchlist"]`.
  - Registrar ruta `/watchlist/:id` en `App.tsx`.
- **E2E (`e2e/watchlist.spec.ts`):** flujo completo sobre build real: verificar MSCI World en Watchlist, crear instrumento con ISIN/Morningstar ID/TER/etiquetas/enlaces `https://` (verificando rechazo de URL insegura), cargar datos anuales y CSV mensual (Investing/Yahoo), filtrar por etiqueta/tipo, abrir `/watchlist/:id` y ejecutar **"Copiar histórico a Análisis"** hacia un vehículo en Cartera comprobando que aparece en `/analysis` y permanece en `/watchlist`, comprobar que `/analysis` solo permite vehículos de Cartera o índices, verificar roundtrip Backup `v3` y confirmar aislamiento patrimonial.

---

## 5. Plan TDD

- **Unitarios (`domain/`):**
  - `InstrumentCsvParser`: CSV estilo Yahoo Finance (`Date,Open,High,Low,Close,Adj Close,Volume`) priorizando `Adj Close` sin `parseFloat`.
  - `BackupIntegrityValidator`: retrocompatibilidad `v1` y `v2`, validación estricta `v3` (FKs Watchlist, `benchmarkInstrumentId`, URLs no-`https`, >10 enlaces, >15 tags, duplicados).
- **Integración SQLite `:memory:` (con migraciones reales Drizzle):**
  - `UpsertWatchlistMonthlyReturns` (con `deletions` y Regla 2B reflejada en `GetWatchlistComparison` y `GetWatchlistDetail`), `PreviewWatchlistCsvImport` sin escritura e `ImportWatchlistCsv` atómico con 3 políticas de conflicto.
  - `CopyWatchlistToAnalysis`: creación automática de `analysis_instruments` si no existía, reutilización si ya existía, las 3 políticas (`overwrite_conflicts`, `skip_conflicts`, `replace_all`), rollback atómico ante error, bloqueo `409` para índices/benchmarks, preservación íntegra en Watchlist y actualización opcional de `linkedVehicleId`.
  - Backup `v1` / `v2` / `v3` roundtrip, `ResetAppData` (re-siembra MSCI World en Análisis y Watchlist) y `LoadDemoData`.
- **UI (Testing Library) + E2E (Playwright):**
  - `WatchlistDetailPage` + `WatchlistDossierCard` (enlaces `rel="noopener noreferrer"`, `N/D`, 4 estados), `CopyToAnalysisDialog` (preselección, deshabilitado sin vehículos en Cartera, políticas) y `e2e/watchlist.spec.ts`.
