# Arquitectura del Sistema (`docs/architecture.md`)

Este documento describe la arquitectura hexagonal, los flujos de ejecución y las decisiones técnicas que gobiernan el proyecto. Complementa a `AGENTS.md` (reglas operativas) y `docs/blueprint.md` (esquema de datos y contratos).

---

## 1. Principios Arquitectónicos

1. **Arquitectura Hexagonal (Puertos y Adaptadores):** El núcleo de negocio (`src/domain/` + `src/application/`) desconoce por completo SQLite, Drizzle, Hono y React. Toda entrada/salida se abstrae tras puertos `async`.
2. **Cortes Verticales (SDD):** Cada Spec (`00`–`21`) entrega funcionalidad real de extremo a extremo (Contrato Zod → Dominio → Aplicación → Infraestructura → UI conectada a la API), evitando capas muertas o datos *mock*.
3. **Local-First con puerta abierta a evolución futura:** Aunque el MVP corre 100% en local (`127.0.0.1` + SQLite), todos los puertos son `async` y todas las tablas/consultas filtran por `userId` (`"local-user"`), permitiendo migrar en el futuro a un ejecutable Tauri o a un backend remoto (p. ej. Supabase/PostgreSQL) sustituyendo únicamente la capa `src/infrastructure/`.
4. **Fronteras verificadas por máquina:** Las dependencias entre capas no dependen de disciplina manual; se imponen con `eslint-plugin-boundaries` en `eslint.config.js`.

---

## 2. Capas y Matriz de Dependencias (`eslint-plugin-boundaries`)

```text
[ src/ui ]  ──HTTP (/api/*)──▶  [ src/infrastructure/http ]
    │                                       │
    ▼                                       ▼
[ src/shared ] ◀─────────────── [ src/application ] ──▶ [ src/domain ]
                                                              ▲
                                 [ src/infrastructure/persistence ] (implementa puertos)
```

| Capa origen | Puede importar de | Prohibido |
|---|---|---|
| `src/shared` | `shared` | Cualquier otra capa o framework |
| `src/domain` | `shared`, `domain` | `application`, `infrastructure`, `ui`, Drizzle, Hono, React, `Date.now()` |
| `src/application` | `shared`, `domain`, `application` | `infrastructure`, `ui`, Drizzle, Hono, React |
| `src/infrastructure` | `shared`, `domain`, `application`, `infrastructure` | `ui` |
| `src/ui/components/ui` | `ui-lib`, `ui-primitives` | `ui-api`, `ui-feature`, backend |
| `src/ui/components` (Nivel 2a) | `shared`, `ui-lib`, `ui-primitives`, `ui-components` | `ui-api`, `ui-domain-components`, `ui-feature` |
| `src/ui/components/domain` (Nivel 2b) | `shared`, `ui-lib`, `ui-primitives`, `ui-components`, `ui-api` | `ui-feature` |
| `src/ui/features/<A>` (Nivel 3) | `shared`, `ui-lib`, `ui-primitives`, `ui-components`, `ui-domain-components`, `ui-api`, `ui-feature/<A>` | **Cualquier otra carpeta `ui-feature/<B>`** |

---

## 3. Flujo de una Operación Estándar

1. **UI (`src/ui/`):** Un hook de TanStack Query (`src/ui/api/*.api.ts`) llama a `apiFetch()` enviando JSON validado por Zod en el formulario.
2. **Adaptador HTTP (`src/infrastructure/http/routes/`):** Hono parsea parámetros/body con el esquema Zod de `src/shared/contracts/`, inyecta `LOCAL_USER_ID` e invoca al caso de uso resuelto desde `src/infrastructure/di/container.ts`.
3. **Caso de uso (`src/application/use-cases/`):** Orquesta validaciones, entidades y calculadoras puras (`src/domain/services/`) y persiste a través de puertos (`Repository` o `UnitOfWork`).
4. **Adaptador de Persistencia (`src/infrastructure/persistence/drizzle/`):** Convierte entidades ↔ filas SQLite mediante *mappers* explícitos y ejecuta SQL filtrando por `user_id`.
5. **Manejo de errores (`src/infrastructure/http/error-handler.ts`):** Traduce `ZodError` y subclases de `DomainError` (`ValidationError` → `400`, `NotFoundError` → `404`, `ZeroBalanceRequiredError` / `HistoryExistsError` / `ConflictError` → `409`) al contrato único `ApiErrorSchema`.
6. **Respuesta e invalidación:** `apiFetch()` valida la respuesta con el esquema Zod de salida y TanStack Query invalida únicamente las claves de caché afectadas.

