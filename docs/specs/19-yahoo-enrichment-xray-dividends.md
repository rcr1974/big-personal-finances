# Spec 19 — Enriquecimiento de Ficha Watchlist, Radiografía X-Ray, Dividendos/Splits y Asistencia en Cierre Mensual (`S49`–`S54`)

> **Sesiones asignadas:**
> - `S49` (Parte A1 — Backend Esquema Drizzle `0007_*`, Contratos Zod, Backup `schemaVersion: 6`, `ResetAppData` y Ampliación de `MarketDataProvider` + Adaptador `yahoo-finance2` + `FakeMarketDataProvider`): `feat(s49-spec19): esquema snapshots xray/dividendos, backup v6 y proveedor yahoo enriquecido`
> - `S50` (Parte A2 — Backend Autocompletado de Ficha Watchlist en 2 fases + Sugerencias de Valoración en `/monthly-close` con aritmética `BigInt`, filtro `EUR` y precio `close`): `feat(s50-spec19): autocompletado ficha watchlist y sugerencias yahoo en cierre mensual`
> - `S51` (Parte A3 — Backend X-Ray Individual, Detector de Solapamiento ponderado/equitativo, Historial de Dividendos/Splits, `CopyWatchlistToAnalysis`, Demo y `sample-data` `v6`): `feat(s51-spec19): xray individual, solapamiento, dividendos/splits y sample-data v6`
> - `S52` (Parte B1 — Frontend Modal «Completar ficha desde Yahoo» en 2 fases + `WatchlistDossierCard` ampliado + Asistencia opcional en `/monthly-close` Paso 3): `feat(s52-spec19): autocompletado ficha watchlist ui y sugerencias en cierre mensual`
> - `S53` (Parte B2 — Frontend Detalle 4 pestañas en `/analysis/:id` y `/watchlist/:id`: «Radiografía (X-Ray)» con Gráfica 13 + «Dividendos y splits» con Gráfica 14): `feat(s53-spec19): pestanas xray y dividendos/splits en detalle de instrumento`
> - `S54` (Parte B3 — Frontend 4.ª pestaña «Solapamiento (X-Ray)» en `/analysis` y `/watchlist` + `Doc-Sync` + Playwright E2E): `feat(s54-spec19): detector de solapamiento xray, doc-sync y e2e`
> **Referencias visuales (`S52`–`S54`):** `docs/design/design.md` (secciones 2, 3, 5, 6, 7 y 8) + `docs/design/screens/23-watchlist-yahoo-profile-enrich.png`, `docs/design/screens/24-instrument-xray.png`, `docs/design/screens/25-instrument-dividends-splits.png`, `docs/design/screens/26-xray-overlap-detector.png`, `docs/design/screens/27-monthly-close-yahoo-suggest.png`.
>
> **Notas de alcance visual:**
> - `23-watchlist-yahoo-profile-enrich.png` define el modal **`WatchlistYahooProfileDialog`** (lanzable desde `WatchlistFormDrawer` y desde el detalle `/watchlist/:id`): cabecera con pill monoespaciada del `yahooTicker` + nombre del instrumento, banner informativo neutro (*«Solo se premarcan los campos vacíos. Los campos con datos manuales aparecen desmarcados para evitar sobrescrituras accidentales»*), contadores + accesos rápidos (`Solo vacíos` · `Marcar disponibles` · `Desmarcar`), tabla comparativa de 6 campos (`Gestora`, `Categoría`, `TER anual`, `Patrimonio (AUM)`, `Rentabilidad por dividendo`, `Descripción`) con columnas `Checkbox | Campo | Valor actual | Dato de Yahoo | Estado` (`Nuevo` verde / `Conflicto` ámbar / `Sin dato` gris deshabilitado) y pie *sticky* con nota *«Las notas personales, etiquetas y enlaces no se modifican»* + CTA `Aplicar N campos seleccionados`. Al fondo, `WatchlistDossierCard` incorpora los 3 metadatos nuevos (`Categoría`, `Patrimonio (AUM)` y `Rentabilidad por dividendo`).
> - `24-instrument-xray.png` define la pestaña **`Radiografía (X-Ray)`** dentro del selector de 4 pestañas en `/analysis/:id` y `/watchlist/:id` (`Histórico y matriz mensual` | `Análisis cuantitativo` | **`Radiografía (X-Ray)`** | `Dividendos y splits`): sub-barra con badge de cobertura (`Cobertura completa` verde / `Cobertura parcial` ámbar / `Sin desglose` neutro), sello temporal `Actualizado el DD mmm YYYY` y botón `Actualizar desde Yahoo`; fila superior en 2 columnas con **Reparto por clase de activo** (barra segmentada horizontal de 4 segmentos + leyenda tabular `Renta variable`, `Liquidez`, `Renta fija`, `Otros`) y **Valoración agregada** (2 KPIs lado a lado: `PER (Precio / Beneficio)` y `P/B (Precio / Valor contable)`, con referencia de categoría si Yahoo la ofrece); fila inferior en 2 columnas con **Gráfica 13 — Pesos por sector** (barras horizontales ordenadas con etiquetas `es-ES` y `%` a la derecha) y tabla **Top 10 posiciones** (badge `XX,XX% del total`, `Posición | Ticker | Peso` con mini-barra inline).
> - `25-instrument-dividends-splits.png` define la pestaña **`Dividendos y splits`** en `/analysis/:id` y `/watchlist/:id`: sub-barra con badge de divisa nativa (`Divisa: EUR` verde / otras ámbar), sello temporal y botón `Consultar dividendos en Yahoo`; tira informativa neutra aclarando que son importes brutos por participación con fin estrictamente analítico (sin retenciones ni IRPF); fila de 3 KPIs (`Dividendo último año completo`, `Crecimiento anual compuesto (5A)` y `Pagos y splits históricos`); **Gráfica 14 — Evolución anual de dividendos por participación** (barras verticales con diferenciación visual del año en curso `En curso`); y grid inferior 8/4 columnas con tabla anual expandible **Resumen anual de dividendos** (`Año | Nº pagos | Total / participación | Var. interanual`, desplegando al clic las fechas ex-dividendo e importes individuales) y tarjeta compacta **Historial de splits** (`Fecha | Ratio | Factor` + nota explicativa de ajuste por splits en los dividendos de Yahoo).
> - `26-xray-overlap-detector.png` define la 4.ª pestaña **`Solapamiento (X-Ray)`** en `/analysis` (y su equivalente comparativo en `/watchlist`): barra de controles con toggle `Ponderado por Cartera | Comparativa equitativa` (en `/analysis`; en `/watchlist` modo equitativo), selector `Instrumentos con X-Ray (N de M)` y botón `Actualizar X-Ray`; banner ámbar transparente indicando el `%` de cartera cubierta, qué fondos UCITS sin desglose quedan excluidos y que el cálculo refleja el límite inferior basado en el Top 10 de Yahoo; fila de 3 KPIs (`Cobertura X-Ray sobre cartera`, `Empresas solapadas (Top 10)`, `Concentración Top 5 combinada`); grid 2 columnas con tabla **Empresas repetidas y concentración oculta** (`Compañía | En fondos | Desglose por vehículo | Peso combinado`) y **Exposición sectorial agregada** (barras horizontales); y tarjeta inferior **Solapamiento por pares (sobre Top 10)** con badges semánticos (`Solapamiento alto` / `medio` / `bajo`).
> - `27-monthly-close-yahoo-suggest.png` define la asistencia opcional en `/monthly-close` (**Paso 3 — Valoración de cartera e inversiones**): botón secundario `Sugerir valoraciones desde Yahoo` en la cabecera de `Step3Valuations`, badge `Sugerencia Yahoo` + subtítulo con desglose (`45,2000 part. × 136,42 € · cierre 30 nov 2026`) en las filas aplicadas al borrador, y el diálogo modal **`MonthlyCloseYahooSuggestDialog`** (`<Mes Año> · Precio de cierre real (close) del último día hábil en EUR`) con banner `brand-soft` de borrador editable, tabla de **Vehículos elegibles en EUR** (checkbox, vehículo + ticker + fecha cierre, participaciones, cierre Yahoo, valor anterior y valor sugerido + variación `%`), lista inferior de **Vehículos excluidos automáticamente** con badge de motivo (`Excluido: cotiza en USD`, `Sin participaciones registradas`, `Sin ticker Yahoo`, `Sin cotización en el mes`, `Error al consultar Yahoo`) y pie *sticky* con CTA `Aplicar N sugerencias al borrador`.

