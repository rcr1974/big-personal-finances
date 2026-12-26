# Spec 18 — Analítica Cuantitativa Avanzada (Riesgo / Benchmark / Correlación / Rolling) y Buscador Asistido de Ticker Yahoo (`S44`–`S48`)

> **Sesiones asignadas:**
> - `S44` (Parte A1 — Backend Buscador Asistido de Ticker Yahoo: Contrato, Puerto `MarketDataProvider.searchSymbols`, `YahooSymbolRanker`, Adaptadores Yahoo + Fake y `GET /api/market-data/yahoo/search`): `feat(s44-spec18): buscador asistido de ticker yahoo por isin y nombre`
> - `S45` (Parte A2 — Dominio Puro Cuantitativo: `src/domain/services/quantitative/*` — Series Mensuales, Drawdown/Regímenes, Riesgo, Benchmark OLS/Capture, Rolling 3A/5A y Correlación): `feat(s45-spec18): motor cuantitativo puro de riesgo, benchmark, rolling y correlacion`
> - `S46` (Parte A3 — Aplicación, Endpoints `/analytics` en Análisis y Watchlist y Sincronización `sample-data` 5 años con series mensuales y crisis): `feat(s46-spec18): casos de uso y endpoints analytics y sample-data mensual`
> - `S47` (Parte B1 — Frontend `YahooTickerSearchPopover` Nivel 2b en 4 formularios/modal + Pestañas en `/analysis` y `/watchlist` + Pestaña «Riesgo y Benchmark»): `feat(s47-spec18): buscador ticker yahoo ui y pestana riesgo y benchmark`
> - `S48` (Parte B2 — Frontend Pestaña «Correlación y Rolling» + Pestaña «Análisis cuantitativo» en `/analysis/:id` y `/watchlist/:id` + `Doc-Sync` + Playwright E2E): `feat(s48-spec18): correlacion, rolling, detalle cuantitativo, doc-sync y e2e`
> **Referencias visuales (`S47`–`S48`):** `docs/design/design.md` (secciones 2, 3, 5, 6, 7 y 8) + `docs/design/screens/19-analysis-risk-benchmark.png`, `docs/design/screens/20-analysis-correlation-rolling.png`, `docs/design/screens/21-instrument-detail-quantitative.png`, `docs/design/screens/22-yahoo-ticker-search.png`.
>
> **Notas de alcance visual:**
> - `19-analysis-risk-benchmark.png` define la pestaña **`Riesgo y Benchmark`** en `/analysis` (y su equivalente compartido en `/watchlist`): barra superior de filtros (`5A | 10A | Todo | Personalizado` + buscador) con pestañas segmentadas debajo (`Resumen anual` | **`Riesgo y Benchmark`** | `Correlación y Rolling`); sub-barra compacta con selector de **`Benchmark`** (`MSCI World (EUR, Acumulación)` por defecto) y control al vuelo **`Tasa libre de riesgo (Rf)`** (`0% | 2% | 3%` + input editable, por defecto `2,00%`); **Gráfica 9** *«Evolución Base 100 mensual y regímenes de mercado»* con switch `Mostrar bandas de regímenes`, leyenda `Crisis · Recuperación · Crecimiento` y chips de hasta 6 series; **Gráfica 10** *«Drawdown comparativo (Underwater)»*; tabla *«Métricas de riesgo y calidad frente a benchmark»* (`Meses`, `CAGR`, `Volatilidad`, `Máx. Drawdown` + recuperación, `Sharpe`, `Sortino`, `Calmar`, `Beta`, `Alpha`, `R²`, `Captura (Alc. / Baj.)`, más fila degradada `Requiere serie mensual` + enlace `Importar Yahoo` para instrumentos solo anuales); y tabla *«Comportamiento en episodios de crisis (DD ≤ -10%)»*.
> - `20-analysis-correlation-rolling.png` define la pestaña **`Correlación y Rolling`** en `/analysis` y `/watchlist`: **Gráfica 11** *«Matriz de correlación mensual (-1 a +1)»* con selector `Instrumentos (N de 12)`, leyenda continua `-1,00` → `+1,00`, celdas redondeadas centradas (`tabular-nums`), diagonal neutra `1,00`, `N/D` explícito si `< 12` meses comunes y tooltip flotante con meses comunes; y **Gráfica 12** *«Retornos móviles anualizados (Rolling Returns)»* con conmutador `3 años (36 m) | 5 años (60 m)`, chips de hasta 6 series, curva móvil multi-instrumento y tabla resumen (`Ventanas válidas`, `Peor CAGR móvil` + mes final, `Mediana`, `Mejor CAGR móvil` + mes final, `% ventanas positivas`).
> - `21-instrument-detail-quantitative.png` define la pestaña **`Análisis cuantitativo`** en `/analysis/:id` y `/watchlist/:id`: conmutador superior `Histórico y matriz mensual` | **`Análisis cuantitativo`** con controles compactos `Frente a: <Benchmark>` y `Rf: 2,00%`; 2 filas de 4 KPIs (`Máximo Drawdown`, `Volatilidad anualizada`, `Sharpe / Sortino`, `Ratio de Calmar` en fila 1; `Beta`, `Alpha anualizado`, `R²`, `Captura Alcista / Bajista` en fila 2); Gráfica *Base 100 mensual vs. Benchmark (con bandas de regímenes)*; Gráfica *Drawdown (Underwater) vs. Benchmark*; y grid inferior en 2 columnas con *Rolling Returns 3A / 5A* (toggle `3A | 5A`, 3 mini-KPIs `Peor / Mediana / Mejor` + curva lineal) y *Comportamiento en crisis del benchmark* (`Episodio`, `Benchmark`, `Instrumento`, `Dif. (pp)`).
> - `22-yahoo-ticker-search.png` define el componente **`YahooTickerSearchPopover`** (Nivel 2b en `src/ui/components/domain/market-data/`): botón secundario **`Buscar en Yahoo`** (icono lupa) junto al input `Ticker Yahoo Finance` en `VehicleDrawer`, `InstrumentFormDrawer`, `WatchlistFormDrawer` y `YahooMarketDataDialog` (pestaña *Histórico por rango*). Al abrirlo, despliega un panel inline con barra de búsqueda pre-rellenada (ISIN prioritario o Nombre), nota *«Priorizando cotizaciones en EUR y bolsas europeas»*, lista de candidatos con `symbol` monoespaciado, badge de divisa (`EUR` verde / otras ámbar), badge de tipo (`ETF`, `Fondo`, `Acción`, `Índice`), `<Nombre> · <Bolsa>` y acción `Usar` en 1 clic.

---

## 1. Objetivo y dependencias

