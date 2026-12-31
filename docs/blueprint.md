# Blueprint Técnico y Glosario Único (`docs/blueprint.md`)

> **Regla para agentes de IA:** Prohibido renombrar tablas, columnas, enums, códigos de error o rutas base definidos en este documento. Cualquier Spec (`00`–`26` y futuras) debe alinearse 1:1 con este glosario.
> **Lectura selectiva (presupuesto de tokens):** Usa el índice siguiente con `StartLine`/`EndLine` para leer únicamente la sección necesaria para la sesión activa.

### Índice Rápido de Navegación
| Sección | Contenido | Líneas aprox. |
|---|---|---|
| **1. Roadmap de Specs (`S01`–`S91`)** | Mapa de las 27 Specs, sesiones y capturas Stitch | `L18–L56` |
| **2. Convenciones Globales** | UUID, `user_id`, `*_cents`, `*_bps`, `*Hundredths`, fechas y booleanos | `L57–L71` |
| **3. Glosario de las 24 Tablas SQLite** | `accounts` (`3.1`) → `market_fund_monthly_quotes` (`3.24`) | `L72–L521` |
| **4. Enums Cerrados, Catálogos Configurables y Etiquetas UI** | Enums cerrados, catálogos dinámicos (`account_type`, `vehicle_type`) y etiquetas `es-ES` | `L522–L590` |
| **5. Contratos Base de API REST** | `ApiErrorSchema` (`5.1`) y mapa de endpoints (`5.2`) | `L591–L725` |
| **6. Contratos de Series Históricas** | Las 19 gráficas Recharts y contratos de series | `L726–fin` |

---

## 1. Roadmap de las 27 Specs y Plan de Sesiones Híbridas (`S01`–`S91`)

Cada Spec se construye como un **corte vertical** (Contrato Zod → Backend + Tests → Frontend conectado a la API real, o corte SPA tipado cuando no requiere persistencia como `Spec 26`). Las Specs `04`, `06`, `07`, `10`, `12`, `13`, `14`, `15`, `16`, `17`, `18`, `19`, `20`, `21`, `22`, `23`, `24`, `25` y `26` aíslan sus responsabilidades en subsesiones acotadas para facilitar la auditoría y el cumplimiento Clean Code.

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
| **12** | `12-instrument-analysis.md` | `S26` (A1), `S27` (A2), `S28` (B) | **A1:** Catálogo análisis + semilla MSCI World EUR (`2001–2025`). **A2:** Motor anual (`bps`, `N/D`, Base 100), carga batch `+ Añadir año` y comparador. **B:** `/analysis` (tabla Excel, popover inline, Gráficas 5 y 6). | `08-instrument-analysis.png` |
| **13** | `13-instrument-monthly-and-csv.md` | `S29` (A1), `S30` (A2), `S31` (B) | **A1:** Series mensuales (`Último` / `% var.`), precedencia `2B`, parser CSV Investing.com con autodetección y detalle. **A2:** Backup `schemaVersion: 2`, Reset y Demo. **B:** `/analysis/:id` (matriz mensual, Gráfica 7), modal CSV con ayuda de formato y E2E. | `09-mensual-instrument-analysis.png`, `10-import-csv-instrument-analisis.png` |
| **14** | `14-watchlist-core.md` | `S32` (A1), `S33` (A2), `S34` (B) | **A1:** 4 tablas Watchlist desacopladas (`watchlist_instruments`, `watchlist_links`, `watchlist_tags`, `watchlist_annual_returns`), semilla MSCI World, ficha enriquecida (ISIN, Morningstar ID, TER, URLs `https://`, tags) y acotación de `/analysis` a Cartera + índices. **A2:** Motor comparador anual Watchlist, filtros y carga batch. **B:** Promoción UI `domain/historical/`, ajuste `/analysis` y `/watchlist` (`WatchlistFormDrawer`). | `11-watchlist-overview.png`, `13-watchlist-form-drawer.png`, `08-instrument-analysis.png` |
| **15** | `15-watchlist-monthly-and-sync.md` | `S35` (A1), `S36` (A2), `S37` (B) | **A1:** `watchlist_monthly_returns`, soporte `Adj Close` (Yahoo Finance) en parser CSV, CSV 2 fases y copia atómica `POST /api/watchlist/:id/copy-to-analysis`. **A2:** Backup `schemaVersion: 3` (15 tablas, retrocompatible `v1`/`v2`), Reset y Demo con Watchlist. **B:** Promoción mensual/CSV a `domain/historical/`, `/watchlist/:id`, modal copia a Análisis y E2E Playwright. | `12-watchlist-detail-and-copy.png`, `10-import-csv-instrument-analisis.png`, `09-mensual-instrument-analysis.png` |
| **16** | `16-patrimonial-buckets.md` | `S38` (A1), `S39` (A2), `S40` (B) | **A1:** `bucket_key` + `kid_risk_level` (`0–7`) en `accounts`/`vehicles`, tabla `bucket_targets`, `UpdateBucketTargets` (`Σ = 100%`) y `BulkAssignBuckets`. **A2:** Motor `BucketsCalculator` (estado, rebalanceo, KID ponderado, tabla anual YTD + histórico Modified Dietz en `BigInt`), `GET /api/buckets`, Backup `schemaVersion: 4` (16 tablas, retrocompatible `v1`/`v2`/`v3`), Reset y Demo. **B:** `KidRiskSelector` Nivel 2a, `/buckets` (4 KPIs, tabla expandible, Gráfica 8, tabla anual, drawers objetivos/asignación), formularios Cuentas/Vehículos y E2E Playwright. | `14-patrimonial-buckets.png`, `15-bucket-targets-drawer.png`, `16-bucket-assign-and-kid-drawer.png` |
| **17** | `17-yahoo-finance-market-data.md` | `S41` (A1), `S42` (A2), `S43` (B) | **A1:** Columna `yahoo_ticker` en `vehicles`/`analysis_instruments`/`watchlist_instruments`, `ReturnSource += yahoo_finance`, puerto `MarketDataProvider`, `MarketHistoryAggregator` (último día hábil, `BigInt`, conflictos, control EUR) y adaptador `yahoo-finance2` v4.1.0 + `FakeMarketDataProvider`. **A2:** Casos de uso `Preview/Apply` rango y lote mensual, `/api/market-data/yahoo/*`, Backup `schemaVersion: 5` (retrocompatible `v1`–`v4`), Demo y `sample-data`. **B:** Separación ISIN (tablas) vs. Ticker Yahoo (formularios/detalles), modal `YahooMarketDataDialog` Nivel 2b, Doc-Sync y E2E Playwright. | `17-yahoo-range-import.png`, `18-yahoo-monthly-batch.png` |
| **18** | `18-quantitative-analytics-and-ticker-search.md` | `S44` (A1), `S45` (A2), `S46` (A3), `S47` (B1), `S48` (B2) | **A1:** Buscador asistido `GET /api/market-data/yahoo/search` (`MarketDataProvider.searchSymbols` + `YahooSymbolRanker` priorizando EUR/bolsas europeas). **A2:** Motor cuantitativo puro en memoria (`MonthlyReturnSeriesResolver`, `DrawdownCalculator`, `MarketRegimeDetector`, `RiskMetricsCalculator`, `BenchmarkRegressionCalculator`, `RollingReturnsCalculator`, `CorrelationMatrixCalculator`, `QuantitativeAnalyticsFacade`). **A3:** Casos de uso y endpoints `*/analytics` + `sample-data` 5 años con series mensuales y crisis. **B1:** `YahooTickerSearchPopover` Nivel 2b y pestaña «Riesgo y Benchmark» (Gráficas 9 y 10). **B2:** Pestaña «Correlación y Rolling» (Gráficas 11 y 12), pestaña «Análisis cuantitativo» en detalle, Doc-Sync y E2E Playwright. | `19-analysis-risk-benchmark.png`, `20-analysis-correlation-rolling.png`, `21-instrument-detail-quantitative.png`, `22-yahoo-ticker-search.png` |
| **19** | `19-yahoo-enrichment-xray-dividends.md` | `S49` (A1), `S50` (A2), `S51` (A3), `S52` (B1), `S53` (B2), `S54` (B3) | **A1:** Migración `0007_*` (4 columnas enriquecidas en `watchlist_instruments` + tablas `instrument_xray_snapshots` y `instrument_dividend_snapshots`), Backup `schemaVersion: 6` (18 tablas, retrocompatible `v1`–`v5`) y ampliación de `MarketDataProvider` (`fetchInstrumentSummary`, `fetchDividendAndSplitEvents`, `priceMode: "raw"`). **A2:** Autocompletado Watchlist en 2 fases (`WatchlistProfileEnricher`) y sugerencias solo-lectura en `/monthly-close` (`MonthlyCloseValuationSuggester` en `BigInt`, filtro estricto `EUR`, precio `close`). **A3:** X-Ray individual (`XRayCoverageEvaluator`), Detector de solapamiento (`XRayOverlapCalculator` ponderado/equitativo), Dividendos/Splits (`DividendAnalyticsCalculator`), `CopyWatchlistToAnalysis`, Demo y `sample-data` `v6`. **B1:** `WatchlistYahooProfileDialog` + `MonthlyCloseYahooSuggestDialog` en Paso 3. **B2:** Detalle 4 pestañas «Radiografía (X-Ray)» (Gráfica 13) + «Dividendos y splits» (Gráfica 14). **B3:** 4.ª pestaña «Solapamiento (X-Ray)» en `/analysis` y `/watchlist`, Doc-Sync y E2E Playwright. | `23-watchlist-yahoo-profile-enrich.png`, `24-instrument-xray.png`, `25-instrument-dividends-splits.png`, `26-xray-overlap-detector.png`, `27-monthly-close-yahoo-suggest.png` |
| **20** | `20-reports-and-export.md` | `S55` (A1), `S56` (A2), `S57` (B1), `S58` (B2) | **A1:** Contratos `reports.contract.ts`, `ExecutiveReportBuilder` puro (reutilizando `BalanceCalculator`, `PortfolioCalculator`, `DistributionCalculator`, `BucketsCalculator` y `GoalCalculator`), `GetReportsMetadata`, `GetExecutiveReport` y endpoints `GET /api/reports/metadata` + `GET /api/reports/executive` (bucket rate-limit `reports` 30 req/min). **A2:** Puerto `SpreadsheetGenerator` (celdas tipadas), `LedgerWorkbookBuilder` (8 pestañas), adaptador `WriteExcelSpreadsheetGenerator` (`write-excel-file/node` con defensa OWASP CWE-1236) y `GET /api/reports/ledger.xlsx`. **B1:** `apiDownloadBlob` autenticado, 9.º enlace **Informes** (`/reports`) en `AppShell` con configurador de 4 presets/4 bloques y descarga Excel. **B2:** Vista imprimible A4 `/reports/executive/print` fuera de `AppShell` (`@page` / `@media print`, gráficas Recharts estáticas), Doc-Sync y E2E Playwright. | `28-reports-overview.png`, `29-reports-executive-print.png` |
| **21** | `21-stress-test.md` | `S59` (A1), `S60` (A2), `S61` (A3), `S62` (B1), `S63` (B2), `S64` (B3) | **A1:** Migración `0008_*` (`stress_test_assumptions`, `stress_test_custom_crises`), entidades, contratos Zod, repositorios Drizzle, Backup `schemaVersion: 7` (20 tablas, retrocompatible `v1`–`v6`), Demo y `sample-data`. **A2:** Motor puro `StressTestCalculator` en `BigInt` (6 proxies EUR, 4 crisis curadas EUR, cascada 3 niveles `Dato real → Proxy → Manual`, colchón de liquidez). **A3:** 6 casos de uso, módulo DI y rutas `/api/stress-test/*` (100 % local/offline). **B1:** 10.º enlace **Test de estrés** (`/stress-test`) y pestaña «Sensibilidad a caídas» (Gráficas 15 y 16 + desglose vehículo a vehículo). **B2:** Pestaña «Replay de crisis históricas» (Gráfica 17, comparador MSCI World EUR / 60-40 EUR y tabla resumen). **B3:** `StressTestAssumptionDrawer`, `CustomCrisisDialog` (guía 4 pasos y validación estricta `10/10`), Doc-Sync y E2E Playwright. | `30-stress-test-sensitivity.png`, `31-stress-test-crisis-replay.png`, `32-stress-test-assumption-drawer-1.png`, `32-stress-test-assumption-drawer-2.png`, `33-stress-test-custom-crisis-drawer.png` |
| **22** | `22-catalog-options.md` | `S65` (A1), `S66` (A2), `S67` (A3), `S68` (B1), `S69` (B2) | **A1:** Migración `0009_*` (`catalog_options`, 21 tablas), 9 semillas sistema (incl. `fund_portfolio` = *Cartera de fondos*), CRUD y rutas `/api/settings/catalog-options`. **A2:** Contratos abiertos `AccountType`/`VehicleType`, validación en casos de uso de escritura (manteniendo `"index"` reservado) y etiquetas dinámicas en calculadoras e informes. **A3:** Backup `schemaVersion: 8` retrocompatible `v1`–`v7`, `BackupIntegrityValidator`, Demo y Reset. **B1:** `catalog-options.api.ts`, `catalog-labels.ts` y tarjeta `Catálogos de tipos` en `/settings`. **B2:** Conexión dinámica en todas las pantallas consumidoras, Doc-Sync, `sample-data` `v8` y E2E `catalog-options.spec.ts`. | `07-settings.png` |
| **23** | `23-retirement-plan.md` | `S70` (A1), `S71` (A2), `S72` (A3), `S73` (B1), `S74` (B2), `S75` (B3) | **A1:** Migración `0010_*` (`retirement_scenarios`, 22 tablas), entidades, contratos Zod, repositorio Drizzle, Backup `schemaVersion: 9` (retrocompatible `v1`–`v8`), Demo, Reset y `sample-data` `v9`. **A2:** Motor puro `RetirementProjectionCalculator` en euros constantes, presets derivados de cubos, fiscalidad del `19%` sobre plusvalía estimada, 3 palancas de corrección y `PensionConverter` (`14→12` pagas en `BigInt`). **A3:** `RetirementStressSimulator` (Monte Carlo determinista `Mulberry32` + Box-Muller, `1.500` iteraciones), 7 casos de uso, módulo DI y rutas `/api/retirement/*`. **B1:** 11.º enlace **Plan de jubilación** (`/retirement`), Capas 1–2, comparador A vs. B, diagnóstico, 4 KPIs y Gráfica 18. **B2:** Capa 3 (Eventos puente con 4 plantillas rápidas + Ajustes avanzados), bloque Monte Carlo (Gráfica 19), tabla anual y `RetirementHelpDrawer` con conversor `14→12`. **B3:** Vista imprimible A4 `/retirement/print` fuera de `AppShell`, Doc-Sync y E2E `retirement-plan.spec.ts`. | `34-retirement-plan-overview.png`, `35-retirement-bridge-events-and-stress.png`, `36-retirement-help-drawer.png`, `37-retirement-print-a4.png` |
| **24** | `24-xray-manual-composition.md` | `S76` (A1), `S77` (A2), `S78` (A3), `S79` (B1), `S80` (B2), `S81` (B3) | **A1:** Migración `0011_*` en `instrument_xray_snapshots` (fuente única de verdad `scope = "vehicle"`, `vehicle_id`, `yahoo_ticker`/`fetched_at` nullable, `asset_allocation_source`, `sector_weights_source`, hasta `50` holdings con `source`/`yahooWeightBps`) y Backup `schemaVersion: 10` (retrocompatible `v1`–`v9`). **A2:** Parser puro de pegado rápido (`xray-holdings-paste.ts`, sin `parseFloat`), `XRayHoldingMatcher` (cruce unívoco por nombre normalizado), `XRayCompositionMerger` (fusión no destructiva Yahoo + Manual), `XRayCoverageEvaluator` y `XRayOverlapCalculator` ampliado a `50` posiciones. **A3:** Resolución canónica vehículo↔análisis, `PreviewYahooXRay`, `SaveManualXRayComposition`, `ListKnownXRayHoldings`, `CreateVehicle`/`UpdateVehicle` atómicos con `xrayComposition`, rutas REST, Demo y `sample-data` `v10`. **B1:** Hooks `enrichment.api.ts` y drawer reutilizable `XRayCompositionEditorDrawer` (autocompletado local, pegado rápido, atajo *100% este valor*, sectores y reparto). **B2:** `VehicleXRaySection` en `VehicleDrawer` y `VehicleXRayCompositionCard` en `/portfolio/:id`. **B3:** Radiografía y Solapamiento híbrido (`XRayOverlapCoverageStrip`, tabla `Mostrando 10 de N` / `(Manual)` / `(Editado)`), Doc-Sync y E2E `xray-manual-composition.spec.ts`. | `38-vehicle-drawer-xray.png`, `39-vehicle-detail-xray.png`, `40-xray-editor-holdings-drawer.png`, `41-xray-editor-sectors-drawer.png`, `42-xray-overlap-hybrid.png` |
| **25** | `25-market-fund-sheet.md` | `S82` (A1), `S83` (A2), `S84` (A3), `S85` (B1), `S86` (B2), `S87` (B3) | **A1:** Migración `0012_*` (`market_fund_sheets`, `market_fund_monthly_quotes` en `schema-market-sheet.ts`, 24 tablas), entidades, contratos Zod, repositorios Drizzle y Backup `schemaVersion: 11` (retrocompatible `v1`–`v10`). **A2:** Extracción completa de `quoteSummary` (Morningstar, TER categoría, rentabilidad/riesgo 3y/5y/10y vs categoría, ratios RV ampliados, calidad crediticia RF `AAA`–`<B`, 52s/medias) + `fetchFullMarketHistory` unificado (`events: "div|split"`) y `FakeMarketDataProvider`. **A3:** `MarketFundSheetBuilder`, `GetMarketFundSheet`, `SyncMarketFundSheet` (Política **1.A**: descarga paralela fuera de transacción + reemplazo atómico en `UnitOfWork` con propagación a X-Ray/dividendos/históricos respetando manuales y CSV), rutas `/api/market-data/fund-sheet/:ticker` y `/api/market-data/yahoo/fund-sheet/sync`, Demo y `sample-data` `v11`. **B1:** `market-fund-sheet.api.ts` (`useBackgroundFundSheetSync` deduplicado Política **2.B**) y bloques compartidos Nivel 2b en `src/ui/components/domain/market-sheet/`. **B2:** Pestañas «Mi posición» \| «Ficha del fondo» en `/portfolio/:id` (`VehicleDetailTabsShell`) y sync automático en Cartera. **B3:** 5.ª pestaña «Ficha de mercado» en `HistoricalDetailViewTabsShell` (`/watchlist/:id` y `/analysis/:id`), sync automático en Watchlist/Análisis, Doc-Sync y E2E `market-fund-sheet.spec.ts`. | — *(reutiliza sistema de diseño y componentes existentes)* |
| **26** | `26-help-user-manual.md` | `S88` (A), `S89` (B1), `S90` (B2), `S91` (B3) | **A:** Contrato `help.contract.ts` (enums `HelpSectionId`, `HelpSectionGroup`, `HelpCalculationCategory`, `HelpCalculationId`), catálogo detallado de 19 fichas técnicas de cálculo verificadas contra `src/domain/services/` y motor puro de búsqueda NFD (0 tablas SQLite, 0 endpoints REST, 0 cambios en Backup `v11`). **B1:** Manual editorial exhaustivo de las 13 secciones reales en módulos SRP + tests TDD de integridad referencial. **B2:** Componente Nivel 2a `SectionHelpLink`, pantalla `/help` y `/help/:sectionId`, ventana modal `CalculationDetailDialog` (`?calc=...`), buscador instantáneo, directorio filtrable de 19 cálculos y enlace **Ayuda** en `AppShell`. **B3:** Enlaces contextuales `<SectionHelpLink />` junto al `<h1>` en las 13 secciones + 3 vistas de detalle, test guardián automático `help-coverage-guard.test.ts`, `Help-Sync Triggers` en `scripts/audit-preflight.mjs` y E2E `help-manual.spec.ts`. | `43-help-manual-section.png`, `44-help-calculation-modal.png`, `45-help-calculations-index-and-search.png`, `46-help-contextual-header-link.png` |