---

## 1. Objetivo y dependencias

- **Depende de:** `Spec 00` (seguridad OWASP, CSP `connect-src 'self'`, `AppShell`, componentes base), `Spec 01` (`DomainError`, `Clock`, `UnitOfWork`), `Spec 03` (`vehicles` + `infoUnits`), `Spec 06` (`PortfolioCalculator`), `Spec 07` (`monthly-close` + `AnomalyDetector` ±25%), `Spec 10` (`BackupIntegrityValidator`, `DemoDataBuilder`, `ResetAppData`), `Spec 11` (runtime único + Playwright E2E), `Spec 12`–`Spec 15` (`analysis_instruments`, `watchlist_instruments`, `CopyWatchlistToAnalysis`, `ReturnMath`, `src/ui/components/domain/historical/`), `Spec 17` (`yahoo-finance2@^4.1.0`, `yahoo_ticker`, `MarketDataProvider`, `YahooFinanceMarketDataProvider`, `FakeMarketDataProvider`) y `Spec 18` (`HistoricalComparisonViewTabs`, `HistoricalDetailViewTabsShell`, `YahooTickerSearchPopover`).
- **Objetivo:** Explotar de forma segura, bajo demanda y con **degradación elegante** los módulos enriquecidos de `yahoo-finance2` v4.1.0 (`quoteSummary` y eventos de `chart()`) en 4 bloques funcionales cohesivos, manteniendo la arquitectura local-first y el respaldo integral en Backup JSON:
  1. **Autocompletado de ficha enriquecida en Watchlist (2 fases):**
     - Columnas aditivas opcionales en `watchlist_instruments`: `category`, `aum_millions`, `aum_currency`, `dividend_yield_bps`.
     - Vista previa campo a campo (`POST /api/market-data/yahoo/profile/preview`) con selección granular antes de aplicar, premarcando únicamente campos vacíos y protegiendo valores manuales existentes.
  2. **Radiografía *X-Ray* individual y Detector de solapamiento (snapshots persistidos en SQLite):**
     - Tabla aditiva `instrument_xray_snapshots` (con `FK ... ON DELETE CASCADE` real hacia `analysis_instruments` y `watchlist_instruments`, `coverage_status: full | partial | unavailable`, reparto por clase de activo en `bps`, valoración PER/P/B en centésimas enteras, pesos por sector en `bps` y Top 10 posiciones en `bps`).
     - Refresco manual bajo demanda (individual y en lote deduplicado por ticker) + lectura 100 % offline para detalle y para la pestaña **«Solapamiento (X-Ray)»** en `/analysis` (modo **ponderado por valor real en Cartera** + modo equitativo) y `/watchlist` (modo equitativo).
     - Degradación elegante y transparente cuando Yahoo no publique `topHoldings` para fondos UCITS europeos.
  3. **Historial de dividendos y splits (snapshots persistidos en SQLite):**
     - Tabla aditiva `instrument_dividend_snapshots` (con `FK ... ON DELETE CASCADE`, divisa nativa reportada por Yahoo, importes en `TEXT` decimal exacto ≤ 6 decimales y lista de splits).
     - Refresco manual bajo demanda (`chart(..., { events: "div|split" })`) + motor puro `DividendAnalyticsCalculator` en `BigInt` (`scale 10^6`) para tabla anual, variación interanual `YoY` en `bps`, CAGR 5A sobre años completos, Gráfica 14 y lista de splits, estrictamente analítico sin fiscalidad ni IRPF.
  4. **Asistencia opcional de valoraciones en el Cierre Mensual (`/monthly-close` Paso 3):**
     - Endpoint de solo lectura `POST /api/monthly-close/suggest-valuations` que consulta el precio de cierre real **`close`** (sin ajuste retroactivo `adjclose`) del último día hábil del mes a cerrar para vehículos activos con `infoUnits > 0` y `yahooTicker` con cotización estrictamente en **`EUR`**.
     - Calcula `participaciones × close` en `BigInt` (cero `parseFloat`) y devuelve un diálogo de vista previa con exclusión explícita de vehículos en divisa ≠ `EUR`, sin participaciones o sin ticker. Al confirmar, **solo rellena el borrador editable en memoria** del Paso 3 (badge `Sugerencia Yahoo`), pasando intacto por `PreviewMonthlyClose` y el detector de anomalías ±25% antes de guardar o ejecutar el cierre.
  5. **Backup JSON `schemaVersion: 6`, `DemoDataBuilder`, `ResetAppData` y `sample-data`:**
     - Evolución de Backup JSON a `schemaVersion: 6` (18 tablas) manteniendo retrocompatibilidad total con `v1`–`v5`, incluyendo snapshots X-Ray y de dividendos/splits y las 4 nuevas columnas de Watchlist.
- **Fuera de alcance:**
  - Descarga automática en segundo plano / *polling* periódico de `quoteSummary`, X-Ray, dividendos o valoraciones.
  - Escritura o guardado automático de valoraciones patrimoniales (`valuations` / `vehicles`) sin revisión ni confirmación explícita del usuario en `/monthly-close`.
  - Conversión automática de divisas (FX) en sugerencias de Cierre Mensual o en historiales de dividendos.
  - Cálculo fiscal de dividendos (retenciones en origen/destino, IRPF, renta del ahorro, cobros reales por lote o FIFO).
  - X-Ray completo más allá del Top 10 publicado por Yahoo Finance o inferencia de posiciones subyacentes no reportadas por el proveedor.

---

## 2. Reglas de negocio, fórmulas matemáticas e invariantes

### 2.1 Aislamiento patrimonial, CSP y ejecución local vs. remota
1. **CSP `connect-src 'self'` intacta:** el navegador nunca conecta directamente con Yahoo Finance. Toda consulta remota ocurre exclusivamente en el backend Node/Hono tras el puerto `MarketDataProvider`.
2. **Solo bajo demanda:** ningún `GET` de pantalla dispara peticiones a Yahoo Finance:
   - `GET /api/instruments/:id/xray`, `GET /api/watchlist/:id/xray`, `GET /api/instruments/xray-overlap`, `GET /api/watchlist/xray-overlap`, `GET /api/instruments/:id/dividends` y `GET /api/watchlist/:id/dividends` son **100 % locales (offline)** y de solo lectura.
   - Las llamadas a Yahoo se disparan exclusivamente ante acciones explícitas del usuario (`POST /api/market-data/yahoo/profile/preview`, `POST /api/market-data/yahoo/xray/refresh`, `POST /api/market-data/yahoo/xray/refresh-batch`, `POST /api/market-data/yahoo/dividends/refresh` y `POST /api/monthly-close/suggest-valuations`).
