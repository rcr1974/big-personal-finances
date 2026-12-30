# Spec 25 — Ficha Unificada de Mercado del Fondo/ETF y Sincronización Automática con Yahoo Finance (`S82`–`S87`)

> **Sesiones asignadas:**
> - `S82` (Parte A1 — Esquema SQLite `0012_*` (`market_fund_sheets` y `market_fund_monthly_quotes`), Entidades, Contratos Zod, Repositorios Drizzle y Backup `schemaVersion: 11`): `feat(s82-spec25): esquema 0012, ficha unificada de mercado, repositorios y backup v11`
> - `S83` (Parte A2 — Ampliación de `MarketDataProvider` y `YahooFinanceMarketDataProvider`: extracción completa de `quoteSummary` (`fundPerformance`, Morningstar, ratios RV, calidad crediticia RF, 52s/medias) + `chart` unificado con `events: "div|split"` y `FakeMarketDataProvider`): `feat(s83-spec25): extraccion enriquecida de yahoo finance y chart unificado con eventos`
> - `S84` (Parte A3 — Casos de Uso `SyncMarketFundSheet` (reemplazo atómico 1.A con propagación a X-Ray/dividendos/históricos respetando manuales y CSV) y `GetMarketFundSheet`, Rutas REST `/api/market-data/yahoo/fund-sheet/*`, Demo y `sample-data` `v11`): `feat(s84-spec25): sincronizacion atomica de ficha de mercado, rutas api y sample-data v11`
> - `S85` (Parte B1 — Capa API UI `market-fund-sheet.api.ts`, Hook de Sincronización en Segundo Plano `useBackgroundFundSheetSync` y Componentes Compartidos `src/ui/components/domain/market-sheet/`): `feat(s85-spec25): hooks api, sync en segundo plano y bloques ui de ficha de mercado`
> - `S86` (Parte B2 — Cartera `/portfolio` y `/portfolio/:id`: Pestañas «Mi posición» | «Ficha del fondo» y Sincronización Automática en Segundo Plano al Crear/Editar Vehículo): `feat(s86-spec25): ficha del fondo en detalle de cartera y sync automatico al crear vehiculo`
> - `S87` (Parte B3 — Watchlist y Análisis: Pestaña «Ficha de mercado» y Sync Automático en Segundo Plano en Alta/Edición, `Doc-Sync` Completo y Suite Playwright E2E): `feat(s87-spec25): ficha de mercado en watchlist y analisis, doc-sync y e2e`
>
> **Dependencias de paquetes:** **Cero paquetes nuevos** (reutiliza `zod`, `drizzle-orm`, `hono`, `recharts`, `lucide-react`, `@tanstack/react-query`, `yahoo-finance2` v4.1.0 y primitivos `shadcn/ui` ya instalados).
>
> **Referencias visuales (`S85`–`S87`):** `docs/design/design.md` (secciones 2, 3, 4, 6, 7 y 8) + reutilización estricta de tokens `@theme`, `KpiCard`, `MonthlyYearChart`, `MonthlyMatrixTable`, `VehicleXRayCompositionCard` / `InstrumentXRayDetailView` e `InstrumentDividendsTabPanel`.

---

## 1. Objetivo y dependencias

- **Depende de:**
  - `Spec 00`–`Spec 01` (seguridad OWASP, `sessionAuthMiddleware`, CSP estricta `img-src 'self' data:` / `connect-src 'self'`, `DomainError`, `Clock`, `UnitOfWork`).
  - `Spec 03` y `Spec 06` (`vehicles`, `CreateVehicle`, `UpdateVehicle`, `GetVehicleDetail`, `/portfolio` y `/portfolio/:id`).
  - `Spec 10` (Backup JSON, `BackupIntegrityValidator`, `LoadDemoData` y `ResetAppData` — evoluciona a `schemaVersion: 11`).
  - `Spec 11` (runtime único + Playwright E2E).
  - `Spec 17`–`Spec 19` (`MarketDataProvider`, `MarketHistoryAggregator`, `YahooTickerSearchPopover`, `instrument_dividend_snapshots`, `WatchlistProfileEnricher`).
  - `Spec 24` (`instrument_xray_snapshots` con fuente única de verdad por vehículo, `XRayCompositionMerger`, `XRayCompositionEditorDrawer`).
- **Objetivo:**
  Desacoplar limpiamente la **Ficha de Mercado del Fondo/ETF** (comportamiento puro del instrumento en mercado, independiente de cuánto dinero o participaciones tenga el usuario) de la **Posición Patrimonial Invertida** (`vehicles`, `valuations`, `capital_transactions`), garantizando que:
  1. **Fuente única de mercado por `(user_id, yahoo_ticker)`:** toda la información de mercado del fondo/ETF (perfil, costes vs categoría, ratings Morningstar, rentabilidad y riesgo oficial vs categoría, ratios ampliados de renta variable, calidad crediticia de renta fija, serie mensual histórica de VL/rentabilidad, X-Ray y dividendos/splits) se almacene una sola vez y se comparta entre **Cartera**, **Watchlist** y **Análisis**.
  2. **Explotación completa de `yahoo-finance2`:** extraer y presentar los bloques de alto valor que `quoteSummary` y `chart` ya proporcionan y que hasta ahora se descartaban (rentabilidades `YTD/1M/3M/1A/3A/5A/10A` vs categoría, `Alpha/Beta/R²/Volatilidad/Sharpe/Treynor` a 3/5/10 años, estrellas Morningstar, TER medio de la categoría, rotación anual, gestor, capitalización mediana, `P/S`, `P/CF`, crecimiento beneficios 3y, distribución crediticia de bonos `AAA`–`<B`, rango 52 semanas y medias móviles 50/200d).
  3. **Sincronización automática en segundo plano al crear o vincular ticker (Política 2.B):** al crear o editar un fondo/ETF con `yahooTicker` desde **cualquier pantalla** (Cartera, Watchlist o Análisis), el alta responde al instante (100 % offline-safe) y dispara automáticamente en segundo plano la descarga completa desde Yahoo mostrando estado vivo (*Sincronizando… / Actualizado / Error con reintentar*). Si ese `yahooTicker` ya tiene ficha sincronizada, se reutiliza al instante sin volver a descargar.
  4. **Actualización limpia por reemplazo atómico (Política 1.A):** cada vez que se pulsa *«Actualizar desde Yahoo Finance»*, primero se descarga todo fuera de transacción (si Yahoo falla no se pierde nada previo) y, al recibir respuesta válida, se reemplazan atómicamente en `UnitOfWork` todos los datos de origen Yahoo (ficha, serie mensual de mercado, dividendos, X-Ray Yahoo e históricos `yahoo_finance` de instrumentos vinculados), **preservando intactos** los datos manuales/CSV (`manual`, `manual_override`, bloques manuales de sectores/reparto, históricos `manual`/`csv`) y sin tocar nunca la posición patrimonial del usuario.
  5. **Integración visual coherente (Política 3):** pestañas **`Mi posición`** | **`Ficha del fondo`** en `/portfolio/:id` y pestaña **`Ficha de mercado`** reutilizando los mismos componentes compartidos en `/watchlist/:id` y `/analysis/:id`.
