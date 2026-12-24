# Spec 17 — Carga Histórica y Mensual desde Yahoo Finance (`yahoo-finance2` v4.1.0) (`S41`–`S43`)

> **Sesiones asignadas:**
> - `S41` (Parte A1 — Backend Esquema `yahoo_ticker`, `ReturnSource`, Puerto `MarketDataProvider`, Dominio `MarketHistoryAggregator` y Adaptador `yahoo-finance2` v4.1.0): `feat(s41-spec17): esquema yahoo_ticker, dominio historico y adaptador yahoo-finance2`
> - `S42` (Parte A2 — Backend Casos de Uso Preview/Apply Rango y Lote Mensual, API `/api/market-data`, Backup `schemaVersion: 5`, Demo y `sample-data`): `feat(s42-spec17): casos de uso yahoo finance, api market-data y backup v5`
> - `S43` (Parte B — Frontend ISIN/Ticker en Vehículos/Análisis/Watchlist, Modal `YahooMarketDataDialog`, `Doc-Sync` y E2E Playwright): `feat(s43-spec17): modal yahoo finance, ticker en fichas y e2e`
> **Referencias visuales (`S43`):** `docs/design/design.md` (secciones 2, 3, 5, 6 y 8) + `docs/design/screens/17-yahoo-range-import.png`, `docs/design/screens/18-yahoo-monthly-batch.png`.
>
> **Notas de alcance visual:**
> - `17-yahoo-range-import.png` define el modal **`YahooMarketDataDialog`** en su pestaña **`Histórico por rango`**: cabecera con selector de pestañas segmentadas (`Histórico por rango` | `Actualización mensual (lote)`), filtros en tarjeta sutil (`Ámbito`, `Instrumento`, `Ticker Yahoo Finance` + checkbox *Guardar ticker en la ficha del instrumento*, `Granularidad Mensual | Anual`, `Desde`, `Hasta` y botón `Consultar Yahoo`), metadatos devueltos por Yahoo (`Divisa`, nota `Adj Close · último día hábil del mes`), banner amarillo de aviso (conflictos y/o divisa ≠ `EUR`), contadores + accesos rápidos (`Solo nuevos`, `Marcar todos`, `Desmarcar`), tabla scrollable con **checkbox por fila**, columna explícita `Dato actual en BD` + `Estado` (`Nuevo` / `Conflicto` / `Sobrescribirá`) y pie *sticky* con resumen, opción `Reemplazar serie completa` y CTA `Integrar N registros`.
> - `18-yahoo-monthly-batch.png` define la pestaña **`Actualización mensual (lote)`** del mismo modal: barra superior con `MonthNavigator` (`< Mes Año >`), filtro segmentado `Todos | Análisis | Watchlist` y botón `Consultar mes (N con ticker)`, banner no bloqueante si algún instrumento devuelve divisa ≠ `EUR`, tabla por instrumento con **checkbox individual**, badge de ámbito (`Análisis` / `Watchlist`), **input inline monoespaciado de `Ticker Yahoo`**, último día hábil, `Cierre (Adj Close)`, `% var. mes`, `Dato actual` y `Estado` (`Nuevo`, `Conflicto`, `Sobrescribirá`, `Divisa USD`, `Sin ticker`, `Sin datos`, `Ticker no encontrado`), más pie *sticky* con checkbox `Guardar tickers modificados en las fichas` y CTA `Integrar N seleccionados`.
> - En las tablas de `/portfolio`, `/analysis`, `/watchlist` y `/buckets` **se muestra únicamente el ISIN** (acorde al uso habitual en España). El **Ticker Yahoo Finance** (`yahooTicker`) solo se muestra y edita en los drawers de alta/edición y en las vistas de detalle (`/portfolio/:id`, `/analysis/:id`, `/watchlist/:id`).

---

## 1. Objetivo y dependencias