3. **Integridad patrimonial estricta:**
   - Los endpoints `/api/market-data/yahoo/*` nunca escriben en `accounts`, `monthly_flows`, `vehicles`, `valuations`, `capital_transactions`, `annual_goals` ni `bucket_targets`.
   - `POST /api/monthly-close/suggest-valuations` es **estrictamente de solo lectura** (no escribe en BD ni modifica `valuations` ni `vehicles`); la persistencia sigue ocurriendo únicamente vía `PUT /api/monthly-close/draft` o `POST /api/monthly-close/execute` tras revisión manual del usuario.

### 2.2 Autocompletado de ficha enriquecida en Watchlist (`WatchlistProfileEnricher`)
1. **Obtención en adaptador (`YahooFinanceMarketDataProvider.fetchInstrumentSummary`):**
   - Invoca `client.quoteSummary(symbol, { modules: ["fundProfile", "summaryDetail", "summaryProfile", "assetProfile", "fundPerformance", "topHoldings", "defaultKeyStatistics"] })` con timeout estricto de **`15_000 ms`**.
   - **Tolerancia a módulos parciales:** si Yahoo devuelve solo un subconjunto de módulos (muy habitual en fondos UCITS europeos o acciones), el adaptador extrae cada campo de forma defensiva sin lanzar error si otro módulo viene `undefined`:
     - `assetManager`: `fundProfile.family` (recortado máx. 100 chars).
     - `category`: `fundProfile.categoryName` → fallback `fundPerformance.fundCategoryName` → en acciones `assetProfile.sectorDisp ?? assetProfile.sector` (máx. 100 chars).
     - `terBps`: `fundProfile.feesExpensesInvestment.annualReportExpenseRatio ?? netExpRatio ?? grossExpRatio` convertido en infraestructura a `bps` enteros (`Math.round(ratio * 10000)`, acotado a `0..10000`).
     - `aumMillions` + `aumCurrency`: `summaryDetail.totalAssets ?? fundProfile.feesExpensesInvestment.totalNetAssets ?? summaryDetail.marketCap`, convertido en infraestructura a millones enteros (`Math.round(amount / 1_000_000)`, `>= 0`) acompañado de `summaryDetail.currency` normalizado a mayúsculas (`max 12`).
     - `dividendYieldBps`: `summaryDetail.yield ?? summaryDetail.dividendYield ?? summaryDetail.trailingAnnualDividendYield`, convertido en infraestructura a `bps` enteros (`Math.round(ratio * 10000)`, acotado a `0..100000`).
     - `description`: `summaryProfile.longBusinessSummary ?? assetProfile.longBusinessSummary ?? summaryProfile.description ?? assetProfile.description`, limpiado de caracteres de control y truncado de forma limpia a máx. `2000` caracteres.
   - Mapeo seguro de errores idéntico a Spec 17 (`404 MARKET_DATA_NOT_FOUND`, `429 MARKET_DATA_RATE_LIMITED`, `504 MARKET_DATA_TIMEOUT`, `502 MARKET_DATA_UNAVAILABLE`, sin fugas de `err.stack`).
2. **Comparación campo a campo (`WatchlistProfileEnricher.buildPreview`):**
   - Evalúa los 6 campos ordenados (`assetManager`, `category`, `terBps`, `aum`, `dividendYieldBps`, `description`) frente a los valores actuales de la ficha (ya sea recibidos desde BD vía `instrumentId` o desde el borrador actual del `WatchlistFormDrawer` vía `currentValues` cuando el instrumento aún se está creando):
     - Si Yahoo no trae valor → `status = "unavailable"`, `selectable = false`, `defaultSelected = false`.
     - Si Yahoo trae valor y el campo actual está vacío (`null`) → `status = "new"`, `selectable = true`, `defaultSelected = true`.
     - Si Yahoo trae valor y coincide exactamente con el valor actual → `status = "unchanged"`, `selectable = false`, `defaultSelected = false`.
     - Si Yahoo trae valor y difiere del valor actual → `status = "conflict"`, `selectable = true`, **`defaultSelected = false`** (nunca sobrescribe datos manuales por defecto).
   - Nunca incluye ni altera `notes`, `tags` ni `links`.

### 2.3 Radiografía *X-Ray* individual (`XRayCoverageEvaluator` + `instrument_xray_snapshots`)
1. **Extracción y normalización numérica en infraestructura:**
   - **Clases de activo (`bps` enteros `0..10000`):** `stockBps = round(topHoldings.stockPosition * 10000)`, `bondBps = round(topHoldings.bondPosition * 10000)`, `cashBps = round(topHoldings.cashPosition * 10000)`, `otherBps = round(((otherPosition ?? 0) + (preferredPosition ?? 0) + (convertiblePosition ?? 0)) * 10000)` (null si todos ausentes).
   - **Valoración agregada (centésimas enteras `>= 0`):** `peHundredths = round((topHoldings.equityHoldings.priceToEarnings ?? summaryDetail.trailingPE) * 100)` y `pbHundredths = round((topHoldings.equityHoldings.priceToBook ?? defaultKeyStatistics.priceToBook) * 100)` (y opcionalmente `peCategoryHundredths`, `pbCategoryHundredths` desde `topHoldings.equityHoldings.*Cat`). Valores `<= 0` o no finitos se normalizan a `null`.
   - **Pesos por sector (`sectorWeights`):** mapeo cerrado de los 11 sectores Morningstar/Yahoo (`XRaySectorSchema`: `technology`, `financial_services`, `healthcare`, `industrials`, `consumer_cyclical`, `communication_services`, `consumer_defensive`, `energy`, `basic_materials`, `utilities`, `realestate`) con `weightBps = round(weight * 10000)` (`> 0`), ordenados descendentemente por `weightBps`.
   - **Top 10 posiciones (`topHoldings`):** hasta 10 elementos `{ symbol: string | null, name: string, weightBps: number }` (`weightBps > 0`), ordenados descendentemente por `weightBps`, truncando `name` a máx. 120 chars y `symbol` a máx. 24 chars en mayúsculas (o `null` si viene vacío).
2. **Política de cobertura y degradación elegante (`XRayCoverageEvaluator`):**
   - `hasAssetMix`: al menos una clase de activo no nula.
   - `hasHoldings`: `topHoldings.length > 0`.
   - `hasSectors`: `sectorWeights.length > 0`.
   - `hasValuation`: `peHundredths !== null || pbHundredths !== null`.
   - **`coverageStatus`:**
     - `"full"` si `hasHoldings && hasSectors && hasAssetMix`.
     - `"partial"` si tiene al menos uno de los bloques (`hasHoldings || hasSectors || hasAssetMix || hasValuation`), pero no todos los principales.
     - `"unavailable"` si Yahoo responde al ticker sin ningún bloque X-Ray disponible (caso típico de muchos fondos UCITS europeos). **Nunca** se trata como error HTTP `5xx`: se persiste el snapshot con `coverageStatus = "unavailable"` y `fetchedAt` para informar de forma transparente al usuario.
3. **Integridad de snapshot en BD (`UnitOfWork`):**
   - `RefreshInstrumentXRay` realiza un upsert atómico por `(userId, scope, instrumentId)` y opcionalmente actualiza `yahoo_ticker` si el usuario lo solicitó (`saveYahooTicker`).
   - `RefreshInstrumentXRayBatch` acepta `1..25` instrumentos de un ámbito (`analysis` o `watchlist`), **deduplica las peticiones por `yahooTicker`**, aísla errores por ticker y persiste todos los snapshots obtenidos dentro de una única transacción `UnitOfWork`.