- **Fuera de alcance explícito (Anti-Scope):**
  - **NO** sobrescribir ni generar automáticamente `valuations` (valoraciones patrimoniales de tu cartera en `vehicles`) ni `capital_transactions` desde esta sincronización: la Ficha del fondo refleja exclusivamente el comportamiento del instrumento.
  - **NO** realizar llamadas síncronas a Yahoo Finance dentro de `POST /api/vehicles`, `POST /api/instruments` ni `POST /api/watchlist`: las llamadas externas siguen aisladas bajo `/api/market-data/yahoo/*` para preservar determinismo y uso offline.
  - **NO** cargar imágenes externas (p. ej. `styleBoxUrl` de Morningstar/Yahoo) en `<img>` del navegador para mantener intacta la CSP (`img-src 'self' data:`) y evitar tracking/SSRF; si Yahoo devuelve `styleBoxUrl`, solo se parsea en backend a un enum cerrado seguro si es reconocible, o se omite.
  - **NO** introducir scraping ni proveedores externos adicionales a `yahoo-finance2`.
  - **NO** modificar `AGENTS.md`, `eslint.config.js`, `scripts/check-guardrails.mjs` ni migraciones SQLite previas (`0000`–`0011`).

---

## 2. Reglas de negocio, modelo de datos e invariantes

### 2.1 Modelo de datos: 2 nuevas tablas y migración SQLite `0012_*`
Se añaden **2 tablas** en un nuevo módulo `src/infrastructure/persistence/drizzle/schema-market-sheet.ts` conectado a `schema.ts` (el total del glosario pasa de **22** a **24 tablas**):

#### Tabla 3.23 `market_fund_sheets` (Ficha de mercado unificada por `yahoo_ticker`)
| Columna SQL (`snake_case`) | Propiedad Dominio/DTO (`camelCase`) | Tipo SQLite | Restricciones / Semántica |
|---|---|---|---|
| `id` | `id` | `TEXT` | `PRIMARY KEY` (UUID v4) |
| `user_id` | `userId` | `TEXT` | `NOT NULL DEFAULT 'local-user'` |
| `yahoo_ticker` | `yahooTicker` | `TEXT` | `NOT NULL` (normalizado en mayúsculas; `UNIQUE(user_id, yahoo_ticker)`) |
| `short_name` | `shortName` | `TEXT` | `NULL` (`<= 120` chars) |
| `currency` | `currency` | `TEXT` | `NULL` (`<= 12` chars, mayúsculas, ej. `EUR`, `USD`) |
| `exchange_name` | `exchangeName` | `TEXT` | `NULL` (`<= 40` chars) |
| `legal_type` | `legalType` | `TEXT` | `NULL` (`<= 60` chars, ej. `Exchange Traded Fund`, `Open Ended Investment Company`) |
| `fund_inception_date` | `fundInceptionDate` | `TEXT` | `NULL` (ISO `YYYY-MM-DD`) |
| `asset_manager` | `assetManager` | `TEXT` | `NULL` (`<= 100` chars) |
| `category` | `category` | `TEXT` | `NULL` (`<= 100` chars) |
| `ter_bps` | `terBps` | `INTEGER` | `NULL` (`0..10000`, ej. `22` = `0,22%`) |
| `category_ter_bps` | `categoryTerBps` | `INTEGER` | `NULL` (`0..10000`, TER medio de la categoría) |
| `aum_millions` | `aumMillions` | `INTEGER` | `NULL` (`>= 0`, patrimonio gestionado en millones) |
| `aum_currency` | `aumCurrency` | `TEXT` | `NULL` (`<= 12` chars) |
| `dividend_yield_bps` | `dividendYieldBps` | `INTEGER` | `NULL` (`0..100000`) |
| `annual_holdings_turnover_bps` | `annualHoldingsTurnoverBps` | `INTEGER` | `NULL` (`0..1000000`, rotación anual en `bps`) |
| `manager_name` | `managerName` | `TEXT` | `NULL` (`<= 120` chars) |
| `manager_start_date` | `managerStartDate` | `TEXT` | `NULL` (ISO `YYYY-MM-DD`) |
| `description` | `description` | `TEXT` | `NULL` (`<= 2000` chars, sanitizado sin chars de control/bidi) |
| `morningstar_overall_rating` | `morningstarOverallRating` | `INTEGER` | `NULL` (`1..5`) |
| `morningstar_return_rating` | `morningstarReturnRating` | `INTEGER` | `NULL` (`1..5`) |
| `morningstar_risk_rating` | `morningstarRiskRating` | `INTEGER` | `NULL` (`1..5`) |
| `last_price_text` | `lastPriceText` | `TEXT` | `NULL` (decimal exacto `<= 6` decimales, ej. `"132.45"`) |
| `last_price_date` | `lastPriceDate` | `TEXT` | `NULL` (ISO `YYYY-MM-DD`) |
| `fifty_two_week_low_text` | `fiftyTwoWeekLowText` | `TEXT` | `NULL` (decimal exacto) |
| `fifty_two_week_high_text` | `fiftyTwoWeekHighText` | `TEXT` | `NULL` (decimal exacto) |
| `fifty_day_avg_text` | `fiftyDayAvgText` | `TEXT` | `NULL` (decimal exacto) |
| `two_hundred_day_avg_text` | `twoHundredDayAvgText` | `TEXT` | `NULL` (decimal exacto) |
| `average_volume` | `averageVolume` | `INTEGER` | `NULL` (`>= 0`, liquidez en ETFs) |
| `trailing_returns_json` | `trailingReturns` | `TEXT` | `NULL` (JSON validado: `ytd/1m/3m/1y/3y/5y/10y/lastBullMkt/lastBearMkt` fondo vs categoría + `rankInCategory`, todos en `bps` enteros o enteros `1..100`) |
| `performance_overview_json` | `performanceOverview` | `TEXT` | `NULL` (JSON validado: `numYearsUp`, `numYearsDown`, `bestOneYrBps`, `worstOneYrBps`, `bestThreeYrBps`, `worstThreeYrBps`) |
| `risk_stats_json` | `riskStats` | `TEXT` | `NOT NULL DEFAULT '[]'` (JSON array `<= 5` periodos `3y`/`5y`/`10y`: `alphaBps`, `betaHundredths`, `rSquaredBps`, `stdDevBps`, `sharpeHundredths`, `treynorHundredths`, `meanAnnualReturnBps` fondo vs categoría) |
| `equity_metrics_json` | `equityMetrics` | `TEXT` | `NULL` (JSON validado: `medianMarketCapMillions`, `peHundredths`, `pbHundredths`, `psHundredths`, `pcfHundredths`, `earningsGrowth3yBps` — fondo y categoría) |
| `bond_metrics_json` | `bondMetrics` | `TEXT` | `NULL` (JSON validado: `ratings` `{ aaaBps, aaBps, aBps, bbbBps, bbBps, bBps, belowBBps, usGovernmentBps, otherBps }` + `effectiveDurationHundredths`, `effectiveMaturityHundredths`, `creditQuality` opcionales si Yahoo los entrega) |
| `quarterly_returns_json` | `quarterlyReturns` | `TEXT` | `NOT NULL DEFAULT '[]'` (JSON array `<= 25` años: `{ year, q1Bps, q2Bps, q3Bps, q4Bps }`) |
| `sync_status` | `syncStatus` | `TEXT` | `NOT NULL DEFAULT 'idle'` (`MarketFundSheetSyncStatus`: `"idle" \| "syncing" \| "ready" \| "error"`) |
| `sync_error` | `syncError` | `TEXT` | `NULL` (mensaje de usuario sanitizado `<= 300` chars; nunca `err.stack`) |
| `fetched_at` | `fetchedAt` | `TEXT` | `NULL` (ISO 8601 UTC de última sincronización exitosa) |
| `updated_at` | `updatedAt` | `TEXT` | `NOT NULL` (ISO 8601 UTC) |