- **Depende de:** `Spec 00` (seguridad OWASP, `AppShell`, componentes UI base), `Spec 01` (`DomainError`, `Clock`, `UnitOfWork`), `Spec 03` (`vehicles`), `Spec 10` (`BackupIntegrityValidator`, `DemoDataBuilder`, `ResetAppData`), `Spec 11` (runtime único + Playwright E2E), `Spec 12`–`Spec 13` (`analysis_instruments`, `ReturnMath`, `instrument_annual_returns`, `instrument_monthly_returns`, Regla 2B), `Spec 14`–`Spec 15` (`watchlist_instruments`, `watchlist_annual_returns`, `watchlist_monthly_returns`, `CopyWatchlistToAnalysis`, promoción `src/ui/components/domain/historical/`) y `Spec 16` (`Backup v4`).
- **Objetivo:** Entregar un flujo **bajo demanda en 2 fases (Consultar y previsualizar → Seleccionar e integrar)** conectado a **`yahoo-finance2@^4.1.0`** desde el backend Node/Hono, para importar históricos anuales, mensuales y actualizaciones mensuales periódicas en **Análisis** y **Watchlist**:
  1. **Separación limpia de ISIN y Ticker Yahoo Finance (`yahoo_ticker`):**
     - Columna aditiva opcional `yahoo_ticker TEXT` en `vehicles`, `analysis_instruments` y `watchlist_instruments`.
     - Al dar de alta o editar un vehículo de inversión (o instrumento de Análisis/Watchlist), el usuario puede registrar tanto el **ISIN** como el **Ticker Yahoo Finance** (`VWCE.DE`, `0P00000RQC.F`, `^GSPC`, etc.). En tablas sigue viéndose únicamente el ISIN; el ticker aparece en edición, detalle y en el modal de Yahoo Finance.
     - Al crear un instrumento en Análisis vinculado a un vehículo de Cartera (o al copiar desde Watchlist con `CopyWatchlistToAnalysis`), se pre-rellena/propaga automáticamente `yahooTicker` si existe.
  2. **Adaptador `yahoo-finance2` v4.1.0 aislado tras puerto hexagonal (`MarketDataProvider`):**
     - Uso exclusivo en `src/infrastructure/market-data/` instanciando `new YahooFinance()` y consultando `chart(symbol, { period1, period2, interval: "1d" })` (sin usar el método deprecado `historical()`).
     - Extracción determinista en dominio (`MarketHistoryAggregator`) del **último día hábil con cotización válida** de cada mes (`YYYY-MM`) o año (`YYYY`), usando `adjclose` (*Total Return*, con fallback a `close`) y derivando `% var.` con `ReturnMath.deriveReturnBpsFromPrices()` en `BigInt`.
     - Sustituible por `FakeMarketDataProvider` en Vitest y Playwright E2E (`CIERRE_FAKE_MARKET_DATA=true`) para garantizar `pnpm verify` 100 % determinista y sin red externa.
  3. **Carga histórica por rango (Anual o Mensual) + Actualización mensual en lote (`YYYY-MM`):**
     - **Histórico por rango:** disponible únicamente para instrumentos existentes en Análisis o Watchlist. Respeta el almacenamiento híbrido actual: el modo **Mensual** persiste en `*_monthly_returns` (`close_price` + `return_bps`) y el modo **Anual** persiste en `*_annual_returns` (`return_bps`), preservando instrumentos solo anuales, solo mensuales o híbridos bajo la Regla 2B.
     - **Actualización mensual (`YYYY-MM`):** consulta en lote múltiples instrumentos de Análisis y/o Watchlist con **deduplicación por ticker** (1 sola petición a Yahoo si el mismo ticker está en ambos módulos) y aislamiento de errores fila a fila.
     - **Selección fila a fila y resolución explícita de conflictos:** el usuario visualiza siempre la divisa devuelta por Yahoo (alerta amarilla no bloqueante si ≠ `EUR`), el dato actual en BD + su origen cuando exista conflicto, y marca/desmarca exactamente las filas que desea integrar antes de confirmar la escritura atómica en `UnitOfWork`.
  4. **Trazabilidad `ReturnSource`, Backup JSON `schemaVersion: 5`, Demo y `sample-data`:**
     - Ampliación de `ReturnSource` con `"yahoo_finance"` (etiqueta UI `Yahoo Finance`).
     - Evolución de Backup JSON a `schemaVersion: 5` (16 tablas, añadiendo `yahooTicker` en `vehicles`, `analysisInstruments` y `watchlistInstruments`) manteniendo retrocompatibilidad total con `v1`, `v2`, `v3` y `v4`.
- **Fuera de alcance:** actualización automática en segundo plano / polling en tiempo real, modificación de `vehicles.infoUnitPriceCents` o `valuations` (patrimonio personal 100 % aislado), conversión automática de divisas (moneda única `EUR`), buscador remoto de tickers por texto libre en Yahoo o nuevas métricas analíticas (Drawdown / detección de regímenes, reservadas para una futura Spec independiente).

---

## 2. Reglas de negocio e invariantes

1. **Aislamiento patrimonial estricto (continuidad ADR-08 / ADR-09):**
   - Los endpoints `/api/market-data/yahoo/*` **nunca** escriben ni modifican `accounts`, `monthly_flows`, `vehicles.initialValueCents`, `valuations`, `capital_transactions`, `annual_goals` ni `bucket_targets`.
   - Únicamente escriben en `instrument_annual_returns`, `instrument_monthly_returns`, `watchlist_annual_returns`, `watchlist_monthly_returns` y, solo si el usuario activa `saveYahooTicker`, en la columna de metadato `yahoo_ticker` de `analysis_instruments` o `watchlist_instruments`.
   - El instrumento semilla `MSCI World EUR` (`isBenchmark = true`) **puede** actualizarse desde Yahoo si el usuario le indica un ticker, protegido exactamente igual por la vista previa de conflictos (nunca se sobrescribe `system_seed` sin selección/confirmación explícita del usuario).

2. **Validación estricta de `yahooTicker` (OWASP anti-SSRF / inyección):**
   - `YahooTickerSchema`: cadena recortada y normalizada a mayúsculas, longitud `1..24`, patrón estricto `/^[A-Z0-9^][A-Z0-9.\-=^]{0,23}$/`.
   - Rechaza explícitamente `/`, `\`, `?`, `#`, `@`, `:`, espacios y caracteres de control (`400 VALIDATION_ERROR`).
   - Ejemplos válidos: `VWCE.DE`, `IWDA.AS`, `0P00000RQC.F`, `0P000185P2.F`, `^GSPC`, `BRK-B`, `EURUSD=X`.