- **Depende de:** `Spec 00` (seguridad OWASP, CSP `connect-src 'self'`, `AppShell`, componentes base), `Spec 01` (`DomainError`, `Clock`), `Spec 03` (`VehicleDrawer`), `Spec 11` (runtime único + Playwright E2E), `Spec 12`–`Spec 13` (`analysis_instruments`, `instrument_monthly_returns`, `ReturnMath`, `rule-2b.ts`), `Spec 14`–`Spec 15` (`watchlist_instruments`, `watchlist_monthly_returns`, `src/ui/components/domain/historical/`) y `Spec 17` (`yahoo-finance2@^4.1.0`, `yahoo_ticker`, `MarketDataProvider`, `YahooFinanceMarketDataProvider`, `FakeMarketDataProvider`, `YahooMarketDataDialog`).
- **Objetivo:** Incorporar sobre las series mensuales puras de `/analysis` y `/watchlist` y la integración existente con `yahoo-finance2` v4.1.0 dos bloques funcionales de alto valor, manteniendo **aislamiento patrimonial total** y **cero migraciones SQLite**:
  1. **Buscador asistido de Ticker Yahoo por ISIN o nombre (bajo demanda):**
     - Nuevo método `searchSymbols()` tras el puerto `MarketDataProvider` (`client.search()` + 1 llamada batch `quote()` sobre los top 8 candidatos para confirmar la divisa real con degradación elegante si `quote()` falla).
     - Ordenación determinista en dominio (`YahooSymbolRanker`) priorizando cotizaciones en **`EUR`** y bolsas europeas (`.DE`, `.AS`, `.MC`, `.PA`, `.MI`, `.F`).
     - Componente compartido `YahooTickerSearchPopover` en `src/ui/components/domain/market-data/` integrado en `VehicleDrawer`, `InstrumentFormDrawer`, `WatchlistFormDrawer` y `YahooMarketDataDialog`.
  2. **Motor cuantitativo puro y vistas de analítica avanzada (100 % local, calculado al vuelo):**
     - **Drawdown y Recuperación:** curva *underwater*, Máximo Drawdown (`MDD`), mes pico, mes suelo y meses hasta recuperación (*Time to Recovery*).
     - **Regímenes de mercado y Comportamiento en crisis:** detección algorítmica sobre el benchmark (`Crisis` cuando `MDD ≤ -10,00%`, `Recuperación` hasta nuevo máximo, resto `Crecimiento`), bandas visuales sobre Base 100 mensual y tabla comparativa de caídas en cada episodio.
     - **Métricas ajustadas al riesgo:** Volatilidad anualizada, Ratio de Sharpe, Ratio de Sortino (`MAR = Rf`) y Ratio de Calmar (`CAGR / |MDD|`), con tasa libre de riesgo $R_f$ configurable al vuelo en UI (`2,00%` por defecto).
     - **Calidad frente a Benchmark:** Beta, Alpha anualizado (Jensen), $R^2$ y *Upside / Downside Capture Ratio* (estándar geométrico Morningstar).
     - **Rolling Returns (3A y 5A):** CAGR móvil en ventanas estrictamente consecutivas de 36 y 60 meses sin huecos (`Peor`, `Mediana`, `Mejor` y `% ventanas positivas`).
     - **Matriz de Correlación (`-1` a `+1`):** Heatmap de correlación de Pearson sobre meses comunes entre los instrumentos de `/analysis` o `/watchlist`.
  3. **Sincronización incremental de `sample-data`:**
     - Enriquecer `scripts/sample-data/analysis.mjs` y `scripts/sample-data/watchlist.mjs` para que `synthetic-5y.backup.json` (`schemaVersion: 5`) incluya series mensuales completas de 5 años (60 meses) en `MSCI World EUR` y varios instrumentos con perfiles diferenciados de volatilidad/correlación y al menos un episodio de crisis `≤ -15%` con recuperación posterior.
- **Fuera de alcance:**
  - Cálculo de riesgo, Sharpe, Beta o drawdown sobre el **patrimonio personal** (cuentas, vehículos, valoraciones o transacciones permanecen 100 % aislados).
  - Aproximaciones de drawdown intranual o volatilidad a partir de datos exclusivamente anuales (la analítica cuantitativa opera estrictamente sobre series mensuales; los instrumentos solo anuales se muestran degradados con `N/D` y CTA de carga mensual).
  - Persistencia de cachés cuantitativas en SQLite o cambios en `schema.ts` / `backup.contract.ts` (se conserva `schemaVersion: 5` y 16 tablas).
  - Sembrar datos mensuales inventados en `DefaultBenchmarkSeed.ts` (el benchmark por defecto mantiene su semilla anual `2001–2025`; si carece de meses, la UI ofrece un banner accionable con CTA para importar su serie mensual desde Yahoo o CSV).
  - Búsqueda automática *keystroke-by-keystroke* contra Yahoo Finance (el buscador de tickers siempre se dispara de forma explícita al pulsar *Buscar* o *Enter*).

---

## 2. Reglas de negocio, fórmulas matemáticas e invariantes

### 2.1 Aislamiento patrimonial y ejecución local vs. remota
1. Todos los endpoints `/api/instruments/analytics`, `/api/instruments/:id/analytics`, `/api/watchlist/analytics` y `/api/watchlist/:id/analytics` son **100 % locales (offline)** y de solo lectura: nunca llaman a Yahoo Finance ni escriben en BD.
2. El único endpoint con salida a internet es `GET /api/market-data/yahoo/search?q=...`, ejecutado estrictamente **bajo demanda** desde el backend Node/Hono tras `MarketDataProvider`, manteniendo intacta la CSP `connect-src 'self'`.
3. Ningún endpoint de esta Spec lee ni modifica `accounts`, `monthly_flows`, `valuations`, `capital_transactions`, `annual_goals` ni `bucket_targets`.