#### Tabla 3.24 `market_fund_monthly_quotes` (Serie mensual pura de mercado por `yahoo_ticker`)
| Columna SQL (`snake_case`) | Propiedad Dominio/DTO (`camelCase`) | Tipo SQLite | Restricciones / Semántica |
|---|---|---|---|
| `id` | `id` | `TEXT` | `PRIMARY KEY` (UUID v4) |
| `user_id` | `userId` | `TEXT` | `NOT NULL DEFAULT 'local-user'` |
| `yahoo_ticker` | `yahooTicker` | `TEXT` | `NOT NULL` (mayúsculas; índice `UNIQUE(user_id, yahoo_ticker, year_month)` + FK lógica/CASCADE sobre `(user_id, yahoo_ticker)` o borrado atómico en `UnitOfWork`) |
| `year_month` | `yearMonth` | `TEXT` | `NOT NULL` (`YYYY-MM`) |
| `last_trading_date` | `lastTradingDate` | `TEXT` | `NOT NULL` (ISO `YYYY-MM-DD`) |
| `close_price` | `closePrice` | `TEXT` | `NOT NULL` (decimal exacto ajustado `adjclose` / fallback `close`, `<= 6` decimales) |
| `return_bps` | `returnBps` | `INTEGER` | `NULL` (`bps` enteros respecto al mes anterior en `BigInt`, `null` en el primer mes sin base previa) |
| `is_partial_month` | `isPartialMonth` | `INTEGER` | `NOT NULL DEFAULT 0` (`boolean`: `true` si corresponde al mes en curso del `Clock`) |
| `updated_at` | `updatedAt` | `TEXT` | `NOT NULL` (ISO 8601 UTC) |

- **Límites numéricos y precisión (cero `REAL`, cero `parseFloat`):**
  - Toda rentabilidad o porcentaje se almacena en **`bps` enteros** (`1 bps = 0,01%`, rango `[-100000, +1000000]`).
  - Todo ratio financiero (`P/E`, `P/B`, `P/S`, `P/CF`, `Beta`, `Sharpe`, `Treynor`, duración, vencimiento) se almacena en **centésimas enteras (`*Hundredths`)** (`1,42` → `142`).
  - Todo precio/VL y media móvil se almacena como **cadena decimal exacta (`ClosePriceTextSchema`, `<= 6` decimales)**.
  - Máximo de cotizaciones mensuales almacenadas por ticker: `MAX_MARKET_FUND_MONTHLY_QUOTES = 600` (50 años).
- **Normalización de `yahooTicker`:** siempre `trim().toUpperCase()` validado por `YahooTickerSchema`.

### 2.2 Optimización de consultas a `yahoo-finance2` (2 llamadas en paralelo por sincronización)
Para maximizar la información obtenida minimizando la probabilidad de `429 Rate Limit`:
1. **`fetchInstrumentSummary(symbol)` (ampliado):** una única llamada `quoteSummary` con los mismos 8 módulos ya existentes (`price`, `fundProfile`, `summaryDetail`, `summaryProfile`, `assetProfile`, `fundPerformance`, `topHoldings`, `defaultKeyStatistics`), extrayendo además los nuevos bloques estructurados (`marketSheet`, manteniendo 100 % retrocompatibilidad con `profile` y `xray` existentes).
2. **`fetchFullMarketHistory(symbol, { fromDate, toDate })` (nuevo método en `MarketDataProvider`):** una única llamada `client.chart(symbol, { period1, period2, interval: "1d", events: "div|split" })` cubriendo la ventana histórica máxima permitida (hasta 25 años hacia atrás desde `todayIso`, parametrizable) que devuelve en un solo round-trip:
   - `meta` (`symbol`, `shortName`, `exchangeName`, `currency`)
   - `quotes` (serie diaria ajustada para construir todos los cierres mensuales y variaciones `%` con `MarketHistoryAggregator`)
   - `dividends` y `splits` (para refrescar `instrument_dividend_snapshots` sin una tercera llamada HTTP).
