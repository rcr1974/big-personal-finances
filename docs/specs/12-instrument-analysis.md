# Spec 12 — Análisis Histórico de Instrumentos: Catálogo, MSCI World y Comparador Anual (`S26`–`S28`)

> **Sesiones asignadas:**
> - `S26` (Parte A1 — Backend Persistencia, Dominio Base, MSCI World y Catálogo): `feat(s26-spec12): esquema anual, semilla msci-world y catalogo de instrumentos`
> - `S27` (Parte A2 — Backend Motor Anual, Carga Batch y Comparador): `feat(s27-spec12): motor anual bps, edicion por ano y comparador de instrumentos`
> - `S28` (Parte B — Frontend Comparador `/analysis`): `feat(s28-spec12): pantalla comparador anual, tabla excel, popover inline y graficas`
> **Referencia visual (`S28`):** `docs/design/design.md` (secciones 2, 3, 4, 5, 6, 7 y 8) + `docs/design/screens/08-instrument-analysis.png`.

---

## 1. Objetivo y dependencias

- **Depende de:** `Spec 00` (seguridad OWASP, `AppShell`, componentes UI base), `Spec 01` (`DomainError`, `Clock`, `UnitOfWork`), `Spec 03` (`vehicles` para vínculo informativo opcional), `Spec 05` (`ChartCard`, `ChartTooltip`) y `Spec 06` (`KpiCard`).
- **Objetivo:** Entregar el primer corte vertical completo y utilizable del módulo de **Análisis de instrumentos** (100 % aislado del patrimonio personal, en **EUR y Acumulación**):
  - Catálogo propio de instrumentos (`fund`, `etf`, `stock`, `pension_plan`, `index`) con vínculo informativo opcional a `vehicles`.
  - **MSCI World (EUR, Acumulación)** (`NDDUWI · Índice neto EUR`) precargado de serie (`2001–2025`), seleccionado por defecto en el comparador (deseleccionable) y mantenible manualmente para años futuros (`2026+`).
  - **Pantalla `/analysis` (`08-instrument-analysis.png`)**:
    - Filtros de rango (`5A | 10A | Todo | Personalizado`), buscador por nombre/ISIN y toggle *"Métricas solo en años comunes"*.
    - **Gráfica 5 (`Rentabilidad anual comparada`)**: barras agrupadas `%`, hasta **5 instrumentos** (`+ Elegir (x/5)`), MSCI World activo por defecto, `N/D` sin barra.
    - **Gráfica 6 (`Evolución anual multi-instrumento`)**: líneas con **todos los instrumentos seleccionados por defecto** (deseleccionables + control para volver a mostrar ocultos), toggle **`Rentabilidad anual (%)` | `Base 100 acumulada`**, `connectNulls={false}` ante `N/D`.
    - **Tabla comparativa anual tipo Excel (`Rentabilidades anuales por instrumento`)**: Filas = Instrumentos, Columnas = Años ordenados de más reciente a más antiguo + resumen (`CAGR`, `Mejor año`, `Peor año`, `% Años +`), **popover inline al hacer clic en cualquier celda de año**, botón **`+ Añadir año`** para carga batch multi-instrumento, y acciones por fila (lápiz + menú `⋯`).
- **Diferido a `Spec 13` (no pintar controles muertos en `Spec 12`):** series mensuales (`instrument_monthly_returns`), detalle mensual `/analysis/:id`, botón/modal `Importar CSV`, Backup `schemaVersion: 2` y suite E2E consolidada.
- **Fuera de alcance:** rentabilidad personal (TWR/XIRR), descarga automática/APIs/scraping, clasificación automática de regímenes, multi-divisa, Sharpe y drawdown intranual.

---

## 2. Reglas de negocio e invariantes