---

## 4. Decisiones Técnicas Clave (ADRs)

### ADR-01: Aritmética Monetaria en Céntimos Enteros (`Money`)
- **Decisión:** Todo importe se representa como entero seguro (`INTEGER` en SQLite, `number` entero en DTOs, Value Object `Money` en dominio). Sin columnas `REAL` ni `parseFloat * 100`.
- **Motivo:** Elimina errores de precisión IEEE-754 en sumas acumuladas, cascadas históricas y cuadres al céntimo.

### ADR-02: Saldos Calculados en Cascada (Sin Columna de Saldo Mutable)
- **Decisión:** `accounts` no guarda un campo `current_balance`. El saldo de cualquier mes se calcula de forma determinista en `BalanceCalculator` desde `initial_balance_cents` + `monthly_flows` + `capital_transactions`.
- **Motivo:** Garantiza trazabilidad histórica total y permite corregir un mes pasado recalculando automáticamente los meses posteriores (emitiendo `warnings[]` si existen ajustes posteriores).

### ADR-03: Cartera con *Carry-Forward* y Traspasos Neutros
- **Decisión:** Si un vehículo no tiene valoración explícita en un mes, `PortfolioCalculator` arrastra su última valoración conocida marcando `isEstimated = true`. Los traspasos (`switch`) ajustan el aportado individual de origen/destino pero tienen impacto neto `0` en la cartera global.
- **Motivo:** Refleja la realidad fiscal y operativa de fondos de inversión en España sin distorsionar la rentabilidad global.

### ADR-04: Atomicidad Multi-Tabla mediante `UnitOfWork`
- **Decisión:** Las operaciones compuestas (Venta Total, sincronización de valoraciones, Cierre Mensual, Cierre de Mes Vacío, Importación JSON, Datos Demo y Reset) se ejecutan dentro de `unitOfWork.run(async (repos) => ...)` sobre una transacción SQLite real con `PRAGMA foreign_keys = ON`.
- **Motivo:** Evita estados corruptos a medias (p. ej. una venta registrada cuyo vehículo no llegó a archivarse o una importación fallida que borre datos previos).

### ADR-05: Determinismo Temporal vía Puerto `Clock`
- **Decisión:** Toda referencia a la fecha/mes actual en `domain/` y `application/` pasa por la interfaz `Clock` (`SystemClock` en producción, `FakeClock` en tests).
- **Motivo:** Hace 100% deterministas las pruebas de `GoalCalculator`, meses saltados en Cierre Mensual y series históricas `6m / 1y / all`.

### ADR-06: Runtime Único en Producción
- **Decisión:** En desarrollo Vite actúa como proxy hacia Hono; en producción (`SERVE_STATIC=true`) un único proceso Node/Hono en `127.0.0.1:3456` sirve tanto `/api/*` como `dist/web` con SPA fallback y apagado ordenado (`POST /api/shutdown`).
- **Motivo:** Experiencia de aplicación de escritorio local sin dependencias de red externa ni procesos huérfanos.

### ADR-07: Seguridad Local-First, OWASP y Token de Sesión Efímero
- **Decisión:** Proteger la API local (`127.0.0.1`) mediante defensa en profundidad sin fricción de login: validación estricta de `Host` (anti DNS Rebinding), validación de `Origin` + cabecera `X-Cierre-Client: web` en mutaciones (anti CSRF), cabeceras OWASP (`secureHeaders`), `bodyLimit` (`1 MB` general, `10 MB` en `POST /api/backup/preview` y `POST /api/backup/import`), ocultación estricta de *stack traces* y un **token de sesión efímero de 256 bits** en RAM emitido como cookie `HttpOnly; SameSite=Strict` vía `POST /api/auth/bootstrap` y validado con `crypto.timingSafeEqual`.
- **Motivo:** Impide que pestañas web maliciosas externas interactúen con `127.0.0.1:3456` (por ejemplo, contra `/api/settings/reset` o `/api/shutdown`), cumple las salvaguardas aplicables de OWASP API Top 10 y deja listo `sessionAuthMiddleware` + `c.get("userId")` para sustituirlo en el futuro por JWT sin modificar rutas ni casos de uso.