- **Tolerancia a datos parciales:** si Yahoo devuelve `quoteSummary` con bloques vacíos (habitual en algunos fondos UCITS europeos) o si `quoteSummary` devuelve `404`/`unavailable` pero `chart` sí devuelve serie histórica (o viceversa), la sincronización **no falla completamente** si al menos una de las dos fuentes devolvió datos válidos: persiste lo disponible y registra un aviso no bloqueante en el DTO de respuesta (`warnings: string[]`). Solo falla con `ExternalMarketDataError` si **ambas** fallan o si Yahoo devuelve `429 RATE_LIMITED`.

### 2.3 Política de reemplazo limpio y propagación atómica (Política **1.A**)
Dentro de `SyncMarketFundSheetUseCase`:
1. **Validación y control de frescura (`forceRefresh`):**
   - Entrada `{ yahooTicker, forceRefresh?: boolean }` (defecto `false`).
   - Si `forceRefresh === false` y ya existe una `market_fund_sheets` para `(userId, yahooTicker)` con `syncStatus === "ready"` y `fetchedAt` no nulo:
     - **No vuelve a llamar a Yahoo** para la descarga de red (reutilización instantánea si p. ej. el fondo existía en Watchlist y ahora se da de alta en Cartera), pero **sí** ejecuta la propagación local idempotente hacia cualquier entidad vinculada recién creada con ese `yahooTicker` que todavía no tenga su X-Ray/histórico/dividendos hidratados.
   - Si `forceRefresh === true` o no existe ficha `ready`:
     - Marca `syncStatus = "syncing"`, `syncError = null` (upsert ligero) y ejecuta las 2 llamadas de red en paralelo fuera de la transacción de escritura.
2. **Protección ante fallo de red:**
   - Si Yahoo falla (`timeout`, `429`, `404`, `502`), **NO se borra ningún dato previo** (ni `market_fund_monthly_quotes`, ni X-Ray, ni dividendos, ni históricos). Únicamente se actualiza `syncStatus = "error"` y `syncError = error.message` (preservando el último `fetchedAt` exitoso si existía).
3. **Escritura y reemplazo atómico en `UnitOfWork` (cuando la descarga es válida):**
   - **`market_fund_sheets`:** reemplaza por completo todos los campos de mercado del snapshot anterior con los nuevos (`syncStatus = "ready"`, `syncError = null`, `fetchedAt = nowIso`).
   - **`market_fund_monthly_quotes`:** ejecuta `deleteByTicker(userId, yahooTicker)` + `insertMany(newMonthlyQuotes)` — eliminando íntegramente las cotizaciones Yahoo anteriores para evitar restos de meses antiguos o precios obsoletos.
   - **Propagación coherente a todas las entidades del `userId` que tengan ese `yahooTicker` (respetando Política 1.A):**
     - **X-Ray (`instrument_xray_snapshots`):** para cada destino canónico con ese `yahooTicker` (vehículos `scope = "vehicle"`, índices `scope = "analysis"` sin `linkedVehicleId`, e instrumentos `scope = "watchlist"`), ejecuta `XRayCompositionMerger.merge({ existing, incomingYahoo, resetManual: false })` → **elimina y sustituye todas las posiciones `source = "yahoo"` anteriores y bloques de origen `yahoo`**, preservando intactas las posiciones `manual` / `manual_override` y los bloques de sectores/reparto con `source = "manual"`.
     - **Dividendos y splits (`instrument_dividend_snapshots`):** para cada instrumento de Análisis y Watchlist con ese `yahooTicker`, reemplaza el snapshot anterior por el recién descargado.
     - **Históricos mensuales en Análisis (`instrument_monthly_returns`) y Watchlist (`watchlist_monthly_returns`):** para cada instrumento con ese `yahooTicker`, **elimina únicamente las filas existentes con `source = "yahoo_finance"`** e inserta las nuevas filas mensuales de Yahoo para los meses que **no** tengan ya una fila `manual`, `csv` o `system_seed` (preservando intactos años/meses cargados a mano o vía CSV).
     - **Perfil básico de Watchlist (`watchlist_instruments`):** si existen instrumentos en Watchlist con ese `yahooTicker`, rellena únicamente los campos descriptivos que estén en `null` (`assetManager`, `category`, `terBps`, `aumMillions`, `aumCurrency`, `dividendYieldBps`, `description`), sin pisar valores editados manualmente por el usuario.
   - **Aislamiento patrimonial absoluto:** `vehicles.initialValueCents`, `vehicles.infoUnits`, `valuations` y `capital_transactions` **nunca** se modifican en `SyncMarketFundSheet`.

### 2.4 Sincronización automática en segundo plano en Alta y Edición (Política **2.B**)
- Los endpoints de creación/edición (`POST /api/vehicles`, `PATCH /api/vehicles/:id`, `POST /api/instruments`, `PATCH /api/instruments/:id`, `POST /api/watchlist`, `PATCH /api/watchlist/:id`) permanecen **100 % síncronos en local y offline-safe**.
- En el frontend, el hook centralizado **`useBackgroundFundSheetSync`** se invoca en el callback `onSuccess` de crear/editar en los 3 módulos (Cartera, Análisis y Watchlist) siempre que:
  - El formulario guarde un `yahooTicker` no vacío al crear, **o**
  - Al editar, el `yahooTicker` haya cambiado a un valor nuevo no vacío.
- Flujo UX no bloqueante:
  1. El drawer se cierra de inmediato y el fondo/ETF aparece ya creado en el listado o ficha.
  2. En segundo plano se dispara `POST /api/market-data/yahoo/fund-sheet/sync` (`forceRefresh: false`, reutilizando si ya estaba sincronizado o descargando si es nuevo).
  3. Un estado global ligero en memoria de TanStack Query (`["market-fund-sheet", ticker]`) + la columna `syncStatus` en BD permiten mostrar un indicador discreto **«Sincronizando ficha desde Yahoo Finance…»** tanto en el toast como en la cabecera de la ficha del fondo.
  4. Al completar, invalida las queries relacionadas (`market-fund-sheet`, `xray`, `dividends`, `instruments`, `watchlist`, `portfolio`) para que la ficha se pinte sola en vivo sin recargar la página.
  5. Si Yahoo falla, muestra un banner no intrusivo en la ficha con el motivo y botón **«Reintentar sincronización»** (`forceRefresh: true`).