3. **Obtención de datos con `yahoo-finance2` v4.1.0 (`YahooFinanceMarketDataProvider`):**
   - Se instancia el cliente (`new YahooFinance()`) dentro del adaptador (nunca en `domain/` ni `application/`).
   - Se invoca siempre `chart(symbol, { period1, period2, interval: "1d" })` con timeout explícito (`15_000 ms`).
   - Prioridad de precio por día: `adjclose` (Total Return) si es finito y `> 0`; fallback a `close` si `adjclose` es `null`/`undefined`. Se descartan puntos con precio nulo, `NaN`, no finito o `<= 0`.
   - Conversión numérica **exclusivamente en el borde de infraestructura**: cada precio numérico válido se formatea a cadena decimal positiva exacta con un máximo de `6` decimales sin ceros sobrantes a la derecha (ej. `136.42`, `48.912`, `0.000125`), cumpliendo `ClosePriceTextSchema` antes de cruzar al dominio.
   - Traducción segura de errores (sin filtrar `err.stack`, cabeceras, cookies ni URLs externas):
     - Símbolo inexistente / `404` / delisted → `ExternalMarketDataError("MARKET_DATA_NOT_FOUND", ..., 404)`.
     - Límite de peticiones / `429` → `ExternalMarketDataError("MARKET_DATA_RATE_LIMITED", ..., 429)`.
     - Timeout superado → `ExternalMarketDataError("MARKET_DATA_TIMEOUT", ..., 504)`.
     - Resto de fallos de red / esquema Yahoo → `ExternalMarketDataError("MARKET_DATA_UNAVAILABLE", ..., 502)`.

4. **Regla del «último día con registro del mes» y cálculo de variaciones (`MarketHistoryAggregator`):**
   - **Mensual (rango `fromMonth..toMonth` o mes concreto `yearMonth`):**
     - Ventana de consulta a Yahoo con *lookback* automático: se pide desde el día `1` del **mes inmediatamente anterior** a `fromMonth` (para obtener el precio de cierre ancla y poder derivar `% var.` del primer mes solicitado) hasta el último día natural de `toMonth` (o la fecha actual del `Clock` si `toMonth` es el mes en curso; se rechazan meses futuros posteriores a `clock.currentYearMonth()` con `ValidationError 400`).
     - Para cada `YYYY-MM`, se agrupan los registros diarios y se selecciona **estrictamente el registro de fecha máxima (`lastTradingDate`)** con precio válido dentro de ese `YYYY-MM`.
     - Cálculo de `returnBps`: usando `ReturnMath.deriveReturnBpsFromPrices(previousClosePrice, currentClosePrice)` en `BigInt`. Como `previousClosePrice` se usa el cierre del mes inmediatamente anterior en la serie de Yahoo; si no hubiese dato en Yahoo para el mes anterior, se usa como respaldo el `close_price` guardado en BD para `yearMonth - 1` (si existe). Si tampoco existe, `returnBps = null` (el mes sigue siendo importable con su `closePrice`).
     - Si `yearMonth === clock.currentYearMonth()`, se marca `isPartialPeriod = true` (badge UI `En curso`).
   - **Anual (rango `fromYear..toYear`):**
     - Se valida `fromYear <= toYear`, rango máximo `50` años (`toYear - fromYear + 1 <= 50`) y `toYear <= clock.currentYearMonth().year`.
     - Ventana de consulta con *lookback* automático: se pide desde `YYYY-12-01` del año `fromYear - 1` hasta `toYear-12-31` (o fecha actual si `toYear` es el año en curso).
     - Para cada año `Y`, se selecciona el **último día hábil con cotización válida del año `Y`** (`lastTradingDate` máxima del año `Y`).
     - La rentabilidad anual de `Y` se calcula vía `ReturnMath.deriveReturnBpsFromPrices(lastCloseOfYear(Y - 1), lastCloseOfYear(Y))` en `BigInt`. Si falta cierre de `Y - 1` (por ejemplo, el fondo nació a mitad de `Y`), ese año se informa con estado `no_data` / no seleccionable para evitar porcentajes incompletos engañosos.
     - Si `Y === clock.currentYearMonth().year`, se marca `isPartialPeriod = true` (badge UI `En curso / YTD`) y `defaultSelected = false` por seguridad, permitiendo al usuario marcarlo explícitamente si desea integrarlo.

5. **Control de divisa (`EUR`):**
   - `meta.currency` se normaliza a mayúsculas (`string | null`, ej. `"EUR"`, `"USD"`, `"GBp"`).
   - `isNonEurCurrency = meta.currency !== null && meta.currency !== "EUR"`.
   - Si `isNonEurCurrency === true`, el backend lo señala en el DTO y la UI muestra un **aviso amarillo no bloqueante** (y en lote mensual deja esa fila desmarcada por defecto `defaultSelected = false` para evitar integraciones accidentales en otra divisa, permitiendo al usuario marcarla manualmente si así lo decide).

6. **Detección de conflictos, selección por fila y persistencia atómica (`Preview → Apply`):**
   - **Preview (sin escrituras):** cada fila se cruza contra el registro actual en BD del `userId` para ese `(instrumentId, period)`:
     - Si existe registro en BD: `hasConflict = true`, `status = "conflict"`, `existingClosePrice`, `existingReturnBps`, `existingSource`, `defaultSelected = false` (por defecto se protegen los datos existentes hasta que el usuario los marque explícitamente o pulse *Marcar todos*).
     - Si no existe registro en BD y el dato es válido: `hasConflict = false`, `status = "new"`, `defaultSelected = !isNonEurCurrency && !(granularity === "annual" && isPartialPeriod)`.
   - **Apply (escritura atómica en `UnitOfWork`):**
     - Recibe exclusivamente las entradas seleccionadas por el usuario tras revisar la vista previa (no vuelve a llamar a Yahoo Finance, evitando desajustes WYSIWYG y límites `429`).
     - Revalida estrictamente en servidor cada entrada (`ClosePriceTextSchema`, `ReturnBpsSchema`, `YearMonthSchema` / `AnalysisYearSchema`, pertenencia de `instrumentId` al `userId` autenticado, al menos `closePrice` o `returnBps` no nulo en mensual).
     - Fuerza siempre `source = "yahoo_finance"` en servidor (ignora cualquier origen externo).
     - En modo **Histórico por rango**, si el usuario solicita `replaceAll: true`, borra primero la serie de esa granularidad (`annual` o `monthly`) para ese instrumento y luego inserta las filas seleccionadas, todo dentro de la misma transacción `UnitOfWork`.
     - En modo **Actualización mensual (lote)**:
       - `PreviewYahooMonthlyBatch` acepta entre `1` y `50` ítems (`analysis` y/o `watchlist`), **deduplica las consultas a Yahoo por `yahooTicker`** (1 única petición por ticker distinto) y aísla errores por ticker para que un fallo en un fondo no aborte el resto del lote.
       - `ApplyYahooMonthlyBatch` ejecuta todos los upserts (tanto en `instrument_monthly_returns` como en `watchlist_monthly_returns`) y la actualización opcional de `yahoo_ticker` dentro de **una única transacción `UnitOfWork`**.