### ADR-08: Aislamiento Patrimonial de Análisis Histórico, Precisión en `bps` y Carga CSV Segura (Specs 12–13)
- **Decisión:** El módulo de análisis histórico de instrumentos (`analysis_instruments`, `instrument_annual_returns`, `instrument_monthly_returns`) opera como un contexto desacoplado de las 7 tablas patrimoniales (con solo una referencia informativa opcional `linked_vehicle_id ON DELETE SET NULL`). Las rentabilidades se almacenan como enteros en puntos básicos (`INTEGER *_bps`, 1 bps = `0,01%`) y los precios mensuales de cierre como `TEXT` decimal exacto (`close_price`), parseados en `src/domain/` mediante aritmética entera/`BigInt` sin `parseFloat`. La importación CSV usa un parser RFC-4180 puro en dominio en 2 fases (`preview` sin escritura → `apply` atómico en `UnitOfWork`) bajo el `bodyLimit` general de `1 MB`.
- **Motivo:** Garantiza que explorar o importar históricos de mercado jamás altera el patrimonio personal, mantiene el cumplimiento estricto de `scripts/check-guardrails.mjs` sin columnas `REAL` y preserva la operación 100 % offline/local-first.

### ADR-09: Watchlist Desacoplada, Acotación de Análisis a Cartera, Endurecimiento de URLs y Promoción UI (Specs 14–15)
- **Decisión:** La Watchlist opera sobre 5 tablas SQLite propias y desacopladas (`watchlist_instruments`, `watchlist_links`, `watchlist_tags`, `watchlist_annual_returns`, `watchlist_monthly_returns`), mientras que `/analysis` (`analysis_instruments`) se acota a vehículos existentes en Cartera (`UNIQUE(user_id, linked_vehicle_id)`) más índices de referencia (`type = "index"`). Ambos módulos comparten el mismo motor matemático puro (`ReturnMath`, `InstrumentAnalyticsCalculator`, `InstrumentCsvParser` ampliado con `Adj Close`) y los mismos componentes gráficos/tabulares promovidos a `src/ui/components/domain/historical/` (respetando la prohibición de imports cruzados entre features en `eslint-plugin-boundaries`). El traspaso de históricos desde Watchlist a Análisis se realiza mediante copia explícita y atómica (`POST /api/watchlist/:id/copy-to-analysis` en `UnitOfWork`) sin eliminar el registro de la Watchlist. Toda URL externa en `watchlist_links` se valida estrictamente como `https://` sin credenciales, se renderiza con `target="_blank" rel="noopener noreferrer"` y nunca dispara peticiones salientes (CSP `connect-src 'self'` intacta). El respaldo JSON evoluciona a `schemaVersion: 3` (15 tablas) manteniendo retrocompatibilidad con `v1` y `v2`.
- **Motivo:** Permite evolucionar los metadatos cualitativos de Watchlist (Morningstar ID, TER en `bps`, enlaces, etiquetas, descripción) y los de Cartera sin acoplamiento de esquema, evita duplicar lógica de gráficas o matemáticas financieras y cierra los vectores OWASP de XSS/SSRF asociados a enlaces externos.

### ADR-10: Cubos Patrimoniales, Rebalanceo en `bps`, Nivel KID (`0–7`) y Rendimiento Anual Modified Dietz (Spec 16)
- **Decisión:** Cada cuenta (`accounts`) y vehículo (`vehicles`) incorpora clasificación opcional 1:1 en los 4 cubos patrimoniales fijos (`bucket_key`) y nivel de riesgo PRIIPs ampliado `kid_risk_level` (`0–7`, `0` para efectivo/cuentas sin riesgo de mercado). Los objetivos y bandas de tolerancia absolutas por cubo se persisten en `bucket_targets` en puntos básicos enteros (`target_bps`, `tolerance_bps`, suma atómica obligatoria `10000 bps` en `UnitOfWork`). El servicio puro `BucketsCalculator` calcula el estado actual (incluyendo activos `Sin asignar` en el denominador para cuadrar al céntimo con el Dashboard), el ajuste sugerido en céntimos, el KID medio ponderado y la tabla de rentabilidad anual (`YTD` + histórico) mediante Modified Dietz mensual en `BigInt` (descontando aportaciones, retiradas y traspasos, sin contabilizar ahorro salarial de cuentas como plusvalía). El respaldo JSON evoluciona a `schemaVersion: 4` (16 tablas) manteniendo retrocompatibilidad con `v1`, `v2` y `v3`.
- **Motivo:** Ofrece control disciplinado de asignación de activos y riesgo agregado sin introducir columnas `REAL` ni `parseFloat` en dominio, preservando el cuadre histórico patrimonial y la portabilidad del backup.