1. **Aislamiento patrimonial absoluto:**
   - Las tablas `analysis_instruments` e `instrument_annual_returns` y los servicios/casos de uso de Spec 12 **no modifican ni alimentan** ninguna de las 7 tablas patrimoniales ni sus calculadores.
   - `linked_vehicle_id` es una referencia informativa opcional (`FK -> vehicles(id) ON DELETE SET NULL`). Eliminar un vehículo en Cartera nunca falla ni elimina el instrumento de análisis.
2. **Aislamiento por usuario (`userId`) y asincronía:**
   - Todas las tablas, consultas y casos de uso filtran por `user_id = userId` (`c.get("userId")`), con todos los puertos `async`.
3. **Precisión numérica y cumplimiento estricto de `check-guardrails.mjs`:**
   - Rentabilidades anuales almacenadas en **puntos básicos enteros (`INTEGER`, `return_bps`, 1 bps = `0,01%`)**, p. ej. `+12,34%` → `1234`, `-12,78%` → `-1278`. Rango válido: `-10000` (`-100,00%`) a `+1000000` (`+10.000,00%`).
   - **Cero `REAL` en SQLite y cero `parseFloat(` en `src/domain/`:** el parseo de porcentajes se resuelve con regex + aritmética entera segura (`BigInt` / `Number.isSafeInteger`).
   - **Determinismo temporal (`Clock`):** cualquier cálculo del año actual usa el puerto `Clock`.
4. **Cero interpolación y `N/D` explícito:**
   - Años sin registro se devuelven siempre como `returnBps: null` (`origin: "missing"`) y se pintan como **`N/D`** (nunca `0,00%`, sin barra en Gráfica 5 y con `connectNulls={false}` en Gráfica 6).
5. **Instrumento de referencia precargado: MSCI World (EUR, Acumulación):**
   - `benchmarkKey = "msci_world_eur"`, `type = "index"`, `isBenchmark = true`, nombre `"MSCI World (EUR, Acumulación)"`, `isinOrTicker = "NDDUWI · Índice neto EUR"`.
   - `DefaultBenchmarkSeed` garantiza de forma idempotente (dentro de `UnitOfWork`) su existencia y su serie inicial `2001–2025` (`source = "system_seed"`) cuando el usuario aún no tiene `benchmarkKey = "msci_world_eur"`:

| Año | Rentabilidad | `returnBps` | Año | Rentabilidad | `returnBps` | Año | Rentabilidad | `returnBps` |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 2001 | -12,18% | `-1218` | 2010 | +20,50% | `2050` | 2019 | +30,02% | `3002` |
| 2002 | -32,67% | `-3267` | 2011 | -2,45% | `-245` | 2020 | +6,33% | `633` |
| 2003 | +10,52% | `1052` | 2012 | +13,59% | `1359` | 2021 | +31,07% | `3107` |
| 2004 | +6,37% | `637` | 2013 | +21,19% | `2119` | 2022 | -12,78% | `-1278` |
| 2005 | +26,41% | `2641` | 2014 | +19,50% | `1950` | 2023 | +19,60% | `1960` |
| 2006 | +7,55% | `755` | 2015 | +10,42% | `1042` | 2024 | +26,60% | `2660` |
| 2007 | -2,45% | `-245` | 2016 | +10,73% | `1073` | 2025 | +6,77% | `677` |
| 2008 | -37,29% | `-3729` | 2017 | +7,51% | `751` | | | |
| 2009 | +25,58% | `2558` | 2018 | -4,11% | `-411` | | | |

   - El usuario puede editar/añadir años en MSCI World (`source` pasa a `"manual"` en los años editados).
   - `DeleteAnalysisInstrument` bloquea el borrado físico de un instrumento con `isBenchmark === true` lanzando `ConflictError` (`409`).
6. **Edición manual anual (por instrumento, por celda y batch por año):**
   - `UpsertAnnualReturns` (`PUT /api/instruments/:id/annual-returns`): acepta `entries` (upsert) y `deletions?: number[]` (eliminación de años explícitos vaciados en el drawer) de forma atómica en `UnitOfWork`.
   - `UpsertAnnualReturnsByYear` (`PUT /api/instruments/annual-returns/by-year`): para el botón **`+ Añadir año`** de la tabla Excel; recibe un `year` y una lista de `{ instrumentId, returnBps }` y los guarda atómicamente en `UnitOfWork`.
   - `DeleteAnnualReturn` (`DELETE /api/instruments/:id/annual-returns/:year`): soporta el botón `Eliminar dato` del popover inline.
