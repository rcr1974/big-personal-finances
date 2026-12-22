# Spec 14 — Watchlist de Instrumentos: Catálogo Enriquecido, Acotación de Análisis y Comparador Anual (`S32`–`S34`)

> **Sesiones asignadas:**
> - `S32` (Parte A1 — Backend Esquema Watchlist, Acotación Spec 12, Semilla MSCI World y CRUD Enriquecido): `feat(s32-spec14): esquema watchlist, acotacion analisis a cartera y catalogo watchlist`
> - `S33` (Parte A2 — Backend Motor Comparador Anual Watchlist, Filtros y Carga Batch): `feat(s33-spec14): motor comparador anual watchlist, filtros y carga por ano`
> - `S34` (Parte B — Frontend Promoción `ui/components/domain/historical/`, Ajuste `/analysis` y Pantalla `/watchlist`): `feat(s34-spec14): promocion graficas compartidas, ajuste analisis y pantalla watchlist`
> **Referencias visuales (`S34`):** `docs/design/design.md` (secciones 2, 3, 4, 5, 6, 7 y 8) + `docs/design/screens/08-instrument-analysis.png`, `docs/design/screens/11-watchlist-overview.png`, `docs/design/screens/13-watchlist-form-drawer.png`.
>
> **Nota de alcance visual:** `11-watchlist-overview.png` actúa como referencia de composición para la cabecera de Watchlist, barra de filtros (tipo, etiquetas personales, estado en Cartera), badges (`En cartera`, `#etiquetas`, `TER`), menú de fila y densidad visual. Por coherencia estricta con la Spec 12, `/watchlist` reutiliza **exactamente las mismas 2 gráficas anuales de `/analysis`** (Gráfica 5: barras comparadas hasta 5 instrumentos; Gráfica 6: líneas `% anual` / `Base 100 acumulada`) y las mismas columnas resumen (`CAGR`, `Mejor año`, `Peor año`, `% Años +`), **omitiendo** la gráfica de Drawdown, la columna `Máx. DD` y las bandas automáticas de regímenes económicos.

---

## 1. Objetivo y dependencias