### ADR-11: Integración Bajo Demanda con Yahoo Finance (`yahoo-finance2` v4.1.0), Puerto `MarketDataProvider` y Separación ISIN / Ticker (Spec 17)
- **Decisión:** La obtención de series históricas de mercado se ejecuta únicamente **bajo demanda** en flujo de 2 fases (*Preview* sin escritura → selección fila a fila → *Apply* atómico en `UnitOfWork`) desde el backend Node/Hono, aislando `yahoo-finance2@^4.1.0` (método `chart(..., { interval: "1d" })` con timeout `15 s` y prioridad `adjclose` → `close`) tras el puerto hexagonal `async` `MarketDataProvider` en `src/infrastructure/market-data/`. La normalización numérica a `TEXT` decimal (`<= 6` decimales) ocurre exclusivamente en el borde de infraestructura; el servicio puro `MarketHistoryAggregator` extrae el último día hábil con cotización por mes/año, deriva variaciones `%` con `ReturnMath` en `BigInt`, detecta conflictos frente a BD y emite alertas no bloqueantes cuando la divisa devuelta es distinta de `EUR`. En el esquema (`vehicles`, `analysis_instruments`, `watchlist_instruments`) se añade la columna aditiva opcional `yahoo_ticker` validada con patrón estricto anti-SSRF (`YahooTickerSchema`), manteniendo solo el ISIN en tablas y mostrando el ticker Yahoo únicamente en formularios, fichas de detalle y el modal compartido `YahooMarketDataDialog` (Nivel 2b). El respaldo JSON evoluciona a `schemaVersion: 5` (retrocompatible `v1`–`v4`) con `ReturnSource += "yahoo_finance"`, y los tests/E2E inyectan `FakeMarketDataProvider` (`CIERRE_FAKE_MARKET_DATA=true`) para ejecución 100 % determinista sin red externa.
- **Motivo:** Elimina la fricción de preparar CSVs manuales para históricos y cierres mensuales sin comprometer el aislamiento patrimonial (nunca altera cuentas, vehículos ni valoraciones), la CSP `connect-src 'self'` ni el determinismo de `pnpm verify`.

### ADR-12: Motor Cuantitativo Puro al Vuelo (Sin Cachés SQLite) y Buscador Asistido de Ticker Yahoo (Spec 18)
- **Decisión:** Toda la analítica cuantitativa avanzada (Drawdown/Recuperación, Regímenes de mercado `DD ≤ -10%`, Volatilidad, Sharpe, Sortino, Calmar, Beta, Alpha de Jensen, `R²`, Upside/Downside Capture Morningstar, Rolling Returns consecutivos `36m`/`60m` y Matriz de Correlación de Pearson) se calcula **al vuelo en memoria** mediante 8 servicios puros desacoplados bajo `src/domain/services/quantitative/` operando estrictamente sobre `instrument_monthly_returns` y `watchlist_monthly_returns` (regla `2B`), sin añadir tablas SQLite ni modificar `schemaVersion: 5` y con 100 % de aislamiento respecto al patrimonio personal. En paralelo, `MarketDataProvider` incorpora `searchSymbols()` (invocado solo bajo acción explícita del usuario en `GET /api/market-data/yahoo/search`), combinando `client.search()` + 1 batch `client.quote()` top 8 con degradación elegante si `quote()` falla y ordenación determinista en dominio (`YahooSymbolRanker`) priorizando `EUR` y bolsas europeas, servido en UI mediante `YahooTickerSearchPopover` (Nivel 2b) sin alterar la CSP `connect-src 'self'`.
- **Motivo:** Evita cachés persistidas que puedan quedar obsoletas al editar un mes o cambiar `Rf`/`benchmarkId` al vuelo, mantiene cada algoritmo en su propia unidad SRP testable sin `parseFloat` y resuelve el descubrimiento de tickers europeos sin peticiones automáticas por pulsación de tecla.