### 2.5 Backup JSON `schemaVersion: 11`, Demo y Reset
- **`ExportBackupJson`:** emite `schemaVersion: 11` añadiendo en `data`:
  - `marketFundSheets: BackupMarketFundSheetDto[]` (máx. `500`)
  - `marketFundMonthlyQuotes: BackupMarketFundMonthlyQuoteDto[]` (máx. `100_000`)
- **Retrocompatibilidad `v1`–`v10`:** en `PreviewBackupImport` e `ImportBackupJson`, cualquier backup `v1`–`v10` se acepta sin cambios tomando `marketFundSheets = []` y `marketFundMonthlyQuotes = []`.
- **`BackupIntegrityValidator`:** valida unicidad de `yahooTicker` en `marketFundSheets`, que todo `marketFundMonthlyQuotes.yahooTicker` exista en `marketFundSheets`, unicidad `(yahooTicker, yearMonth)`, formatos `YahooTickerSchema`, `YearMonthSchema`, `ClosePriceTextSchema` y rangos enteros en `bps`/`hundredths`.
- **`ResetAppData`:** limpia `market_fund_monthly_quotes` y `market_fund_sheets` dentro de `UnitOfWork`.
- **`LoadDemoData` y `sample-data` (`v11`):** poblan fichas de mercado completas (incluyendo un ETF global de renta variable con Morningstar + métricas RV + riesgo vs categoría + 5 años de serie mensual, y un fondo de renta fija con distribución crediticia `AAA`–`BBB`) para que la ficha luzca completa desde el primer arranque offline.

---

## 3. Contratos REST y Casos de Uso

| Método y Ruta | Caso de uso | Respuesta | Notas |
|---|---|---|---|
| `GET /api/market-data/fund-sheet/:ticker` | `GetMarketFundSheet` | `200 JSON` | **100 % local/offline.** Devuelve `{ exists, sheet, monthlyQuotes, yearRows, coverageSummary, linkedEntities }` para el `yahooTicker` normalizado del `userId` (`exists: false, sheet: null` si nunca se ha sincronizado; `400` si `ticker` no cumple `YahooTickerSchema`). |
| `POST /api/market-data/yahoo/fund-sheet/sync` | `SyncMarketFundSheet` | `200 JSON` | Body `{ yahooTicker, forceRefresh?: boolean }`. Aplica Política **1.A** (descarga paralela fuera de transacción + reemplazo atómico en `UnitOfWork` + propagación a X-Ray/dividendos/históricos respetando manuales/CSV). Devuelve `{ reusedCache, warnings, sheet, monthlyQuotesCount, propagated: { xrayTargetsUpdated, dividendTargetsUpdated, analysisInstrumentsUpdated, watchlistInstrumentsUpdated } }`. |

- **Rate limiting y seguridad OWASP:**
  - Todas las rutas exigen `sessionAuthMiddleware` (`c.get("userId")`), `noStoreCacheMiddleware`, `Host`/`Origin` + `X-Cierre-Client: web` en `POST` y validación Zod estricta (`YahooTickerSchema` anti-SSRF).
  - `POST /api/market-data/yahoo/fund-sheet/sync` entra bajo el bucket de rate-limit existente de Yahoo (`marketData`) para proteger frente a abuso/bucles de refresco.
  - `syncError` nunca expone `err.stack` ni mensajes crudos de SQLite/HTTP; reutiliza los mensajes sanitizados de `mapProviderError`.

---

## 4. Escenarios funcionales y criterios de aceptación (Given / When / Then)

### Escenario 1 — Creación de vehículo en Cartera con `yahooTicker` y sincronización en segundo plano (2.B)
- **Given** el usuario está en `/portfolio` y abre *Nuevo vehículo*.
- **When** crea un ETF con `yahooTicker = "VWCE.DE"` y pulsa *«Crear vehículo»*.
- **Then** `POST /api/vehicles` responde `201` al instante (sin esperar a Yahoo), el drawer se cierra y en segundo plano se dispara `POST /api/market-data/yahoo/fund-sheet/sync`. Al abrir `/portfolio/:id` y cambiar a la pestaña **«Ficha del fondo»**, aparecen automáticamente el perfil enriquecido (TER vs categoría, Morningstar, AUM, rango 52s), la gráfica y matriz mensual de mercado, rentabilidad y riesgo vs categoría, composición X-Ray (holdings + sectores + ratios RV) y dividendos/splits.

### Escenario 2 — Creación de fondo/ETF en Watchlist o Análisis con sincronización automática compartida
- **Given** el usuario crea un fondo en `/watchlist` con `yahooTicker = "0P000171H9.F"`.
- **When** finaliza la sincronización en segundo plano y el usuario entra en `/watchlist/:id`.
- **Then** la pestaña **«Histórico y matriz mensual»** ya tiene la serie mensual completa de Yahoo, **«Radiografía (X-Ray)»** y **«Dividendos y splits»** ya están poblados, y la nueva pestaña **«Ficha de mercado»** muestra ratings, riesgo y métricas ampliadas.
- **And When** más tarde el usuario da de alta ese mismo `0P000171H9.F` como vehículo en **Cartera**, la ficha del fondo aparece lista al instante (`reusedCache: true`) sin duplicar descargas ni datos.

### Escenario 3 — Actualización desde Yahoo con reemplazo limpio preservando manuales y CSV (1.A)
- **Given** el fondo `VWCE.DE` tiene:
  - Una ficha previa con 60 meses de `market_fund_monthly_quotes`,
  - Un vehículo vinculado con 10 posiciones X-Ray `yahoo` + 2 posiciones `manual` + 1 `manual_override` + sectores manuales,
  - Un instrumento en Análisis vinculado con años `2015–2019` cargados vía `csv` y `2020–2025` con `source = "yahoo_finance"`.
- **When** el usuario pulsa **«Actualizar desde Yahoo Finance»** (`forceRefresh: true`) y Yahoo devuelve datos actualizados (incluyendo corrección de un mes reciente y nuevos pesos Top 10).
- **Then**:
  1. `market_fund_sheets` y `market_fund_monthly_quotes` reemplazan por completo los registros Yahoo anteriores.
  2. En `instrument_monthly_returns` se eliminan las filas previas `source = "yahoo_finance"` y se insertan las nuevas, **manteniendo intactas** las filas `2015–2019` de origen `csv`.
  3. En `instrument_xray_snapshots` se sustituyen las posiciones `yahoo` y se **preservan intactas** las 2 posiciones `manual`, la posición `manual_override` (actualizando su `yahooWeightBps`) y los sectores manuales.
  4. Las `valuations` patrimoniales y `infoUnits` del vehículo en Cartera permanecen completamente inalteradas.