### 2.4 Detector de solapamiento (*X-Ray* agregado — `XRayOverlapCalculator`)
1. **Ámbitos y modos de ponderación:**
   - **En `/analysis` (`GET /api/instruments/xray-overlap?mode=portfolio_weighted|equal&instrumentIds=...`):**
     - Solo considera instrumentos de análisis del usuario (excluyendo `isBenchmark = true` por defecto salvo que el usuario lo seleccione en modo equitativo).
     - En modo **`portfolio_weighted`** (por defecto en `/analysis`): cruza cada instrumento vinculado (`linkedVehicleId`) con el **valor actual del vehículo en Cartera** (calculado vía `PortfolioCalculator` a `clock.currentYearMonth()`, considerando solo vehículos activos con valor `> 0`).
     - Calcula `totalPortfolioValueCents`, `coveredPortfolioValueCents` (suma de los vehículos que además tienen snapshot X-Ray con `topHoldings.length > 0 || sectorWeights.length > 0`) y `coverageBps = round(coveredPortfolioValueCents * 10000 / totalPortfolioValueCents)` en `BigInt`.
     - El peso normalizado de cada instrumento cubierto $i$ dentro de la cartera cubierta es $W_i = \frac{\text{valor}_i}{\sum_{j \in \text{cubiertos}} \text{valor}_j}$ (con suma exacta `10000 bps`).
     - Los instrumentos sin snapshot X-Ray o con `coverageStatus === "unavailable"` se devuelven en `excludedInstruments[]` con motivo explícito (`no_snapshot` | `no_xray_data` | `zero_portfolio_value` | `not_linked_vehicle`) para alimentar el banner transparente de cobertura.
   - **En `/watchlist` (`GET /api/watchlist/xray-overlap?instrumentIds=...`) y en `/analysis` modo `equal`:**
     - Todos los instrumentos seleccionados con snapshot X-Ray válido ponderan por igual ($W_i = 1 / K$).
2. **Normalización de compañías y agregación de exposición:**
   - Clave canónica de agrupación por posición del Top 10: si `symbol` existe y no está vacío → `symbol.trim().toUpperCase()`; en su defecto → nombre normalizado (minúsculas, sin acentos, sin sufijos societarios `inc`, `corp`, `plc`, `ltd`, `sa`, `nv`, `ag`, `class a/c`, espacios colapsados).
   - Para cada compañía $c$ presente en al menos un instrumento cubierto:
     - `combinedWeightBps = round(Σ (W_i * holdingWeightBps_{i,c}) / 10000)` usando `BigInt`.
     - `instrumentsCount`: número de instrumentos cubiertos donde aparece $c$.
     - `breakdown`: lista de `{ instrumentId, instrumentName, yahooTicker, instrumentWeightBps }` ordenada descendentemente.
   - **Empresas solapadas (`overlappingHoldings`):** subconjunto ordenado por `combinedWeightBps` descendente (primero `instrumentsCount >= 2` para el KPI `overlappingCompaniesCount`, exponiendo el Top 15 combinado y el KPI `top5CombinedWeightBps`).
   - **Exposición sectorial agregada (`aggregatedSectors`):** para cada sector en `XRaySector`, `combinedWeightBps = round(Σ (W_i * sectorWeightBps_{i,s}) / 10000)` en `BigInt`, ordenado descendentemente.
   - **Solapamiento por pares (`pairOverlaps`):** para cada par no ordenado `(A, B)` entre instrumentos seleccionados con `topHoldings.length > 0`:
     - `commonHoldingsCount`: número de compañías canónicas presentes en el Top 10 de ambos.
     - `minOverlapBps = Σ_{c ∈ A ∩ B} min(weightBps_{A,c}, weightBps_{B,c})` (límite inferior matemático exacto sobre el Top 10 disponible).
     - `level`: `"high"` si `minOverlapBps >= 1500` (`≥ 15,00%`), `"medium"` si `500 <= minOverlapBps < 1500`, `"low"` si `< 500`.

### 2.5 Historial de dividendos y splits (`DividendAnalyticsCalculator` + `instrument_dividend_snapshots`)
1. **Obtención en adaptador (`YahooFinanceMarketDataProvider.fetchDividendAndSplitEvents`):**
   - Invoca `client.chart(symbol, { period1: fromDate, period2: toDate, interval: "1d", events: "div|split" })` con timeout `15_000 ms`.
   - Ventana por defecto en `RefreshInstrumentDividends`: últimos **`10` años completos + año en curso** hasta `clock.todayIso()` (o `fromDate..toDate` opcional validado, rango máximo `30` años).
   - Convierte cada `dividend.amount` finito y `> 0` a cadena decimal positiva exacta con **hasta 6 decimales** (`ClosePriceTextSchema` / `PositiveDecimalText6Schema`, ej. `"0.582"`, `"2.184"`), nunca `parseFloat` en dominio.
   - Extrae `splits` (`date: YYYY-MM-DD`, `numerator > 0`, `denominator > 0`, `splitRatio` ej. `"2:1"`).
   - Preserva `meta.currency` en mayúsculas (`"EUR"`, `"USD"`, `"GBP"`, etc. o `null`), con `isNonEurCurrency = currency !== null && currency !== "EUR"`.
2. **Agregación anual y métricas en `BigInt` (`DividendAnalyticsCalculator`):**
   - Escala fija decimal `SCALE = 1_000_000n` (`10^6`). Cada dividendo `amount` se parsea a micro-unidades enteras en `BigInt` (sin coma flotante).
   - Agrupa por año natural `YYYY` (ordenado cronológicamente para Gráfica 14 y descendente para tabla):
     - `isCurrentPartialYear = (year === clock.currentYearMonth().year)`.
     - `paymentsCount`: número de pagos en el año.
     - `totalAmountText`: suma exacta en `BigInt` formateada como decimal exacto (mín. 2, máx. 4–6 decimales significativos según precisión del dato).
     - `yoyChangeBps`: si existe el año `year - 1` con total `> 0`, `round(((total_Y - total_{Y-1}) * 10000) / total_{Y-1})` en `BigInt`; si no, `null`.
     - `payments`: array ordenado descendentemente por `date` con `{ date, amount }`.
   - **KPIs de resumen:**
     - `lastFullYear`: último año estrictamente `< clock.currentYearMonth().year` con dividendos registrados (`year`, `totalAmountText`, `paymentsCount`, `yoyChangeBps`).
     - `cagr5yBps`: si existen al menos 2 años completos con dividendo `> 0` (tomando el rango de hasta 5 años completos terminando en `lastFullYear`, es decir `span = min(5, lastFullYear - firstFullYear)` con `span >= 1` y valor `> 0` en ambos extremos), $\left(\frac{\text{total}_{\text{end}}}{\text{total}_{\text{start}}}\right)^{1/\text{span}} - 1$ redondeado a `bps` enteros (informando `cagrFromYear`, `cagrToYear`). Si falta año inicial o hay `< 2` años completos → `null`.
     - `totalPaymentsCount`, `splitsCount`, `firstEventYear`.
   - **Aislamiento fiscal explícito:** los DTOs y la UI muestran únicamente importes brutos por participación (sin calcular cobros netos, retenciones ni IRPF).

### 2.6 Asistencia opcional de valoraciones en `/monthly-close` (`MonthlyCloseValuationSuggester`)
1. **Elegibilidad de vehículos (`SuggestMonthlyCloseValuations`):**
   - Recibe `{ yearMonth }` (validado `YearMonthSchema`, no posterior a `clock.currentYearMonth()`).
   - Obtiene el borrador de vehículos visibles activos (`!isArchived`) para ese `yearMonth` (misma lógica de visibilidad que `GetMonthlyCloseDraft`).
   - Clasifica cada vehículo activo antes y después de consultar Yahoo:
     - Sin `yahooTicker` → `excluded` con `reason = "missing_yahoo_ticker"`.
     - Sin `infoUnits` o `infoUnits <= 0` → `excluded` con `reason = "missing_info_units"`.
     - Con `yahooTicker` e `infoUnits > 0`: **deduplica las llamadas a Yahoo por `yahooTicker`** usando `fetchDailySeries({ symbol, fromDate: YYYY-MM-01, toDate: min(lastDayOfMonth, clock.todayIso()), priceMode: "raw" })`.
     - **`priceMode: "raw"`:** prioriza **`close`** (precio real de cierre de mercado del último día hábil del mes, con fallback a `adjclose` solo si `close` es nulo), evitando distorsiones por ajustes retroactivos de dividendos/splits al cerrar meses pasados.
     - **Control estricto de divisa `EUR`:** si `meta.currency !== "EUR"` → `excluded` con `reason = "non_eur_currency"` (incluyendo `currency` devuelta para mostrar `Excluido: cotiza en USD`).
     - Si no hay cotizaciones válidas en ese mes → `excluded` con `reason = "no_market_data"`.
     - Si Yahoo devuelve error para ese ticker → `excluded` con `reason = "provider_error"` (sin abortar el resto de vehículos).