### ADR-13: Enriquecimiento Bajo Demanda de Watchlist, Snapshots Persistidos X-Ray / Dividendos-Splits y Asistencia Solo-Lectura en Cierre Mensual (Spec 19)
- **Decisión:** Se amplía el puerto `MarketDataProvider` (`fetchInstrumentSummary`, `fetchDividendAndSplitEvents` y `priceMode: "raw"` en `fetchDailySeries`) manteniendo ejecución 100 % bajo demanda en backend y CSP `connect-src 'self'` intacta:
  1. **Watchlist en 2 fases:** 4 columnas aditivas nullable en `watchlist_instruments` (`category`, `aum_millions`, `aum_currency`, `dividend_yield_bps`) y `WatchlistProfileEnricher` (`POST /api/market-data/yahoo/profile/preview`) premarcando exclusivamente campos vacíos y protegiendo valores manuales (`conflict`) sin tocar `notes`, `tags` ni `links`.
  2. **Snapshots persistidos y lectura 100 % offline:** dos nuevas tablas aditivas (`instrument_xray_snapshots` e `instrument_dividend_snapshots`, con `FK ... ON DELETE CASCADE` hacia `analysis_instruments` y `watchlist_instruments`), refrescadas únicamente por acción explícita individual o en lote deduplicado (`1..25`) en `UnitOfWork`. La degradación ante fondos UCITS europeos sin desglose se persiste como `coverageStatus = "unavailable"` (nunca error `5xx`) y se expone con transparencia en `XRayOverlapCalculator` (modos `portfolio_weighted` ponderado por valor real en Cartera y `equal`, aritmética `BigInt`, límite inferior sobre Top 10) y `DividendAnalyticsCalculator` (`BigInt` escala `10^6`, estrictamente analítico sin IRPF).
  3. **Asistencia solo-lectura en `/monthly-close` Paso 3:** `POST /api/monthly-close/suggest-valuations` consulta el precio de cierre real `close` (`priceMode: "raw"`, evitando ajustes retroactivos `adjclose`) del último día hábil del mes, filtra estrictamente por divisa `EUR`, multiplica `infoUnits × close` en `BigInt` (`MonthlyCloseValuationSuggester`) y nunca escribe en BD: únicamente rellena el borrador editable en memoria antes de `PreviewMonthlyClose` y del detector de anomalías ±25%.
  4. **Backup `schemaVersion: 6`:** el respaldo JSON evoluciona a 18 tablas manteniendo retrocompatibilidad total de importación con `v1`–`v5` y propagación atómica de snapshots en `CopyWatchlistToAnalysis`.
- **Motivo:** Aporta radiografía de solapamiento, trazabilidad de dividendos/splits y asistencia sin fricción en el cierre mensual sin comprometer el determinismo offline de las pantallas `GET`, la integridad patrimonial ni el control manual del usuario.