---

## 2. Convenciones Globales de Nomenclatura y Tipos

- **Identificadores:** UUID v4 (`TEXT` en SQLite, `string` en TypeScript).
- **Usuario local:** Columna `user_id` obligatoria en las 24 tablas (`DEFAULT 'local-user'`). En backend, `sessionAuthMiddleware` inyecta `LOCAL_USER_ID = "local-user"` en el contexto HTTP (`c.get("userId")`) y se pasa como primer parámetro `userId` a todos los casos de uso y repositorios.
- **Dinero:** Siempre `INTEGER` en SQLite con sufijo `*_cents` y `number` entero en dominio/DTO con sufijo `*Cents`. Prohibido `REAL` o coma flotante.
- **Porcentajes exactos, rentabilidades, TER, cubos, estrés, jubilación y ficha de mercado (Specs 12–25):** Siempre `INTEGER` en SQLite con sufijo `*_bps` (`1 bps = 0,01%`, ej. `+12,34%` → `1234`, `-2,98%` → `-298`, TER `0,12%` → `12`, objetivo cubo `40,00%` → `4000`, tolerancia `±5,00%` → `500`, retención `19,0%` → `1900`) y `number` entero en dominio/DTO con sufijo `*Bps`; ratios financieros (`P/E`, `P/B`, `P/S`, `P/CF`, `Beta`, `Sharpe`, `Treynor`, duración y vencimiento) siempre en centésimas enteras `*Hundredths` (`1,42` → `142`). Precios de cierre mensuales (`close_price`) y precios/medias de mercado en `TEXT` decimal exacto normalizado con `.` (ej. `"217.572"`), igual que `info_units`. Nivel de riesgo KID (`kid_risk_level`) siempre `INTEGER` en rango `0..7` (o `NULL`). Prohibido `REAL` o `parseFloat` en dominio.
- **Periodos y fechas:**
  - `year`: entero `INTEGER` de 4 dígitos (ej. `2026`).
  - `year_month` / `yearMonth`: cadena `YYYY-MM` (ej. `"2026-11"`).
  - `date`: cadena ISO sin hora `YYYY-MM-DD` (ej. `"2026-11-05"`).
  - Timestamps (`created_at`, `updated_at`, `archived_at`, `info_updated_at`, `last_backup_at`): cadena ISO 8601 UTC (`YYYY-MM-DDTHH:mm:ss.sssZ`).
- **Unidades informativas de vehículos:** `info_units` se guarda como `TEXT` decimal exacto (ej. `"12.3456"`) para evitar imprecisiones binarias y solo tiene carácter informativo.
- **Booleanos SQLite:** `INTEGER` (`mode: "boolean"` en Drizzle: `0` / `1`).

---

## 3. Glosario Único de las 24 Tablas SQLite (`schema.ts`)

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
| `bucket_key` | `bucketKey` | `TEXT` | `NULL` (`PatrimonialBucket`, Spec 16) |
| `kid_risk_level` | `kidRiskLevel` | `INTEGER` | `NULL` (`0`–`7`, Spec 16) |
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
| `yahoo_ticker` | `yahooTicker` | `TEXT` | `NULL` (formato estricto `YahooTickerSchema`, Spec 17) |
| `type` | `type` | `TEXT` | `NOT NULL` (`VehicleType`) |
| `institution` | `institution` | `TEXT` | `NOT NULL` |
| `initial_value_cents` | `initialValueCents` | `INTEGER` | `NOT NULL DEFAULT 0` |
| `start_month` | `startMonth` | `TEXT` | `NOT NULL` (`YYYY-MM`) |
| `info_units` | `infoUnits` | `TEXT` | `NULL` (decimal exacto informativo) |
| `info_unit_price_cents` | `infoUnitPriceCents` | `INTEGER` | `NULL` (informativo) |
| `info_updated_at` | `infoUpdatedAt` | `TEXT` | `NULL` |
| `bucket_key` | `bucketKey` | `TEXT` | `NULL` (`PatrimonialBucket`, Spec 16) |
| `kid_risk_level` | `kidRiskLevel` | `INTEGER` | `NULL` (`0`–`7`, Spec 16) |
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

### 3.8 `analysis_instruments` (Catálogo de instrumentos de análisis histórico — Spec 12)
| Columna SQL (`snake_case`) | Propiedad Dominio/DTO (`camelCase`) | Tipo SQLite | Restricciones |
|---|---|---|---|
| `id` | `id` | `TEXT` | `PRIMARY KEY` |
| `user_id` | `userId` | `TEXT` | `NOT NULL DEFAULT 'local-user'` |
| `name` | `name` | `TEXT` | `NOT NULL` |
| `isin_or_ticker` | `isinOrTicker` | `TEXT` | `NULL` |
| `yahoo_ticker` | `yahooTicker` | `TEXT` | `NULL` (formato estricto `YahooTickerSchema`, Spec 17) |
| `type` | `type` | `TEXT` | `NOT NULL` (`InstrumentType`) |
| `linked_vehicle_id` | `linkedVehicleId` | `TEXT` | `NULL`, `FK -> vehicles(id) ON DELETE SET NULL` |
| `benchmark_key` | `benchmarkKey` | `TEXT` | `NULL` (ej. `"msci_world_eur"`) |
| `is_benchmark` | `isBenchmark` | `INTEGER` | `NOT NULL DEFAULT 0` (boolean) |
| `notes` | `notes` | `TEXT` | `NULL` |
| `created_at` | `createdAt` | `TEXT` | `NOT NULL` |
| `updated_at` | `updatedAt` | `TEXT` | `NOT NULL` |

- **Índices únicos obligatorios:** `UNIQUE(user_id, benchmark_key)` y `UNIQUE(user_id, linked_vehicle_id)` (desde Spec 14: garantiza máximo 1 análisis por vehículo en Cartera permitiendo múltiples índices con `linked_vehicle_id = NULL`).

### 3.9 `instrument_annual_returns` (Rentabilidades anuales puras en EUR acumulación — Spec 12)
| Columna SQL (`snake_case`) | Propiedad Dominio/DTO (`camelCase`) | Tipo SQLite | Restricciones |
|---|---|---|---|
| `id` | `id` | `TEXT` | `PRIMARY KEY` |
| `user_id` | `userId` | `TEXT` | `NOT NULL DEFAULT 'local-user'` |
| `instrument_id` | `instrumentId` | `TEXT` | `NOT NULL`, `FK -> analysis_instruments(id) ON DELETE CASCADE` |
| `year` | `year` | `INTEGER` | `NOT NULL` (`1900`–`2100`) |
| `return_bps` | `returnBps` | `INTEGER` | `NOT NULL` (puntos básicos enteros) |
| `source` | `source` | `TEXT` | `NOT NULL` (`ReturnSource`) |
| `updated_at` | `updatedAt` | `TEXT` | `NOT NULL` |