2. **Cálculo exacto en `BigInt` (`MonthlyCloseValuationSuggester`):**
   - `infoUnits` (`^\d+(\.\d{1,8})?$`) se convierte a `unitsScaled` en escala `10^8` (`BigInt`).
   - `closePrice` (`^\d+(\.\d{1,6})?$`) se convierte a `priceScaled` en escala `10^6` (`BigInt`).
   - Producto exacto en escala `10^14`: `rawProduct = unitsScaled * priceScaled`.
   - **Valor total sugerido en céntimos (`suggestedTotalValueCents`):** conversión a escala `10^2` (céntimos) con redondeo mitad-arriba:
     $$\text{totalValueCents} = \left\lfloor \frac{\text{rawProduct} + 5 \cdot 10^{11}}{10^{12}} \right\rfloor$$
   - **Precio unitario informativo sugerido (`suggestedUnitPriceCents`):**
     $$\text{unitPriceCents} = \left\lfloor \frac{\text{priceScaled} + 5 \cdot 10^{3}}{10^{4}} \right\rfloor$$
   - Se valida que ambos quepan en `Number.MAX_SAFE_INTEGER` (`ValidationError` si desborda) y se calcula `deltaVsPreviousBps` frente a `previousValueCents` (o `null` si `previousValueCents === 0`).
3. **Flujo UX seguro en Paso 3:**
   - El endpoint **nunca escribe en BD**.
   - `DraftVehicleValuationDto` añade `yahooTicker: string | null` para saber si habilitar el botón `Sugerir valoraciones desde Yahoo` en `Step3Valuations`.
   - Al aceptar en `MonthlyCloseYahooSuggestDialog`, solo se actualiza el estado local de borrador (`valuationOverrides`) añadiendo metadato UI efímero (`yahooSuggestionMeta: { closePrice, lastTradingDate, infoUnits }`) para pintar el badge `Sugerencia Yahoo` y el desglose informativo. Si el usuario edita manualmente la celda con `InlineMoneyCell`, pasa al badge `Editado`. Al avanzar al Paso 4, todo pasa por `PreviewMonthlyClose` y el detector de anomalías ±25%.

### 2.7 Seguridad OWASP, Backup `schemaVersion: 6`, Clean Code y Guardrails
- **OWASP:** todas las rutas nuevas pasan por `sessionAuthMiddleware` (`c.get("userId")`), `Host`, `Origin` + `X-Cierre-Client: web` en `POST`, `secureHeaders` (CSP `connect-src 'self'`), `bodyLimit` (`1 MB`) y `error-handler.ts`. Todo ticker pasa por `YahooTickerSchema`.
- **Backup JSON (`schemaVersion: 6`):**
  - Exporta las 18 tablas con `schemaVersion: 6` (`BackupWatchlistInstrumentV6Schema` con `category`, `aumMillions`, `aumCurrency`, `dividendYieldBps` + `instrumentXraySnapshots` + `instrumentDividendSnapshots`).
  - Importa de forma retrocompatible `v1 | v2 | v3 | v4 | v5 | v6`: en versiones `v1`–`v5`, los 4 campos nuevos de Watchlist se hidratan a `null` y los dos arrays de snapshots a `[]`.
  - `BackupIntegrityValidator` valida integridad referencial (FK real hacia `analysisInstruments` o `watchlistInstruments` según `scope`, invariante XOR de FKs, unicidad por instrumento).
- **Guardrails y Clean Code (`AGENTS.md §5.3`):**
  - Cero columnas `REAL`, cero `parseFloat(` en `src/domain/`, cero `Date.now()` / `new Date()` en `domain/` y `application/`, cero `eslint-disable` / `as any` / `@ts-ignore`, cero `dangerouslySetInnerHTML`.
  - Límites por defecto: archivos prod `≤ 350` L (techo ESLint `500`), funciones `≤ 80` L (`120`), componentes `.tsx` `≤ 150` L (`220`), `complexity ≤ 15` (`20`), `max-params ≤ 4` (`5`).

---

## 3. Esquema SQLite y Contratos Compartidos

### 3.1 Cambios en `src/infrastructure/persistence/drizzle/schema.ts` (+ migración Drizzle `0007_*`)

1. **`watchlist_instruments` (4 columnas aditivas nullable):**
   - `category: text("category")`
   - `aumMillions: integer("aum_millions")`
   - `aumCurrency: text("aum_currency")`
   - `dividendYieldBps: integer("dividend_yield_bps")`
2. **Nueva tabla `instrument_xray_snapshots` (Tabla 17):**
   - `id: text("id").primaryKey()`
   - `userId: text("user_id").notNull().default("local-user")`
   - `scope: text("scope").$type<MarketDataScope>().notNull()`
   - `analysisInstrumentId: text("analysis_instrument_id").references(() => analysisInstruments.id, { onDelete: "cascade" })`
   - `watchlistInstrumentId: text("watchlist_instrument_id").references(() => watchlistInstruments.id, { onDelete: "cascade" })`
   - `yahooTicker: text("yahoo_ticker").notNull()`
   - `coverageStatus: text("coverage_status").$type<XRayCoverageStatus>().notNull()`
   - `stockBps: integer("stock_bps")`
   - `bondBps: integer("bond_bps")`
   - `cashBps: integer("cash_bps")`
   - `otherBps: integer("other_bps")`
   - `peHundredths: integer("pe_hundredths")`
   - `pbHundredths: integer("pb_hundredths")`
   - `peCategoryHundredths: integer("pe_category_hundredths")`
   - `pbCategoryHundredths: integer("pb_category_hundredths")`
   - `topHoldingsJson: text("top_holdings_json").notNull().default("[]")`
   - `sectorWeightsJson: text("sector_weights_json").notNull().default("[]")`
   - `fetchedAt: text("fetched_at").notNull()`
   - `updatedAt: text("updated_at").notNull()`
   - Índices únicos: `UNIQUE(user_id, analysis_instrument_id)` y `UNIQUE(user_id, watchlist_instrument_id)`.
3. **Nueva tabla `instrument_dividend_snapshots` (Tabla 18):**
   - `id: text("id").primaryKey()`
   - `userId: text("user_id").notNull().default("local-user")`
   - `scope: text("scope").$type<MarketDataScope>().notNull()`
   - `analysisInstrumentId: text("analysis_instrument_id").references(() => analysisInstruments.id, { onDelete: "cascade" })`
   - `watchlistInstrumentId: text("watchlist_instrument_id").references(() => watchlistInstruments.id, { onDelete: "cascade" })`
   - `yahooTicker: text("yahoo_ticker").notNull()`
   - `currency: text("currency")`
   - `fromDate: text("from_date").notNull()`
   - `toDate: text("to_date").notNull()`
   - `dividendsJson: text("dividends_json").notNull().default("[]")`
   - `splitsJson: text("splits_json").notNull().default("[]")`
   - `fetchedAt: text("fetched_at").notNull()`
   - `updatedAt: text("updated_at").notNull()`
   - Índices únicos: `UNIQUE(user_id, analysis_instrument_id)` y `UNIQUE(user_id, watchlist_instrument_id)`.