7. **Precisión numérica, `userId`, OWASP y `check-guardrails.mjs`:**
   - **Cero columnas `REAL`, cero `parseFloat(` en `src/domain/`, cero `Date.now()` / `new Date()` en `domain/` y `application/`** (uso obligatorio de `Clock`).
   - Todas las rutas `/api/market-data/*` pasan por `secureHeaders` (CSP `connect-src 'self'` intacta), validación de `Host`, `Origin` + `X-Cierre-Client: web`, `sessionAuthMiddleware` (`c.get("userId")`) y `bodyLimit` (`1 MB`).
   - Backup JSON evoluciona a **`schemaVersion: 5`** (retrocompatible `v1 | v2 | v3 | v4 | v5`): en `v1`–`v4`, `yahooTicker` se hidrata a `null`; en `v5`, se exporta y valida `yahooTicker` con `YahooTickerSchema.nullable()` en `vehicles`, `analysisInstruments` y `watchlistInstruments`, y `ReturnSourceSchema` acepta `"yahoo_finance"`.

---

## 3. Esquema SQLite y Contratos Compartidos

### 3.1 Cambios en `src/infrastructure/persistence/drizzle/schema.ts` (+ migración Drizzle `0006_*`)

1. **`vehicles`:** añadir `yahooTicker: text("yahoo_ticker")` (nullable).
2. **`analysis_instruments`:** añadir `yahooTicker: text("yahoo_ticker")` (nullable).
3. **`watchlist_instruments`:** añadir `yahooTicker: text("yahoo_ticker")` (nullable).

*(No se crean tablas nuevas; se mantienen las 16 tablas actuales y la migración SQLite es 100 % aditiva sin pérdida de datos).*

### 3.2 Ampliación de `src/shared/contracts/enums.contract.ts`

```ts
export const ReturnSourceSchema = z.enum([
  "manual",
  "csv",
  "system_seed",
  "yahoo_finance",
]);
export type ReturnSource = z.infer<typeof ReturnSourceSchema>;

export const MarketDataScopeSchema = z.enum(["analysis", "watchlist"]);
export type MarketDataScope = z.infer<typeof MarketDataScopeSchema>;

export const MarketDataGranularitySchema = z.enum(["monthly", "annual"]);
export type MarketDataGranularity = z.infer<typeof MarketDataGranularitySchema>;

export const MarketDataPreviewRowStatusSchema = z.enum([
  "new",
  "conflict",
  "no_data",
  "error",
]);
export type MarketDataPreviewRowStatus = z.infer<
  typeof MarketDataPreviewRowStatusSchema
>;
```

### 3.3 Nuevo contrato `src/shared/contracts/market-data.contract.ts`