### ADR-14: Informes Patrimoniales Fijos (Dossier A4 vía `@media print` y Libro Excel `.xlsx` tras Puerto `SpreadsheetGenerator` con Defensa OWASP CWE-1236) (Spec 20)
- **Decisión:** Se incorporan exactamente 2 informes patrimoniales fijos bajo `/reports` (sin tablas SQLite nuevas, sin alterar `schemaVersion: 6`, sin informes fiscales y sin constructor dinámico):
  1. **Dossier Ejecutivo A4 vía `@media print`:** `ExecutiveReportBuilder` compone un DTO 100 % precalculado en dominio (`GET /api/reports/executive`) reutilizando `BalanceCalculator`, `PortfolioCalculator`, `DistributionCalculator`, `BucketsCalculator` y `GoalCalculator`. La vista `/reports/executive/print` se renderiza **fuera de `<AppShell>`** (vía layout `<Outlet />` en `App.tsx`) con reglas `@page` / `@media print`, `break-inside-avoid` natural y gráficas Recharts SVG de dimensiones fijas e `isAnimationActive={false}` (sin `ResponsiveContainer` ni librería PDF en backend).
  2. **Libro Contable y Cartera `.xlsx` de 8 pestañas:** `LedgerWorkbookBuilder` emite un modelo declarativo de celdas tipadas discriminadas (`currency_cents`, `bps_percent`, `ratio_percent`, `kid_hundredths`, `date_iso`, `decimal_text`, `string`) tras el puerto hexagonal `SpreadsheetGenerator`, evitando cualquier `parseFloat` o `new Date()` en `domain/`. El adaptador `WriteExcelSpreadsheetGenerator` (`write-excel-file/node`) convierte a tipos nativos Excel con formatos europeos (`#,##0.00" €"`, `0.00%`, `dd/mm/yyyy`) y cabeceras fijas (`stickyRowsCount: 1`), pasando toda cadena por `spreadsheet-sanitizer.ts` para neutralizar *Excel Formula Injection* (OWASP CWE-1236) sin alterar celdas numéricas negativas.
  3. **Descarga binaria autenticada compatible con CSP:** `GET /api/reports/ledger.xlsx` mantiene `sessionAuthMiddleware`, `X-Cierre-Client: web`, `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`, bucket rate-limit `reports` (`30 req/min`) y `Content-Disposition` sanitizado. En frontend, `apiDownloadBlob()` descarga vía `fetch` autenticado y `URL.createObjectURL(blob)` sin relajar la CSP `connect-src 'self'`.
- **Motivo:** Ofrece exportación ejecutiva y tabular profesional manteniendo el núcleo de dominio 100 % puro, el bundle ligero sin binarios nativos ni motores headless PDF y la defensa OWASP intacta.

### ADR-15: Motor Puro de Test de Estrés Histórico en EUR, Cascada Transparente de 3 Niveles, Supuestos Persistibles, Crisis Personalizadas Validadas y Backup `schemaVersion: 7` (Spec 21)
- **Decisión:** Se incorpora la pantalla `/stress-test` de simulación no destructiva y 100 % offline/local-first (cero peticiones externas, cero simulaciones Monte Carlo, cero modificaciones al patrimonio real):
  1. **Cascada transparente de 3 niveles en dominio puro (`StressTestCalculator`):** combina `BalanceCalculator`, `PortfolioCalculator`, `BucketsCalculator`, `MonthlyReturnSeriesResolver` y `BenchmarkRegressionCalculator` operando íntegramente en enteros `bps` y `BigInt` (`stress-test-math.ts`, cero `parseFloat`). En sensibilidad (`-10%/-20%/-30%/-X%` frente a MSCI World EUR) exige `≥ 24` meses comunes, `≥ 6` meses bajistas y `R² ≥ 30%` para aplicar `Dato real` (`downsideCaptureBps`); en caso contrario degrada de forma explícita a uno de los 6 proxies cerrados en EUR (con serie mensual curada fallback de MSCI World EUR `2007–2025` cuando el usuario aún no cargó benchmark mensual) o al supuesto `Estimación manual`. En replay de crisis históricas (4 episodios curados EUR + episodios personalizados) exige cobertura del `100%` de la ventana `[peakMonth..troughMonth]` para aplicar `Dato real` y compara siempre frente a MSCI World EUR y Cartera 60/40 global EUR.
  2. **Desglose vehículo a vehículo y colchón de liquidez:** todos los vehículos activos con valor `> 0` se proyectan individualmente (ordenados por mayor pérdida en `€` con `lossContributionBps`), cuadrando al céntimo con el total analizado y los 4 cubos + `Sin asignar`, mientras las cuentas bancarias/efectivo aplican shock fijo `0,0%` y se resumen al pie. El colchón (`stress-test-runway.ts`) proyecta el Cubo 1 (`safety_liquidity`) sobre la media entera de los últimos 12 meses cerrados (o gasto editable al vuelo) en décimas de mes (`runwayMonthsTenths`).
  3. **Persistencia aditiva y validación estricta `10/10` (`0008_*` y Backup `v7`):** se añaden las tablas `stress_test_assumptions` (`UNIQUE(user_id, vehicle_id)`, `FK -> vehicles(id) ON DELETE CASCADE`) y `stress_test_custom_crises` (exigiendo completitud estricta de los 10 campos obligatorios en dominio, Zod y UI, impidiendo guardar episodios incompletos o incoherentes). El respaldo JSON evoluciona a `schemaVersion: 7` (20 tablas, retrocompatible `v1`–`v6`) con `POST /api/stress-test/evaluate` estrictamente de solo lectura.