- **Índice único obligatorio:** `UNIQUE(user_id, instrument_id, year)`.

### 3.10 `instrument_monthly_returns` (Serie mensual pura: `Último` y/o `% var.` — Spec 13)
| Columna SQL (`snake_case`) | Propiedad Dominio/DTO (`camelCase`) | Tipo SQLite | Restricciones |
|---|---|---|---|
| `id` | `id` | `TEXT` | `PRIMARY KEY` |
| `user_id` | `userId` | `TEXT` | `NOT NULL DEFAULT 'local-user'` |
| `instrument_id` | `instrumentId` | `TEXT` | `NOT NULL`, `FK -> analysis_instruments(id) ON DELETE CASCADE` |
| `year_month` | `yearMonth` | `TEXT` | `NOT NULL` (`YYYY-MM`) |
| `close_price` | `closePrice` | `TEXT` | `NULL` (decimal exacto positivo, máx. 6 decimales) |
| `return_bps` | `returnBps` | `INTEGER` | `NULL` (puntos básicos enteros) |
| `source` | `source` | `TEXT` | `NOT NULL` (`ReturnSource`) |
| `updated_at` | `updatedAt` | `TEXT` | `NOT NULL` |

- **Índice único obligatorio:** `UNIQUE(user_id, instrument_id, year_month)`.
- **Invariante de dominio:** al menos `close_price` o `return_bps` debe ser no nulo.

### 3.11 `watchlist_instruments` (Catálogo Watchlist desacoplado con ficha enriquecida — Spec 14)
| Columna SQL (`snake_case`) | Propiedad Dominio/DTO (`camelCase`) | Tipo SQLite | Restricciones |
|---|---|---|---|
| `id` | `id` | `TEXT` | `PRIMARY KEY` |
| `user_id` | `userId` | `TEXT` | `NOT NULL DEFAULT 'local-user'` |
| `name` | `name` | `TEXT` | `NOT NULL` |
| `isin` | `isin` | `TEXT` | `NULL` (uppercase, máx. 20) |
| `ticker` | `ticker` | `TEXT` | `NULL` (uppercase, máx. 24) |
| `yahoo_ticker` | `yahooTicker` | `TEXT` | `NULL` (formato estricto `YahooTickerSchema`, Spec 17) |
| `morningstar_id` | `morningstarId` | `TEXT` | `NULL` (uppercase, máx. 32) |
| `type` | `type` | `TEXT` | `NOT NULL` (`InstrumentType`) |
| `asset_manager` | `assetManager` | `TEXT` | `NULL` (gestora/emisor, máx. 100) |
| `category` | `category` | `TEXT` | `NULL` (categoría de fondo/ETF o sector, máx. 100, Spec 19) |
| `ter_bps` | `terBps` | `INTEGER` | `NULL` (`0`–`10000`, puntos básicos enteros) |
| `aum_millions` | `aumMillions` | `INTEGER` | `NULL` (patrimonio del fondo/ETF en millones enteros, `>= 0`, Spec 19) |
| `aum_currency` | `aumCurrency` | `TEXT` | `NULL` (divisa del patrimonio en mayúsculas, máx. 12, Spec 19) |
| `dividend_yield_bps` | `dividendYieldBps` | `INTEGER` | `NULL` (`0`–`100000`, rentabilidad por dividendo en `bps`, Spec 19) |
| `benchmark_instrument_id` | `benchmarkInstrumentId` | `TEXT` | `NULL`, `FK -> watchlist_instruments(id) ON DELETE SET NULL` |
| `benchmark_label` | `benchmarkLabel` | `TEXT` | `NULL` (máx. 120) |
| `linked_vehicle_id` | `linkedVehicleId` | `TEXT` | `NULL`, `FK -> vehicles(id) ON DELETE SET NULL` |
| `benchmark_key` | `benchmarkKey` | `TEXT` | `NULL` (ej. `"msci_world_eur"`) |
| `is_benchmark` | `isBenchmark` | `INTEGER` | `NOT NULL DEFAULT 0` (boolean) |
| `description` | `description` | `TEXT` | `NULL` (máx. 2000) |
| `notes` | `notes` | `TEXT` | `NULL` (máx. 2000) |
| `created_at` | `createdAt` | `TEXT` | `NOT NULL` |
| `updated_at` | `updatedAt` | `TEXT` | `NOT NULL` |

- **Índice único obligatorio:** `UNIQUE(user_id, benchmark_key)`.

### 3.12 `watchlist_links` (Enlaces externos `https://` a fichas — Spec 14)
| Columna SQL (`snake_case`) | Propiedad Dominio/DTO (`camelCase`) | Tipo SQLite | Restricciones |
|---|---|---|---|
| `id` | `id` | `TEXT` | `PRIMARY KEY` |
| `user_id` | `userId` | `TEXT` | `NOT NULL DEFAULT 'local-user'` |
| `instrument_id` | `instrumentId` | `TEXT` | `NOT NULL`, `FK -> watchlist_instruments(id) ON DELETE CASCADE` |
| `provider` | `provider` | `TEXT` | `NOT NULL` (`WatchlistLinkProvider`) |
| `label` | `label` | `TEXT` | `NOT NULL` (máx. 60) |
| `url` | `url` | `TEXT` | `NOT NULL` (estrictamente `https://`, máx. 500) |
| `sort_order` | `sortOrder` | `INTEGER` | `NOT NULL DEFAULT 0` |
| `created_at` | `createdAt` | `TEXT` | `NOT NULL` |

### 3.13 `watchlist_tags` (Etiquetas personales de Watchlist — Spec 14)
| Columna SQL (`snake_case`) | Propiedad Dominio/DTO (`camelCase`) | Tipo SQLite | Restricciones |
|---|---|---|---|
| `id` | `id` | `TEXT` | `PRIMARY KEY` |
| `user_id` | `userId` | `TEXT` | `NOT NULL DEFAULT 'local-user'` |
| `instrument_id` | `instrumentId` | `TEXT` | `NOT NULL`, `FK -> watchlist_instruments(id) ON DELETE CASCADE` |
| `tag` | `tag` | `TEXT` | `NOT NULL` (máx. 40) |
| `normalized_tag` | `normalizedTag` | `TEXT` | `NOT NULL` (minúsculas) |
| `created_at` | `createdAt` | `TEXT` | `NOT NULL` |

- **Índice único obligatorio:** `UNIQUE(user_id, instrument_id, normalized_tag)`.

### 3.14 `watchlist_annual_returns` (Rentabilidades anuales puras en Watchlist — Spec 14)
| Columna SQL (`snake_case`) | Propiedad Dominio/DTO (`camelCase`) | Tipo SQLite | Restricciones |
|---|---|---|---|
| `id` | `id` | `TEXT` | `PRIMARY KEY` |
| `user_id` | `userId` | `TEXT` | `NOT NULL DEFAULT 'local-user'` |
| `instrument_id` | `instrumentId` | `TEXT` | `NOT NULL`, `FK -> watchlist_instruments(id) ON DELETE CASCADE` |
| `year` | `year` | `INTEGER` | `NOT NULL` (`1900`–`2100`) |
| `return_bps` | `returnBps` | `INTEGER` | `NOT NULL` (puntos básicos enteros) |
| `source` | `source` | `TEXT` | `NOT NULL` (`ReturnSource`) |
| `updated_at` | `updatedAt` | `TEXT` | `NOT NULL` |

- **Índice único obligatorio:** `UNIQUE(user_id, instrument_id, year)`.

### 3.15 `watchlist_monthly_returns` (Serie mensual pura en Watchlist — Spec 15)
| Columna SQL (`snake_case`) | Propiedad Dominio/DTO (`camelCase`) | Tipo SQLite | Restricciones |
|---|---|---|---|
| `id` | `id` | `TEXT` | `PRIMARY KEY` |
| `user_id` | `userId` | `TEXT` | `NOT NULL DEFAULT 'local-user'` |
| `instrument_id` | `instrumentId` | `TEXT` | `NOT NULL`, `FK -> watchlist_instruments(id) ON DELETE CASCADE` |
| `year_month` | `yearMonth` | `TEXT` | `NOT NULL` (`YYYY-MM`) |
| `close_price` | `closePrice` | `TEXT` | `NULL` (decimal exacto positivo, máx. 6 decimales) |
| `return_bps` | `returnBps` | `INTEGER` | `NULL` (puntos básicos enteros) |
| `source` | `source` | `TEXT` | `NOT NULL` (`ReturnSource`) |
| `updated_at` | `updatedAt` | `TEXT` | `NOT NULL` |

- **Índice único obligatorio:** `UNIQUE(user_id, instrument_id, year_month)`.
- **Invariante de dominio:** al menos `close_price` o `return_bps` debe ser no nulo.

### 3.16 `bucket_targets` (Objetivos y bandas de tolerancia de los 4 cubos patrimoniales — Spec 16)
| Columna SQL (`snake_case`) | Propiedad Dominio/DTO (`camelCase`) | Tipo SQLite | Restricciones |
|---|---|---|---|
| `id` | `id` | `TEXT` | `PRIMARY KEY` |
| `user_id` | `userId` | `TEXT` | `NOT NULL DEFAULT 'local-user'` |
| `bucket_key` | `bucketKey` | `TEXT` | `NOT NULL` (`PatrimonialBucket`) |
| `target_bps` | `targetBps` | `INTEGER` | `NOT NULL` (`0`–`10000`, `Σ = 10000`) |
| `tolerance_bps` | `toleranceBps` | `INTEGER` | `NOT NULL` (`0`–`10000`, default `500`) |
| `updated_at` | `updatedAt` | `TEXT` | `NOT NULL` |

- **Índice único obligatorio:** `UNIQUE(user_id, bucket_key)`.

### 3.17 `instrument_xray_snapshots` (Snapshots X-Ray híbridos Yahoo + Manual — Spec 19 / Spec 24, migración `0011_*`, `schemaVersion: 10`)
| Columna SQL (`snake_case`) | Propiedad Dominio/DTO (`camelCase`) | Tipo SQLite | Restricciones |
|---|---|---|---|
| `id` | `id` | `TEXT` | `PRIMARY KEY` |
| `user_id` | `userId` | `TEXT` | `NOT NULL DEFAULT 'local-user'` |
| `scope` | `scope` | `TEXT` | `NOT NULL` (`XRaySnapshotScope`: `vehicle \| analysis \| watchlist`) |
| `vehicle_id` | `vehicleId` | `TEXT` | `NULL`, `FK -> vehicles(id) ON DELETE CASCADE` (fuente única de verdad por vehículo, Spec 24) |
| `analysis_instrument_id` | `analysisInstrumentId` | `TEXT` | `NULL`, `FK -> analysis_instruments(id) ON DELETE CASCADE` (solo índices sin vehículo vinculado) |
| `watchlist_instrument_id` | `watchlistInstrumentId` | `TEXT` | `NULL`, `FK -> watchlist_instruments(id) ON DELETE CASCADE` |
| `yahoo_ticker` | `yahooTicker` | `TEXT` | `NULL` (`YahooTickerSchema`; `NULL` permitido para snapshots 100 % manuales sin ticker) |
| `coverage_status` | `coverageStatus` | `TEXT` | `NOT NULL` (`XRayCoverageStatus`) |
| `stock_bps` | `stockBps` | `INTEGER` | `NULL` (`0`–`10000`) |
| `bond_bps` | `bondBps` | `INTEGER` | `NULL` (`0`–`10000`) |
| `cash_bps` | `cashBps` | `INTEGER` | `NULL` (`0`–`10000`) |
| `other_bps` | `otherBps` | `INTEGER` | `NULL` (`0`–`10000`) |
| `asset_allocation_source` | `assetAllocationSource` | `TEXT` | `NOT NULL DEFAULT 'yahoo'` (`XRayBlockSource`: `yahoo \| manual`) |
| `pe_hundredths` | `peHundredths` | `INTEGER` | `NULL` (`>= 0`, centésimas enteras) |
| `pb_hundredths` | `pbHundredths` | `INTEGER` | `NULL` (`>= 0`, centésimas enteras) |
| `pe_category_hundredths` | `peCategoryHundredths` | `INTEGER` | `NULL` (`>= 0`, centésimas enteras) |
| `pb_category_hundredths` | `pbCategoryHundredths` | `INTEGER` | `NULL` (`>= 0`, centésimas enteras) |
| `top_holdings_json` | `topHoldings` | `TEXT` | `NOT NULL DEFAULT '[]'` (JSON array `<= 50` posiciones `{ symbol, name, weightBps, source, yahooWeightBps }`) |
| `sector_weights_json` | `sectorWeights` | `TEXT` | `NOT NULL DEFAULT '[]'` (JSON array `<= 11` sectores `XRaySector` en `bps`) |
| `sector_weights_source` | `sectorWeightsSource` | `TEXT` | `NOT NULL DEFAULT 'yahoo'` (`XRayBlockSource`: `yahoo \| manual`) |
| `fetched_at` | `fetchedAt` | `TEXT` | `NULL` (ISO 8601 UTC de última consulta Yahoo; `NULL` si 100 % manual) |
| `updated_at` | `updatedAt` | `TEXT` | `NOT NULL` (ISO 8601 UTC) |