- **Depende de:** `Spec 00` (seguridad OWASP, `AppShell`, componentes UI base), `Spec 01` (`DomainError`, `Clock`, `UnitOfWork`), `Spec 03` (`vehicles`), `Spec 12` (`analysis_instruments`, `ReturnMath`, `InstrumentAnalyticsCalculator`, `/analysis`) y `Spec 13` (estructura de tablas anuales/mensuales y `DemoDataBuilder`).
- **Objetivo:** Entregar el primer corte vertical completo y utilizable del módulo independiente de **Watchlist** junto con la acotación del módulo de **Análisis** a vehículos en Cartera:
  1. **Separación de responsabilidades entre Análisis (`/analysis`) y Watchlist (`/watchlist`):**
     - `/analysis` queda reservado exclusivamente al *track record* histórico puro de los **vehículos que el usuario tiene en Cartera** (`linked_vehicle_id NOT NULL` apuntando a `vehicles`) más los **índices de referencia** (`type = "index"`).
     - `/watchlist` opera sobre **tablas SQLite propias y desacopladas** (`watchlist_instruments`, `watchlist_links`, `watchlist_tags`, `watchlist_annual_returns`), permitiendo evolucionar sus metadatos cualitativos sin acoplarlos a `vehicles` ni a `analysis_instruments`.
     - Un instrumento puede coexistir en Cartera y en Watchlist a la vez: la Watchlist muestra un badge informativo **`En cartera`** si coincide por vínculo o ISIN, pero **nunca elimina automáticamente** el instrumento (el usuario decide cuándo retirarlo manualmente).
  2. **Ficha enriquecida de instrumento en Watchlist:**
     - Identificación: nombre, tipo (`fund`, `etf`, `stock`, `pension_plan`, `index`), `ISIN`, `ticker`, **ID de Morningstar**, gestora/emisor, **TER anual** en puntos básicos enteros (`ter_bps`), **benchmark de referencia** (índice del catálogo `watchlist_instruments` con `MSCI World EUR` por defecto y/o etiqueta libre), vínculo informativo opcional con `vehicles`, **descripción**, **notas personales**, **etiquetas personales** (`watchlist_tags`) y **enlaces a fichas externas** (`watchlist_links`: Morningstar, Finect, JustETF, folleto KID, etc., solo `https://`).
  3. **Comparador anual en `/watchlist` (`08-instrument-analysis.png` + `11-watchlist-overview.png` + `13-watchlist-form-drawer.png`):**
     - Filtros combinables: rango (`5A | 10A | Todo | Personalizado`), buscador por nombre / ISIN / ticker / Morningstar ID, filtro por tipo (`fund`, `etf`, `stock`, `pension_plan`, `index`), filtro por etiqueta personal (`tag`), filtro de estado (`Todos | En cartera | Solo seguimiento`) y toggle *"Métricas solo en años comunes"*.
     - **Mismas 2 gráficas anuales de Spec 12** (promovidas a `src/ui/components/domain/historical/`): barras comparadas (máx. 5 instrumentos, MSCI World activo por defecto) y líneas multi-instrumento (`Rentabilidad anual (%)` | `Base 100 acumulada`, `connectNulls={false}`).
     - **Tabla comparativa anual tipo Excel** (promovida a `src/ui/components/domain/historical/`): filas = instrumentos (con badges de tipo, `En cartera`, TER y etiquetas), columnas = años descendentes + resumen (`CAGR`, `Mejor año`, `Peor año`, `% Años +`), popover inline por celda y carga batch `+ Añadir año`.
     - Drawer lateral **`WatchlistFormDrawer`** (`13-watchlist-form-drawer.png`) para dar de alta y editar toda la ficha enriquecida (incluyendo chips de etiquetas y lista dinámica de enlaces `https://`).
- **Diferido a `Spec 15` (prohibido pintar controles muertos en `Spec 14`):** tabla `watchlist_monthly_returns`, pantalla de detalle `/watchlist/:id`, botón/modal `Importar CSV` en `/watchlist`, botón/modal `Copiar histórico a Análisis`, Backup `schemaVersion: 3`, datos demo de Watchlist y suite E2E `e2e/watchlist.spec.ts`.
- **Fuera de alcance:** rentabilidad personal (TWR/XIRR/DCA), descarga automática/APIs/scraping de fichas externas, clasificación automática de regímenes económicos, gráfica de Drawdown, multi-divisa (moneda única `EUR · Acumulación`).

---

## 2. Reglas de negocio e invariantes

1. **Aislamiento patrimonial y desacoplamiento físico:**
   - Las tablas `watchlist_*` **no modifican ni alimentan** ninguna de las 7 tablas patrimoniales ni sus calculadores, ni comparten filas con `analysis_instruments`.
   - `linked_vehicle_id` en `watchlist_instruments` es puramente informativo (`FK -> vehicles(id) ON DELETE SET NULL`).