- **Motivo:** Permite evaluar concentración de riesgo real por vehículo y vulnerabilidad del colchón de liquidez ante caídas y crisis históricas en EUR con máxima transparencia metodológica, determinismo aritmético y aislamiento patrimonial absoluto.

---

## 5. Estrategia de Testing y Puerta de Calidad

1. **TDD estricto (Red → Green → Refactor):** Ninguna unidad de negocio o endpoint se escribe antes que su test.
2. **Pirámide real sin *mocks* de BD:**
   - **Unitarios puros (`domain/` y `shared/formatters/`):** Instantáneos, sin I/O (`Money`, `YearMonth`, `BalanceCalculator`, `PortfolioCalculator`, `AnomalyDetector`, `GoalCalculator`, `DistributionCalculator`, `BucketsCalculator`, `BackupIntegrityValidator`, `ReturnMath`, `InstrumentCsvParser`, `InstrumentAnalyticsCalculator`, `MarketHistoryAggregator`, `YahooSymbolRanker`, `MonthlyReturnSeriesResolver`, `DrawdownCalculator`, `MarketRegimeDetector`, `RiskMetricsCalculator`, `BenchmarkRegressionCalculator`, `RollingReturnsCalculator`, `CorrelationMatrixCalculator`, `QuantitativeAnalyticsFacade`, `WatchlistProfileEnricher`, `MonthlyCloseValuationSuggester`, `XRayCoverageEvaluator`, `XRayOverlapCalculator`, `DividendAnalyticsCalculator`, `ExecutiveReportBuilder`, `LedgerWorkbookBuilder`, `spreadsheet-sanitizer`, `StressTestEntities`, `stress-test-math`, `stress-test-sensitivity`, `stress-test-crisis-replay`, `stress-test-runway`, `StressTestCalculator`).
   - **Integración (`application/` + `infrastructure/`):** Ejecutados contra **SQLite `:memory:` con las migraciones reales de `drizzle/` (`0000`–`0008`)** (y `FakeMarketDataProvider` en Specs 17–19, `WriteExcelSpreadsheetGenerator` y rutas `/api/reports/*` en Spec 20, y `DrizzleStressTestRepositories` + rutas `/api/stress-test/*` en Spec 21), validando claves foráneas (`ON DELETE CASCADE`), índices únicos, sanitización XLSX/OWASP y rollbacks reales de `UnitOfWork`.
   - **Componentes UI (`src/ui/`):** Vitest + Testing Library centrados en comportamiento (`MoneyInput`, `InlineMoneyCell`, `ReconcilePopover`, `ProgressBarWithPace`, `KidRiskSelector`, `ConfirmDialog`, `YahooMarketDataDialog`, `YahooTickerSearchPopover`, `RiskBenchmarkTabPanel`, `CorrelationRollingTabPanel`, `InstrumentQuantitativeDetailView`, `WatchlistYahooProfileDialog`, `MonthlyCloseYahooSuggestDialog`, `InstrumentXRayDetailView`, `InstrumentDividendsDetailView`, `XRayOverlapTabPanel`, `ReportsPage`, `ExecutivePrintPage`, `http-client.download`, `StressTestPage`, `CrisisReplayTabPanel`, `StressTestAssumptionDrawer`, `CustomCrisisDialog`, drawers).
   - **E2E (`e2e/` — Specs 11, 13, 15, 16, 17, 18, 19, 20 y 21):** Playwright contra el servidor compilado real (`dist/server/entry.js` + `dist/web`, BD temporal `data/e2e-test.db` y `CIERRE_FAKE_MARKET_DATA=true`), incluyendo `e2e/reports-and-export.spec.ts` (dossier A4 y `.xlsx`) y `e2e/stress-test.spec.ts` (sensibilidad, supuestos manuales persistidos y crisis personalizadas `10/10`).
3. **Puerta automática (`pnpm verify`):** Todo commit debe pasar `pnpm guardrails && pnpm lint && pnpm typecheck && pnpm test:run && pnpm build && pnpm test:e2e`.