### Escenario 4 — Fallo de Yahoo Finance sin pérdida de datos previos
- **Given** un fondo `VWCE.DE` ya tiene una ficha sincronizada (`syncStatus = "ready"`, 60 cotizaciones mensuales y X-Ray poblado).
- **When** el usuario pulsa *«Actualizar desde Yahoo Finance»* y Yahoo devuelve timeout o `429 Rate Limited`.
- **Then** **no se borra ningún dato previo**: la ficha sigue mostrando los últimos datos válidos junto con un banner de error sanitizado y el botón *«Reintentar»*.

### Escenario 5 — Fondo de Renta Fija con calidad crediticia y datos parciales UCITS
- **Given** un fondo europeo de renta fija (`0P0000BONO.F`) devuelve en Yahoo distribución crediticia (`AAA: 45%`, `AA: 25%`, `A: 20%`, `BBB: 10%`) y duración efectiva, pero `equityMetrics = null` y `morningstarOverallRating = null`.
- **When** se sincroniza y se abre la pestaña **«Ficha del fondo»**.
- **Then** se renderiza el bloque de **Calidad crediticia (Renta fija)** con las barras/porcentajes en `tabular-nums`, omitiendo limpiamente los bloques vacíos sin mostrar errores ni `NaN`.

### Escenario 6 — Fondo en Cartera sin `yahooTicker`
- **Given** un vehículo en `/portfolio/:id` (p. ej. un plan de pensiones local sin ticker en Yahoo).
- **When** el usuario abre la pestaña **«Ficha del fondo»**.
- **Then** se muestra un estado vacío guiado explicando que no hay ticker Yahoo vinculado, con acceso directo a *«Editar vehículo para añadir ticker Yahoo»* y manteniendo accesible su tarjeta de composición manual X-Ray.

### Escenario 7 — Aislamiento entre «Mi posición» y «Ficha del fondo» en `/portfolio/:id`
- **Given** el usuario tiene un vehículo en Cartera desde `2025-01` con 2 valoraciones patrimoniales, pero el fondo existe en Yahoo desde `2019-06`.
- **When** consulta la pestaña **«Mi posición»**, ve únicamente sus valoraciones patrimoniales desde `2025-01` y sus transacciones.
- **And When** cambia a **«Ficha del fondo»**, ve el histórico de comportamiento del fondo desde `2019-06` hasta hoy (independiente de su `startMonth` y de sus participaciones).

### Escenario 8 — Backup JSON `schemaVersion: 11` y retrocompatibilidad `v1`–`v10`
- **Given** el usuario tiene 2 `market_fund_sheets` y 120 `market_fund_monthly_quotes`.
- **When** exporta Backup JSON (`schemaVersion: 11`), ejecuta `ResetAppData` (`BORRAR`) y reimporta el backup, recupera intactas todas las fichas de mercado y sus series mensuales.
- **And When** importa un backup anterior `schemaVersion: 10` (sin esos campos), la importación completa sin errores dejando las tablas nuevas vacías.

---

## 5. Plan por sesiones acotadas (`S82`–`S87`)

### Sesión `S82` — Backend A1: Esquema `0012_*`, Entidades, Contratos Zod, Repositorios y Backup `v11` (~16 archivos)
- **Shared:**
  - `src/shared/contracts/enums.contract.ts`: añadir `MarketFundSheetSyncStatusSchema` (`idle | syncing | ready | error`).
  - Crear `src/shared/contracts/market-fund-sheet.contract.ts`: esquemas Zod y DTOs para `MarketFundTrailingReturns`, `MarketFundPerformanceOverview`, `MarketFundRiskStat`, `MarketFundEquityMetrics`, `MarketFundBondMetrics`, `MarketFundQuarterlyReturn`, `MarketFundSheetDto`, `MarketFundMonthlyQuoteDto`, `GetMarketFundSheetResponseSchema`, `SyncMarketFundSheetInputSchema` y `SyncMarketFundSheetResponseSchema`.
  - Crear `src/shared/contracts/backup-v11.contract.ts` y actualizar `src/shared/contracts/backup.contract.ts` a `schemaVersion: 11` (retrocompatible `v1`–`v10`).
- **Domain:**
  - Crear `src/domain/entities/MarketFundSheet.ts` y `src/domain/entities/MarketFundMonthlyQuote.ts`.
  - Crear `src/domain/ports/repositories/market-fund-sheet.ports.ts` y reexportar en `src/domain/ports/repositories/index.ts` y `UnitOfWork.ts`.
  - Crear `src/domain/services/backup-validation/market-fund-sheet.validator.ts` y registrarlo en `BackupIntegrityValidator`.
- **Infrastructure:**
  - Crear `src/infrastructure/persistence/drizzle/schema-market-sheet.ts`, enlazar en `schema.ts` y generar migración incremental `drizzle/0012_*.sql` (sin tocar `0000`–`0011`).
  - Crear `DrizzleMarketFundSheetRepository.ts` y `DrizzleMarketFundMonthlyQuoteRepository.ts` (+ mappers puros) y registrar en `DrizzleUnitOfWork`.
  - Actualizar `ExportBackupJson`, `PreviewBackupImport`, `ImportBackupJson`, `ResetAppData` y `backup-restore-mappers.ts`.
- **Tests:**
  - `src/domain/entities/__tests__/MarketFundSheet.test.ts`
  - `src/infrastructure/persistence/drizzle/__tests__/DrizzleMarketFundSheetRepository.test.ts` (SQLite `:memory:` `0000`–`0012`, reemplazo limpio `deleteByTicker` + `insertMany`, aislamiento `userId` y round-trip Backup `v10` → `v11`).

### Sesión `S83` — Backend A2: Extracción Completa en `YahooFinanceMarketDataProvider` y `FakeMarketDataProvider` (~12 archivos)
- **Domain:**
  - Ampliar `src/domain/ports/MarketDataProvider.ts` con `MarketFundExtendedSummaryData` (en `MarketInstrumentSummary`) y `fetchFullMarketHistory(query)` devolviendo `{ meta, quotes, dividends, splits, fromDate, toDate }`.