7. **Orden y métricas del comparador (`InstrumentAnalyticsCalculator`):**
   - `rows`: MSCI World (`isBenchmark === true`) aparece siempre en **primera fila**, seguido del resto ordenado alfabéticamente por `name`.
   - `years`: ordenados ascendentemente (`2016..2025`) para las gráficas; en la tabla Excel se renderizan en orden **descendente** (`2025..2016`) para priorizar los años más recientes sin scroll horizontal.
   - **Métricas resumen por instrumento** (sobre los años visibles con dato del rango, o solo sobre la intersección de años donde todos los instrumentos visibles tienen dato si `onlyCommonYears = true`):
     - `yearsWithData`, `cagrBps` (`null` si `yearsWithData === 0` o pérdida `-100%`), `bestYear`, `worstYear`, `positiveYearsRatio`.
   - **`base100ByYear`:** comienza en `100` en el primer año con dato dentro del rango visible y acumula en tramos contiguos; en años `N/D` devuelve `null` (nunca interpola).

---

## 3. Contratos compartidos

### 3.1 Ampliación de `src/shared/contracts/enums.contract.ts`

```ts
export const InstrumentTypeSchema = z.enum([
  "fund",
  "etf",
  "stock",
  "pension_plan",
  "index",
]);
export type InstrumentType = z.infer<typeof InstrumentTypeSchema>;

export const ReturnSourceSchema = z.enum(["manual", "csv", "system_seed"]);
export type ReturnSource = z.infer<typeof ReturnSourceSchema>;

export const AnnualReturnOriginSchema = z.enum([
  "explicit",
  "computed_monthly",
  "missing",
]);
export type AnnualReturnOrigin = z.infer<typeof AnnualReturnOriginSchema>;
```

### 3.2 Nuevo contrato `src/shared/contracts/instruments.contract.ts`