2. **Acotación estricta de `/analysis` (`Spec 12`) a vehículos de Cartera + índices:**
   - Se añade el índice único `UNIQUE(user_id, linked_vehicle_id)` sobre `analysis_instruments` (SQLite permite múltiples `NULL`, por lo que los índices con `linked_vehicle_id = NULL` no colisionan, mientras que cada vehículo de `vehicles` puede tener como máximo **un** registro de análisis).
   - En `CreateAnalysisInstrument` y `UpdateAnalysisInstrument`:
     - Si `type !== "index"`: **`linkedVehicleId` es obligatorio** (`ValidationError` `400` si es `null`), debe corresponder a un vehículo existente en `vehicles` del mismo `userId` (`NotFoundError` `404`), y no puede estar ya asignado a otro instrumento de análisis (`ConflictError` `409`).
     - Si `type === "index"`: `linkedVehicleId` debe ser `null` (`ValidationError` `400` si viene informado). El usuario puede crear múltiples índices de referencia propios (p. ej. S&P 500, EuroStoxx 50) con `benchmarkKey = null` e `isBenchmark = false`; estos índices personalizados **sí pueden eliminarse**, mientras que el índice semilla del sistema (`benchmarkKey === "msci_world_eur"` / `isBenchmark === true`) permanece protegido (`ConflictError` `409`).
   - En `ListAnalysisInstruments` y `GetInstrumentComparison`: devolver únicamente instrumentos vinculados (`linkedVehicleId !== null`) e índices (`type === "index"`).
   - En `DemoDataBuilder`: los 3 instrumentos demo de `/analysis` distintos del benchmark quedan vinculados a sus respectivos vehículos demo (`fundVehicle.id`, `etfVehicle.id`, `pensionVehicle.id`).
3. **Aislamiento por usuario (`userId`), asincronía y atomicidad (`UnitOfWork`):**
   - Todas las tablas `watchlist_*`, consultas SQL y casos de uso filtran explícitamente por `user_id = userId` (`c.get("userId")`), con puertos `async`.
   - Alta y actualización de un instrumento de Watchlist (que persisten cabecera + `watchlist_links` + `watchlist_tags`), semilla de MSCI World y carga batch anual se ejecutan siempre dentro de `unitOfWork.run(async (repos) => ...)`.
4. **Precisión numérica y cumplimiento estricto de `check-guardrails.mjs`:**
   - Rentabilidades anuales en `INTEGER` (`return_bps`, rango `-10000..1000000`).
   - Comisiones TER en `INTEGER` (`ter_bps`, rango `0..10000`, p. ej. `0,12%` → `12`, `1,04%` → `104`).
   - **Cero columnas `REAL`, cero `parseFloat(` en `src/domain/`, cero `Date.now()` / `new Date()` en `domain/` y `application/`** (usar `Clock`).
   - Años sin registro se devuelven siempre como `returnBps: null` (`origin: "missing"` → `N/D`, cero interpolación).
5. **Seguridad OWASP en enlaces externos (`watchlist_links`) y texto libre:**
   - Máximo **`10` enlaces** por instrumento.
   - Toda URL se valida estrictamente con `new URL(raw)` en Zod y dominio:
     - **Protocolo permitido únicamente `https:`** (rechaza `javascript:`, `data:`, `vbscript:`, `file:`, `http:`).
     - Prohibido incluir credenciales (`url.username !== "" || url.password !== ""`), espacios o caracteres de control.
     - Longitud máxima `500` caracteres.
   - En frontend se renderizan exclusivamente como `<a href={link.url} target="_blank" rel="noopener noreferrer">` (apoyado por la cabecera global `Referrer-Policy: no-referrer` y `connect-src 'self'`). Prohibido realizar peticiones HTTP salientes o scraping desde backend o cliente.
   - `description` y `notes` son texto plano (máx. `2000` caracteres cada uno), renderizados con escape estándar de React (prohibido `dangerouslySetInnerHTML`).
6. **Etiquetas personales (`watchlist_tags`):**
   - Máximo **`15` etiquetas** por instrumento; cada etiqueta `1..40` caracteres tras `trim()` y colapso de espacios internos.
   - `normalizedTag = tag.toLocaleLowerCase("es-ES")`; unicidad por `(user_id, instrument_id, normalized_tag)` deduplicada de forma determinista al guardar.