- **Índices únicos obligatorios:** `UNIQUE(user_id, vehicle_id)`, `UNIQUE(user_id, analysis_instrument_id)` y `UNIQUE(user_id, watchlist_instrument_id)` (invariante XOR estricta de 3 scopes). En `0011_*`, los snapshots `scope = 'analysis'` cuyo instrumento tiene `linked_vehicle_id` se promueven automáticamente a `scope = 'vehicle'`.

### 3.18 `instrument_dividend_snapshots` (Snapshots de dividendos y splits bajo demanda — Spec 19)
| Columna SQL (`snake_case`) | Propiedad Dominio/DTO (`camelCase`) | Tipo SQLite | Restricciones |
|---|---|---|---|
| `id` | `id` | `TEXT` | `PRIMARY KEY` |
| `user_id` | `userId` | `TEXT` | `NOT NULL DEFAULT 'local-user'` |
| `scope` | `scope` | `TEXT` | `NOT NULL` (`MarketDataScope`) |
| `analysis_instrument_id` | `analysisInstrumentId` | `TEXT` | `NULL`, `FK -> analysis_instruments(id) ON DELETE CASCADE` |
| `watchlist_instrument_id` | `watchlistInstrumentId` | `TEXT` | `NULL`, `FK -> watchlist_instruments(id) ON DELETE CASCADE` |
| `yahoo_ticker` | `yahooTicker` | `TEXT` | `NOT NULL` (`YahooTickerSchema`) |
| `currency` | `currency` | `TEXT` | `NULL` (divisa nativa en mayúsculas) |
| `from_date` | `fromDate` | `TEXT` | `NOT NULL` (`YYYY-MM-DD`) |
| `to_date` | `toDate` | `TEXT` | `NOT NULL` (`YYYY-MM-DD`) |
| `dividends_json` | `dividends` | `TEXT` | `NOT NULL DEFAULT '[]'` (JSON array `{ date, amount }` decimal exacto `<= 6` dec.) |
| `splits_json` | `splits` | `TEXT` | `NOT NULL DEFAULT '[]'` (JSON array `{ date, numerator, denominator, splitRatio }`) |
| `fetched_at` | `fetchedAt` | `TEXT` | `NOT NULL` (ISO 8601 UTC) |
| `updated_at` | `updatedAt` | `TEXT` | `NOT NULL` (ISO 8601 UTC) |

- **Índices únicos obligatorios:** `UNIQUE(user_id, analysis_instrument_id)` y `UNIQUE(user_id, watchlist_instrument_id)` (invariante XOR por `scope`).

### 3.19 `stress_test_assumptions` (Supuestos de estrés por vehículo — Spec 21, `schemaVersion: 7`)
| Columna SQL (`snake_case`) | Propiedad Dominio/DTO (`camelCase`) | Tipo SQLite | Restricciones |
|---|---|---|---|
| `id` | `id` | `TEXT` | `PRIMARY KEY` |
| `user_id` | `userId` | `TEXT` | `NOT NULL DEFAULT 'local-user'` |
| `vehicle_id` | `vehicleId` | `TEXT` | `NOT NULL`, `FK -> vehicles(id) ON DELETE CASCADE` |
| `mode` | `mode` | `TEXT` | `NOT NULL` (`StressTestEstimationMode`: `auto \| proxy \| manual`) |
| `proxy_key` | `proxyKey` | `TEXT` | `NULL` (`StressTestProxyKey`; obligatorio si `mode === "proxy"`) |
| `manual_sensitivity_bps` | `manualSensitivityBps` | `INTEGER` | `NULL` (`-20000..30000`; obligatorio si `mode === "manual"`) |
| `manual_crisis_shock_bps` | `manualCrisisShockBps` | `INTEGER` | `NULL` (`-9900..5000`; obligatorio si `mode === "manual"`) |
| `notes` | `notes` | `TEXT` | `NULL` (máx. `400` chars) |
| `updated_at` | `updatedAt` | `TEXT` | `NOT NULL` (ISO 8601 UTC) |

- **Índice único obligatorio:** `UNIQUE(user_id, vehicle_id)`.

### 3.20 `stress_test_custom_crises` (Episodios históricos personalizados en EUR — Spec 21, `schemaVersion: 7`)
| Columna SQL (`snake_case`) | Propiedad Dominio/DTO (`camelCase`) | Tipo SQLite | Restricciones |
|---|---|---|---|
| `id` | `id` | `TEXT` | `PRIMARY KEY` |
| `user_id` | `userId` | `TEXT` | `NOT NULL DEFAULT 'local-user'` |
| `name` | `name` | `TEXT` | `NOT NULL` (`3..80` chars) |
| `peak_month` | `peakMonth` | `TEXT` | `NOT NULL` (`YYYY-MM`, `1970-01..mes actual`) |
| `trough_month` | `troughMonth` | `TEXT` | `NOT NULL` (`YYYY-MM`, `>= peak_month` y `<= mes actual`) |
| `recovery_months` | `recoveryMonths` | `INTEGER` | `NOT NULL` (`1..240`) |
| `msci_world_drawdown_bps` | `msciWorldDrawdownBps` | `INTEGER` | `NOT NULL` (`-9900..-1`, estrictamente negativo) |
| `balanced_6040_drawdown_bps` | `balanced6040DrawdownBps` | `INTEGER` | `NOT NULL` (`-9900..5000`) |
| `bond_eur_drawdown_bps` | `bondEurDrawdownBps` | `INTEGER` | `NOT NULL` (`-9900..5000`) |
| `cash_eur_drawdown_bps` | `cashEurDrawdownBps` | `INTEGER` | `NOT NULL` (`-2000..2000`) |
| `gold_eur_drawdown_bps` | `goldEurDrawdownBps` | `INTEGER` | `NOT NULL` (`-9900..15000`) |
| `alternatives_drawdown_bps` | `alternativesDrawdownBps` | `INTEGER` | `NOT NULL` (`-9900..5000`) |
| `description` | `description` | `TEXT` | `NULL` (máx. `400` chars) |
| `created_at` | `createdAt` | `TEXT` | `NOT NULL` (ISO 8601 UTC) |
| `updated_at` | `updatedAt` | `TEXT` | `NOT NULL` (ISO 8601 UTC) |

### 3.21 `catalog_options` (Catálogos configurables de tipos de cuenta y vehículo)
| Columna SQL (`snake_case`) | Propiedad Dominio/DTO (`camelCase`) | Tipo SQLite | Restricciones |
|---|---|---|---|
| `id` | `id` | `TEXT` | `PRIMARY KEY` |
| `user_id` | `userId` | `TEXT` | `NOT NULL DEFAULT 'local-user'` |
| `catalog_type` | `catalogType` | `TEXT` | `NOT NULL` (`"account_type" \| "vehicle_type"`) |
| `key` | `key` | `TEXT` | `NOT NULL` (`^[a-z][a-z0-9_]{1,39}$`, slug estable e inmutable; claves reservadas: `"index"`, `"liquidity"`, `"all"`, `"unassigned"`) |
| `label` | `label` | `TEXT` | `NOT NULL` (`1..40` chars, nombre completo en UI) |
| `normalized_label` | `normalizedLabel` | `TEXT` | `NOT NULL` (normalizado NFD/minúsculas para unicidad por catálogo) |
| `short_label` | `shortLabel` | `TEXT` | `NOT NULL` (`1..20` chars, etiqueta corta para badges/filtros/tablas) |
| `sort_order` | `sortOrder` | `INTEGER` | `NOT NULL DEFAULT 0` |
| `is_system` | `isSystem` | `INTEGER` | `NOT NULL DEFAULT 0` (boolean; semillas base no eliminables físicamente) |
| `is_active` | `isActive` | `INTEGER` | `NOT NULL DEFAULT 1` (boolean; `false` = oculto en altas nuevas, preservado en registros existentes) |
| `created_at` | `createdAt` | `TEXT` | `NOT NULL` (ISO 8601 UTC) |
| `updated_at` | `updatedAt` | `TEXT` | `NOT NULL` (ISO 8601 UTC) |

- **Índices únicos obligatorios:** `UNIQUE(user_id, catalog_type, key)` y `UNIQUE(user_id, catalog_type, normalized_label)`.
- **Reglas de negocio:** máx. `30` opciones por catálogo; siempre debe quedar al menos `1` opción activa por catálogo; las opciones `isSystem = true` pueden renombrarse, reordenarse y ocultarse pero no eliminarse físicamente; las personalizadas (`isSystem = false`) solo se eliminan físicamente si su `usageCount === 0` (`409 HISTORY_EXISTS` en caso contrario).

### 3.22 `retirement_scenarios` (Escenarios guardados de plan de jubilación y años puente — `Spec 23`, migración `0010_*`)
| Columna SQL (`snake_case`) | Propiedad Dominio/DTO (`camelCase`) | Tipo SQLite | Restricciones |
|---|---|---|---|
| `id` | `id` | `TEXT` | `PRIMARY KEY` |
| `user_id` | `userId` | `TEXT` | `NOT NULL DEFAULT 'local-user'` |
| `name` | `name` | `TEXT` | `NOT NULL` (`1..80` chars) |
| `is_default` | `isDefault` | `INTEGER` | `NOT NULL DEFAULT 0` (boolean) |
| `current_age` | `currentAge` | `INTEGER` | `NOT NULL` (`18..90`) |
| `target_retirement_age` | `targetRetirementAge` | `INTEGER` | `NOT NULL` (`current_age..95`) |
| `horizon_age` | `horizonAge` | `INTEGER` | `NOT NULL DEFAULT 92` (`target_retirement_age + 1..110`) |
| `initial_liquid_capital_cents` | `initialLiquidCapitalCents` | `INTEGER` | `NULL` (`null` = precarga en vivo; entero `>= 0` = override manual) |
| `include_illiquid_assets` | `includeIlliquidAssets` | `INTEGER` | `NOT NULL DEFAULT 0` (boolean) |
| `monthly_contribution_cents` | `monthlyContributionCents` | `INTEGER` | `NOT NULL DEFAULT 0` (`>= 0`) |
| `monthly_retirement_expense_cents` | `monthlyRetirementExpenseCents` | `INTEGER` | `NOT NULL` (`> 0`) |
| `public_pension_monthly_net_cents` | `publicPensionMonthlyNetCents` | `INTEGER` | `NOT NULL DEFAULT 0` (`>= 0`) |
| `public_pension_start_age` | `publicPensionStartAge` | `INTEGER` | `NOT NULL DEFAULT 65` (`55..80`) |
| `market_profile` | `marketProfile` | `TEXT` | `NOT NULL DEFAULT 'base'` (`RetirementMarketProfile`) |
| `custom_real_return_bps` | `customRealReturnBps` | `INTEGER` | `NULL` (`-500..1500`; obligatorio si `market_profile === "custom"`) |
| `withdrawal_tax_rate_bps` | `withdrawalTaxRateBps` | `INTEGER` | `NOT NULL DEFAULT 1900` (`0..5000`, sobre plusvalía estimada) |
| `reference_inflation_bps` | `referenceInflationBps` | `INTEGER` | `NOT NULL DEFAULT 200` (`0..1000`, erosión eventos no indexados) |
| `events_json` | `events` | `TEXT` | `NOT NULL DEFAULT '[]'` (JSON array validado de `CashFlowEvent`, máx. `30`) |
| `created_at` | `createdAt` | `TEXT` | `NOT NULL` (ISO 8601 UTC) |
| `updated_at` | `updatedAt` | `TEXT` | `NOT NULL` (ISO 8601 UTC) |

- **Reglas de negocio y Backup (`schemaVersion: 9`):** definida en `schema-retirement.ts`; máx. `20` escenarios por usuario y `30` eventos por escenario (defensa OWASP API4); integrada en `ExportBackupJson` (`schemaVersion: 9`, 22 tablas), `BackupIntegrityValidator` (`retirement.validator.ts`), retrocompatible con backups `v1`–`v8`, incluida en `LoadDemoData` (2 escenarios demo A/B) y `ResetAppData`.