```ts
import { z } from "zod";
import { IsoDateSchema, YearMonthSchema } from "./common.contract";
import {
  MarketDataGranularitySchema,
  MarketDataPreviewRowStatusSchema,
  MarketDataScopeSchema,
  ReturnSourceSchema,
} from "./enums.contract";
import {
  AnalysisYearSchema,
  ClosePriceTextSchema,
  ReturnBpsSchema,
} from "./instruments.contract";

export const YAHOO_TICKER_REGEX = /^[A-Z0-9^][A-Z0-9.\-=^]{0,23}$/;

export const YahooTickerSchema = z
  .string()
  .trim()
  .min(1, "El ticker de Yahoo Finance es obligatorio")
  .max(24, "Máximo 24 caracteres")
  .transform((value) => value.toUpperCase())
  .refine(
    (value) => YAHOO_TICKER_REGEX.test(value),
    "Formato de ticker Yahoo no válido (usa letras, números y . - = ^, ej. VWCE.DE o 0P00000RQC.F)",
  );

export const OptionalYahooTickerInputSchema = z
  .string()
  .trim()
  .max(24, "Máximo 24 caracteres")
  .nullable()
  .optional()
  .transform((value) => {
    if (value === undefined) {
      return undefined;
    }
    if (value === null || value === "") {
      return null;
    }
    return value.toUpperCase();
  })
  .refine(
    (value) =>
      value === undefined || value === null || YAHOO_TICKER_REGEX.test(value),
    "Formato de ticker Yahoo no válido (ej. VWCE.DE o 0P00000RQC.F)",
  );

export const YahooSymbolMetaSchema = z.object({
  symbol: z.string().min(1),
  shortName: z.string().nullable(),
  exchangeName: z.string().nullable(),
  currency: z.string().nullable(),
  isNonEurCurrency: z.boolean(),
});

export type YahooSymbolMetaDto = z.infer<typeof YahooSymbolMetaSchema>;

export const PreviewYahooRangeInputSchema = z.discriminatedUnion("granularity", [
  z
    .object({
      scope: MarketDataScopeSchema,
      instrumentId: z.string().uuid("Identificador de instrumento no válido"),
      yahooTicker: YahooTickerSchema,
      granularity: z.literal("monthly"),
      fromMonth: YearMonthSchema,
      toMonth: YearMonthSchema,
    })
    .refine((data) => data.fromMonth <= data.toMonth, {
      message: "El mes inicial no puede ser posterior al mes final",
      path: ["fromMonth"],
    }),
  z
    .object({
      scope: MarketDataScopeSchema,
      instrumentId: z.string().uuid("Identificador de instrumento no válido"),
      yahooTicker: YahooTickerSchema,
      granularity: z.literal("annual"),
      fromYear: AnalysisYearSchema,
      toYear: AnalysisYearSchema,
    })
    .refine((data) => data.fromYear <= data.toYear, {
      message: "El año inicial no puede ser posterior al año final",
      path: ["fromYear"],
    })
    .refine((data) => data.toYear - data.fromYear + 1 <= 50, {
      message: "El rango máximo por consulta es de 50 años",
      path: ["toYear"],
    }),
]);

export type PreviewYahooRangeInput = z.input<typeof PreviewYahooRangeInputSchema>;
export type ParsedPreviewYahooRangeInput = z.output<
  typeof PreviewYahooRangeInputSchema
>;

export const YahooRangePreviewRowSchema = z.object({
  period: z.string().min(4), // "YYYY-MM" en mensual o "YYYY" en anual
  lastTradingDate: IsoDateSchema.nullable(),
  closePrice: ClosePriceTextSchema.nullable(),
  returnBps: ReturnBpsSchema.nullable(),
  isPartialPeriod: z.boolean(),
  status: MarketDataPreviewRowStatusSchema,
  hasConflict: z.boolean(),
  existingClosePrice: ClosePriceTextSchema.nullable(),
  existingReturnBps: ReturnBpsSchema.nullable(),
  existingSource: ReturnSourceSchema.nullable(),
  defaultSelected: z.boolean(),
  selectable: z.boolean(),
  message: z.string().nullable(),
});

export type YahooRangePreviewRowDto = z.infer<typeof YahooRangePreviewRowSchema>;

export const PreviewYahooRangeResponseSchema = z.object({
  scope: MarketDataScopeSchema,
  instrumentId: z.string().uuid(),
  instrumentName: z.string().min(1),
  granularity: MarketDataGranularitySchema,
  meta: YahooSymbolMetaSchema,
  warnings: z.array(z.string()),
  totalCount: z.number().int().min(0),
  newCount: z.number().int().min(0),
  conflictCount: z.number().int().min(0),
  partialCount: z.number().int().min(0),
  rows: z.array(YahooRangePreviewRowSchema),
});

export type PreviewYahooRangeResponseDto = z.infer<
  typeof PreviewYahooRangeResponseSchema
>;

export const ApplyYahooRangeInputSchema = z.discriminatedUnion("granularity", [
  z.object({
    scope: MarketDataScopeSchema,
    instrumentId: z.string().uuid("Identificador de instrumento no válido"),
    yahooTicker: YahooTickerSchema,
    saveYahooTicker: z.boolean().default(true),
    granularity: z.literal("monthly"),
    replaceAll: z.boolean().default(false),
    entries: z
      .array(
        z
          .object({
            yearMonth: YearMonthSchema,
            closePrice: ClosePriceTextSchema.nullable(),
            returnBps: ReturnBpsSchema.nullable(),
          })
          .refine(
            (item) => item.closePrice !== null || item.returnBps !== null,
            "Cada mes debe incluir precio de cierre o variación (%)",
          ),
      )
      .min(1, "Selecciona al menos un registro para integrar")
      .max(600),
  }),
  z.object({
    scope: MarketDataScopeSchema,
    instrumentId: z.string().uuid("Identificador de instrumento no válido"),
    yahooTicker: YahooTickerSchema,
    saveYahooTicker: z.boolean().default(true),
    granularity: z.literal("annual"),
    replaceAll: z.boolean().default(false),
    entries: z
      .array(
        z.object({
          year: AnalysisYearSchema,
          returnBps: ReturnBpsSchema,
        }),
      )
      .min(1, "Selecciona al menos un año para integrar")
      .max(50),
  }),
]);

export type ApplyYahooRangeInput = z.input<typeof ApplyYahooRangeInputSchema>;
export type ParsedApplyYahooRangeInput = z.output<
  typeof ApplyYahooRangeInputSchema
>;

export const ApplyYahooRangeResponseSchema = z.object({
  scope: MarketDataScopeSchema,
  instrumentId: z.string().uuid(),
  granularity: MarketDataGranularitySchema,
  importedCount: z.number().int().min(0),
  overwrittenCount: z.number().int().min(0),
  tickerSaved: z.boolean(),
});

export type ApplyYahooRangeResponseDto = z.infer<
  typeof ApplyYahooRangeResponseSchema
>;

export const PreviewYahooMonthlyBatchItemInputSchema = z.object({
  scope: MarketDataScopeSchema,
  instrumentId: z.string().uuid("Identificador de instrumento no válido"),
  yahooTicker: YahooTickerSchema,
});

export const PreviewYahooMonthlyBatchInputSchema = z.object({
  yearMonth: YearMonthSchema,
  items: z
    .array(PreviewYahooMonthlyBatchItemInputSchema)
    .min(1, "Selecciona al menos un instrumento con ticker para consultar")
    .max(50, "Máximo 50 instrumentos por consulta en lote"),
});

export type PreviewYahooMonthlyBatchInput = z.input<
  typeof PreviewYahooMonthlyBatchInputSchema
>;
export type ParsedPreviewYahooMonthlyBatchInput = z.output<
  typeof PreviewYahooMonthlyBatchInputSchema
>;

export const YahooMonthlyBatchPreviewRowSchema = z.object({
  scope: MarketDataScopeSchema,
  instrumentId: z.string().uuid(),
  instrumentName: z.string().min(1),
  instrumentIsin: z.string().nullable(),
  yahooTicker: z.string().min(1),
  tickerChanged: z.boolean(),
  yearMonth: YearMonthSchema,
  lastTradingDate: IsoDateSchema.nullable(),
  closePrice: ClosePriceTextSchema.nullable(),
  returnBps: ReturnBpsSchema.nullable(),
  currency: z.string().nullable(),
  isNonEurCurrency: z.boolean(),
  isPartialPeriod: z.boolean(),
  status: MarketDataPreviewRowStatusSchema,
  hasConflict: z.boolean(),
  existingClosePrice: ClosePriceTextSchema.nullable(),
  existingReturnBps: ReturnBpsSchema.nullable(),
  existingSource: ReturnSourceSchema.nullable(),
  defaultSelected: z.boolean(),
  selectable: z.boolean(),
  errorMessage: z.string().nullable(),
});

export type YahooMonthlyBatchPreviewRowDto = z.infer<
  typeof YahooMonthlyBatchPreviewRowSchema
>;

export const PreviewYahooMonthlyBatchResponseSchema = z.object({
  yearMonth: YearMonthSchema,
  isPartialPeriod: z.boolean(),
  nonEurCount: z.number().int().min(0),
  newCount: z.number().int().min(0),
  conflictCount: z.number().int().min(0),
  errorCount: z.number().int().min(0),
  rows: z.array(YahooMonthlyBatchPreviewRowSchema),
});

export type PreviewYahooMonthlyBatchResponseDto = z.infer<
  typeof PreviewYahooMonthlyBatchResponseSchema
>;

export const ApplyYahooMonthlyBatchItemInputSchema = z
  .object({
    scope: MarketDataScopeSchema,
    instrumentId: z.string().uuid("Identificador de instrumento no válido"),
    yahooTicker: YahooTickerSchema,
    closePrice: ClosePriceTextSchema.nullable(),
    returnBps: ReturnBpsSchema.nullable(),
  })
  .refine(
    (item) => item.closePrice !== null || item.returnBps !== null,
    "Cada registro debe incluir precio de cierre o variación (%)",
  );

export const ApplyYahooMonthlyBatchInputSchema = z.object({
  yearMonth: YearMonthSchema,
  saveYahooTickers: z.boolean().default(true),
  items: z
    .array(ApplyYahooMonthlyBatchItemInputSchema)
    .min(1, "Selecciona al menos un instrumento para integrar")
    .max(50, "Máximo 50 instrumentos por operación"),
});

export type ApplyYahooMonthlyBatchInput = z.input<
  typeof ApplyYahooMonthlyBatchInputSchema
>;
export type ParsedApplyYahooMonthlyBatchInput = z.output<
  typeof ApplyYahooMonthlyBatchInputSchema
>;

export const ApplyYahooMonthlyBatchResponseSchema = z.object({
  yearMonth: YearMonthSchema,
  analysisImportedCount: z.number().int().min(0),
  watchlistImportedCount: z.number().int().min(0),
  overwrittenCount: z.number().int().min(0),
  tickersSavedCount: z.number().int().min(0),
});

export type ApplyYahooMonthlyBatchResponseDto = z.infer<
  typeof ApplyYahooMonthlyBatchResponseSchema
>;
```