7. **Semilla `MSCI World (EUR, Acumulación)` y múltiples benchmarks en Watchlist:**
   - `DefaultBenchmarkSeed` asegura de forma idempotente (en `UnitOfWork`) la existencia de `MSCI World (EUR, Acumulación)` (`benchmarkKey = "msci_world_eur"`, `type = "index"`, `isBenchmark = true`) con su serie `2001–2025` (`source = "system_seed"`) dentro de `watchlist_instruments` y `watchlist_annual_returns`.
   - El usuario puede crear índices adicionales (`type = "index"`, `benchmarkKey = null`, `isBenchmark = false`) y asignarlos en `benchmarkInstrumentId` a otros instrumentos de la Watchlist.
   - Regla de integridad de `benchmarkInstrumentId`: debe apuntar a un instrumento existente en `watchlist_instruments` del mismo `userId` con `type === "index"`, y no puede apuntar al propio instrumento (`ValidationError` `400`).
   - `DeleteWatchlistInstrument` bloquea (`ConflictError` `409`) el borrado del benchmark base del sistema (`benchmarkKey === "msci_world_eur"` o `isBenchmark === true`). Eliminar un índice personalizado creado por el usuario está permitido y deja `benchmark_instrument_id = NULL` (`ON DELETE SET NULL`) en los instrumentos que lo referenciaban.
8. **Detección informativa de coincidencia con Cartera (`inPortfolio`):**
   - Para cada instrumento de Watchlist (salvo `type === "index"`), el DTO calcula `inPortfolio`, `matchedVehicleId` y `matchedVehicleName`:
     1. Si `linkedVehicleId !== null` y existe ese vehículo en `vehicles` → `inPortfolio = true` con ese vehículo.
     2. Si no, si `isin !== null` y existe algún vehículo en `vehicles` cuyo `isinOrTicker` normalizado (`trim().toUpperCase()`) coincide exactamente con `isin` normalizado (priorizando vehículos activos frente a archivados) → `inPortfolio = true` con ese vehículo.
     3. En otro caso → `inPortfolio = false`, `matchedVehicleId = null`, `matchedVehicleName = null`.
9. **Generalización pura de `InstrumentAnalyticsCalculator`:**
   - Extraer interfaces estructurales puras (`ComparableInstrumentLike`, `AnnualReturnLike`, `MonthlyReturnLike`) en `src/domain/services/InstrumentAnalyticsCalculator.ts` para reutilizar exactamente el mismo cálculo de matriz anual, `Base 100`, `CAGR`, `bestYear`, `worstYear`, `positiveYearsRatio`, `onlyCommonYears` y ordenación (benchmarks primero, luego alfabético `es-ES`) tanto en `/analysis` como en `/watchlist`.
   - En `GetWatchlistComparison`, al aplicar filtros (`type`, `tag`, `portfolioFilter`): se filtran los instrumentos del catálogo que cumplan los criterios; si además existe `MSCI World` (`isBenchmark === true`) y el filtro de `type` no es excluyente o el usuario no lo ha ocultado, se conserva como referencia comparativa cuando `type` no está fijado y `tag`/`portfolioFilter` están activos (permitiendo comparar un subconjunto filtrado de fondos contra MSCI World).

---

## 3. Esquema SQLite y Contratos Compartidos

### 3.1 Nuevas tablas en `src/infrastructure/persistence/drizzle/schema.ts` (+ migración Drizzle)

1. **`watchlist_instruments`:** `id`, `user_id`, `name`, `isin`, `ticker`, `morningstar_id`, `type`, `asset_manager`, `ter_bps`, `benchmark_instrument_id` (`FK -> watchlist_instruments(id) ON DELETE SET NULL`), `benchmark_label`, `linked_vehicle_id` (`FK -> vehicles(id) ON DELETE SET NULL`), `benchmark_key`, `is_benchmark`, `description`, `notes`, `created_at`, `updated_at`. Índice único: `UNIQUE(user_id, benchmark_key)`.
2. **`watchlist_links`:** `id`, `user_id`, `instrument_id` (`FK -> watchlist_instruments(id) ON DELETE CASCADE`), `provider`, `label`, `url`, `sort_order`, `created_at`.
3. **`watchlist_tags`:** `id`, `user_id`, `instrument_id` (`FK -> watchlist_instruments(id) ON DELETE CASCADE`), `tag`, `normalized_tag`, `created_at`. Índice único: `UNIQUE(user_id, instrument_id, normalized_tag)`.
4. **`watchlist_annual_returns`:** `id`, `user_id`, `instrument_id` (`FK -> watchlist_instruments(id) ON DELETE CASCADE`), `year`, `return_bps`, `source`, `updated_at`. Índice único: `UNIQUE(user_id, instrument_id, year)`.
5. **Ajuste en `analysis_instruments`:** añadir índice único `analysis_instruments_user_linked_vehicle_idx` sobre `(user_id, linked_vehicle_id)`.