### 3.23 `market_fund_sheets` (Ficha de mercado unificada por `yahoo_ticker` — `Spec 25`, migración `0012_*`)
| Columna SQL (`snake_case`) | Propiedad Dominio/DTO (`camelCase`) | Tipo SQLite | Restricciones |
|---|---|---|---|
| `id` | `id` | `TEXT` | `PRIMARY KEY` |
| `user_id` | `userId` | `TEXT` | `NOT NULL DEFAULT 'local-user'` |
| `yahoo_ticker` | `yahooTicker` | `TEXT` | `NOT NULL` (mayúsculas; `UNIQUE(user_id, yahoo_ticker)`) |
| `short_name` | `shortName` | `TEXT` | `NULL` (`<= 120` chars) |
| `currency` | `currency` | `TEXT` | `NULL` (`<= 12` chars, mayúsculas) |
| `exchange_name` | `exchangeName` | `TEXT` | `NULL` (`<= 40` chars) |
| `legal_type` | `legalType` | `TEXT` | `NULL` (`<= 60` chars) |
| `fund_inception_date` | `fundInceptionDate` | `TEXT` | `NULL` (`YYYY-MM-DD`) |
| `asset_manager` | `assetManager` | `TEXT` | `NULL` (`<= 100` chars) |
| `category` | `category` | `TEXT` | `NULL` (`<= 100` chars) |
| `ter_bps` | `terBps` | `INTEGER` | `NULL` (`0..10000`) |
| `category_ter_bps` | `categoryTerBps` | `INTEGER` | `NULL` (`0..10000`) |
| `aum_millions` | `aumMillions` | `INTEGER` | `NULL` (`>= 0`) |
| `aum_currency` | `aumCurrency` | `TEXT` | `NULL` (`<= 12` chars) |
| `dividend_yield_bps` | `dividendYieldBps` | `INTEGER` | `NULL` (`0..100000`) |
| `annual_holdings_turnover_bps` | `annualHoldingsTurnoverBps` | `INTEGER` | `NULL` (`0..1000000`) |
| `manager_name` | `managerName` | `TEXT` | `NULL` (`<= 120` chars) |
| `manager_start_date` | `managerStartDate` | `TEXT` | `NULL` (`YYYY-MM-DD`) |
| `description` | `description` | `TEXT` | `NULL` (`<= 2000` chars, sanitizado sin chars de control/bidi) |
| `morningstar_overall_rating` | `morningstarOverallRating` | `INTEGER` | `NULL` (`1..5`) |
| `morningstar_return_rating` | `morningstarReturnRating` | `INTEGER` | `NULL` (`1..5`) |
| `morningstar_risk_rating` | `morningstarRiskRating` | `INTEGER` | `NULL` (`1..5`) |
| `last_price_text` | `lastPriceText` | `TEXT` | `NULL` (decimal exacto `<= 6` decimales) |
| `last_price_date` | `lastPriceDate` | `TEXT` | `NULL` (`YYYY-MM-DD`) |
| `fifty_two_week_low_text` | `fiftyTwoWeekLowText` | `TEXT` | `NULL` (decimal exacto) |
| `fifty_two_week_high_text` | `fiftyTwoWeekHighText` | `TEXT` | `NULL` (decimal exacto) |
| `fifty_day_avg_text` | `fiftyDayAvgText` | `TEXT` | `NULL` (decimal exacto) |
| `two_hundred_day_avg_text` | `twoHundredDayAvgText` | `TEXT` | `NULL` (decimal exacto) |
| `average_volume` | `averageVolume` | `INTEGER` | `NULL` (`>= 0`) |
| `trailing_returns_json` | `trailingReturns` | `TEXT` | `NULL` (JSON validado: `fund`, `category` en `bps` y `rankInCategory` `1..100`) |
| `performance_overview_json` | `performanceOverview` | `TEXT` | `NULL` (JSON validado: años positivos/negativos y mejor/peor `1A`/`3A` en `bps`) |
| `risk_stats_json` | `riskStats` | `TEXT` | `NOT NULL DEFAULT '[]'` (JSON array `<= 5` periodos `3y`/`5y`/`10y` fondo vs categoría en `bps`/`hundredths`) |
| `equity_metrics_json` | `equityMetrics` | `TEXT` | `NULL` (JSON validado RV fondo vs categoría: Cap. mediana, `P/E`, `P/B`, `P/S`, `P/CF`, crecimiento 3y) |
| `bond_metrics_json` | `bondMetrics` | `TEXT` | `NULL` (JSON validado RF: ratings `AAA`–`<B` en `bps`, duración y vencimiento en `hundredths`) |
| `quarterly_returns_json` | `quarterlyReturns` | `TEXT` | `NOT NULL DEFAULT '[]'` (JSON array `<= 25` años `{ year, q1Bps..q4Bps }`) |
| `sync_status` | `syncStatus` | `TEXT` | `NOT NULL DEFAULT 'idle'` (`MarketFundSheetSyncStatus`) |
| `sync_error` | `syncError` | `TEXT` | `NULL` (mensaje de usuario sanitizado `<= 300` chars; nunca `err.stack`) |
| `fetched_at` | `fetchedAt` | `TEXT` | `NULL` (ISO 8601 UTC de última sincronización exitosa) |
| `updated_at` | `updatedAt` | `TEXT` | `NOT NULL` (ISO 8601 UTC) |

### 3.24 `market_fund_monthly_quotes` (Serie mensual pura de mercado por `yahoo_ticker` — `Spec 25`, migración `0012_*`)
| Columna SQL (`snake_case`) | Propiedad Dominio/DTO (`camelCase`) | Tipo SQLite | Restricciones |
|---|---|---|---|
| `id` | `id` | `TEXT` | `PRIMARY KEY` |
| `user_id` | `userId` | `TEXT` | `NOT NULL DEFAULT 'local-user'` |
| `yahoo_ticker` | `yahooTicker` | `TEXT` | `NOT NULL` (`UNIQUE(user_id, yahoo_ticker, year_month)` + `FK(user_id, yahoo_ticker) -> market_fund_sheets(user_id, yahoo_ticker) ON DELETE CASCADE`) |
| `year_month` | `yearMonth` | `TEXT` | `NOT NULL` (`YYYY-MM`) |
| `last_trading_date` | `lastTradingDate` | `TEXT` | `NOT NULL` (`YYYY-MM-DD`) |
| `close_price` | `closePrice` | `TEXT` | `NOT NULL` (decimal exacto ajustado `<= 6` decimales) |
| `return_bps` | `returnBps` | `INTEGER` | `NULL` (`bps` enteros respecto al mes previo en `BigInt`) |
| `is_partial_month` | `isPartialMonth` | `INTEGER` | `NOT NULL DEFAULT 0` (boolean: mes en curso del `Clock`) |
| `updated_at` | `updatedAt` | `TEXT` | `NOT NULL` (ISO 8601 UTC) |

- **Reglas de negocio y Backup (`schemaVersion: 11`):** definidas en `schema-market-sheet.ts` (total **24 tablas**); fuente única de mercado por `(user_id, yahoo_ticker)` compartida entre Cartera, Watchlist y Análisis con aislamiento patrimonial absoluto (`valuations` y `capital_transactions` jamás se modifican); máx. `600` meses por ticker; integrada en `ExportBackupJson` (`schemaVersion: 11`, retrocompatible `v1`–`v10`), `BackupIntegrityValidator` (`market-fund-sheet.validator.ts`), `LoadDemoData` y `ResetAppData`.

---

## 4. Enums Cerrados, Catálogos Configurables y Etiquetas UI (`es-ES`)

| Enum / Catálogo (`enums.contract.ts`) | Valores exactos | Etiquetas en UI (`es-ES`) |
|---|---|---|
| `CatalogType` | `account_type`, `vehicle_type` | Tipos de cuenta, Tipos de vehículo |
| `AccountType` *(catálogo configurable)* | Semillas sistema: `checking`, `savings`, `cash`, `broker_cash` + claves personalizadas `CatalogKeySchema` | Corriente, Remunerada, Efectivo, Efectivo Bróker (+ personalizadas en Ajustes) |
| `VehicleType` *(catálogo configurable)* | Semillas sistema: `fund`, `fund_portfolio`, `etf`, `stock`, `pension_plan` + claves personalizadas `CatalogKeySchema` | Fondo de inversión, Cartera de fondos (`Cartera`), ETF, Acción, Plan de pensiones (+ personalizadas en Ajustes) |
| `TransactionType` | `transfer`, `buy`, `sell`, `switch` | Transferencia, Compra / Aportación, Venta / Reembolso, Traspaso |
| `GoalType` | `annual_savings`, `net_worth_target`, `spending_cap` | Ahorro / Aportaciones anuales, Meta de patrimonio / colchón, Techo de gasto |
| `GoalScope` | `global`, `accounts`, `vehicles`, `vehicle_types` | Global, Cuentas concretas, Vehículos concretos, Tipos de vehículo |
| `GoalStatus` | `completed`, `ahead`, `on_track`, `behind`, `warning`, `exceeded` | Completado, Adelantado, En ritmo, Atrasado, En alerta, Superado |
| `InstrumentType` | `"index"` *(reservado e inmutable)* + `VehicleType` configurable | Índice de referencia + tipos de vehículo activos/configurados |
| `ReturnSource` | `manual`, `csv`, `system_seed`, `yahoo_finance` | Manual, CSV, Referencia del sistema, Yahoo Finance |
| `AnnualReturnOrigin` | `explicit`, `computed_monthly`, `missing` | Anual explícito, Compuesto 12m, N/D |
| `MonthlyReturnOrigin` | `stored`, `derived_from_price`, `missing` | Registrado, Derivado de precio, N/D |
| `CsvGranularity` | `auto`, `annual`, `monthly` | Detección automática, Anual, Mensual |
| `CsvDetectedFormat` | `investing_monthly`, `generic_monthly`, `annual` | Investing.com (Fecha, Último, % var.), Mensual genérico / Yahoo (Fecha, Adj Close / % var.), Anual (Año, % var.) |
| `CsvConflictPolicy` | `skip_conflicts`, `overwrite_conflicts`, `replace_all` | Omitir existentes, Sobrescribir datos existentes, Reemplazar serie completa |
| `CsvPreviewRowStatus` | `new`, `overwrite`, `skipped`, `ignored_empty`, `error` | Nuevo, Actualiza existente, Omitido, N/D ignorado, Error |
| `WatchlistLinkProvider` | `morningstar`, `finect`, `justetf`, `prospectus`, `other` | Morningstar, Finect, JustETF, Folleto / KID, Otro |
| `WatchlistPortfolioFilter` | `all`, `in_portfolio`, `not_in_portfolio` | Todos, En cartera, Solo seguimiento |
| `PatrimonialBucket` | `safety_liquidity`, `defensive_income`, `liquid_growth`, `alternatives_illiquid` | Cubo 1: Seguridad y liquidez, Cubo 2: Renta defensiva y generación de renta, Cubo 3: Crecimiento líquido, Cubo 4: Alternativos e ilíquidos |
| `BucketRebalanceStatus` | `on_target`, `rebalance_required` | En rango, Rebalancear |
| `MarketDataScope` | `analysis`, `watchlist` | Análisis (Cartera), Watchlist |
| `MarketDataGranularity` | `monthly`, `annual` | Mensual, Anual |
| `MarketDataPreviewRowStatus` | `new`, `conflict`, `no_data`, `error` | Nuevo, Conflicto, Sin datos, Error |
| `MarketRegime` | `growth`, `crisis`, `recovery` | Crecimiento, Crisis, Recuperación |
| `YahooSearchQuoteType` | `EQUITY`, `ETF`, `MUTUALFUND`, `INDEX` | Acción, ETF, Fondo, Índice |
| `XRayCoverageStatus` | `full`, `partial`, `unavailable` | Cobertura completa, Cobertura parcial, Sin desglose |
| `XRaySnapshotScope` | `vehicle`, `analysis`, `watchlist` | Vehículo de cartera (canónico), Índice en Análisis, Watchlist |
| `XRayHoldingSource` | `yahoo`, `manual`, `manual_override` | Yahoo, Manual, Editado |
| `XRayBlockSource` | `yahoo`, `manual` | Yahoo, Manual |
| `XRayCompositionOrigin` | `empty`, `yahoo`, `manual`, `hybrid` | Sin datos, Yahoo, Manual, Híbrido |
| `XRaySector` | `technology`, `financial_services`, `healthcare`, `industrials`, `consumer_cyclical`, `communication_services`, `consumer_defensive`, `energy`, `basic_materials`, `utilities`, `realestate` | Tecnología, Servicios financieros, Salud, Industria, Consumo cíclico, Servicios de comunicación, Consumo defensivo, Energía, Materiales básicos, Suministros públicos, Inmobiliario |
| `XRayOverlapMode` | `portfolio_weighted`, `equal` | Ponderado por Cartera, Comparativa equitativa |
| `XRayPairOverlapLevel` | `high`, `medium`, `low` | Solapamiento alto, Solapamiento medio, Solapamiento bajo |
| `XRayOverlapExclusionReason` *(en `xray.contract.ts`)* | `no_snapshot`, `no_xray_data`, `zero_portfolio_value`, `not_linked_vehicle` | Sin snapshot X-Ray actualizado, Sin desglose en Yahoo, Valor 0,00 € en cartera, Sin vehículo vinculado en cartera |
| `ProfileEnrichFieldKey` | `assetManager`, `category`, `terBps`, `aum`, `dividendYieldBps`, `description` | Gestora, Categoría, TER anual, Patrimonio (AUM), Rentabilidad por dividendo, Descripción |
| `ProfileEnrichFieldStatus` | `new`, `conflict`, `unchanged`, `unavailable` | Nuevo, Conflicto, Sin cambios, Sin dato |
| `MonthlyCloseSuggestionExclusionReason` | `missing_yahoo_ticker`, `missing_info_units`, `non_eur_currency`, `no_market_data`, `provider_error` | Sin ticker Yahoo, Sin participaciones registradas, Excluido: cotiza en divisa ≠ EUR, Sin cotización en el mes, Error al consultar Yahoo |
| `StressTestEstimationMode` | `auto`, `proxy`, `manual` | Automático (recomendado), Proxy de categoría, Estimación manual |
| `StressTestResolvedSource` | `real_data`, `category_proxy`, `manual_override` | Dato real, Proxy de categoría, Manual |
| `StressTestProxyKey` | `equity_global_eur`, `bond_eur_aggregate`, `cash_money_market_eur`, `mixed_balanced_eur`, `gold_eur`, `alternatives_illiquid` | Renta variable global (EUR), Renta fija agregada (EUR), Monetario y liquidez (EUR), Mixto equilibrado 60/40 (EUR), Oro / materias primas refugio (EUR), Alternativos e ilíquidos |
| `StressTestDegradationReason` | `no_analysis_instrument`, `insufficient_sample`, `low_r_squared`, `missing_capture_ratio`, `incomplete_crisis_window`, `forced_proxy` | Sin histórico en Análisis, Muestra insuficiente (< 24m o < 6 baj.), R² < 30%, Sin Downside Capture, Ventana incompleta, Proxy manual configurado |
| `StressTestBenchmarkSeriesSource` *(en `stress-test.contract.ts`)* | `user_monthly_series`, `system_reference_series` | Serie mensual propia del usuario (≥ 24 m), Serie mensual de referencia local-first del sistema (`2007-01`–`2025-12`) |
| `RetirementMarketProfile` | `prudent`, `base`, `optimistic`, `custom` | Prudente, Base, Optimista, Ajuste manual |
| `RetirementReturnSource` | `buckets_weighted`, `default_preset`, `manual_override` | Derivado de cubos, Preset de referencia, Ajuste manual |
| `RetirementEventKind` | `income`, `expense` | Ingreso, Gasto |
| `RetirementEventFrequency` | `one_time`, `monthly` | Puntual, Mensual |
| `RetirementEventTemplateKey` | `unemployment`, `ss_special_agreement`, `lump_sum`, `base_expense_change`, `custom` | Paro / sin ingresos, Convenio Especial SS, Ingreso / gasto puntual, Cambio de gasto base, Personalizado |
| `RetirementPhase` | `accumulation`, `bridge`, `pension` | Acumulación, Años puente, Pensión |
| `RetirementSolvencyStatus` | `surplus`, `tight`, `depleted` | Cubierto con margen, Margen ajustado, Capital insuficiente |
| `RetirementBridgeLiquidityStatus` | `not_applicable`, `strong`, `moderate`, `insufficient` | Sin años puente, Cobertura sólida (≥ 24m), Cobertura moderada (12–24m), Cobertura insuficiente (< 12m) |
| `RetirementSwrStatus` | `comfortable`, `elevated`, `high` | Cómoda (≤ 4,0%), Elevada (4,0–5,5%), Exigente (> 5,5%) |
| `RetirementStressStatus` | `robust`, `moderate`, `fragile` | Robusta (≥ 80%), Moderada (60–79%), Frágil (< 60%) |
| `MarketFundSheetSyncStatus` | `idle`, `syncing`, `ready`, `error` | Sin sincronizar, Sincronizando…, Actualizado, Error de sincronización |
| `HelpSectionGroup` *(en `help.contract.ts`, Spec 26)* | `overview`, `daily_wealth`, `planning`, `market`, `outputs_system` | Vista global, Patrimonio diario, Planificación, Mercado, Salidas y sistema |
| `HelpSectionId` *(en `help.contract.ts`, Spec 26)* | `dashboard`, `monthly-close`, `accounts`, `portfolio`, `transactions`, `goals`, `buckets`, `stress-test`, `retirement`, `analysis`, `watchlist`, `reports`, `settings` | Dashboard, Cierre Mensual, Cuentas y Flujo, Cartera, Transacciones, Objetivos, Cubos, Test de estrés, Plan de jubilación, Análisis, Watchlist, Informes, Ajustes y Datos |
| `HelpCalculationCategory` *(en `help.contract.ts`, Spec 26)* | `wealth_flow`, `goals_buckets`, `quantitative_market`, `stress_retirement` | Patrimonio y flujo, Objetivos y cubos, Cuantitativa y mercado, Estrés y jubilación |
| `HelpCalculationId` *(en `help.contract.ts`, Spec 26)* | `balance-cascade`, `savings-rate`, `portfolio-carry-forward`, `net-worth-distribution`, `monthly-close-anomalies`, `goals-pace`, `buckets-rebalance-kid`, `buckets-modified-dietz`, `returns-compound-rule-2b`, `drawdown-regimes`, `risk-ratios`, `benchmark-regression`, `rolling-returns`, `correlation-matrix`, `xray-overlap`, `dividends-analytics`, `stress-sensitivity-runway`, `stress-crisis-replay`, `retirement-projection-mc` | 19 fichas técnicas de cálculo en `CalculationDetailDialog` (`/help/:sectionId?calc=<id>`) |