- **Infrastructure (`src/infrastructure/market-data/`):**
  - Ampliar `yahoo-summary.types.ts` con los tipos de `fundPerformance` (`trailingReturns`, `trailingReturnsCat`, `rankInCategory`, `performanceOverview`, `riskOverviewStatistics`, `riskOverviewStatisticsCat`, `pastQuarterlyReturns`), `defaultKeyStatistics` (Morningstar, `fundInceptionDate`, `legalType`, `annualHoldingsTurnover`), `fundProfile` (`feesExpensesInvestmentCat`, `managementInfo`), `topHoldings` (`equityHoldings` completo, `bondRatings`, `bondHoldings`) y `summaryDetail` (52s, medias 50/200d, `averageVolume`, `regularMarketPrice`).
  - Crear helpers puros cohesivos (SRP, evitando engordar `yahoo-summary-profile.helpers.ts`):
    - `yahoo-summary-performance.helpers.ts` (rentabilidades vs categoría, overview, trimestrales, riesgo 3y/5y/10y en `bps`/`hundredths`).
    - `yahoo-summary-fundamentals.helpers.ts` (Morningstar, costes categoría, gestor, 52s/medias, RV ampliada y calidad crediticia RF).
  - Conectar en `yahoo-summary.helpers.ts` y añadir `fetchFullMarketHistory` en `YahooFinanceMarketDataProvider.ts` (1 sola llamada `chart` con `interval: "1d"` y `events: "div|split"`).
  - Ampliar `FakeMarketDataProvider.ts` y `fake-market-enrichment-fixtures.ts` con fixtures deterministas completos (ETF RV global + fondo RF con ratings crediticios + fondo UCITS parcial).
- **Tests:**
  - `src/infrastructure/market-data/__tests__/yahoo-summary-extended.helpers.test.ts` (conversión exacta a `bps`/`hundredths`, datos parciales, sanitización anti-XSS/bidi, cero `NaN`/`Infinity`).
  - Ampliar `YahooFinanceMarketDataProvider.test.ts` y `YahooFinanceMarketDataProvider.enrichment.test.ts`.

### Sesión `S84` — Backend A3: Casos de Uso `SyncMarketFundSheet` / `GetMarketFundSheet`, Rutas REST y `sample-data` `v11` (~15 archivos)
- **Domain:**
  - Crear `src/domain/services/market-sheet/MarketFundSheetBuilder.ts` (construcción pura de `MarketFundSheet`, agregación de `MarketFundMonthlyQuote[]` desde serie diaria con `MarketHistoryAggregator` y construcción de `yearRows` reutilizando el formato de matriz mensual existente).
- **Application (`src/application/use-cases/market-data/`):**
  - Crear `GetMarketFundSheet.ts` (100 % local/offline: devuelve ficha + serie mensual + `yearRows` + resumen de entidades vinculadas del usuario).
  - Crear `SyncMarketFundSheet.ts` + helper `market-fund-sheet-propagation.helpers.ts` (descarga paralela fuera de transacción, manejo de caché `forceRefresh: false`, protección ante error de Yahoo sin borrar datos previos, y reemplazo atómico Política **1.A** en `UnitOfWork`: `market_fund_sheets`, `market_fund_monthly_quotes`, X-Ray preservando manuales/overrides vía `XRayCompositionMerger`, dividendos, históricos mensuales en Análisis/Watchlist borrando solo `source = "yahoo_finance"`, y campos `null` de Watchlist).
  - Actualizar `src/domain/services/demo-data/` (`LoadDemoData`) con fichas completas de ejemplo.
- **Infrastructure & Scripts:**
  - Registrar en `src/infrastructure/di/modules/market-data.module.ts` y `src/infrastructure/http/routes/market-data.routes.ts` (`GET /api/market-data/fund-sheet/:ticker` y `POST /api/market-data/yahoo/fund-sheet/sync`).
  - Actualizar incrementalmente `scripts/sample-data/` y `scripts/validate-test-backup-5y.ts` a `schemaVersion: 11`, regenerar y validar `synthetic-5y.backup.json`.
- **Tests integración SQLite `:memory:` (`0000`–`0012`):**
  - `src/infrastructure/http/__tests__/s84-market-fund-sheet.routes.test.ts` (sync completo, `reusedCache`, `forceRefresh: true` borrando previos Yahoo y conservando manuales X-Ray + CSV en Análisis, fallo de Yahoo preservando datos previos, aislamiento patrimonial `valuations` sin cambios, datos parciales UCITS, seguridad OWASP `401`/`403`/`400`).

### Sesión `S85` — Frontend B1: API Hooks, Sync en Segundo Plano y Componentes Compartidos `market-sheet/` (~15 archivos)
- **API UI:**
  - Crear `src/ui/api/market-fund-sheet.api.ts` (`useMarketFundSheet`, `useSyncMarketFundSheet`, `useBackgroundFundSheetSync` con deduplicación de llamadas concurrentes por ticker, estado en vivo `syncing` e invalidación cruzada de queries `market-fund-sheet`, `xray`, `dividends`, `instruments`, `watchlist`, `portfolio`).
- **Componentes compartidos Nivel 2b (`src/ui/components/domain/market-sheet/`):**
  - `MarketFundSheetView.tsx` (contenedor orquestador que recibe `yahooTicker`, `scope`, `targetId`, `isArchived` y renderiza los 4 estados obligatorios: Loading skeletons, Empty sin ticker / sin sincronizar con CTA, Error con reintentar, y Ficha completa).
  - `MarketFundSheetHeader.tsx` (nombre, ticker, divisa con aviso si no es EUR, estrellas Morningstar, fecha `fetchedAt`, badge *Sincronizando… / Actualizado / Error* y botón **«Actualizar desde Yahoo Finance»** con aclaración *reemplaza datos Yahoo y conserva manuales*).
  - `MarketFundOverviewCards.tsx` (gestora, categoría, fecha lanzamiento, tipo legal, TER vs TER categoría con indicador comparativo, AUM, rotación, yield, gestor, rango 52 semanas con barra de posición actual y medias móviles 50/200d, descripción colapsable).
  - `MarketFundPerformanceRiskSection.tsx` (tabla comparativa `YTD/1M/3M/1A/3A/5A/10A` fondo vs categoría + cuartil/rank, años positivos/negativos y mejor/peor año, + bloque de riesgo oficial 3y/5y/10y `Alpha/Beta/R²/Volatilidad/Sharpe/Treynor` fondo vs categoría).
  - `MarketFundMonthlyHistorySection.tsx` (reutiliza `MonthlyYearChart` y `MonthlyMatrixTable` ya existentes sobre los `yearRows` puros de `market_fund_monthly_quotes`, totalmente independiente de las `valuations` del usuario).
  - `MarketFundValuationAndBondsSection.tsx` (tabla RV ampliada Cap. mediana / `P/E` / `P/B` / `P/S` / `P/CF` / crecimiento 3y vs categoría + bloque Calidad crediticia RF `AAA`–`<B` con microbarras `tabular-nums`, omitiendo limpiamente bloques sin datos).