### 3.2 Ampliación de `src/shared/contracts/enums.contract.ts`

```ts
export const WatchlistLinkProviderSchema = z.enum([
  "morningstar",
  "finect",
  "justetf",
  "prospectus",
  "other",
]);
export type WatchlistLinkProvider = z.infer<typeof WatchlistLinkProviderSchema>;

export const WatchlistPortfolioFilterSchema = z.enum([
  "all",
  "in_portfolio",
  "not_in_portfolio",
]);
export type WatchlistPortfolioFilter = z.infer<
  typeof WatchlistPortfolioFilterSchema
>;
```

### 3.3 Nuevo contrato `src/shared/contracts/watchlist.contract.ts`

```ts
import { z } from "zod";
import {
  InstrumentTypeSchema,
  WatchlistLinkProviderSchema,
  WatchlistPortfolioFilterSchema,
} from "./enums.contract";
import {
  AnalysisYearSchema,
  InstrumentAnnualCellSchema,
  InstrumentComparisonSummarySchema,
  ReturnBpsSchema,
} from "./instruments.contract";

export const TerBpsSchema = z
  .number()
  .int("El TER en puntos básicos debe ser entero")
  .min(0, "El TER no puede ser negativo")
  .max(10000, "El TER no puede superar el 100,00%");

export const SafeHttpsUrlSchema = z
  .string()
  .trim()
  .min(1, "La URL es obligatoria")
  .max(500, "Máximo 500 caracteres")
  .refine((raw) => {
    if (/[\s\u0000-\u001F\u007F]/.test(raw)) {
      return false;
    }
    try {
      const parsed = new URL(raw);
      return (
        parsed.protocol === "https:" &&
        parsed.hostname.length > 0 &&
        parsed.username === "" &&
        parsed.password === ""
      );
    } catch {
      return false;
    }
  }, "Debe ser una URL válida que empiece por https://");

export const WatchlistLinkInputSchema = z.object({
  provider: WatchlistLinkProviderSchema,
  label: z.string().trim().min(1, "La etiqueta es obligatoria").max(60),
  url: SafeHttpsUrlSchema,
});

export const WatchlistLinkDtoSchema = WatchlistLinkInputSchema.extend({
  id: z.string().uuid(),
  sortOrder: z.number().int().min(0),
});

export const WatchlistTagInputSchema = z
  .string()
  .trim()
  .min(1, "La etiqueta no puede estar vacía")
  .max(40, "Máximo 40 caracteres por etiqueta")
  .transform((v) => v.replace(/\s+/g, " "));

export const WatchlistInstrumentDtoSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1).max(120),
  isin: z.string().max(20).nullable(),
  ticker: z.string().max(24).nullable(),
  morningstarId: z.string().max(32).nullable(),
  type: InstrumentTypeSchema,
  assetManager: z.string().max(100).nullable(),
  terBps: TerBpsSchema.nullable(),
  benchmarkInstrumentId: z.string().uuid().nullable(),
  benchmarkInstrumentName: z.string().nullable(),
  benchmarkLabel: z.string().max(120).nullable(),
  linkedVehicleId: z.string().uuid().nullable(),
  inPortfolio: z.boolean(),
  matchedVehicleId: z.string().uuid().nullable(),
  matchedVehicleName: z.string().nullable(),
  benchmarkKey: z.string().max(40).nullable(),
  isBenchmark: z.boolean(),
  description: z.string().max(2000).nullable(),
  notes: z.string().max(2000).nullable(),
  links: z.array(WatchlistLinkDtoSchema),
  tags: z.array(z.string()),
  annualYearsCount: z.number().int().min(0),
  monthlyRecordsCount: z.number().int().min(0),
  firstYear: AnalysisYearSchema.nullable(),
  lastYear: AnalysisYearSchema.nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export const CreateWatchlistInstrumentInputSchema = z.object({
  name: z.string().trim().min(1, "El nombre es obligatorio").max(120),
  isin: z
    .string()
    .trim()
    .max(20)
    .nullable()
    .optional()
    .transform((v) => (v === undefined || v === "" ? null : v.toUpperCase())),
  ticker: z
    .string()
    .trim()
    .max(24)
    .nullable()
    .optional()
    .transform((v) => (v === undefined || v === "" ? null : v.toUpperCase())),
  morningstarId: z
    .string()
    .trim()
    .max(32)
    .nullable()
    .optional()
    .transform((v) => (v === undefined || v === "" ? null : v.toUpperCase())),
  type: InstrumentTypeSchema,
  assetManager: z
    .string()
    .trim()
    .max(100)
    .nullable()
    .optional()
    .transform((v) => (v === undefined || v === "" ? null : v)),
  terBps: TerBpsSchema.nullable().optional().transform((v) => v ?? null),
  benchmarkInstrumentId: z
    .string()
    .uuid()
    .nullable()
    .optional()
    .transform((v) => v ?? null),
  benchmarkLabel: z
    .string()
    .trim()
    .max(120)
    .nullable()
    .optional()
    .transform((v) => (v === undefined || v === "" ? null : v)),
  linkedVehicleId: z
    .string()
    .uuid()
    .nullable()
    .optional()
    .transform((v) => v ?? null),
  description: z
    .string()
    .trim()
    .max(2000)
    .nullable()
    .optional()
    .transform((v) => (v === undefined || v === "" ? null : v)),
  notes: z
    .string()
    .trim()
    .max(2000)
    .nullable()
    .optional()
    .transform((v) => (v === undefined || v === "" ? null : v)),
  links: z.array(WatchlistLinkInputSchema).max(10, "Máximo 10 enlaces").default([]),
  tags: z.array(WatchlistTagInputSchema).max(15, "Máximo 15 etiquetas").default([]),
});

export const UpdateWatchlistInstrumentInputSchema =
  CreateWatchlistInstrumentInputSchema.partial().refine(
    (d) => Object.values(d).some((v) => v !== undefined),
    { message: "Debe indicar al menos un campo a actualizar" },
  );

export const WatchlistComparisonQuerySchema = z
  .object({
    fromYear: z.coerce.number().int().min(1900).max(2100).optional(),
    toYear: z.coerce.number().int().min(1900).max(2100).optional(),
    onlyCommonYears: z
      .enum(["true", "false"])
      .optional()
      .transform((v) => v === "true"),
    type: InstrumentTypeSchema.optional(),
    tag: z.string().trim().min(1).max(40).optional(),
    portfolioFilter: WatchlistPortfolioFilterSchema.default("all"),
  })
  .refine(
    (q) => q.fromYear === undefined || q.toYear === undefined || q.fromYear <= q.toYear,
    { message: "El año inicial no puede ser mayor que el año final", path: ["fromYear"] },
  );

export const WatchlistComparisonRowSchema = z.object({
  instrument: WatchlistInstrumentDtoSchema,
  cellsByYear: z.record(z.string(), InstrumentAnnualCellSchema),
  base100ByYear: z.record(z.string(), z.number().nullable()),
  summary: InstrumentComparisonSummarySchema,
});

export const WatchlistComparisonResponseSchema = z.object({
  years: z.array(AnalysisYearSchema),
  availableMinYear: AnalysisYearSchema.nullable(),
  availableMaxYear: AnalysisYearSchema.nullable(),
  onlyCommonYears: z.boolean(),
  commonYearsCount: z.number().int().min(0),
  availableTags: z.array(z.string()),
  rows: z.array(WatchlistComparisonRowSchema),
});
```