### 3.4 Ampliación de contratos existentes

- **`vehicles.contract.ts`:** añadir `yahooTicker: z.string().max(24).nullable()` en `VehicleDtoSchema`, y `yahooTicker: OptionalYahooTickerInputSchema` en `CreateVehicleInputSchema` (default `null`) y `UpdateVehicleInputSchema`.
- **`instruments.contract.ts`:** añadir `yahooTicker: z.string().max(24).nullable()` en `AnalysisInstrumentDtoSchema`, y `yahooTicker: OptionalYahooTickerInputSchema` en `CreateAnalysisInstrumentInputSchema` y `UpdateAnalysisInstrumentInputSchema`.
- **`watchlist.contract.ts`:** añadir `yahooTicker: z.string().max(24).nullable()` en `WatchlistInstrumentDtoSchema`, y `yahooTicker: OptionalYahooTickerInputSchema` en `CreateWatchlistInstrumentInputSchema` y `UpdateWatchlistInstrumentInputSchema`.
- **`backup.contract.ts`:** añadir `BackupVehicleV5Schema`, `BackupAnalysisInstrumentV5Schema`, `BackupWatchlistInstrumentV5Schema` (con `yahooTicker: YahooTickerSchema.nullable()`) y `BackupFileV5Schema` (`schemaVersion: z.literal(5)`), actualizando `BackupFileSchema` a la unión discriminada `v1 | v2 | v3 | v4 | v5`.

---

## 4. Plan por sesiones (`S41`–`S43`)