- **Tests UI:**
  - `src/ui/api/__tests__/market-fund-sheet.api.test.tsx` (hook `useBackgroundFundSheetSync`, deduplicación y invalidación).
  - `src/ui/components/domain/market-sheet/__tests__/MarketFundSheetView.test.tsx` (loading, empty sin ticker, syncing, error + retry, RV completa, RF con bonos y datos parciales UCITS).

### Sesión `S86` — Frontend B2: Cartera (`/portfolio` y `/portfolio/:id`) + Sync Automático en Segundo Plano (~10 archivos)
- **Detalle de vehículo (`/portfolio/:id`):**
  - Actualizar `src/ui/features/portfolio/VehicleDetailPage.tsx` incorporando pestañas segmentadas en la cabecera:
    - **`Mi posición`**: `VehicleHistoryChart` (evolución de tu patrimonio en el vehículo), `VehicleValuationsTable` (valoraciones mensuales propias) y `VehicleLinkedTransactionsTable`.
    - **`Ficha del fondo`**: `MarketFundSheetView` (perfil, Morningstar, costes, histórico mensual puro del fondo, rentabilidad/riesgo vs categoría, RV+RF) + `VehicleXRayCompositionCard` (con edición manual/híbrida intacta) + bloque de dividendos/splits cuando haya datos.
  - Conectar acceso directo *«Añadir ticker Yahoo»* en el estado vacío de la pestaña *Ficha del fondo* abriendo `VehicleDrawer`.
- **Alta y edición de vehículo (`/portfolio` y `/portfolio/:id`):**
  - Conectar `useBackgroundFundSheetSync` en `usePortfolioActions.ts` y `useVehicleDetailActions.ts` tras `createVehicle` / `updateVehicle` cuando haya un `yahooTicker` nuevo o modificado (respuesta instantánea + sync en background + toast discreto).
- **Tests UI:**
  - Actualizar `src/ui/features/portfolio/__tests__/VehicleDetailPage.test.tsx` (cambio entre *Mi posición* y *Ficha del fondo*, estado sin ticker, sincronización manual y preservación de valoraciones patrimoniales).
  - Actualizar `src/ui/features/portfolio/__tests__/PortfolioPage.test.tsx` (alta con `yahooTicker` dispara sync en segundo plano sin bloquear el cierre del drawer).

### Sesión `S87` — Frontend B3: Watchlist y Análisis, `Doc-Sync` Completo y Playwright E2E (~14 archivos)
- **Watchlist y Análisis:**
  - Actualizar `src/ui/components/domain/historical/quantitative/HistoricalDetailViewTabsShell.tsx` añadiendo la pestaña **`Ficha de mercado`** (renderizando `MarketFundSheetView` compartido, ocultando bloques duplicados con *Histórico*, *X-Ray* y *Dividendos* o enlazando directamente el botón global *«Actualizar todo desde Yahoo»*).
  - Conectar `useBackgroundFundSheetSync` en `useWatchlistPageActions.ts`, `useWatchlistDetailController.ts`, `useAnalysisPageActions.ts` y `useInstrumentDetailController.ts` al crear o editar un instrumento con `yahooTicker` nuevo/modificado.
- **`Doc-Sync` obligatorio:**
  - `docs/blueprint.md`: fila `Spec 25` (`S82`–`S87`) en §1, tablas `3.23` (`market_fund_sheets`) y `3.24` (`market_fund_monthly_quotes`) elevando a **24 tablas**, `schemaVersion: 11`, enum `MarketFundSheetSyncStatus` en §4 y nuevos endpoints en §5.2.
  - `docs/architecture.md`: **ADR-19** (desacoplamiento Ficha de Mercado por `yahoo_ticker` vs Posición Patrimonial, reemplazo atómico Política 1.A preservando manuales/CSV, sincronización no bloqueante en segundo plano 2.B y Backup `v11`).
  - `docs/design/design.md`: registro de `MarketFundSheetView` y subcomponentes en `src/ui/components/domain/market-sheet/` (§8.2).
  - `README.md`: actualización del alcance con la Ficha Unificada de Mercado.
- **Tests UI y Playwright E2E:**
  - Actualizar `WatchlistDetailPage.test.tsx` e `InstrumentDetailPage.test.tsx`.
  - Crear `e2e/market-fund-sheet.spec.ts` cubriendo: alta de vehículo en `/portfolio` con `yahooTicker` (`FakeMarketDataProvider`) → apertura inmediata de `/portfolio/:id` pestaña *Ficha del fondo* con datos mensuales, Morningstar, riesgo y X-Ray poblados → edición manual X-Ray + refresco desde Yahoo conservando manuales y reemplazando datos Yahoo → reutilización instantánea en `/watchlist` y `/analysis` → round-trip Backup `v11`.

---

## 6. Puerta de calidad y verificación

- **Durante cada sesión (`S82`–`S87`):** TDD estricto (`Red → Green → Refactor`) ejecutando primero tests acotados (`pnpm test:run <ruta>`), respetando los límites Clean Code (`≤ 350 L` prod, `≤ 150 L` `.tsx`, `complexity ≤ 15`, cero `eslint-disable`, cero `any`, cero `parseFloat` en dominio/formatters).
- **Integración real:** todos los casos de uso y rutas se prueban contra SQLite `:memory:` con migraciones Drizzle `0000`–`0012` reales y `FakeMarketDataProvider` determinista (cero llamadas de red en CI/tests).
- **Al cierre de cada sesión:** `pnpm verify` completo (`pnpm guardrails && pnpm lint && pnpm typecheck && pnpm test:run && pnpm build && pnpm test:e2e`).