---

## 4. Plan por sesiones (`S32`–`S34`)

### Sesión `S32` — Backend A1: Esquema Watchlist, Acotación Spec 12, Semilla MSCI World y CRUD Enriquecido
- **Shared:** `enums.contract.ts` (`WatchlistLinkProvider`, `WatchlistPortfolioFilter`), `watchlist.contract.ts` (`SafeHttpsUrlSchema`, `TerBpsSchema`, DTOs e inputs), y ajuste de validación en `instruments.contract.ts` si aplica.
- **Domain:** entidades `WatchlistInstrument`, `WatchlistLink`, `WatchlistTag`, `WatchlistAnnualReturn`; ampliación de `DefaultBenchmarkSeed` (semilla Watchlist `MSCI World 2001–2025`); nuevos puertos en `repositories.ts` y `TransactionalRepositories` (`UnitOfWork.ts`).
- **Infrastructure:** 4 nuevas tablas `watchlist_*` + índice único `(user_id, linked_vehicle_id)` en `analysis_instruments` dentro de `schema.ts` + migración Drizzle `0003_*`; repositorios Drizzle; registro en `container.ts` y montaje `/api/watchlist` en `server.ts`.
- **Application + HTTP:**
  - Acotación de `CreateAnalysisInstrument`, `UpdateAnalysisInstrument`, `ListAnalysisInstruments`, `GetInstrumentComparison` (y `DemoDataBuilder` para `/analysis`) a vehículos de Cartera + índices (`type = "index"`).
  - `EnsureWatchlistBenchmark`, `ListWatchlistInstruments`, `CreateWatchlistInstrument`, `UpdateWatchlistInstrument`, `DeleteWatchlistInstrument` + `watchlist.routes.ts` (`GET/POST/PATCH/DELETE /api/watchlist`).