### 2.2 Buscador asistido de Ticker Yahoo (`YahooSymbolRanker` + `MarketDataProvider.searchSymbols`)
1. **Validación de entrada (`YahooSearchQuerySchema`):**
   - `q`: cadena recortada de `2` a `80` caracteres.
   - Rechaza explícitamente esquemas URL (`http://`, `https://`), caracteres de control y caracteres prohibidos (`<`, `>`, `{`, `}`, `\`, `?`, `#`, `@`) para prevenir inyección o abuso (`400 VALIDATION_ERROR`).
2. **Adaptador `YahooFinanceMarketDataProvider.searchSymbols(query)`:**
   - Invoca `client.search(q, { quotesCount: 15, newsCount: 0 })` con timeout estricto de **`10_000 ms`**.
   - Filtra exclusivamente resultados con `isYahooFinance === true`, símbolo compatible con `YahooTickerSchema` y `quoteType` perteneciente a `{"EQUITY", "ETF", "MUTUALFUND", "INDEX"}` (descarta opciones, futuros, divisas sueltas o entidades sin cotización).
   - Toma los **top 8 candidatos** pre-ordenados por prioridad europea/relevancia e intenta **1 única llamada batch** `client.quote(topSymbols)` (compartiendo el timeout restante, máximo `4_000 ms`) para enriquecer `currency` (`"EUR"`, `"USD"`, `"GBp"`, etc.).
   - **Degradación elegante:** si la llamada batch `quote()` falla, hace timeout o responde `429`, **no aborta** la búsqueda; devuelve los candidatos con `currency: null` (emitiendo `currencyEnriched: false`) y ordenados por heurística de bolsa europea.
   - Mapeo seguro de errores del `search()` principal idéntico a Spec 17 (`429 MARKET_DATA_RATE_LIMITED`, `504 MARKET_DATA_TIMEOUT`, `502 MARKET_DATA_UNAVAILABLE`, sin fugas de `err.stack`).
3. **Ranking determinista (`YahooSymbolRanker.rankCandidates`):**
   - Bolsas europeas prioritarias (sufijo de `symbol`): `.DE`, `.AS`, `.MC`, `.PA`, `.MI`, `.F` (`+40` puntos).
   - Otras bolsas europeas: `.BR`, `.VI`, `.IR`, `.SW`, `.L`, `.LS` (`+15` puntos).
   - Divisa confirmada `currency === "EUR"`: **`+100` puntos** (coloca siempre las clases/listados en `EUR` por encima de `USD`/`GBP`).
   - Tipo relevante (`ETF` / `MUTUALFUND`: `+12`; `EQUITY` / `INDEX`: `+8`).
   - Empate resuelto por `score` de Yahoo descendente y orden alfabético ascendente por `symbol`.
   - Devuelve como máximo **10 candidatos**.

### 2.3 Resolución de serie mensual efectiva y filtrado temporal (`MonthlyReturnSeriesResolver`)
1. Para cada instrumento, se resuelve cada mes `YYYY-MM` presente en `instrument_monthly_returns` (Análisis) o `watchlist_monthly_returns` (Watchlist) reutilizando exactamente `resolveMonthlyCellReturn` de `src/domain/services/instrument-analytics/rule-2b.ts`:
   - Si `returnBps !== null` → se usa `returnBps` (`stored`).
   - Si `returnBps === null` y existe `closePrice` + `closePrice` del mes inmediatamente anterior (`ym.previous()`) → se deriva en `BigInt` mediante `ReturnMath.deriveReturnBpsFromPrices()` (`derived_from_price`).
   - Si no se puede resolver → mes descartado (no se inventa `0%`).
2. **Filtro de rango (`fromYear`, `toYear`):** si se especifican, se filtran los meses con `fromYear <= year <= toYear` (inclusivo). Para el primer mes del rango que solo tenga `closePrice`, el `closePrice` del mes `fromYear-01.previous()` (`(fromYear-1)-12`) sí se consulta como ancla de derivación antes de recortar la serie.
3. **Resolución de Benchmark:**
   - **En comparativas (`/analysis`, `/watchlist`):** se usa el `benchmarkId` recibido por query param (si es válido y pertenece al `userId`); si se omite, se selecciona el instrumento con `isBenchmark === true` (`MSCI World EUR`).
   - **En detalle (`/analysis/:id`, `/watchlist/:id`):** se usa `benchmarkId` de query si se indica; si no, en Watchlist se prioriza `instrument.benchmarkInstrumentId` (si existe y tiene meses), y como fallback el instrumento `isBenchmark === true` (`MSCI World EUR`). Si el instrumento analizado es el propio benchmark seleccionado, las métricas relativas frente a sí mismo (`Beta = 1,00`, `Alpha = 0,00%`, `R² = 100,0%`, `Captura = 100% / 100%`) se calculan de forma coherente o se marcan como referencia.
   - Si el benchmark resuelto tiene `< 12` meses efectivos en el rango, `benchmarkStatus = "insufficient_monthly_data"`, las métricas dependientes de benchmark (`beta`, `alphaBps`, `rSquaredBps`, `upsideCaptureBps`, `downsideCaptureBps`), `regimes` y `crisisEpisodes` devuelven `null` / `[]`, y la UI muestra un banner informativo con CTA directa para cargar el histórico mensual del benchmark desde Yahoo o CSV.
4. **Cero `parseFloat` y aritmética controlada:** todas las conversiones desde `*_bps` a ratio matemático ($r_t = \text{bps}_t / 10000$) usan enteros ya validados por Zod; prohibido `parseFloat(` en `src/domain/` (`check-guardrails.mjs`).

### 2.4 Base 100 mensual, Drawdown (*Underwater*) y Regímenes (`DrawdownCalculator`)
1. Dada una serie mensual efectiva ordenada cronológicamente $(m_1, r_1), \dots, (m_N, r_N)$:
   - Se acumula el valor normalizado partiendo de $V_0 = 100$ al inicio del rango: $V_t = V_{t-1} \cdot (1 + r_t)$.
   - Máximo histórico acumulado: $P_t = \max(100, \max_{k \le t} V_k)$.
   - Drawdown en el mes $t$: $DD_t = (V_t / P_t) - 1 \le 0$, redondeado a puntos básicos enteros `drawdownBps <= 0`.
2. **Métricas de Máximo Drawdown (exige `N >= 12` meses; si `N < 12` → `null`):**
   - `maxDrawdownBps = min_t(drawdownBps)` (`<= 0`).
   - Si `maxDrawdownBps === 0` (nunca cayó): `peakMonth = null`, `troughMonth = null`, `recoveryMonth = null`, `monthsToRecovery = null`, `isRecovered = true`.
   - Si `maxDrawdownBps < 0`:
     - `troughMonth`: primer mes que alcanza el mínimo absoluto `maxDrawdownBps`.
     - `peakMonth`: último mes anterior a `troughMonth` donde $V_t = P_{\text{trough}}$ (o primer mes de la serie si cayó desde el mes 1 respecto a base 100).
     - `recoveryMonth`: primer mes posterior a `troughMonth` donde $V_t \ge P_{\text{trough}}$ (es decir, `drawdownBps === 0`). Si no se ha recuperado al final del rango, `recoveryMonth = null`, `isRecovered = false`, `monthsToRecovery = null` y `monthsSinceTrough` indica los meses calendario transcurridos desde `troughMonth` hasta el último mes disponible.
     - `monthsToRecovery`: diferencia exacta en meses calendario (`YearMonth`) entre `troughMonth` y `recoveryMonth` (y `totalDurationMonths`: diferencia entre `peakMonth` y `recoveryMonth`).
3. **Detección algorítmica de Regímenes de Mercado (`MarketRegime = "growth" | "crisis" | "recovery"`):**
   - Se calcula exclusivamente sobre la serie mensual del **Benchmark** (cuando tiene `>= 12` meses).
   - Se identifican todos los episodios de caída desde un máximo $P$ hasta volver a recuperar $P$ (o llegar al fin de la serie) cuyo mínimo drawdown en el episodio sea **`≤ -1000 bps` (`-10,00%`)**:
     - Desde el mes siguiente al `peakMonth` del episodio hasta el `troughMonth` (inclusive) → **`crisis`**.
     - Desde el mes siguiente al `troughMonth` hasta el `recoveryMonth` (inclusive, o hasta el último mes disponible si sigue sin recuperar) → **`recovery`**.
     - Todos los demás meses → **`growth`**.
   - Se agrupan meses contiguos del mismo régimen en `regimeBands: Array<{ regime, fromMonth, toMonth }>` para pintar `<ReferenceArea>` en Recharts sin sobrecargar el DOM.
   - **Tabla de episodios de crisis (`crisisEpisodes`):** ordenados del más reciente al más antiguo. Para cada episodio (`peakMonth`, `troughMonth`, `recoveryMonth`, `totalDurationMonths`, `isRecovered`, `benchmarkDrawdownBps`), se calcula la caída acumulada de cada instrumento en la misma ventana `(peakMonth → troughMonth]` componiendo sus retornos mensuales disponibles (exigiendo cobertura completa de los meses de la crisis para el instrumento; si le faltan meses en esa ventana → `null` / `N/D`), más `diffPpBps = instrumentReturnBps - benchmarkDrawdownBps` para el detalle individual.

### 2.5 Métricas ajustadas al riesgo (`RiskMetricsCalculator`)
- **Requisitos:** `N >= 12` meses efectivos. Si `N < 12`, todos los indicadores devuelven `null` (`N/D`).
- **Tasa libre de riesgo (`riskFreeRateBps`):** entero en `[0..2000]` (por defecto `200` = `2,00%` anual). Tasa mensual equivalente: $r_f = (1 + R_f)^{1/12} - 1$.
- **CAGR mensual anualizado (`cagrBps`):** $\left(\prod_{t=1}^{N} (1 + r_t)\right)^{12/N} - 1$ calculado vía `Math.log1p` / `Math.expm1`, redondeado a `bps` enteros (devuelve `null` si algún mes tiene $r_t \le -100\%$).
- **Volatilidad anualizada (`volatilityBps`):** desviación estándar muestral ($N - 1$) de los retornos mensuales $r_t$ multiplicada por $\sqrt{12}$, redondeada a `bps` enteros (`>= 0`).
- **Ratio de Sharpe (`sharpeRatio`):**
  - Exceso mensual $e_t = r_t - r_f$.
  - $\text{Sharpe} = \frac{\bar e}{\sigma_{\text{sample}}(e)} \cdot \sqrt{12}$, redondeado a 2 decimales (`Math.round(val * 100) / 100`). Si $\sigma_{\text{sample}}(e) === 0$ → `null`.
- **Ratio de Sortino (`sortinoRatio`, con $MAR = r_f$):**
  - Semidesviación negativa mensual $\sigma_{\text{down}} = \sqrt{\frac{1}{N} \sum_{t=1}^{N} \min(0, r_t - r_f)^2}$.
  - $\text{Sortino} = \frac{\bar e}{\sigma_{\text{down}}} \cdot \sqrt{12}$, redondeado a 2 decimales. Si $\sigma_{\text{down}} === 0$ (ningún mes por debajo de $r_f$) → `null`.
- **Ratio de Calmar (`calmarRatio`):**
  - Exige `cagrBps !== null` y `maxDrawdownBps !== null && maxDrawdownBps < 0`.
  - $\text{Calmar} = \frac{\text{CAGR}_{\text{ann}}}{|\text{MDD}|}$, redondeado a 2 decimales.

### 2.6 Calidad frente a Benchmark (`BenchmarkRegressionCalculator`)
- **Requisitos:** `M >= 12` meses calendario comunes entre instrumento ($r_i$) y benchmark ($r_b$). Si `M < 12`, todos devuelven `null`.
- **Beta (`beta`):** $\beta = \frac{\text{Cov}_{\text{sample}}(r_i, r_b)}{\text{Var}_{\text{sample}}(r_b)}$, redondeado a 2 decimales (si $\text{Var}_{\text{sample}}(r_b) === 0$ → `null`).
- **Alpha anualizado de Jensen (`alphaBps`):**
  - $\alpha_m = (\bar r_i - r_f) - \beta (\bar r_b - r_f)$.
  - $\alpha_{\text{ann}} = (1 + \alpha_m)^{12} - 1$ (si $1 + \alpha_m > 0$), redondeado a `bps` enteros.
- **Coeficiente de determinación ($R^2$, `rSquaredBps`):**
  - Cuadrado de la correlación de Pearson muestral $r(r_i, r_b)^2 \in [0, 1]$, expresado en `bps` enteros (`0..10000`, ej. `9840` → `98,4%` en KPI y `0,98` o `98,4%` según formato). Si varianza del instrumento o benchmark es `0` → `null`.
- **Upside / Downside Capture Ratio (`upsideCaptureBps`, `downsideCaptureBps`, estándar Morningstar):**
  - Subconjunto alcista $U = \{ t \mid r_{b,t} > 0 \}$, $n_+ = |U|$. Si $n_+ \ge 1$ y el compuesto del benchmark es $> 0$:
    $$\text{UpCapture} = \frac{\left(\prod_{t \in U} (1 + r_{i,t})\right)^{12/n_+} - 1}{\left(\prod_{t \in U} (1 + r_{b,t})\right)^{12/n_+} - 1}$$
    almacenado en `bps` enteros (`10000` = `100%`, ej. `10400` → `104%`).
  - Subconjunto bajista $D = \{ t \mid r_{b,t} < 0 \}$, $n_- = |D|$. Si $n_- \ge 1$ y el compuesto del benchmark es $< 0$:
    $$\text{DownCapture} = \frac{\left(\prod_{t \in D} (1 + r_{i,t})\right)^{12/n_-} - 1}{\left(\prod_{t \in D} (1 + r_{b,t})\right)^{12/n_-} - 1}$$
    almacenado en `bps` enteros (`10000` = `100%`, ej. `8800` → `88%`; si el instrumento sube cuando el benchmark baja, el ratio resulta negativo, indicando protección contracíclica).
  - Se informan también `upMonthsCount = n_+` y `downMonthsCount = n_-`.

### 2.7 Retornos Móviles (`RollingReturnsCalculator`)
- **Ventanas soportadas:** `36` meses (3 años) y `60` meses (5 años).
- **Regla estricta de contigüidad:** solo se evalúan ventanas de exactamente `W` meses calendario **consecutivos sin huecos** (`ym_{k} === ym_{k-1}.next()`). Si hay un hueco, la secuencia se reinicia en el mes siguiente al hueco.
- Para cada ventana válida terminada en `endMonth`: $\text{CAGR}_W = \left(\prod (1 + r_k)\right)^{12/W} - 1$ en `bps` enteros.
- **Resumen por instrumento y ventana (`windowsCount`):** si `windowsCount === 0`, todos los estadísticos son `null`; si `>= 1`, se calculan `worst` (`{ endMonth, cagrBps }`), `medianBps` (mediana exacta interpolada y redondeada a entero `bps`), `best` (`{ endMonth, cagrBps }`) y `positiveWindowsRatio` (`0..1`).

### 2.8 Matriz de Correlación (`CorrelationMatrixCalculator`)
- Calcula la correlación de Pearson muestral $r \in [-1, +1]$ sobre los meses calendario comunes de cada par `(i, j)`.
- Diagonal `(i === j)`: `correlation = 1` si el instrumento tiene `>= 12` meses (o `null` si tiene `< 12` meses).
- Pares `i !== j`: si `commonMonthsCount >= 12` y ambas desviaciones estándar son `> 0`, devuelve `correlation` redondeado a 2 decimales (`-1..1`), `commonMonthsCount` y `isLowSample = commonMonthsCount < 24`; si `commonMonthsCount < 12`, devuelve `correlation: null`.
- Límite de visualización en UI: hasta **12 instrumentos** seleccionados simultáneamente (benchmark primero + resto alfabético por defecto; popover `Instrumentos (N de 12)` si existen más).

### 2.9 Seguridad OWASP, Clean Code y Guardrails
- Todas las rutas nuevas pasan por `sessionAuthMiddleware` (`c.get("userId")`), `secureHeaders`, `Host` validation, `bodyLimit` y `error-handler.ts`.
- **Límites Clean Code (`AGENTS.md` §5.3):** cada archivo productivo nuevo `≤ 350` líneas (techo duro ESLint `500`), funciones de lógica `≤ 80` líneas (`120`), componentes `.tsx` `≤ 150` líneas (`220`), `complexity ≤ 15` (`20`), `max-params ≤ 4` (`5`, usar objeto `params`/`deps`).
- **Cero** `eslint-disable`, `@ts-ignore`, `@ts-expect-error`, `as any`, `parseFloat(` en `src/domain/`, `Date.now()` / `new Date()` en `domain/` y `application/`.

---

## 3. Esquema SQLite y Contratos Compartidos

### 3.1 Esquema SQLite (`schema.ts`) y Backup JSON
- **Sin cambios en `schema.ts` ni nuevas migraciones SQLite:** las 16 tablas actuales y `backup.contract.ts` (`schemaVersion: 5`) permanecen 100 % intactos.

### 3.2 Ampliación de `src/shared/contracts/enums.contract.ts`

```ts
export const MarketRegimeSchema = z.enum(["growth", "crisis", "recovery"]);
export type MarketRegime = z.infer<typeof MarketRegimeSchema>;

export const YahooSearchQuoteTypeSchema = z.enum([
  "EQUITY",
  "ETF",
  "MUTUALFUND",
  "INDEX",
]);
export type YahooSearchQuoteType = z.infer<typeof YahooSearchQuoteTypeSchema>;
```

### 3.3 Ampliación de `src/shared/contracts/market-data.contract.ts` (Buscador Yahoo)

```ts
export const YAHOO_SEARCH_FORBIDDEN_REGEX = /[<>{}\\?#@]|https?:\/\//i;

export const YahooSearchQuerySchema = z.object({
  q: z
    .string()
    .trim()
    .min(2, "Introduce al menos 2 caracteres para buscar")
    .max(80, "Máximo 80 caracteres")
    .refine(
      (value) =>
        !/[\x00-\x1f\x7f]/.test(value) &&
        !YAHOO_SEARCH_FORBIDDEN_REGEX.test(value),
      "Consulta de búsqueda no válida",
    ),
});

export const YahooSymbolCandidateSchema = z.object({
  symbol: YahooTickerSchema,
  name: z.string().min(1).max(160),
  exchange: z.string().max(40).nullable(),
  exchangeDisplay: z.string().max(80).nullable(),
  quoteType: YahooSearchQuoteTypeSchema,
  currency: z.string().max(12).nullable(),
  isEur: z.boolean(),
  isEuropeanExchange: z.boolean(),
});

export type YahooSymbolCandidateDto = z.infer<typeof YahooSymbolCandidateSchema>;

export const SearchYahooSymbolsResponseSchema = z.object({
  query: z.string().min(2),
  currencyEnriched: z.boolean(),
  candidates: z.array(YahooSymbolCandidateSchema).max(10),
});

export type SearchYahooSymbolsResponseDto = z.infer<
  typeof SearchYahooSymbolsResponseSchema
>;
```

### 3.4 Nuevo contrato `src/shared/contracts/quantitative-analytics.contract.ts`

```ts
import { z } from "zod";
import { YearMonthSchema } from "./common.contract";
import {
  InstrumentTypeSchema,
  MarketRegimeSchema,
  WatchlistPortfolioFilterSchema,
} from "./enums.contract";
import { AnalysisYearSchema, ReturnBpsSchema } from "./instruments.contract";

export const DEFAULT_RISK_FREE_RATE_BPS = 200; // 2,00% anual
export const MIN_ANALYTICS_MONTHS = 12;
export const CRISIS_DRAWDOWN_THRESHOLD_BPS = -1000; // -10,00%

export const RiskFreeRateBpsSchema = z.coerce
  .number()
  .int("La tasa libre de riesgo debe ser un entero en bps")
  .min(0, "Mínimo 0,00%")
  .max(2000, "Máximo 20,00%");

export const QuantitativeAnalyticsQuerySchema = z
  .object({
    fromYear: z.coerce.number().int().pipe(AnalysisYearSchema).optional(),
    toYear: z.coerce.number().int().pipe(AnalysisYearSchema).optional(),
    benchmarkId: z.string().uuid("Identificador de benchmark no válido").optional(),
    riskFreeRateBps: RiskFreeRateBpsSchema.default(DEFAULT_RISK_FREE_RATE_BPS),
  })
  .refine(
    (data) =>
      data.fromYear === undefined ||
      data.toYear === undefined ||
      data.fromYear <= data.toYear,
    { message: "El año inicial no puede ser mayor que el final", path: ["fromYear"] },
  );

export const WatchlistQuantitativeAnalyticsQuerySchema =
  QuantitativeAnalyticsQuerySchema.and(
    z.object({
      type: InstrumentTypeSchema.optional(),
      tag: z.string().trim().min(1).max(40).optional(),
      portfolioFilter: WatchlistPortfolioFilterSchema.optional(),
    }),
  );

export const QuantitativeInstrumentRefSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1),
  isinOrTicker: z.string().nullable(),
  yahooTicker: z.string().nullable(),
  type: InstrumentTypeSchema,
  isBenchmark: z.boolean(),
});

export type QuantitativeInstrumentRefDto = z.infer<
  typeof QuantitativeInstrumentRefSchema
>;

export const DrawdownSummarySchema = z.object({
  maxDrawdownBps: z.number().int().max(0).nullable(),
  peakMonth: YearMonthSchema.nullable(),
  troughMonth: YearMonthSchema.nullable(),
  recoveryMonth: YearMonthSchema.nullable(),
  monthsToRecovery: z.number().int().min(0).nullable(),
  totalDurationMonths: z.number().int().min(0).nullable(),
  monthsSinceTrough: z.number().int().min(0).nullable(),
  isRecovered: z.boolean().nullable(),
});

export const RiskMetricsSchema = z.object({
  monthsCount: z.number().int().min(0),
  hasSufficientMonthlyData: z.boolean(),
  hasMonthlyGaps: z.boolean(),
  cagrBps: ReturnBpsSchema.nullable(),
  volatilityBps: z.number().int().min(0).nullable(),
  sharpeRatio: z.number().nullable(),
  sortinoRatio: z.number().nullable(),
  calmarRatio: z.number().nullable(),
  drawdown: DrawdownSummarySchema,
});

export const BenchmarkMetricsSchema = z.object({
  commonMonthsCount: z.number().int().min(0),
  beta: z.number().nullable(),
  alphaBps: ReturnBpsSchema.nullable(),
  rSquaredBps: z.number().int().min(0).max(10000).nullable(),
  upsideCaptureBps: z.number().int().nullable(),
  downsideCaptureBps: z.number().int().nullable(),
  upMonthsCount: z.number().int().min(0),
  downMonthsCount: z.number().int().min(0),
});

export const RollingWindowExtremeSchema = z.object({
  endMonth: YearMonthSchema,
  cagrBps: ReturnBpsSchema,
});

export const RollingReturnPointSchema = z.object({
  endMonth: YearMonthSchema,
  cagrBps: ReturnBpsSchema,
});

export const RollingReturnSummarySchema = z.object({
  windowMonths: z.union([z.literal(36), z.literal(60)]),
  windowsCount: z.number().int().min(0),
  worst: RollingWindowExtremeSchema.nullable(),
  medianBps: ReturnBpsSchema.nullable(),
  best: RollingWindowExtremeSchema.nullable(),
  positiveWindowsRatio: z.number().min(0).max(1).nullable(),
  points: z.array(RollingReturnPointSchema),
});

export const MonthlySeriesPointSchema = z.object({
  yearMonth: YearMonthSchema,
  base100: z.number().positive(),
  drawdownBps: z.number().int().max(0),
});

export const RegimeBandSchema = z.object({
  regime: MarketRegimeSchema,
  fromMonth: YearMonthSchema,
  toMonth: YearMonthSchema,
});

export const CrisisEpisodeInstrumentResultSchema = z.object({
  instrumentId: z.string().uuid(),
  drawdownBps: z.number().int().nullable(),
  diffVsBenchmarkBps: z.number().int().nullable(),
});

export const CrisisEpisodeSchema = z.object({
  id: z.string().min(1),
  peakMonth: YearMonthSchema,
  troughMonth: YearMonthSchema,
  recoveryMonth: YearMonthSchema.nullable(),
  isRecovered: z.boolean(),
  totalDurationMonths: z.number().int().min(1).nullable(),
  benchmarkDrawdownBps: z.number().int().max(0),
  instrumentResults: z.array(CrisisEpisodeInstrumentResultSchema),
});

export const CorrelationCellSchema = z.object({
  rowInstrumentId: z.string().uuid(),
  colInstrumentId: z.string().uuid(),
  correlation: z.number().min(-1).max(1).nullable(),
  commonMonthsCount: z.number().int().min(0),
  isLowSample: z.boolean(),
});

export const InstrumentQuantitativeRowSchema = z.object({
  instrument: QuantitativeInstrumentRefSchema,
  risk: RiskMetricsSchema,
  benchmark: BenchmarkMetricsSchema,
  monthlySeries: z.array(MonthlySeriesPointSchema),
  rolling3y: RollingReturnSummarySchema,
  rolling5y: RollingReturnSummarySchema,
});

export const QuantitativeComparisonAnalyticsResponseSchema = z.object({
  benchmarkInstrumentId: z.string().uuid().nullable(),
  benchmarkName: z.string().nullable(),
  benchmarkHasMonthlyData: z.boolean(),
  benchmarkOptions: z.array(QuantitativeInstrumentRefSchema),
  riskFreeRateBps: z.number().int().min(0).max(2000),
  fromMonth: YearMonthSchema.nullable(),
  toMonth: YearMonthSchema.nullable(),
  monthsTimeline: z.array(YearMonthSchema),
  regimeBands: z.array(RegimeBandSchema),
  crisisEpisodes: z.array(CrisisEpisodeSchema),
  rows: z.array(InstrumentQuantitativeRowSchema),
  correlationMatrix: z.object({
    instrumentIds: z.array(z.string().uuid()),
    cells: z.array(CorrelationCellSchema),
  }),
});

export type QuantitativeComparisonAnalyticsResponseDto = z.infer<
  typeof QuantitativeComparisonAnalyticsResponseSchema
>;

export const QuantitativeDetailAnalyticsResponseSchema = z.object({
  instrument: QuantitativeInstrumentRefSchema,
  benchmarkInstrumentId: z.string().uuid().nullable(),
  benchmarkName: z.string().nullable(),
  benchmarkHasMonthlyData: z.boolean(),
  benchmarkOptions: z.array(QuantitativeInstrumentRefSchema),
  riskFreeRateBps: z.number().int().min(0).max(2000),
  fromMonth: YearMonthSchema.nullable(),
  toMonth: YearMonthSchema.nullable(),
  monthsTimeline: z.array(YearMonthSchema),
  regimeBands: z.array(RegimeBandSchema),
  crisisEpisodes: z.array(CrisisEpisodeSchema),
  risk: RiskMetricsSchema,
  benchmark: BenchmarkMetricsSchema,
  instrumentSeries: z.array(MonthlySeriesPointSchema),
  benchmarkSeries: z.array(MonthlySeriesPointSchema),
  rolling3y: RollingReturnSummarySchema,
  rolling5y: RollingReturnSummarySchema,
});

export type QuantitativeDetailAnalyticsResponseDto = z.infer<
  typeof QuantitativeDetailAnalyticsResponseSchema
>;
```

---

## 4. Plan por sesiones (`S44`–`S48`)

### Sesión `S44` — Backend A1: Buscador Asistido de Ticker Yahoo (`searchSymbols` + `YahooSymbolRanker` + API)
- **Shared:** añadir `YahooSearchQuoteTypeSchema` en `enums.contract.ts` y `YahooSearchQuerySchema` / `YahooSymbolCandidateSchema` / `SearchYahooSymbolsResponseSchema` en `market-data.contract.ts`.
- **Domain:**
  - Ampliar `src/domain/ports/MarketDataProvider.ts` con `searchSymbols(query: MarketSymbolSearchQuery): Promise<MarketSymbolSearchOutput>`.
  - Crear servicio puro `src/domain/services/YahooSymbolRanker.ts` (puntuación y ordenación EUR + bolsas `.DE, .AS, .MC, .PA, .MI, .F` + tipos relevantes + top 10).
- **Application:**
  - Crear `src/application/use-cases/market-data/SearchYahooSymbols.ts` (valida query, invoca `marketDataProvider.searchSymbols`, aplica `YahooSymbolRanker`).
- **Infrastructure:**
  - Ampliar `YahooFinanceMarketDataProvider.ts` con `searchSymbols()` (`client.search()` + 1 llamada batch `client.quote()` sobre top 8 con fallback silencioso si falla, manteniendo SRP extrayendo helpers de búsqueda en `src/infrastructure/market-data/yahoo-search-helpers.ts`).
  - Ampliar `FakeMarketDataProvider.ts` con fixtures deterministas de búsqueda por ISIN (`IE00BK5BQT80` → `VWCE.DE`, `VWCE.MI`, `VWCE.AS`, `VWRA.L`; `IE00B03HD191` → `0P00000RQC.F`; `IE00B4L5Y983` → `IWDA.AS`, `EUNL.DE`, `SWDA.L`; y búsqueda por nombre `"Vanguard"`, `"MSCI World"`, `"S&P 500"`).
  - Registrar `searchYahooSymbols` en `src/infrastructure/di/modules/market-data.module.ts` y montar `GET /api/market-data/yahoo/search` en `src/infrastructure/http/routes/market-data.routes.ts`.

### Sesión `S45` — Dominio A2: Motor Cuantitativo Puro (`src/domain/services/quantitative/`)
- **Shared:** añadir `MarketRegimeSchema` en `enums.contract.ts` y crear `src/shared/contracts/quantitative-analytics.contract.ts`.
- **Domain (`src/domain/services/quantitative/`):** crear módulos puros cohesivos (cero `parseFloat`, cero mutación de argumentos, `< 250` L cada uno):
  - `MonthlyReturnSeriesResolver.ts`: resuelve series mensuales efectivas por instrumento respetando `rule-2b.ts`, aplica filtro `fromYear..toYear` preservando ancla de precio previo y detecta huecos de meses calendario.
  - `DrawdownCalculator.ts`: calcula Base 100 mensual, serie *underwater*, `DrawdownSummary` (`MDD`, `peakMonth`, `troughMonth`, `recoveryMonth`, `monthsToRecovery`, `totalDurationMonths`), `regimeBands` (`growth | crisis | recovery`, umbral `≤ -1000 bps`) y `crisisEpisodes`.
  - `RiskMetricsCalculator.ts`: calcula `cagrBps`, `volatilityBps`, `sharpeRatio`, `sortinoRatio` (`MAR = Rf`) y `calmarRatio` (`>= 12` meses).
  - `BenchmarkRegressionCalculator.ts`: calcula `beta`, `alphaBps` (Jensen anualizado), `rSquaredBps` y `upsideCaptureBps` / `downsideCaptureBps` (estándar Morningstar) sobre `>= 12` meses comunes.
  - `RollingReturnsCalculator.ts`: calcula Rolling Returns estrictamente consecutivos a 36 y 60 meses (`points`, `worst`, `medianBps`, `best`, `positiveWindowsRatio`).
  - `CorrelationMatrixCalculator.ts`: calcula matriz de Pearson sobre meses comunes (`>= 12`, marca `isLowSample` si `< 24`).
  - `QuantitativeAnalyticsFacade.ts` (orquestador puro fino que compone los 6 servicios para construir `buildComparisonAnalytics` y `buildDetailAnalytics`).

### Sesión `S46` — Backend A3: Casos de Uso, Endpoints `/analytics` y `sample-data` Mensual
- **Application:**
  - `src/application/use-cases/instruments/GetInstrumentQuantitativeAnalytics.ts` y `GetInstrumentDetailAnalytics.ts`.
  - `src/application/use-cases/watchlist/GetWatchlistQuantitativeAnalytics.ts` y `GetWatchlistDetailAnalytics.ts` (respetando filtros `type`, `tag`, `portfolioFilter` en comparativa y `benchmarkInstrumentId` por defecto en detalle).
- **Infrastructure HTTP + DI:**
  - Registrar casos de uso en `src/infrastructure/di/modules/instruments.module.ts` y `watchlist.module.ts`.
  - Montar rutas en `instruments.routes.ts` y `watchlist.routes.ts`:
    - `GET /api/instruments/analytics`
    - `GET /api/instruments/:id/analytics`
    - `GET /api/watchlist/analytics`
    - `GET /api/watchlist/:id/analytics`
- **`sample-data` incremental (`schemaVersion: 5`):**
  - Enriquecer `scripts/sample-data/analysis.mjs` y `scripts/sample-data/watchlist.mjs` para incluir series mensuales completas de 5 años (60 meses) en `MSCI World EUR` y en los fondos/ETFs principales (con al menos un episodio de corrección `≤ -15%` + recuperación y perfiles distintos de correlación: renta variable global, S&P 500, emergentes, renta fija corto plazo y un instrumento solo anual para evidenciar degradación elegante).
  - Actualizar `scripts/validate-test-backup-5y.ts` para verificar la integridad cuantitativa sobre el dataset generado, ejecutar `pnpm run sample-data:generate` y validar con `pnpm run sample-data:validate`.

### Sesión `S47` — Frontend B1: Buscador Ticker Yahoo UI y Pestaña «Riesgo y Benchmark»
- **API Client (`src/ui/api/`):**
  - Ampliar `src/ui/api/market-data.api.ts` con `useSearchYahooSymbols` (mutación o query manual bajo demanda).
  - Crear `src/ui/api/quantitative-analytics.api.ts` con hooks TanStack Query para `/api/instruments/analytics`, `/api/instruments/:id/analytics`, `/api/watchlist/analytics` y `/api/watchlist/:id/analytics` (con invalidación automática al mutar retornos/CSV/Yahoo).
- **Buscador asistido de Ticker Yahoo (Nivel 2b — `src/ui/components/domain/market-data/`):**
  - Crear `YahooTickerSearchPopover.tsx` + `useYahooTickerSearch.ts` fiel a `22-yahoo-ticker-search.png` (botón `Buscar en Yahoo`, pre-relleno desde ISIN/nombre, búsqueda explícita, badges `EUR` verde / otras ámbar, estados Loading/Empty/Error+Reintentar, selección en 1 clic).
  - Integrarlo junto al input `yahooTicker` en `VehicleDrawer.tsx`, `InstrumentFormFields.tsx`, `WatchlistIdentityFields.tsx` y `YahooRangeFilterCard.tsx`.
- **Pestañas en `/analysis` y `/watchlist` + Tab «Riesgo y Benchmark» (Nivel 2b — `src/ui/components/domain/historical/quantitative/`):**
  - Integrar pestañas `Resumen anual | Riesgo y Benchmark | Correlación y Rolling` en `AnalysisPage.tsx` y `WatchlistPage.tsx` (carga *lazy* de `/analytics` solo al activar pestañas cuantitativas).
  - Construir los bloques compartidos fieles a `19-analysis-risk-benchmark.png`:
    - `QuantitativeToolbarRow.tsx` (selector Benchmark + control $R_f$ `0% | 2% | 3%` + input personalizado + banner accionable si el benchmark no tiene serie mensual).
    - `MonthlyBase100RegimeChart.tsx` (Gráfica 9: Base 100 mensual, switch `Mostrar bandas de regímenes`, `<ReferenceArea>` Crisis/Recuperación, hasta 6 series).
    - `UnderwaterDrawdownChart.tsx` (Gráfica 10: Drawdown comparativo hasta 6 series + `ChartTooltip`).
    - `QuantitativeMetricsTable.tsx` (tabla ordenable con tooltips explicativos `es-ES` y fila degradada `Requiere serie mensual` + CTA `Importar Yahoo`).
    - `CrisisEpisodesTable.tsx` (tabla de comportamiento en episodios `DD ≤ -10%`).

### Sesión `S48` — Frontend B2: Pestaña «Correlación y Rolling», Detalle Cuantitativo, `Doc-Sync` y Playwright E2E
- **Tab «Correlación y Rolling» (Nivel 2b — `src/ui/components/domain/historical/quantitative/`):**
  - `CorrelationHeatmapCard.tsx` (Gráfica 11 fiel a `20-analysis-correlation-rolling.png`: popover `Instrumentos (N de 12)`, leyenda `-1,00..+1,00`, celdas accesibles con tooltip `n` meses comunes y aviso `< 24` m, `N/D` explícito).
  - `RollingReturnsSection.tsx` (Gráfica 12: toggle `3 años (36 m) | 5 años (60 m)`, chips hasta 6 series, curva móvil y tabla resumen `Peor / Mediana / Mejor / % positivas`).
- **Tab «Análisis cuantitativo» en `/analysis/:id` y `/watchlist/:id`:**
  - Añadir pestañas `Histórico y matriz mensual | Análisis cuantitativo` en `InstrumentDetailPage.tsx` y `WatchlistDetailPage.tsx`.
  - Crear `InstrumentQuantitativeDetailView.tsx` + subcomponentes cohesivos fieles a `21-instrument-detail-quantitative.png` (2 filas de 4 KPIs, Base 100 vs. Benchmark con bandas de regímenes, Underwater vs. Benchmark, Rolling 3A/5A individual y tabla de crisis con `Dif. (pp)`).
- **`Doc-Sync` y E2E Playwright:**
  - Actualizar `docs/blueprint.md` (Spec 18 `S44`–`S48`, enums `MarketRegime` / `YahooSearchQuoteType`, endpoints `/api/market-data/yahoo/search` y `*/analytics`, Gráficas 9–12), `docs/architecture.md` (**ADR-12** y §5), `docs/design/design.md` (capturas `19`–`22`, Gráficas 9–12 y §8.2) y `README.md` (§2 y §3).
  - Crear `e2e/quantitative-analytics.spec.ts` ejecutado con `CIERRE_FAKE_MARKET_DATA=true`.

---

## 5. Plan TDD

- **Unitarios (`shared/` + `domain/` + adaptador Yahoo):**
  - `YahooSearchQuerySchema`: acepta ISINs y nombres con espacios/acentos; rechaza `< 2` chars, `> 80`, URLs `http(s)://`, `?`, `#`, `@` y caracteres de control.
  - `YahooSymbolRanker`: coloca siempre `EUR` antes que `USD`/`GBP`, prioriza bolsas `.DE/.AS/.MC/.PA/.MI/.F` cuando no hay divisa, descarta tipos irrelevantes y limita a 10 candidatos deterministas.
  - `YahooFinanceMarketDataProvider.searchSymbols`: enriquece divisa con 1 llamada batch `quote()`, degrada elegantemente a `currency: null` si `quote()` falla, respeta timeout `10 s` y traduce `429`/`504`/`502` sin `err.stack`.
  - `DrawdownCalculator`: serie sin caídas (`MDD = 0`), caída recuperada (calcula `peakMonth`, `troughMonth`, `recoveryMonth`, `monthsToRecovery`), caída en curso sin recuperar (`isRecovered = false`, `recoveryMonth = null`), detección exacta de episodios `≤ -10%` (ignorando correcciones menores de `-9,9%`) y agrupación contigua de `regimeBands`.
  - `RiskMetricsCalculator`: fórmulas verificadas contra casos analíticos conocidos (serie constante → volatilidad `0`, Sharpe/Sortino `null`; serie con meses negativos → Volatilidad, Sharpe, Sortino con $MAR = r_f$, Calmar; rechazo con `< 12` meses → todos `null`).
  - `BenchmarkRegressionCalculator`: identidad frente a sí mismo (`Beta = 1,00`, `Alpha = 0 bps`, `R² = 10000`, `Up/Down Capture = 10000`), serie con apalancamiento `2x` (`Beta ≈ 2,00`), fondo descorrelacionado (`R² ≈ 0`), `Capture` geométrico Morningstar con al menos 1 mes alcista/bajista, y `null` con `< 12` meses comunes.
  - `RollingReturnsCalculator`: ventanas estrictamente consecutivas de `36` y `60` meses, reinicio de secuencia ante huecos de 1 mes, cálculo exacto de `worst`, `medianBps`, `best` y `positiveWindowsRatio`.
  - `CorrelationMatrixCalculator`: simetría exacta (`r(A,B) === r(B,A)`), diagonal `1,00`, correlación perfecta `+1,00` y opuesta `-1,00`, `null` si `< 12` meses comunes y `isLowSample = true` para `12..23` meses.
- **Integración SQLite `:memory:` (con migraciones reales Drizzle `0000`–`0006`):**
  - `GET /api/market-data/yahoo/search`: `401` sin cookie, `400` con query maliciosa, `200` con `FakeMarketDataProvider` priorizando `VWCE.DE` (`EUR`) sobre `VWRA.L` (`USD`), y mapeo `429`/`504`/`502`.
  - `GET /api/instruments/analytics`, `GET /api/instruments/:id/analytics`, `GET /api/watchlist/analytics` y `GET /api/watchlist/:id/analytics`: aislamiento estricto `userId`, respeto a `fromYear`/`toYear`, cambio de `benchmarkId` y `riskFreeRateBps`, prioridad a `benchmarkInstrumentId` en Watchlist, filtros `type`/`tag`/`portfolioFilter`, instrumento solo anual degradado con `hasSufficientMonthlyData = false`, benchmark sin meses devolviendo `benchmarkHasMonthlyData = false`, y `404` ante `:id` inexistente.
- **UI (Vitest + Testing Library) y E2E (Playwright):**
  - `YahooTickerSearchPopover`: pre-relleno desde ISIN, búsqueda explícita, renderizado de badges `EUR`/`USD`, selección en 1 clic rellenando el input, y estado de error + reintentar.
  - `QuantitativeMetricsTable`, `CorrelationHeatmapCard`, `RollingReturnsSection` e `InstrumentQuantitativeDetailView`: renderizado de KPIs `tabular-nums`, degradación `Requiere serie mensual`, `N/D` por muestra insuficiente, cambio de $R_f$, toggle `3A | 5A` y estados Loading/Empty/Error.
  - `e2e/quantitative-analytics.spec.ts` sobre build compilado real (`dist/server/entry.js` + `dist/web`, `CIERRE_FAKE_MARKET_DATA=true`): búsqueda asistida de ticker por ISIN `IE00BK5BQT80` desde formulario seleccionando `VWCE.DE`, importación de serie mensual con Yahoo Fake para benchmark e instrumento, navegación a pestañas *Riesgo y Benchmark* (verificando tabla cuantitativa, cambio de `Rf`, Drawdown y crisis), *Correlación y Rolling* (verificando Heatmap y toggle `3A | 5A`) y *Análisis cuantitativo* en detalle individual.