### 3.2 Ampliación de `src/shared/contracts/enums.contract.ts`

```ts
export const XRayCoverageStatusSchema = z.enum([
  "full",
  "partial",
  "unavailable",
]);
export type XRayCoverageStatus = z.infer<typeof XRayCoverageStatusSchema>;

export const XRaySectorSchema = z.enum([
  "technology",
  "financial_services",
  "healthcare",
  "industrials",
  "consumer_cyclical",
  "communication_services",
  "consumer_defensive",
  "energy",
  "basic_materials",
  "utilities",
  "realestate",
]);
export type XRaySector = z.infer<typeof XRaySectorSchema>;

export const XRayOverlapModeSchema = z.enum(["portfolio_weighted", "equal"]);
export type XRayOverlapMode = z.infer<typeof XRayOverlapModeSchema>;

export const XRayPairOverlapLevelSchema = z.enum(["high", "medium", "low"]);
export type XRayPairOverlapLevel = z.infer<typeof XRayPairOverlapLevelSchema>;

export const ProfileEnrichFieldKeySchema = z.enum([
  "assetManager",
  "category",
  "terBps",
  "aum",
  "dividendYieldBps",
  "description",
]);
export type ProfileEnrichFieldKey = z.infer<typeof ProfileEnrichFieldKeySchema>;

export const ProfileEnrichFieldStatusSchema = z.enum([
  "new",
  "conflict",
  "unchanged",
  "unavailable",
]);
export type ProfileEnrichFieldStatus = z.infer<
  typeof ProfileEnrichFieldStatusSchema
>;

export const MonthlyCloseSuggestionExclusionReasonSchema = z.enum([
  "missing_yahoo_ticker",
  "missing_info_units",
  "non_eur_currency",
  "no_market_data",
  "provider_error",
]);
export type MonthlyCloseSuggestionExclusionReason = z.infer<
  typeof MonthlyCloseSuggestionExclusionReasonSchema
>;
```

### 3.3 Ampliación de contratos existentes
- **`src/shared/contracts/watchlist.contract.ts`:** añadir `category` (`string().trim().max(100).nullable()`), `aumMillions` (`number().int().min(0).max(1_000_000_000).nullable()`), `aumCurrency` (`string().trim().max(12).toUpperCase().nullable()`) y `dividendYieldBps` (`number().int().min(0).max(100000).nullable()`) en `WatchlistInstrumentDtoSchema`, `CreateWatchlistInstrumentInputSchema` y `UpdateWatchlistInstrumentInputSchema`.
- **`src/shared/contracts/monthly-close.contract.ts`:** añadir `yahooTicker: z.string().max(24).nullable()` a `DraftVehicleValuationDtoSchema`, más `SuggestMonthlyCloseValuationsInputSchema` y `SuggestMonthlyCloseValuationsResponseSchema`.
- **`src/shared/contracts/settings.contract.ts`:** añadir `instrumentXraySnapshots` e `instrumentDividendSnapshots` en `DataCountsSchema`.
- **`src/shared/contracts/backup.contract.ts`:** añadir `BackupWatchlistInstrumentV6Schema`, `BackupInstrumentXRaySnapshotSchema`, `BackupInstrumentDividendSnapshotSchema` y `BackupPayloadV6Schema` (`schemaVersion: z.literal(6)`), manteniendo unión discriminada `v1 | v2 | v3 | v4 | v5 | v6`.

### 3.4 Nuevos contratos modulares (manteniendo cada archivo `≤ 250` L)
1. **`src/shared/contracts/xray.contract.ts`:**
   - `XRayHoldingSchema` (`{ symbol: string | null, name: string, weightBps: int 1..10000 }`)
   - `XRaySectorWeightSchema` (`{ sector: XRaySector, weightBps: int 1..10000 }`)
   - `XRayAssetAllocationSchema` (`{ stockBps, bondBps, cashBps, otherBps }` nullable `0..10000`)
   - `XRayValuationMetricsSchema` (`{ peHundredths, pbHundredths, peCategoryHundredths, pbCategoryHundredths }`)
   - `InstrumentXRaySnapshotDtoSchema`, `GetInstrumentXRayResponseSchema`
   - `RefreshInstrumentXRayInputSchema`, `RefreshInstrumentXRayBatchInputSchema`, `RefreshInstrumentXRayBatchResponseSchema`
   - `XRayOverlapQuerySchema`, `XRayOverlapResponseSchema` (`mode`, `coverageBps`, `totalPortfolioValueCents`, `coveredPortfolioValueCents`, `coveredInstruments`, `excludedInstruments`, `overlappingCompaniesCount`, `top5CombinedWeightBps`, `holdings`, `aggregatedSectors`, `pairOverlaps`).
2. **`src/shared/contracts/dividends.contract.ts`:**
   - `DividendEventSchema` (`{ date: IsoDateSchema, amount: ClosePriceTextSchema }`)
   - `SplitEventSchema` (`{ date: IsoDateSchema, numerator: number, denominator: number, splitRatio: string }`)
   - `AnnualDividendRowSchema` (`{ year, isCurrentPartialYear, paymentsCount, totalAmountText, yoyChangeBps, payments }`)
   - `DividendSummaryKpisSchema` (`{ lastFullYear, cagr5yBps, cagrFromYear, cagrToYear, totalPaymentsCount, splitsCount, firstEventYear }`)
   - `GetInstrumentDividendsResponseSchema`, `RefreshInstrumentDividendsInputSchema`.
3. **`src/shared/contracts/profile-enrichment.contract.ts`:**
   - `PreviewWatchlistYahooProfileInputSchema` (`{ yahooTicker, instrumentId?: uuid, currentValues?: { assetManager, category, terBps, aumMillions, aumCurrency, dividendYieldBps, description } }`)
   - `WatchlistProfileFieldDiffSchema` (`{ key, label, currentDisplay, yahooDisplay, status, selectable, defaultSelected }`)
   - `PreviewWatchlistYahooProfileResponseSchema` (`{ yahooTicker, shortName, currency, availableCount, totalCount: 6, fields, proposedPatch }`).

---

## 4. Plan por sesiones (`S49`–`S54`)

### Sesión `S49` — Backend A1: Esquema `0007_*`, Contratos, Backup `v6` y Proveedor Yahoo Enriquecido
- **Shared:**
  - Ampliar `enums.contract.ts`, `watchlist.contract.ts`, `settings.contract.ts` y `backup.contract.ts` (`schemaVersion: 6`).
  - Crear `src/shared/contracts/xray.contract.ts`, `dividends.contract.ts` y `profile-enrichment.contract.ts`.
  - Añadir formateadores puros en `src/shared/formatters/` si faltan (`formatHundredthsRatio` ej. `21,45x`, `formatAumMillions` ej. `29.450 M€`).
- **Domain:**
  - Crear entidades `InstrumentXRaySnapshot.ts`, `InstrumentDividendSnapshot.ts`, ampliar `WatchlistInstrument.ts`.
  - Añadir puertos `InstrumentXRaySnapshotRepository`, `InstrumentDividendSnapshotRepository` en `src/domain/ports/repositories.ts` y registrarlos en `UnitOfWork.ts`.
  - Ampliar `src/domain/ports/MarketDataProvider.ts` con `fetchInstrumentSummary`, `fetchDividendAndSplitEvents` y `priceMode?: "adjusted" | "raw"` en `MarketDailySeriesQuery`.
  - Actualizar `BackupIntegrityValidator` para validar `schemaVersion: 6` (manteniendo `v1`–`v5`).