### Sesión `S33` — Backend A2: Motor Comparador Anual Watchlist, Filtros y Carga Batch
- **Domain:** generalización estructural de `InstrumentAnalyticsCalculator` (sin romper firmas existentes de Spec 12/13) para dar soporte directo a filas de Watchlist manteniendo el 100 % de las matemáticas compartidas.
- **Application + HTTP:** `UpsertWatchlistAnnualReturns`, `UpsertWatchlistAnnualReturnsByYear`, `DeleteWatchlistAnnualReturn`, `GetWatchlistComparison` (con filtros `type`, `tag`, `portfolioFilter`, `fromYear`, `toYear`, `onlyCommonYears` y `availableTags`) + rutas `GET /api/watchlist/comparison`, `PUT /api/watchlist/annual-returns/by-year`, `PUT /api/watchlist/:id/annual-returns`, `DELETE /api/watchlist/:id/annual-returns/:year`.

### Sesión `S34` — Frontend B: Promoción UI Compartida, Ajuste `/analysis` y Pantalla `/watchlist`
- **Promoción Nivel 2b (`src/ui/components/domain/historical/`):**
  - Promover desde `src/ui/features/analysis/`: `AnnualComparisonBarChart.tsx`, `AnnualComparisonLineChart.tsx`, `ComparisonExcelTable.tsx`, `AnnualCellPopover.tsx`, `AddYearBatchDrawer.tsx` y `historical-utils.ts` (admitiendo metadatos opcionales en filas de tabla como `inPortfolio`, `terBps` y `tags`).
  - Actualizar `src/ui/features/analysis/` para consumir los componentes promovidos sin duplicar código.