```ts
import { z } from "zod";
import {
  AnnualReturnOriginSchema,
  InstrumentTypeSchema,
  ReturnSourceSchema,
} from "./enums.contract";

export const AnalysisYearSchema = z.number().int().min(1900).max(2100);
export const ReturnBpsSchema = z.number().int().min(-10000).max(1000000);

export const AnalysisInstrumentDtoSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1).max(120),
  isinOrTicker: z.string().max(40).nullable(),
  type: InstrumentTypeSchema,
  linkedVehicleId: z.string().uuid().nullable(),
  linkedVehicleName: z.string().nullable(),
  benchmarkKey: z.string().max(40).nullable(),
  isBenchmark: z.boolean(),
  notes: z.string().max(500).nullable(),
  annualYearsCount: z.number().int().min(0),
  monthlyRecordsCount: z.number().int().min(0),
  firstYear: AnalysisYearSchema.nullable(),
  lastYear: AnalysisYearSchema.nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export const CreateAnalysisInstrumentInputSchema = z.object({
  name: z.string().trim().min(1, "El nombre es obligatorio").max(120),
  isinOrTicker: z
    .string()
    .trim()
    .max(40)
    .nullable()
    .optional()
    .transform((v) => (v === undefined || v === "" ? null : v)),
  type: InstrumentTypeSchema,
  linkedVehicleId: z.string().uuid().nullable().optional().transform((v) => v ?? null),
  notes: z
    .string()
    .trim()
    .max(500)
    .nullable()
    .optional()
    .transform((v) => (v === undefined || v === "" ? null : v)),
});

export const UpdateAnalysisInstrumentInputSchema = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    isinOrTicker: z
      .string()
      .trim()
      .max(40)
      .nullable()
      .optional()
      .transform((v) => (v === "" ? null : v)),
    type: InstrumentTypeSchema.optional(),
    linkedVehicleId: z.string().uuid().nullable().optional(),
    notes: z
      .string()
      .trim()
      .max(500)
      .nullable()
      .optional()
      .transform((v) => (v === "" ? null : v)),
  })
  .refine((d) => Object.values(d).some((v) => v !== undefined), {
    message: "Debe indicar al menos un campo a actualizar",
  });

export const UpsertAnnualReturnsInputSchema = z
  .object({
    entries: z
      .array(
        z.object({
          year: AnalysisYearSchema,
          returnBps: ReturnBpsSchema,
        }),
      )
      .max(200)
      .default([]),
    deletions: z.array(AnalysisYearSchema).max(200).default([]),
  })
  .refine((d) => d.entries.length > 0 || d.deletions.length > 0, {
    message: "Debe incluir al menos un año a guardar o eliminar",
  });

export const UpsertAnnualReturnsByYearInputSchema = z.object({
  year: AnalysisYearSchema,
  entries: z
    .array(
      z.object({
        instrumentId: z.string().uuid(),
        returnBps: ReturnBpsSchema,
      }),
    )
    .min(1, "Debe incluir al menos un instrumento")
    .max(200),
});

export const ComparisonQuerySchema = z.object({
  fromYear: z.coerce.number().int().min(1900).max(2100).optional(),
  toYear: z.coerce.number().int().min(1900).max(2100).optional(),
  onlyCommonYears: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => v === "true"),
});

export const InstrumentAnnualCellSchema = z.object({
  year: AnalysisYearSchema,
  returnBps: ReturnBpsSchema.nullable(),
  origin: AnnualReturnOriginSchema,
  source: ReturnSourceSchema.nullable(),
});

export const InstrumentComparisonSummarySchema = z.object({
  yearsWithData: z.number().int().min(0),
  cagrBps: ReturnBpsSchema.nullable(),
  bestYear: z.object({ year: AnalysisYearSchema, returnBps: ReturnBpsSchema }).nullable(),
  worstYear: z.object({ year: AnalysisYearSchema, returnBps: ReturnBpsSchema }).nullable(),
  positiveYearsRatio: z.number().min(0).max(1).nullable(),
});

export const InstrumentComparisonRowSchema = z.object({
  instrument: AnalysisInstrumentDtoSchema,
  cellsByYear: z.record(z.string(), InstrumentAnnualCellSchema),
  base100ByYear: z.record(z.string(), z.number().nullable()),
  summary: InstrumentComparisonSummarySchema,
});

export const InstrumentComparisonResponseSchema = z.object({
  years: z.array(AnalysisYearSchema),
  availableMinYear: AnalysisYearSchema.nullable(),
  availableMaxYear: AnalysisYearSchema.nullable(),
  onlyCommonYears: z.boolean(),
  commonYearsCount: z.number().int().min(0),
  rows: z.array(InstrumentComparisonRowSchema),
});
```

### 3.3 Formateador en `src/shared/formatters/percent.ts`

- `formatBpsToPercent(bps: number | null, options?: { showSign?: boolean; decimals?: number }): string` → devuelve `"N/D"` si `bps === null`; formatea en `es-ES` con coma decimal (`decimals = 2` por defecto: `+6,77%`, `-12,78%`).

---

## 4. Plan por sesiones (`S26`–`S28`)

### Sesión `S26` — Backend A1: Esquema, Semilla MSCI World y Catálogo CRUD
- **Shared:** `enums.contract.ts`, `instruments.contract.ts`, `percent.ts` (`formatBpsToPercent`).
- **Domain:** `AnalysisInstrument`, `InstrumentAnnualReturn`, `DefaultBenchmarkSeed` (`MSCI_WORLD_EUR_SEED` `2001–2025`), puertos `AnalysisInstrumentRepository` e `InstrumentAnnualReturnRepository`, ampliación de `TransactionalRepositories`.
- **Infrastructure:** `schema.ts` (`analysis_instruments`, `instrument_annual_returns`) + migración Drizzle `0001_*`, repositorios Drizzle, registro en `container.ts` y montaje `/api/instruments` en `server.ts`.
- **Application + HTTP:** `EnsureDefaultBenchmark`, `ListAnalysisInstruments`, `CreateAnalysisInstrument`, `UpdateAnalysisInstrument`, `DeleteAnalysisInstrument` + `instruments.routes.ts`.