---

## 5. Contratos Base de API REST (`/api/*`)

### 5.1 Formato estándar de errores (`ApiErrorSchema`)
Todas las respuestas `4xx` / `5xx` devuelven JSON con `{ code, message, details? }` (nunca `err.stack` ni errores crudos de SQLite):
- `400` → `VALIDATION_ERROR` (fallo de Zod o `ValidationError` de dominio).
- `401` → `UNAUTHORIZED` (cookie `cierre_session` ausente o inválida).
- `403` → `FORBIDDEN` (`Host` inválido, `Origin` no permitido o ausencia de `X-Cierre-Client: web`).
- `404` → `NOT_FOUND` (`NotFoundError` o ruta `/api/*` inexistente) | `MARKET_DATA_NOT_FOUND` (ticker inexistente en Yahoo Finance).
- `409` → `ZERO_BALANCE_REQUIRED` | `HISTORY_EXISTS` | `VEHICLE_DUPLICATE_ACTIVE` | `VEHICLE_DUPLICATE_ARCHIVED` | `CONFLICT`.
- `413` → `PAYLOAD_TOO_LARGE` (body superior al `bodyLimit` permitido).
- `429` → `TOO_MANY_REQUESTS` (rate limit local con `Retry-After`) | `MARKET_DATA_RATE_LIMITED` (límite de peticiones de proveedor externo).
- `500` → `INTERNAL_ERROR`.
- `502` → `MARKET_DATA_UNAVAILABLE` (error de red o respuesta no válida de Yahoo Finance).
- `504` → `MARKET_DATA_TIMEOUT` (tiempo de espera agotado al consultar Yahoo Finance).

### 5.2 Mapa completo de endpoints por Spec