- **Infrastructure:**
  - Actualizar `schema.ts` y generar migración Drizzle `0007_*` (`pnpm db:generate`).
  - Crear repositorios Drizzle `DrizzleInstrumentXRaySnapshotRepository.ts` y `DrizzleInstrumentDividendSnapshotRepository.ts`, actualizar `DrizzleWatchlistInstrumentRepository.ts`, `DrizzleUnitOfWork.ts`, `ResetAppData.ts`, `ExportBackupJson.ts`, `ImportBackupJson.ts` y `PreviewBackupImport.ts`.
  - Ampliar `YahooFinanceMarketDataProvider.ts` (extrayendo helpers cohesivos `yahoo-summary.helpers.ts` y `yahoo-events.helpers.ts` para cumplir SRP y `< 250` L) y `FakeMarketDataProvider.ts` (fixtures `fake-market-enrichment-fixtures.ts` con ETF global completo, segundo ETF con solapamiento, fondo UCITS europeo parcial/sin holdings y ETF distribución con dividendos y split).

### Sesión `S50` — Backend A2: Autocompletado de Ficha Watchlist + Sugerencias de Cierre Mensual
- **Shared:** ampliar `monthly-close.contract.ts` (`yahooTicker` en `DraftVehicleValuationDto` + schemas `SuggestMonthlyCloseValuations`).
- **Domain:**
  - Crear `src/domain/services/WatchlistProfileEnricher.ts` (comparación de los 6 campos, detección de `new` / `conflict` / `unchanged` / `unavailable` y generación del patch seguro).
  - Crear `src/domain/services/MonthlyCloseValuationSuggester.ts` (multiplicación exacta `infoUnits × closePrice` en `BigInt`, `unitPriceCents`, `deltaVsPreviousBps` y clasificación de elegibles/excluidos con filtro estricto `EUR`).
- **Application:**
  - `src/application/use-cases/market-data/PreviewWatchlistYahooProfile.ts`.
  - `src/application/use-cases/monthly-close/SuggestMonthlyCloseValuations.ts` (deduplicación por ticker, `priceMode: "raw"`, aislamiento de errores, solo lectura).
  - Actualizar `GetMonthlyCloseDraft.ts` / `monthly-close-draft-helpers.ts` para incluir `yahooTicker` en `DraftVehicleValuationDto`, y `CreateWatchlistInstrument` / `UpdateWatchlistInstrument` / mapper Watchlist para soportar las 4 nuevas columnas.
- **Infrastructure HTTP + DI:**
  - Registrar en `market-data.module.ts` y `monthly-close.module.ts` (inyectando `Pick<MarketDataProvider, "fetchDailySeries">`).
  - Montar `POST /api/market-data/yahoo/profile/preview` y `POST /api/monthly-close/suggest-valuations`.

### Sesión `S51` — Backend A3: X-Ray, Solapamiento, Dividendos/Splits, Demo y `sample-data` `v6`
- **Domain:**
  - Crear `src/domain/services/enrichment/XRayCoverageEvaluator.ts`.
  - Crear `src/domain/services/enrichment/XRayOverlapCalculator.ts` (modos `portfolio_weighted` y `equal`, normalización de holdings, agregación sectorial y solapamiento mínimo por pares en `BigInt`).
  - Crear `src/domain/services/enrichment/DividendAnalyticsCalculator.ts` (agrupación anual en `BigInt` escala `10^6`, `YoY` en `bps`, CAGR 5A años completos y resumen de splits).
- **Application:**
  - `GetInstrumentXRay.ts`, `RefreshInstrumentXRay.ts`, `RefreshInstrumentXRayBatch.ts`, `GetXRayOverlap.ts`.
  - `GetInstrumentDividends.ts`, `RefreshInstrumentDividends.ts`.
  - Actualizar `CopyWatchlistToAnalysis.ts` (copiar también snapshots X-Ray/dividendos si el origen los tiene y el destino no tiene uno más reciente).
  - Actualizar `DemoDataBuilder.ts` para incluir metadatos Watchlist enriquecidos, snapshots X-Ray con solapamiento real + un fondo UCITS parcial y dividendos/splits.
- **Infrastructure HTTP + DI + `sample-data`:**
  - Montar `GET /api/instruments/:id/xray`, `GET /api/watchlist/:id/xray`, `GET /api/instruments/xray-overlap`, `GET /api/watchlist/xray-overlap`, `GET /api/instruments/:id/dividends`, `GET /api/watchlist/:id/dividends`, `POST /api/market-data/yahoo/xray/refresh`, `POST /api/market-data/yahoo/xray/refresh-batch` y `POST /api/market-data/yahoo/dividends/refresh`.
  - Actualizar `scripts/sample-data/` (nuevo módulo `scripts/sample-data/enrichment.mjs` + actualización de `watchlist.mjs` y `accounts-vehicles.mjs` asegurando vehículos activos con `yahooTicker` + `infoUnits`), actualizar `scripts/validate-test-backup-5y.ts` y regenerar/validar `synthetic-5y.backup.json` (`schemaVersion: 6`).

### Sesión `S52` — Frontend B1: Autocompletado de Ficha Watchlist + Asistencia en `/monthly-close`
- **API Client (`src/ui/api/`):**
  - Ampliar `market-data.api.ts` con `usePreviewWatchlistYahooProfile`.
  - Ampliar `monthly-close.api.ts` con `useSuggestMonthlyCloseValuations`.
- **Autocompletado Watchlist (fiel a `23-watchlist-yahoo-profile-enrich.png`):**
  - Crear `WatchlistYahooProfileDialog.tsx` + `useWatchlistYahooProfileDialog.ts` en `src/ui/features/watchlist/yahoo-profile/`.
  - Integrar botón **«Completar ficha desde Yahoo»** en `WatchlistIdentityFields.tsx` / `WatchlistFormDrawer.tsx` (volcando los campos seleccionados al formulario) y en `WatchlistDetailHeader.tsx` (aplicando vía `PATCH /api/watchlist/:id`).
  - Ampliar `WatchlistFormSchema`, `WatchlistMetadataFields.tsx` y `WatchlistDossierCard.tsx` con `Categoría`, `Patrimonio (AUM)` y `Rentabilidad por dividendo`.
- **Asistencia en `/monthly-close` Paso 3 (fiel a `27-monthly-close-yahoo-suggest.png`):**
  - Crear `MonthlyCloseYahooSuggestDialog.tsx` en `src/ui/features/monthly-close/`.
  - Ampliar `Step3Valuations.tsx` y `useMonthlyCloseWizard.ts` con el botón **«Sugerir valoraciones desde Yahoo»**, aplicación al borrador local (badge `Sugerencia Yahoo` + desglose informativo) y transición limpia a `Editado` si el usuario modifica la cifra manualmente.

### Sesión `S53` — Frontend B2: Detalle 4 Pestañas — «Radiografía (X-Ray)» y «Dividendos y splits»
- **API Client (`src/ui/api/`):**
  - Crear `src/ui/api/enrichment.api.ts` con hooks TanStack Query para `useInstrumentXRay`, `useRefreshInstrumentXRay`, `useInstrumentDividends`, `useRefreshInstrumentDividends` (con invalidación automática de caché X-Ray y solapamiento).
- **Ampliación de `HistoricalDetailViewTabsShell.tsx` (Nivel 2b):**
  - Ampliar a 4 pestañas (`Histórico y matriz mensual` | `Análisis cuantitativo` | `Radiografía (X-Ray)` | `Dividendos y splits`) con carga *lazy* por pestaña activa.