### Sesión `S41` — Backend A1: Esquema `yahoo_ticker`, Dominio `MarketHistoryAggregator` y Adaptador `yahoo-finance2` v4.1.0
- **Dependencia:** instalar `yahoo-finance2@^4.1.0` (`pnpm add yahoo-finance2`).
- **Shared:** ampliar `enums.contract.ts` (`"yahoo_finance"`, `MarketDataScope`, `MarketDataGranularity`, `MarketDataPreviewRowStatus`), crear `market-data.contract.ts` y ampliar `vehicles.contract.ts`, `instruments.contract.ts` y `watchlist.contract.ts` con `yahooTicker`.
- **Domain:**
  - Añadir `ExternalMarketDataError` en `DomainError.ts`.
  - Crear puerto `async` `src/domain/ports/MarketDataProvider.ts` (`fetchDailySeries(query): Promise<MarketDailySeries>`).
  - Actualizar entidades `Vehicle`, `AnalysisInstrument` y `WatchlistInstrument` con `yahooTicker: string | null`.
  - Implementar servicio puro `src/domain/services/MarketHistoryAggregator.ts` (extracción del último día hábil por mes/año, cálculo `BigInt` con `ReturnMath`, marcas `isPartialPeriod`, `isNonEurCurrency` y cruce con registros existentes en BD para detección exacta de conflictos).
- **Infrastructure:**
  - Añadir columna `yahoo_ticker` en `vehicles`, `analysis_instruments` y `watchlist_instruments` en `schema.ts` y generar migración Drizzle `0006_*`.
  - Actualizar mappers/repositorios de `vehicles`, `analysis_instruments`, `watchlist_instruments` y los casos de uso CRUD + `PortfolioCalculator.buildVehicleDto` + `CopyWatchlistToAnalysis` para propagar `yahooTicker`.
  - Implementar `src/infrastructure/market-data/YahooFinanceMarketDataProvider.ts` (`new YahooFinance()` + `.chart(symbol, { period1, period2, interval: "1d" })`, normalización de `adjclose`/`close` a texto decimal `<= 6` decimales, timeout `15 s` y mapeo seguro de errores) y `src/infrastructure/market-data/FakeMarketDataProvider.ts`.

### Sesión `S42` — Backend A2: Casos de Uso Market Data, API `/api/market-data`, Backup `schemaVersion: 5`, Demo y `sample-data`
- **Application (`src/application/use-cases/market-data/`):**
  - `PreviewYahooHistoricalRange`: valida instrumento y pertenencia `userId`, resuelve ventana con *lookback*, invoca `MarketDataProvider`, ejecuta `MarketHistoryAggregator` y enriquece con conflictos de BD.
  - `ApplyYahooHistoricalRange`: valida entradas seleccionadas, fuerza `source = "yahoo_finance"`, aplica atómicamente en `UnitOfWork` (soportando `replaceAll` y `saveYahooTicker`).
  - `PreviewYahooMonthlyBatch`: valida hasta 50 ítems, deduplica llamadas por ticker, consulta secuencialmente aislando errores por símbolo y cruza contra BD (incluyendo cierre del mes anterior en BD como respaldo de ancla).
  - `ApplyYahooMonthlyBatch`: persiste atómicamente en `UnitOfWork` todos los registros seleccionados entre Análisis y Watchlist + guardado opcional de tickers modificados.
- **Infrastructure HTTP + DI:**
  - Mapear `ExternalMarketDataError` en `error-handler.ts` (`404`, `429`, `502`, `504`).
  - Crear `src/infrastructure/http/routes/market-data.routes.ts` y montarla en `server.ts` bajo `/api/market-data`:
    - `POST /api/market-data/yahoo/range/preview`
    - `POST /api/market-data/yahoo/range/apply`
    - `POST /api/market-data/yahoo/monthly-batch/preview`
    - `POST /api/market-data/yahoo/monthly-batch/apply`
  - Registrar casos de uso y `marketDataProvider` en `container.ts` (inyectando `FakeMarketDataProvider` cuando `process.env.CIERRE_FAKE_MARKET_DATA === "true"`).
- **Backup `schemaVersion: 5`, Demo y `sample-data`:**
  - Actualizar `backup.contract.ts`, `BackupIntegrityValidator`, `ExportBackupJson`, `PreviewBackupImport`, `ImportBackupJson` (retrocompatible `v1`/`v2`/`v3`/`v4`/`v5`) y `DemoDataBuilder`.
  - Sincronizar de forma incremental `scripts/generate-test-backup-5y.mjs` y `scripts/validate-test-backup-5y.ts`, regenerar `data/synthetic-5y.backup.json` y `docs/sample-data/synthetic-5y.backup.json` (`pnpm run sample-data:generate`) y validar (`pnpm run sample-data:validate`).

### Sesión `S43` — Frontend B + `Doc-Sync` + E2E Playwright
- **ISIN en tablas + Ticker Yahoo en Formularios y Detalles:**
  - `VehicleDrawer.tsx` y `VehicleDetailPage.tsx`: campo **ISIN** + nuevo campo opcional **Ticker Yahoo Finance** (`yahooTicker`) en alta/edición y cabecera de detalle (`/portfolio/:id`), manteniendo **solo ISIN** en la tabla de `/portfolio`.
  - `InstrumentFormDrawer.tsx` e `InstrumentDetailPage.tsx`: campo **Ticker Yahoo Finance** auto-rellenado desde el vehículo vinculado y visible en `/analysis/:id`, manteniendo **solo ISIN** en la tabla de `/analysis`.
  - `WatchlistFormDrawer.tsx`, `WatchlistDossierCard.tsx` y `historical-utils.ts`: campo **Ticker Yahoo Finance** en formulario y dossier `/watchlist/:id`, asegurando que `getInstrumentIdentifierText` priorice mostrar solo el **ISIN** en tablas (sin exponer `yahooTicker`) y añadiendo `yahoo_finance: "Yahoo Finance"` en `RETURN_SOURCE_LABELS`.