| Spec | Método y Ruta | Caso de uso / Acción | Notas / Query params |
|---|---|---|---|
| **00** | `GET /api/health` | Infraestructura | Exenta de cookie; devuelve identidad (`app: "cierre-personal-finances"`), estado, versión y timestamp. |
| **00** | `POST /api/auth/bootstrap` | Infraestructura | Exenta de cookie (exige `Host`/`Origin` locales, `Sec-Fetch-Site` no cross-site, `X-Cierre-Client: web` y nonce one-time `X-Cierre-Bootstrap-Nonce` en producción estática); responde `204` y emite cookie `cierre_session` (`HttpOnly; SameSite=Strict`, más `Secure` cuando la petición llega por `https://`). |
| **00** | `POST /api/auth/logout` | Infraestructura | Revoca la sesión activa en memoria y limpia la cookie `cierre_session` (`HttpOnly; SameSite=Strict; Max-Age=0`, más `Secure` bajo `https://`), respondiendo `204`. |
| **02** | `GET /api/accounts` | `ListAccounts` | `?includeArchived=true\|false` |
| **02** | `POST /api/accounts` | `CreateAccount` | HTTP `201`. |
| **02** | `PATCH /api/accounts/:id` | `UpdateAccount` | — |
| **02** | `POST /api/accounts/:id/archive` | `ArchiveAccount` | Valida saldo `0,00 €` (`409`). |
| **02** | `POST /api/accounts/:id/unarchive` | `UnarchiveAccount` | — |
| **02** | `DELETE /api/accounts/:id` | `DeleteAccount` | Bloqueado si `hasHistory` (`409`). |
| **03** | `GET /api/vehicles` | `ListVehicles` | `?search=&type=&institution=&includeArchived=` |
| **03** | `POST /api/vehicles` | `CreateVehicle` | HTTP `201`; desde Spec 24 acepta `xrayComposition` opcional atómico en `UnitOfWork` (100 % offline); desde Spec 25 valida duplicados de `isinOrTicker`/`yahooTicker` (`409 VEHICLE_DUPLICATE_ACTIVE`, `409 VEHICLE_DUPLICATE_ARCHIVED`, opt-in `allowArchivedDuplicate?: boolean`). |
| **03** | `PATCH /api/vehicles/:id` | `UpdateVehicle` | Desde Spec 24 acepta `xrayComposition` opcional atómico en `UnitOfWork` (100 % offline); desde Spec 25 valida duplicados de `isinOrTicker`/`yahooTicker` (`409 VEHICLE_DUPLICATE_ACTIVE`, `409 VEHICLE_DUPLICATE_ARCHIVED`, opt-in `allowArchivedDuplicate?: boolean`). |
| **03** | `POST /api/vehicles/:id/archive` | `ArchiveVehicle` | Valida valor `0,00 €` (`409`). |
| **03** | `POST /api/vehicles/:id/unarchive` | `UnarchiveVehicle` | Desde Spec 25 valida duplicados de `isinOrTicker`/`yahooTicker` contra vehículos activos (`409 VEHICLE_DUPLICATE_ACTIVE`). |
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
| **10** | `GET /api/backup/export` | `ExportBackupJson` | Devuelve JSON `schemaVersion: 11` (24 tablas incluyendo snapshots X-Ray híbridos `scope = "vehicle"` y fichas unificadas `market_fund_sheets` + `market_fund_monthly_quotes`) y actualiza `lastBackupAt`. |
| **10** | `POST /api/backup/preview` | `PreviewBackupImport` | `bodyLimit` específico `10 MB`; valida Zod + FKs + coherencia de catálogos, jubilación, XOR X-Ray y fichas de mercado sin escribir en BD (acepta `schemaVersion: 1`–`11`). |
| **10** | `POST /api/backup/import` | `ImportBackupJson` | `bodyLimit` específico `10 MB`; reemplazo atómico (`UnitOfWork`, retrocompatible `v1`–`v10` promoviendo snapshots `analysis` vinculados a `vehicle`, y `v11`). |
| **10** | `POST /api/settings/demo-data` | `LoadDemoData` | Exige body `{ confirmOverwrite: true }`; escenario determinista completo + `catalog_options` + Cubos/KID + Análisis + Watchlist enriquecida + snapshots X-Ray/dividendos + Test de Estrés + 2 escenarios demo de Jubilación + fichas de mercado `v11` (`UnitOfWork`). |
| **10** | `POST /api/settings/reset` | `ResetAppData` | Exige body `{ confirmation: "BORRAR" }`; borrado total atómico de las 24 tablas (`UnitOfWork`) re-sembrando únicamente `catalog_options` por defecto (4 tipos de cuenta + 5 tipos de vehículo) y el benchmark MSCI World base en Análisis y Watchlist. |
| **22** | `GET /api/settings/catalog-options` | `ListCatalogOptions` | Devuelve `accountTypes` y `vehicleTypes` ordenados con `usageCount` calculado en vivo (garantizando la siembra idempotente de las 9 opciones base del sistema). |
| **22** | `POST /api/settings/catalog-options` | `CreateCatalogOption` | HTTP `201`; alta de opción personalizada con clave `key` autogenerada única (`max 30` por catálogo → `400 VALIDATION_ERROR`, unicidad de etiqueta normalizada → `409 CONFLICT`). |
| **22** | `PATCH /api/settings/catalog-options/:id` | `UpdateCatalogOption` | Renombra `label`/`shortLabel`, cambia `sortOrder` o alterna `isActive` (duplicado de etiqueta → `409 CONFLICT`; protege siempre `≥ 1` opción activa por catálogo → `400 VALIDATION_ERROR`). |
| **22** | `DELETE /api/settings/catalog-options/:id` | `DeleteCatalogOption` | HTTP `200` (`{ deleted: true }`); elimina físicamente solo opciones personalizadas sin uso (`400 VALIDATION_ERROR` si `isSystem = true` o última opción activa; `409 HISTORY_EXISTS` si `usageCount > 0`). |
| **11** | `POST /api/shutdown` | Infraestructura | Cierra HTTP y SQLite limpiamente. |
| **12** | `GET /api/instruments` | `ListAnalysisInstruments` | Catálogo de instrumentos de análisis (garantiza MSCI World precargado). |
| **12** | `POST /api/instruments` | `CreateAnalysisInstrument` | HTTP `201`; desde Spec 14 exige `linkedVehicleId` obligatorio y único (`400`/`409`) salvo `type = "index"` (`linkedVehicleId = null`). |
| **12** | `PATCH /api/instruments/:id` | `UpdateAnalysisInstrument` | Metadatos y `linkedVehicleId` (obligatorio y único por vehículo para `type ≠ "index"`, `null` obligatorio para `type = "index"`). |
| **12** | `DELETE /api/instruments/:id` | `DeleteAnalysisInstrument` | HTTP `204`; borrado atómico en cascada (bloqueado `409` si `isBenchmark`). |
| **12** | `GET /api/instruments/comparison` | `GetInstrumentComparison` | `?fromYear=&toYear=&onlyCommonYears=true\|false` (Tabla Excel + Gráficas 5 y 6). |
| **12** | `PUT /api/instruments/annual-returns/by-year` | `UpsertAnnualReturnsByYear` | Carga batch atómica de un año para múltiples instrumentos (`+ Añadir año`). |
| **12** | `PUT /api/instruments/:id/annual-returns` | `UpsertAnnualReturns` | Upsert/eliminación atómica de rentabilidades anuales manuales (`entries` + `deletions`). |
| **12** | `DELETE /api/instruments/:id/annual-returns/:year` | `DeleteAnnualReturn` | HTTP `204` (soporta `Eliminar dato` en popover inline). |
| **13** | `GET /api/instruments/:id/detail` | `GetInstrumentDetail` | `?year=YYYY` (Matriz Año × 12 Meses + Gráfica 7). |
| **13** | `PUT /api/instruments/:id/monthly-returns` | `UpsertMonthlyReturns` | Upsert/eliminación atómica de registros mensuales (`closePrice` y/o `returnBps`, `deletions`). |
| **13** | `DELETE /api/instruments/:id/monthly-returns/:yearMonth` | `DeleteMonthlyReturn` | HTTP `204`. |
| **13** | `POST /api/instruments/:id/import-csv/preview` | `PreviewInstrumentCsvImport` | Autodetecta formato y valida CSV (incl. Investing.com ES, Yahoo Finance `Adj Close` e `ignored_empty`) sin escribir en BD. |
| **13** | `POST /api/instruments/:id/import-csv/apply` | `ImportInstrumentCsv` | Importación atómica en `UnitOfWork` con `conflictPolicy`. |
| **14** | `GET /api/watchlist` | `ListWatchlistInstruments` | Catálogo Watchlist con `links`, `tags`, `inPortfolio` y semilla MSCI World garantizada. |
| **14** | `POST /api/watchlist` | `CreateWatchlistInstrument` | HTTP `201`; atómico (`UnitOfWork`) con `links` (`https://`) y `tags`. |
| **14** | `PATCH /api/watchlist/:id` | `UpdateWatchlistInstrument` | Actualiza ficha, benchmark, `links` y `tags` atómicamente (`UnitOfWork`). |
| **14** | `DELETE /api/watchlist/:id` | `DeleteWatchlistInstrument` | HTTP `204`; borrado en cascada (bloqueado `409` para semilla MSCI World). |
| **14** | `GET /api/watchlist/comparison` | `GetWatchlistComparison` | `?fromYear=&toYear=&onlyCommonYears=&type=&tag=&portfolioFilter=` (Tabla Excel + Gráficas 5 y 6). |
| **14** | `PUT /api/watchlist/annual-returns/by-year` | `UpsertWatchlistAnnualReturnsByYear` | Carga batch atómica de un año para múltiples instrumentos Watchlist. |
| **14** | `PUT /api/watchlist/:id/annual-returns` | `UpsertWatchlistAnnualReturns` | Upsert/eliminación atómica de rentabilidades anuales Watchlist. |
| **14** | `DELETE /api/watchlist/:id/annual-returns/:year` | `DeleteWatchlistAnnualReturn` | HTTP `204` (popover inline). |
| **15** | `GET /api/watchlist/:id/detail` | `GetWatchlistDetail` | `?year=YYYY` (Ficha enriquecida + Matriz mensual + Gráfica 7). |
| **15** | `PUT /api/watchlist/:id/monthly-returns` | `UpsertWatchlistMonthlyReturns` | Upsert/eliminación atómica mensual Watchlist. |
| **15** | `DELETE /api/watchlist/:id/monthly-returns/:yearMonth` | `DeleteWatchlistMonthlyReturn` | HTTP `204`. |
| **15** | `POST /api/watchlist/:id/import-csv/preview` | `PreviewWatchlistCsvImport` | Autodetección CSV (incl. Investing.com y Yahoo Finance `Adj Close`) sin escribir en BD. |
| **15** | `POST /api/watchlist/:id/import-csv/apply` | `ImportWatchlistCsv` | Importación atómica en `UnitOfWork` con `conflictPolicy`. |
| **15** | `POST /api/watchlist/:id/copy-to-analysis` | `CopyWatchlistToAnalysis` | Copia atómica de histórico anual/mensual hacia `/analysis` de un vehículo de Cartera (sin borrar de Watchlist); desde Spec 19 propaga también snapshots X-Ray y de dividendos/splits si el origen tiene `fetchedAt` más reciente. |
| **16** | `GET /api/buckets` | `GetBucketsOverview` | Estado de los 4 cubos + `unassigned`, KPIs (patrimonio, alertas, KID medio ponderado, YTD), activos por cubo y tabla anual YTD + histórico (Gráfica 8). |
| **16** | `PUT /api/buckets/targets` | `UpdateBucketTargets` | Reemplazo atómico (`UnitOfWork`) de los 4 objetivos y tolerancias absolutas (`Σ targetBps === 10000`). |
| **16** | `PATCH /api/buckets/assignments` | `BulkAssignBuckets` | Asignación masiva atómica (`UnitOfWork`) de `bucketKey` y/o `kidRiskLevel` (`0–7`) sobre cuentas y vehículos. |
| **17** | `POST /api/market-data/yahoo/range/preview` | `PreviewYahooHistoricalRange` | Consulta bajo demanda a Yahoo Finance (`yahoo-finance2` v4.1.0) en rango mensual o anual, extrae último día hábil y detecta conflictos y divisa ≠ `EUR` sin escribir en BD. |
| **17** | `POST /api/market-data/yahoo/range/apply` | `ApplyYahooHistoricalRange` | Integra atómicamente (`UnitOfWork`) solo las filas seleccionadas con `source = "yahoo_finance"`, opción `replaceAll` y guardado opcional de `yahooTicker`. |
| **17** | `POST /api/market-data/yahoo/monthly-batch/preview` | `PreviewYahooMonthlyBatch` | Consulta en lote (`1..50` ítems entre Análisis y Watchlist) para un `YYYY-MM` con deduplicación por ticker y aislamiento de errores fila a fila. |
| **17** | `POST /api/market-data/yahoo/monthly-batch/apply` | `ApplyYahooMonthlyBatch` | Persiste atómicamente (`UnitOfWork`) las filas seleccionadas en `instrument_monthly_returns` y `watchlist_monthly_returns` + tickers modificados. |
| **18** | `GET /api/market-data/yahoo/search` | `SearchYahooSymbols` | `?q=` (`2..80` chars, anti-URL/inyección); consulta bajo demanda Yahoo + batch `quote()` top 8 con degradación elegante y ranking `EUR` / bolsas europeas. |
| **18** | `GET /api/instruments/analytics` | `GetInstrumentQuantitativeAnalytics` | `?fromYear=&toYear=&benchmarkId=&riskFreeRateBps=` (100 % local/offline; Riesgo, Benchmark, Regímenes, Crisis, Rolling 3A/5A y Correlación en `/analysis`). |
| **18** | `GET /api/instruments/:id/analytics` | `GetInstrumentDetailAnalytics` | `?fromYear=&toYear=&benchmarkId=&riskFreeRateBps=` (100 % local/offline; detalle cuantitativo individual de `/analysis/:id`). |
| **18** | `GET /api/watchlist/analytics` | `GetWatchlistQuantitativeAnalytics` | `?fromYear=&toYear=&benchmarkId=&riskFreeRateBps=&type=&tag=&portfolioFilter=` (100 % local/offline; comparativa cuantitativa en `/watchlist`). |
| **18** | `GET /api/watchlist/:id/analytics` | `GetWatchlistDetailAnalytics` | `?fromYear=&toYear=&benchmarkId=&riskFreeRateBps=` (100 % local/offline; detalle cuantitativo individual de `/watchlist/:id`, priorizando `benchmarkInstrumentId`). |
| **19** | `POST /api/market-data/yahoo/profile/preview` | `PreviewWatchlistYahooProfile` | Consulta bajo demanda `quoteSummary` sin escribir en BD; devuelve diff campo a campo (`6` campos) premarcando solo vacíos y protegiendo valores manuales (`conflict`). |
| **19** | `POST /api/market-data/yahoo/xray/refresh` | `RefreshInstrumentXRay` | Consulta bajo demanda `quoteSummary` y aplica `XRayCompositionMerger` (Spec 24: `scope: vehicle \| analysis \| watchlist`, `resetManual?: boolean` con fusión no destructiva por defecto) en `UnitOfWork`. |
| **19** | `POST /api/market-data/yahoo/xray/refresh-batch` | `RefreshInstrumentXRayBatch` | Refresco en lote (`1..25` ítems) deduplicando peticiones por `yahooTicker`, resolviendo target canónico por vehículo y aplicando fusión no destructiva en `UnitOfWork`. |
| **19** | `POST /api/market-data/yahoo/dividends/refresh` | `RefreshInstrumentDividends` | Consulta bajo demanda `chart(..., { events: "div|split" })` y realiza upsert atómico (`UnitOfWork`) en `instrument_dividend_snapshots`. |
| **19** | `GET /api/instruments/:id/xray` | `GetInstrumentXRay` | 100 % local/offline; devuelve snapshot X-Ray individual en `/analysis/:id` (Gráfica 13; Spec 24: resuelve primero el snapshot canónico `scope = "vehicle"` si está enlazado a un vehículo de cartera). |
| **19** | `GET /api/watchlist/:id/xray` | `GetInstrumentXRay` | 100 % local/offline; devuelve snapshot X-Ray individual en `/watchlist/:id` (Gráfica 13; hasta `50` posiciones híbridas/manuales con `compositionOrigin` y `hasWeightOverflow`). |
| **19** | `GET /api/instruments/xray-overlap` | `GetXRayOverlap` | `?mode=portfolio_weighted\|equal&instrumentIds=` (100 % local/offline; resuelve snapshots canónicos `scope = "vehicle"`, cruza hasta `50` posiciones con `XRayHoldingMatcher` y expone `totalHoldingsCount`, `compositionOrigin`, `vehicleId` y `hasWeightOverflow`). |
| **19** | `GET /api/watchlist/xray-overlap` | `GetXRayOverlap` | `?instrumentIds=` (100 % local/offline; solapamiento equitativo en Watchlist cruzando hasta `50` posiciones con `XRayHoldingMatcher` y metadatos `totalHoldingsCount`/`compositionOrigin`). |
| **19** | `GET /api/instruments/:id/dividends` | `GetInstrumentDividends` | 100 % local/offline; agregación anual en `BigInt`, `YoY`, CAGR 5A años completos, pagos ex-dividendo y splits en `/analysis/:id` (Gráfica 14). |
| **19** | `GET /api/watchlist/:id/dividends` | `GetInstrumentDividends` | 100 % local/offline; historial analítico de dividendos y splits en `/watchlist/:id` (Gráfica 14). |
| **19** | `POST /api/monthly-close/suggest-valuations` | `SuggestMonthlyCloseValuations` | **Solo lectura** (cero escrituras en BD); consulta precio real `close` (`priceMode: "raw"`) del último día hábil en `EUR`, multiplica `infoUnits × close` en `BigInt` y devuelve elegibles + excluidos con motivo explícito. |
| **20** | `GET /api/reports/metadata` | `GetReportsMetadata` | 100 % local/offline; devuelve `currentMonth`, `latestClosedMonth`, `earliestMonth`, `availableYears` y `hasData` para poblar `/reports`. |
| **20** | `GET /api/reports/executive` | `GetExecutiveReport` | `?fromMonth=YYYY-MM&toMonth=YYYY-MM` (máx. 240 meses, sin fechas futuras); devuelve el DTO completo precalculado para `/reports/executive/print` (KPIs, series, distribución, cubos, cuentas, vehículos, liquidaciones del periodo y objetivos). |
| **20** | `GET /api/reports/ledger.xlsx` | `GenerateLedgerWorkbook` | `?asOfMonth=YYYY-MM` (opcional, default mes actual); descarga binaria OOXML (`fintrack-libro-contable-YYYY-MM.xlsx`) de 8 pestañas con celdas numéricas/fechas reales, cabeceras congeladas y sanitización OWASP CWE-1236. |
| **21** | `POST /api/stress-test/evaluate` | `EvaluateStressTest` | **Solo lectura** (cero escrituras en BD, 100 % local/offline). Body opcional `{ shockBps?, crisisId?, customMonthlyExpenseCents? }` (`404` si `crisisId` no existe); devuelve sensibilidad, replay de crisis, comparativa MSCI World / 60-40 EUR, desglose por cubos y vehículos, colchón de liquidez y catálogo de 6 proxies. |
| **21** | `PUT /api/stress-test/assumptions/:vehicleId` | `UpsertStressTestAssumption` | Persiste supuesto de estrés (`auto \| proxy \| manual`, proxy, shocks manuales y notas) para un vehículo del `userId` (`404` si el vehículo no existe o es ajeno). |
| **21** | `DELETE /api/stress-test/assumptions/:vehicleId` | `DeleteStressTestAssumption` | HTTP `204`; elimina el supuesto personalizado del vehículo y lo devuelve al comportamiento automático por defecto (`404` si el vehículo no existe o es ajeno). |
| **21** | `POST /api/stress-test/custom-crises` | `CreateCustomStressCrisis` | HTTP `201`; alta con validación estricta de completitud de los 10 campos obligatorios en EUR (`400` si falta alguno, hay incoherencia temporal/signo o se supera el límite de 100 episodios). |
| **21** | `PATCH /api/stress-test/custom-crises/:id` | `UpdateCustomStressCrisis` | Actualización completa de un episodio personalizado del `userId` (`404` si no existe o es ajeno). |
| **21** | `DELETE /api/stress-test/custom-crises/:id` | `DeleteCustomStressCrisis` | HTTP `204`; elimina un episodio personalizado del `userId` (los 4 episodios curados del sistema son inmutables). |
| **23** | `GET /api/retirement/defaults` | `GetRetirementDefaults` | 100 % local/offline; precarga patrimonio líquido (sin Cubo 4 por defecto), Cubo 1, ilíquidos Cubo 4, coste base inicial, medias de los últimos `≤ 12` meses cerrados, presets derivados de cubos y escenario inicial sugerido. |
| **23** | `POST /api/retirement/evaluate` | `EvaluateRetirementProjection` | **Solo lectura** (cero escrituras en BD, 100 % local/offline). Body `{ scenarioA, scenarioB?, includeStressTest?, stressSeed? }`; devuelve proyección A, opcional B, `comparisonDelta`, diagnóstico en 3 frases (con 3 palancas si agota), trayectoria anual y Monte Carlo determinista opcional. |
| **23** | `POST /api/retirement/convert-pension` | `ConvertRetirementPension` | **Solo lectura**. Body `{ grossMonthly14PaymentsCents, estimatedIrpfBps }`; convierte pensión de 14 pagas brutas a 12 pagas netas exactas en `BigInt`. |
| **23** | `GET /api/retirement/scenarios` | `ListRetirementScenarios` | Lista escenarios guardados del `userId` ordenados (`isDefault` primero, `updatedAt` desc). |
| **23** | `POST /api/retirement/scenarios` | `CreateRetirementScenario` | HTTP `201`; persiste escenario validado (`400` si supera `20` escenarios o invariantes inválidos). |
| **23** | `PATCH /api/retirement/scenarios/:id` | `UpdateRetirementScenario` | Actualiza escenario propio del `userId` (`404` si inexistente o ajeno). |
| **23** | `DELETE /api/retirement/scenarios/:id` | `DeleteRetirementScenario` | HTTP `204`; elimina escenario propio del `userId` (`404` si inexistente o ajeno). |
| **24** | `POST /api/market-data/yahoo/xray/preview` | `PreviewYahooXRay` | **Solo lectura** (cero escrituras en BD); body `{ yahooTicker }` validado anti-SSRF; devuelve desglose Yahoo normalizado para precarga en `VehicleDrawer` o editor. |
| **24** | `GET /api/vehicles/:id/xray` | `GetInstrumentXRay` | 100 % local/offline; devuelve snapshot canónico `scope = "vehicle"`, `compositionOrigin`, `totalHoldingsWeightBps` y `hasWeightOverflow` (`404` si inexistente o ajeno). |
| **24** | `PUT /api/vehicles/:id/xray` | `SaveManualXRayComposition` | Persistencia atómica (`UnitOfWork`) de posiciones (`<= 50`, `Σ <= 100%`), reparto de activos (`Σ <= 100%`) y sectores (`Σ <= 100%`) para un vehículo (con o sin ticker Yahoo). |
| **24** | `PUT /api/instruments/:id/xray` | `SaveManualXRayComposition` | Persistencia atómica; resuelve al snapshot canónico del vehículo si `linkedVehicleId !== null`, o al snapshot `analysis` si es índice. |
| **24** | `PUT /api/watchlist/:id/xray` | `SaveManualXRayComposition` | Persistencia manual/híbrida atómica en Watchlist (`<= 50` posiciones, sectores y reparto opcionales). |
| **24** | `GET /api/instruments/xray-known-holdings` | `ListKnownXRayHoldings` | 100 % local/offline; catálogo deduplicado `{ symbol, name, instrumentsCount }` de todos los snapshots del `userId` para autocompletado del editor. |
| **25** | `GET /api/market-data/fund-sheet/:ticker` | `GetMarketFundSheet` | 100 % local/offline; devuelve `{ exists, yahooTicker, sheet, monthlyQuotes, yearRows, coverageSummary, linkedEntities }` para el ticker normalizado del `userId` (`400` si no cumple `YahooTickerSchema`). |
| **25** | `POST /api/market-data/yahoo/fund-sheet/sync` | `SyncMarketFundSheet` | Body `{ yahooTicker, forceRefresh?: boolean }` (rate-limit bucket `market_data`); Política **1.A**: descarga paralela `quoteSummary` + `chart(events: "div\|split")` fuera de transacción, reutiliza caché si `forceRefresh: false` y ya está `ready`, y aplica reemplazo atómico en `UnitOfWork` propagando a X-Ray (vía `XRayCompositionMerger`), dividendos, históricos `yahoo_finance` y campos `null` de Watchlist sin alterar datos manuales/CSV ni `valuations`. |