- **Vista «Radiografía (X-Ray)» (fiel a `24-instrument-xray.png`, en `src/ui/components/domain/historical/xray/`):**
  - `InstrumentXRayDetailView.tsx`, `XRayAssetAllocationCard.tsx`, `XRayValuationCard.tsx`, `XRaySectorWeightsChart.tsx` (**Gráfica 13**), `XRayTopHoldingsTable.tsx` y estados vacíos/cobertura parcial elegantes para fondos UCITS europeos.
- **Vista «Dividendos y splits» (fiel a `25-instrument-dividends-splits.png`, en `src/ui/components/domain/historical/dividends/`):**
  - `InstrumentDividendsDetailView.tsx`, `DividendsAnnualChart.tsx` (**Gráfica 14**), `DividendsAnnualTable.tsx` (filas expandibles con pagos ex-dividendo) y `SplitsHistoryCard.tsx`.

### Sesión `S54` — Frontend B3: Pestaña «Solapamiento (X-Ray)», `Doc-Sync` y Playwright E2E
- **API Client:** añadir `useXRayOverlap` y `useRefreshXRayBatch` en `src/ui/api/enrichment.api.ts`.
- **Vista «Solapamiento (X-Ray)» (fiel a `26-xray-overlap-detector.png`, en `src/ui/components/domain/historical/xray/`):**
  - Ampliar `HistoricalComparisonViewTabs.tsx` a 4 pestañas (`Resumen anual` | `Riesgo y Benchmark` | `Correlación y Rolling` | `Solapamiento (X-Ray)`) e integrarlo en `AnalysisPage.tsx` y `WatchlistPage.tsx`.
  - Crear `XRayOverlapTabPanel.tsx`, `XRayOverlapToolbar.tsx`, `XRayOverlapHoldingsTable.tsx`, `XRayAggregatedSectorsCard.tsx` y `XRayPairOverlapTable.tsx`.
- **`Doc-Sync` obligatorio:**
  - Actualizar `docs/blueprint.md` (Spec 19 `S49`–`S54`, 18 tablas, nuevos enums, nuevos endpoints REST y Gráficas 13–14).
  - Actualizar `docs/architecture.md` (**ADR-13** y sección 5 de testing).
  - Actualizar `docs/design/design.md` (capturas `23`–`27`, Gráficas 13–14 y §8.2).
  - Actualizar `README.md` (`schemaVersion: 6`, 18 tablas, 27 capturas Stitch y alcance/fuera de alcance Spec 19).
- **E2E Playwright:**
  - Crear `e2e/yahoo-enrichment-xray-dividends.spec.ts` ejecutado sobre build real con `CIERRE_FAKE_MARKET_DATA=true`.

---

## 5. Plan TDD

- **Unitarios (`shared/` + `domain/` + adaptador Yahoo):**
  - `WatchlistProfileEnricher`: marca `new` solo en vacíos, `conflict` desmarcado cuando ya existe dato manual, `unchanged` cuando coincide, `unavailable` cuando Yahoo omite el campo, y jamás toca `notes`/`tags`/`links`.
  - `XRayCoverageEvaluator`: clasifica correctamente `full`, `partial` (p. ej. solo sectores o valoración sin Top 10) y `unavailable` (fondo europeo UCITS vacío).
  - `XRayOverlapCalculator`: modo `portfolio_weighted` (calcula cobertura `%` real excluyendo vehículos sin X-Ray, normaliza pesos al 100 % de la cartera cubierta en `BigInt`), modo `equal`, normalización canónica de compañías por ticker/nombre, suma de exposición sectorial y cálculo exacto de solapamiento mínimo por pares (`Σ min(wA, wB)`) con umbrales `high`/`medium`/`low`.
  - `DividendAnalyticsCalculator`: suma exacta en `BigInt` (`scale 10^6`) sin pérdida de sub-céntimos (`0,0345 + 0,0345 = 0,0690`), `yoyChangeBps`, CAGR 5A ignorando el año en curso parcial y devolviendo `null` con `< 2` años completos, y listado de splits.
  - `MonthlyCloseValuationSuggester`: multiplicación exacta en `BigInt` (`45.2000 × 136.42 = 616618` céntimos, redondeo mitad-arriba en `0.005`), rechazo estricto de `currency !== "EUR"`, `missing_info_units`, `missing_yahoo_ticker`, `no_market_data` y `provider_error`.
  - `YahooFinanceMarketDataProvider`: tests de `fetchInstrumentSummary` (respuesta completa, respuesta parcial sin `topHoldings`, truncado/limpieza de `description`, conversión numérica en borde), `fetchDividendAndSplitEvents` (`events: "div|split"`, fechas y decimales exactos), `fetchDailySeries(..., priceMode: "raw")` (prioriza `close` frente a `adjclose`) y traducción segura de errores `404`/`429`/`504`/`502` sin `err.stack`.
- **Integración SQLite `:memory:` (con migraciones reales Drizzle `0000`–`0007`):**
  - Integridad `ON DELETE CASCADE` al eliminar un instrumento de Análisis o Watchlist que tenga snapshots X-Ray y de dividendos.
  - `Backup v6` (exportación + preview + importación atómica en `UnitOfWork`) y retrocompatibilidad completa importando backups `v1`, `v2`, `v3`, `v4` y `v5`.
  - Seguridad OWASP en todas las rutas nuevas: `401` sin cookie `cierre_session`, `403` sin `X-Cierre-Client: web` en `POST`, `400` ante `yahooTicker` malicioso o `yearMonth` futuro, aislamiento estricto por `userId`.
  - `POST /api/monthly-close/suggest-valuations`: verifica deduplicación por ticker, uso de `close`, exclusión de vehículos en `USD` y **cero modificaciones** en tablas `valuations` / `vehicles` tras ejecutar el endpoint.
  - `CopyWatchlistToAnalysis`: verifica propagación atómica de snapshots X-Ray/dividendos junto al histórico.
- **Componentes UI (Vitest + Testing Library) y E2E (Playwright):**
  - `WatchlistYahooProfileDialog`: preselección solo en vacíos, toggles *Solo vacíos* / *Marcar disponibles* / *Desmarcar*, campos `Sin dato` deshabilitados y aplicación selectiva.
  - `MonthlyCloseYahooSuggestDialog` + `Step3Valuations`: muestra elegibles EUR y excluidos con motivo, vuelca al borrador con badge `Sugerencia Yahoo`, pasa a `Editado` al retocar manualmente y dispara el detector de anomalías ±25% en Paso 4.
  - `InstrumentXRayDetailView`, `InstrumentDividendsDetailView` y `XRayOverlapTabPanel`: cobertura completa, cobertura parcial / fondo europeo sin `topHoldings` (EmptyState educativo sin error rojo), expansión de pagos anuales, cambio de modo `Ponderado por Cartera | Comparativa equitativa` y estados Loading/Empty/Error.
  - `e2e/yahoo-enrichment-xray-dividends.spec.ts` (`CIERRE_FAKE_MARKET_DATA=true`):
    1. Autocompletado de ficha en Watchlist en 2 fases protegiendo campo manual previo y mostrando Categoría/AUM/Yield en el dossier.
    2. Refresco X-Ray en 2 ETFs con solapamiento y en 1 fondo europeo sin desglose → verificación de pestaña *Radiografía (X-Ray)* y pestaña *Solapamiento (X-Ray)* con banner de cobertura parcial y empresas repetidas.
    3. Consulta de *Dividendos y splits* en ETF de distribución → verificación de KPIs, gráfica anual, despliegue de pagos y splits.
    4. Asistente `/monthly-close` Paso 3 → *Sugerir valoraciones desde Yahoo* (verificando inclusión EUR y exclusión USD) → aplicar al borrador editable → revisar en Paso 4 y cerrar mes verificando persistencia real.