### Sesión `S27` — Backend A2: Motor Anual, Carga Batch y Comparador
- **Domain:** `ReturnMath` (parseo porcentaje sin `parseFloat`, CAGR, Base 100 con huecos `null`) e `InstrumentAnalyticsCalculator` (matriz anual, `onlyCommonYears`, ordenamiento MSCI World primero).
- **Application + HTTP:** `UpsertAnnualReturns`, `UpsertAnnualReturnsByYear`, `DeleteAnnualReturn`, `GetInstrumentComparison` + rutas HTTP (`PUT /api/instruments/annual-returns/by-year`, `PUT /api/instruments/:id/annual-returns`, `DELETE /api/instruments/:id/annual-returns/:year`, `GET /api/instruments/comparison`).

### Sesión `S28` — Frontend B: Pantalla Comparador `/analysis` (`08-instrument-analysis.png`)
- **Estilos y navegación:** tokens `--color-series-1..8` en `src/ui/styles/globals.css`, enlace **"Análisis"** en `AppShell.tsx` y ruta `/analysis` en `App.tsx`.
- **API Hooks:** `src/ui/api/instruments.api.ts`.
- **Feature `src/ui/features/analysis/`:**
  - `AnalysisPage.tsx`: cabecera (`+ Añadir instrumento`), barra de filtros (`5A | 10A | Todo | Personalizado`, buscador, toggle `Métricas solo en años comunes`).
  - `AnnualComparisonBarChart.tsx` (**Gráfica 5**): máx. 5 instrumentos, chips con `×` + `+ Elegir (x/5)`, MSCI World activo por defecto, `ReferenceLine y={0}`, `N/D` sin barra.
  - `AnnualComparisonLineChart.tsx` (**Gráfica 6**): todos activos por defecto (deseleccionables + control `+ Mostrar ocultos`), toggle `Rentabilidad anual (%)` | `Base 100 acumulada`, `connectNulls={false}`.
  - `ComparisonExcelTable.tsx`: Filas = Instrumentos, Columnas = Años descendentes + resumen (`CAGR`, `Mejor año`, `Peor año`, `% Años +`), botón `+ Añadir año`, popover inline por celda (`AnnualCellPopover`: `Origen actual`, `Eliminar dato`, `Cancelar`, `Guardar`), icono lápiz y menú `⋯` por fila.
  - `InstrumentFormDrawer.tsx`, `ManualAnnualReturnsDrawer.tsx` y `AddYearBatchDrawer.tsx`.

---

## 5. Plan TDD

- **Unitarios (`shared/formatters/` + `domain/`):** `formatBpsToPercent` (`null` → `"N/D"`), `ReturnMath` (CAGR, Base 100 con huecos, parseo sin `parseFloat`), `InstrumentAnalyticsCalculator` (`onlyCommonYears`, MSCI World primero, años `N/D`).
- **Integración SQLite `:memory:`:** semilla idempotente MSCI World, CRUD, bloqueo borrado benchmark (`409`), `ON DELETE SET NULL` al borrar vehículo vinculado, `UpsertAnnualReturns` (con `deletions`), `UpsertAnnualReturnsByYear` atómico con rollback, y prueba explícita de no afectación sobre `/api/dashboard` y `/api/portfolio`.
- **UI (Testing Library):** `ComparisonExcelTable` + popover inline + `+ Añadir año`, `AnnualComparisonBarChart` (límite 5 + MSCI World por defecto), `AnnualComparisonLineChart` (todos por defecto + toggle `%` / Base 100).