> **Nota (`Spec 26` — Manual de Usuario Integrado `/help`):** `Spec 26` opera 100 % en local dentro de la SPA con contratos tipados en `src/shared/contracts/help.contract.ts` y módulos estáticos en `src/ui/features/help/content/`; no añade tablas SQLite, endpoints REST ni cambios en el Backup JSON (`schemaVersion: 11`).

---

## 6. Contratos de Series Históricas (19 Gráficas Recharts)

Todas las series se calculan en servicios de dominio puros (`src/domain/services/`) y se devuelven ordenadas cronológicamente (`yearMonth` o `year` ascendente) sin rellenar ceros ni interpolar datos ausentes (`null` → `N/D`). El selector de rango (`6m` / `1y` / `all` en patrimonio; `5A` / `10A` / `Todo` / rango personalizado en análisis) se aplica sobre la serie disponible.

1. **Gráfica 1 — Evolución del Patrimonio Neto (`Spec 09`, en `GET /api/dashboard`):**
   `netWorthHistory: Array<{ yearMonth, liquidityCents, portfolioCents, netWorthCents, isEstimated }>`
2. **Gráfica 2 — Ingresos, Gastos y Ahorro (`Spec 05`, en `GET /api/monthly-flows/history`):**
   `points: Array<{ yearMonth, incomeCents, expenseCents, netSavingsCents, savingsRateRatio, isClosed }>`
3. **Gráfica 3 — Evolución de Cartera (`Spec 06`, en `GET /api/portfolio`):**
   `portfolioHistory: Array<{ yearMonth, totalValueCents, netContributedCents, gainLossCents, gainLossRatio, isEstimated }>`
4. **Gráfica 4 — Histórico del Vehículo (`Spec 06`, en `GET /api/portfolio/:id`):**
   `vehicleHistory: Array<{ yearMonth, totalValueCents, netContributedCents, gainLossCents, gainLossRatio, monthlyChangeCents, isEstimated }>`
5. **Gráfica 5 — Comparativa Anual en Barras (`Spec 12` en `/analysis` y `Spec 14` en `/watchlist`):**
   Hasta 5 instrumentos seleccionados (MSCI World por defecto, deseleccionable); `cellsByYear[year].returnBps` (`null` → sin barra, `N/D`).
6. **Gráfica 6 — Evolución Anual en Líneas (`Spec 12` en `/analysis` y `Spec 14` en `/watchlist`):**
   Todos los instrumentos seleccionados por defecto (deseleccionables, incluido MSCI World); modo `Rentabilidad anual (%)` (`returnBps`) por defecto con toggle a `Base 100 acumulada` (`base100ByYear`), siempre con `connectNulls={false}`.
7. **Gráfica 7 — Detalle Mensual por Año (`Spec 13` en `/analysis/:id` y `Spec 15` en `/watchlist/:id`):**
   `selectedYearSeries: Array<{ month, yearMonth, closePrice, storedReturnBps, effectiveReturnBps, returnOrigin, source }>` — barras mensuales `% var.` con conmutador a serie de precio `Último` (`EmptyState` si el año carece de precios de cierre) y resumen anual (`summary`: `yearsWithData`, `positiveYearsCount`, `cagrBps`, `bestYear`, `worstYear`, `positiveYearsRatio`).
8. **Gráfica 8 — Distribución Real vs. Objetivo por Cubo (`Spec 16`, en `GET /api/buckets`):**
   `buckets: Array<{ bucketKey, shortLabel, actualBps, targetBps, toleranceBps, deviationBps, actualValueCents, targetValueCents }>` — barras agrupadas comparando asignación real frente a objetivo para los 4 cubos patrimoniales, con conmutador `Porcentaje (%) | Importe (€)` y tooltip con desviación y banda de tolerancia.
9. **Gráfica 9 — Evolución Base 100 mensual y regímenes de mercado (`Spec 18`, en `GET /api/instruments/analytics`, `/api/watchlist/analytics` y detalle `/:id/analytics`):**
   `monthsTimeline` + `rows[].monthlySeries: Array<{ yearMonth, base100, drawdownBps }>` + `regimeBands: Array<{ regime, fromMonth, toMonth }>` — líneas Base 100 mensuales hasta 6 series (2 series en detalle) con bandas de fondo `<ReferenceArea>` (`crisis` / `recovery`, umbral `DD ≤ -10%`).
10. **Gráfica 10 — Drawdown comparativo (Underwater) (`Spec 18`, mismos endpoints `/analytics`):**
    Curvas *underwater* `drawdownBps <= 0` desde el máximo acumulado previo para hasta 6 series en comparativa o 2 series (*Instrumento vs. Benchmark*) en detalle individual.
11. **Gráfica 11 — Matriz de correlación mensual (-1 a +1) (`Spec 18`, en `/analysis` y `/watchlist`):**
    `correlationMatrix: { instrumentIds, cells: Array<{ rowInstrumentId, colInstrumentId, correlation, commonMonthsCount, isLowSample }> }` — heatmap cuadrado hasta 12 instrumentos (diagonal `1,00`, `N/D` si `< 12` meses comunes, aviso si `< 24` meses comunes).
12. **Gráfica 12 — Retornos móviles anualizados (Rolling Returns 3A / 5A) (`Spec 18`, en comparativa y detalle):**
    `rolling3y` (`36` m) y `rolling5y` (`60` m) con `points: Array<{ endMonth, cagrBps }>`, `windowsCount`, `worst`, `medianBps`, `best` y `positiveWindowsRatio`, estrictamente en ventanas consecutivas sin huecos.
13. **Gráfica 13 — Pesos por sector X-Ray (`Spec 19`, en `GET /api/instruments/:id/xray` y `GET /api/watchlist/:id/xray`):**
    `snapshot.sectorWeights: Array<{ sector: XRaySector, weightBps }>` ordenado descendentemente — `BarChart` horizontal (`layout="vertical"`) con etiquetas `es-ES` y porcentajes `tabular-nums` a la derecha.
14. **Gráfica 14 — Evolución anual de dividendos por participación (`Spec 19`, en `GET /api/instruments/:id/dividends` y `GET /api/watchlist/:id/dividends`):**
    `annualRows: Array<{ year, isCurrentPartialYear, paymentsCount, totalAmountText, yoyChangeBps, payments }>` (entregado en orden descendente por año para la tabla expandible y representado cronológicamente ascendente en la gráfica) — `BarChart` vertical en divisa nativa reportada por Yahoo (importes brutos estrictamente analíticos sin IRPF) con diferenciación visual del año parcial `En curso`.
15. **Gráfica 15 — Impacto por cubo patrimonial en sensibilidad (`Spec 21`, en `POST /api/stress-test/evaluate`):**
    `sensitivity.buckets: Array<{ bucketKey, currentValueCents, portfolioWeightBps, estimatedShockBps, estimatedImpactCents, postStressValueCents, lossContributionBps }>` — `BarChart` horizontal (`layout="vertical"`) con `<ReferenceLine>` vertical punteada del shock de referencia de `MSCI World EUR`.
16. **Gráfica 16 — Concentración de riesgo por vehículo (`Spec 21`, en `POST /api/stress-test/evaluate`):**
    Top 6 vehículos de `sensitivity.vehicles` ordenados por `lossContributionBps` descendente + `sensitivity.topTwoLossShareBps` — `BarChart` horizontal (`layout="vertical"`) destacando en `--color-warning` los vehículos conservadores con caída `> 10%`.
17. **Gráfica 17 — Comparativa del episodio histórico (`Spec 21`, en `POST /api/stress-test/evaluate`):**
    `crisisReplay` (`estimatedDrawdownBps`, `activeEpisode.msciWorldDrawdownBps`, `activeEpisode.balanced6040DrawdownBps`, `crisisReplay.buckets[]`) — doble `BarChart` horizontal comparando *Mi cartera* frente a *MSCI World EUR* y *Cartera 60/40 EUR*, seguido del desglose por los cubos patrimoniales (incluyendo `Sin asignar` si existen activos sin cubo) y nota contextual del episodio.
18. **Gráfica 18 — Trayectoria patrimonial real (Escenario A vs. B) (`Spec 23`, en `POST /api/retirement/evaluate`):**
    `projectionA.annualSeries` y opcional `projectionB.annualSeries: Array<{ age, phase, startingCapitalCents, annualContributionCents, annualBaseExpenseCents, annualPensionCents, annualEventsNetCents, annualNetWithdrawalCents, annualGrossWithdrawalCents, annualEstimatedTaxCents, annualGrowthCents, endingCapitalCents, endingCostBasisCents, realWithdrawalRateBps }>` — `ComposedChart` con área Escenario A (`--color-brand`), línea discontinua Escenario B (`--color-positive`), banda sombreada `<ReferenceArea>` de *Años puente* y líneas `<ReferenceLine>` en *Retiro* y *Pensión*.
19. **Gráfica 19 — Abanico de estrés Monte Carlo (`P10–P90`) (`Spec 23`, en `POST /api/retirement/evaluate` con `includeStressTest: true`):**
    `projectionA.stressTest.fanSeries: Array<{ age, p10Cents, p25Cents, p50Cents, p75Cents, p90Cents }>` — `ComposedChart` determinista (`1.500` simulaciones, semilla fija) con banda exterior `P10–P90`, banda intercuartil `P25–P75`, mediana `P50` y referencia de agotamiento `P10` si existe.

> **Reutilización en las Vistas Imprimibles A4 (`Spec 20` y `Spec 23`):** `/reports/executive/print` reutiliza las **Gráficas 1**, **2** y **8**, y `/retirement/print` reutiliza la **Gráfica 18**, siempre en componentes Recharts estáticos con dimensiones explícitas (`width`/`height`), `isAnimationActive={false}` y sin `ResponsiveContainer` para exportación limpia a PDF vía `@media print`.