- **API Client + Modal Compartido (Nivel 2b):**
  - Crear `src/ui/api/market-data.api.ts` con hooks TanStack Query e invalidación cruzada de `instruments` y `watchlist`.
  - Crear `src/ui/components/domain/historical/YahooMarketDataDialog.tsx` fiel a `17-yahoo-range-import.png` y `18-yahoo-monthly-batch.png` (2 pestañas, selección fila a fila, comparación con dato actual en BD, alertas de divisa ≠ `EUR`, edición inline de ticker en lote mensual y los 4 estados obligatorios: Loading skeletons, Empty, Error + Reintentar, Validación Zod).
  - Añadir botón **`Importar Yahoo`** / **`Yahoo Finance`** junto a `Importar CSV` en `AnalysisPage.tsx`, `InstrumentDetailPage.tsx`, `WatchlistPage.tsx` y `WatchlistDetailPage.tsx`.
- **`Doc-Sync` y E2E Playwright:**
  - Actualizar `docs/blueprint.md` (Spec 17, `S41`–`S43`, columna `yahoo_ticker`, enum `ReturnSource`, endpoints `/api/market-data/*`, `schemaVersion: 5`), `docs/architecture.md` (**ADR-11**), `docs/design/design.md` (capturas `17`–`18` y `YahooMarketDataDialog` en §8.2) y `README.md` (§3 alcance bajo demanda).
  - Activar `CIERRE_FAKE_MARKET_DATA=true` en `scripts/run-e2e.mjs` y crear `e2e/yahoo-market-data.spec.ts`.

---

## 5. Plan TDD

- **Unitarios (`shared/` + `domain/` + adaptador Yahoo):**
  - `YahooTickerSchema`: acepta `VWCE.DE`, `0P00000RQC.F`, `^GSPC`, `BRK-B`; rechaza URLs, `/`, `?`, `@`, espacios, >24 chars y cadenas vacías.
  - `MarketHistoryAggregator`:
    - Selección exacta del **último día hábil con cotización** en meses con fin de semana o festivos de fin de mes (ej. 28 feb, 29 ago, 30 dic).
    - Derivación `BigInt` de `returnBps` usando ancla del mes/año anterior de Yahoo y fallback a cierre previo en BD.
    - Detección de periodo abierto (`isPartialPeriod`) mediante `FakeClock` (rechazo de meses/años futuros).
    - Generación exacta de conflictos (`existingClosePrice`, `existingReturnBps`, `existingSource`, `defaultSelected = false`) y aviso `isNonEurCurrency` cuando `currency !== "EUR"`.
  - `YahooFinanceMarketDataProvider`:
    - Uso de `adjclose` con fallback a `close`, descarte de puntos nulos/no positivos, normalización a `TEXT <= 6` decimales sin `parseFloat` en dominio.
    - Timeout (`504`), símbolo inexistente (`404`), rate-limit (`429`) y fallo genérico (`502`) sin fugas de stack ni datos internos.
  - `BackupIntegrityValidator`: retrocompatibilidad `v1`/`v2`/`v3`/`v4` (`yahooTicker = null`) y validación estricta `v5` (incluyendo `ReturnSource = "yahoo_finance"` y formato `YahooTickerSchema`).
- **Integración SQLite `:memory:` (con migraciones reales Drizzle `0000`–`0006`):**
  - CRUD de `vehicles`, `analysis_instruments` y `watchlist_instruments` con `yahooTicker` + propagación en `CopyWatchlistToAnalysis`.
  - `PreviewYahooHistoricalRange` y `ApplyYahooHistoricalRange` (mensual y anual, selección parcial de filas, sobrescritura selectiva de conflictos, `replaceAll`, guardado de `yahooTicker`, aislamiento `userId` y verificación de que `vehicles.valuations` permanece intacto).
  - `PreviewYahooMonthlyBatch` y `ApplyYahooMonthlyBatch` (deduplicación de llamadas por ticker entre Análisis y Watchlist, fallo aislado de 1 ticker sin romper el resto, transacción atómica `UnitOfWork` con rollback ante fallo).
  - Seguridad HTTP sobre `/api/market-data/*` (401 sin cookie, 403 sin `X-Cierre-Client: web` o `Host` inválido, 400 ante ticker malicioso anti-SSRF, 404/429/502/504 bien formateados con `ApiErrorSchema`).
  - Backup `v1`–`v5` roundtrip, `LoadDemoData` y `ResetAppData`.
- **UI (Vitest + Testing Library) y E2E (Playwright):**
  - `VehicleDrawer`, `InstrumentFormDrawer` y `WatchlistFormDrawer`: validación y guardado de `yahooTicker` junto a ISIN.
  - `YahooMarketDataDialog`: ambas pestañas (`Histórico por rango` y `Actualización mensual (lote)`), aviso amarillo de divisa ≠ `EUR`, renderizado de conflictos (`Dato actual en BD`), selección/deselección por fila, acciones rápidas (`Solo nuevos`, `Marcar todos`, `Desmarcar`), edición inline de ticker y manejo de error + reintentar.
  - `e2e/yahoo-market-data.spec.ts` sobre build compilado real (`dist/server/entry.js` + `dist/web` con `CIERRE_FAKE_MARKET_DATA=true`): alta de vehículo con ISIN + Ticker Yahoo (comprobando que la tabla solo muestra ISIN y el detalle muestra Ticker), importación de rango con resolución de conflicto y selección parcial, actualización mensual en lote reflejada en `/analysis` y `/watchlist`, y roundtrip de Backup JSON `v5`.