- **Ajuste en `/analysis`:** actualizar `InstrumentFormDrawer.tsx` para restringir el alta a **Vehículo de tu Cartera** (selector de `vehicles` sin análisis aún, pre-rellenando nombre, ISIN y tipo) o **Índice de referencia (`type = "index"`)**.
- **Navegación y API:** añadir enlace **Watchlist** (`/watchlist`, icono `Bookmark`) en `AppShell.tsx` debajo de **Análisis**, registrar ruta `/watchlist` en `App.tsx`, y crear `src/ui/api/watchlist.api.ts`.
- **Feature `src/ui/features/watchlist/`:**
  - `WatchlistPage.tsx`: cabecera (`+ Nuevo instrumento`), barra de filtros (rango `5A | 10A | Todo | Personalizado`, buscador por nombre/ISIN/ticker/Morningstar ID, pills de tipo, chips de etiquetas, filtro `Todos | En cartera | Solo seguimiento`, toggle `Métricas solo en años comunes`), **Gráfica 5 (Barras máx. 5)**, **Gráfica 6 (Líneas `%` / `Base 100`)** y **Tabla comparativa Excel** con popover inline, `+ Añadir año`, badges `En cartera` / `TER` / `#etiquetas` y menú `⋯` (`Editar ficha`, `Editar anuales`, `Eliminar de Watchlist`).
  - `WatchlistFormDrawer.tsx` (`13-watchlist-form-drawer.png`): formulario scrollable con footer sticky, `truncate` en selector de benchmark, gestión de chips de etiquetas (máx. 15) y lista dinámica de enlaces `https://` (máx. 10) con validación Zod inline.

---

## 5. Plan TDD

- **Unitarios (`shared/` + `domain/`):**
  - `SafeHttpsUrlSchema`: acepta `https://www.morningstar.es/...`, rechaza `http://`, `javascript:alert(1)`, `data:`, credenciales embebidas y > 500 chars.
  - `TerBpsSchema` y deduplicación de `watchlist_tags` (`normalizedTag` case-insensitive `es-ES`, tope 15) y tope 10 enlaces.
  - `InstrumentAnalyticsCalculator` generalizado con registros de Watchlist (`onlyCommonYears`, `Base 100` con `N/D`, orden benchmarks primero).
- **Integración SQLite `:memory:` (con migraciones reales Drizzle):**
  - Acotación de `/analysis`: crear fondo sin `linkedVehicleId` falla con `400`; duplicar `linkedVehicleId` falla con `409`; crear índice personalizado (`type = "index"`, `linkedVehicleId = null`) funciona y puede borrarse; borrar MSCI World del sistema falla con `409`.
  - Watchlist CRUD atómico con `links` y `tags`, cascada `ON DELETE CASCADE` al borrar instrumento y `ON DELETE SET NULL` al borrar índice personalizado referenciado como benchmark.
  - Detección `inPortfolio` tanto por `linkedVehicleId` como por coincidencia de `ISIN` normalizado.
  - `UpsertWatchlistAnnualReturns`, `UpsertWatchlistAnnualReturnsByYear` (con rollback real ante fallo), `DeleteWatchlistAnnualReturn` y `GetWatchlistComparison` con filtros combinados (`type`, `tag`, `portfolioFilter`).
  - Prueba explícita de que mutar Watchlist no altera `/api/dashboard` ni `/api/portfolio` ni `analysis_instruments`.
- **UI (Testing Library):**
  - `WatchlistPage` (filtros por tipo/tag/estado, 4 estados obligatorios: Loading, Empty, Error + Reintentar, Validación Zod, y reutilización de las 2 gráficas + tabla Excel).
  - `WatchlistFormDrawer` (alta/edición de etiquetas, enlaces con error inline ante `http://` o `javascript:`, validación TER).
  - `InstrumentFormDrawer` en `/analysis` (restricción a vehículos de Cartera o índices).
