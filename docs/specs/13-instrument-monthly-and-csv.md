# Spec 13 — Detalle Mensual de Instrumentos, Carga CSV (Investing.com), Backup v2 y E2E (`S29`–`S31`)

> **Sesiones asignadas:**
> - `S29` (Parte A1 — Backend Mensual, Parser CSV con Autodetección y Detalle): `feat(s29-spec13): series mensuales, parser csv investing y detalle por instrumento`
> - `S30` (Parte A2 — Backend Integración Spec 10): `feat(s30-spec13): backup v2 retrocompatible, reset y datos demo con analisis`
> - `S31` (Parte B — Frontend `/analysis/:id`, Modal CSV con Ayuda y E2E): `feat(s31-spec13): detalle mensual, importacion csv con ayuda de formato y e2e`
> **Referencias visuales (`S31`):** `docs/design/design.md` (secciones 2, 3, 5, 6, 7 y 8) + `docs/design/screens/08-instrument-analysis.png`, `docs/design/screens/09-mensual-instrument-analysis.png`, `docs/design/screens/10-import-csv-instrument-analisis.png`.

---

## 1. Objetivo y dependencias

- **Depende de:** `Spec 12` (`analysis_instruments`, `instrument_annual_returns`, `ReturnMath`, `InstrumentAnalyticsCalculator`, `/analysis`), `Spec 10` (`Backup`, `ResetAppData`, `LoadDemoData`) y `Spec 11` (runtime único + Playwright E2E).
- **Objetivo:** Completar el módulo de análisis histórico con granularidad mensual, importación CSV offline con ayuda integrada de formato, integración total en copias de seguridad y pruebas E2E:
  - Tabla `instrument_monthly_returns` (`close_price` exacto en `TEXT` y/o `return_bps` entero), con derivación automática de `% var.` a partir de `Último` cuando exista el mes inmediatamente anterior contiguo.
  - Precedencia anual/mensual **Regla 2B**: **anual explícito > compuesto exacto de 12 meses completos > `N/D`**.
  - **Parser CSV RFC-4180 puro en dominio** (cero `parseFloat`), con autodetección de formato (`Investing.com ES/EN`, `Mensual genérico`, `Anual`), soporte de filas vacías `N/D` ignoradas sin bloquear (`34 meses válidos · 2 N/D ignorados`) y flujo en 2 fases (`preview` → `apply` atómico).
  - **Pantalla `/analysis/:id` (`09-mensual-instrument-analysis.png`)**: cabecera con enlace opcional `Vinculado en Cartera →`, 4 KPIs, **Gráfica 7** (`Detalle mensual · YYYY` con toggle `Variación (%)` / `Precio cierre (Último)` y etiquetas `N/D`), matriz `Año × 12 Meses + Anual` (toggle `Mostrar % var.` / `Mostrar Último`, etiquetas de origen `Compuesto 12m` / `Explícito` / `Manual` / `10/12 m`) y drawer lateral `Editar históricos manuales` con pestañas `Anuales (%)` | `Mensuales` (meses `Dic → Ene`).
  - **Modal `Importar históricos desde CSV` (`10-import-csv-instrument-analisis.png`)**: accesible desde `/analysis` (con selector `Instrumento de destino`) y desde `/analysis/:id` (preseleccionado), con **ayuda clara del formato CSV esperado** integrada en el propio modal, descarga local de plantilla CSV, vista previa con badges (`Nuevo`, `Actualiza manual`, `Omitido`, `Error`) y política de conflictos.
  - **Backup JSON `schemaVersion: 2`** retrocompatible con `schemaVersion: 1`, actualización de `ResetAppData` y `LoadDemoData`, y suite E2E Playwright (`e2e/analysis.spec.ts`).

---

## 2. Reglas de negocio e invariantes

1. **Datos mensuales (`instrument_monthly_returns`):**
   - `close_price` (`TEXT`, nullable): decimal positivo normalizado con `.` (máx. 6 decimales, ej. `"217.572"`), siguiendo el patrón de `info_units`.
   - `return_bps` (`INTEGER`, nullable): variación mensual respecto al mes anterior en puntos básicos (`-298` = `-2,98%`).
   - Cada registro mensual debe tener **al menos uno** de `closePrice` o `returnBps` (`ValidationError` `400` si ambos son `null`).
   - **Rentabilidad mensual efectiva (`effectiveReturnBps`):**
     - Si `returnBps !== null` → usa `returnBps` (`returnOrigin = "stored"`).
     - Si `returnBps === null` y `closePrice !== null`, y el mes inmediatamente anterior contiguo (`yearMonth - 1`, incluyendo diciembre del año previo para enero) tiene `closePrice > 0` → deriva `(P_t - P_{t-1}) / P_{t-1}` en `bps` con aritmética exacta `BigInt` (`returnOrigin = "derived_from_price"`).
     - Si falta el mes anterior contiguo → `effectiveReturnBps = null` (`returnOrigin = "missing"`, `N/D`), conservando `closePrice` visible.
2. **Precedencia Anual vs. Mensual (Regla 2B) en `InstrumentAnalyticsCalculator`:**
   - Para `(instrument, year)`:
     1. Si existe fila en `instrument_annual_returns` → **prevalece siempre** (`origin: "explicit"`).
     2. Si no existe fila anual explícita, pero existen los **12 meses** (`YYYY-01`..`YYYY-12`) con `effectiveReturnBps !== null` → calcula el compuesto anual exacto $\prod_{m=1}^{12}(1 + r_m) - 1$ redondeado a `bps` (`origin: "computed_monthly"`).
     3. En otro caso (`< 12` meses y sin anual explícito) → `returnBps = null`, `origin: "missing"` (`N/D`), indicando `monthsWithReturnCount` (ej. `10/12 m`).
   - Esta misma regla se refleja automáticamente en `GetInstrumentComparison` (tabla Excel y gráficas 5–6 de `/analysis`) y en `GetInstrumentDetail` (`/analysis/:id`).
3. **Drawer manual mensual (`UpsertMonthlyReturns`):**
   - Acepta `entries` (upsert de meses con `closePrice` y/o `returnBps`) y `deletions?: YearMonth[]` (meses vaciados por el usuario en el drawer para eliminarlos atómicamente en `UnitOfWork`).
   - En la UI (`09-mensual-instrument-analysis.png`), las 12 filas del año se muestran ordenadas de **`Dic` a `Ene`** para agilizar la carga del mes más reciente.
4. **Parser CSV determinista (`InstrumentCsvParser`, cero `parseFloat`) y seguridad OWASP:**
   - Parser RFC-4180 puro (elimina UTF-8 BOM, detecta separador `,` o `;`, respeta comillas dobles con comas decimales `"217,572"`, soporta orden cronológico ascendente o descendente).
   - Límite de seguridad: máximo `5.000` filas de datos y cubierto por el `bodyLimit` global de `1 MB`.
   - **Autodetección de formato (`granularity: "auto" | "annual" | "monthly"`):**
     - `investing_monthly`: cabeceras estilo `Fecha,"Último","Apertura","Máximo","Mínimo","% var."` (ignora columnas sobrantes como `Apertura`, `Máximo`, `Mínimo`, `Vol.`).
     - `generic_monthly`: columnas `yearMonth`/`Fecha`/`Mes` + `Último`/`Precio` y/o `% var.`/`Rentabilidad`.
     - `annual`: columnas `Año`/`Year`/`Fecha` (`YYYY`) + `% var.`/`Rentabilidad`.
   - **Formatos de fecha admitidos:** `Dic 2026` / `Ene 2026` (ES), `Dec 2026` / `Jan 2026` (EN), `YYYY-MM`, `MM/YYYY`, `DD.MM.YYYY`, `DD/MM/YYYY`, `YYYY-MM-DD`, y `YYYY` en modo anual.
   - **Formatos numéricos admitidos (sin `parseFloat`):** `"217,572"`, `"1.217,572"`, `"1,217.572"`, `"-2,98%"`, `"+12.34%"`, `"-0,31"`.
   - **Filas `N/D` / vacías ignoradas (`ignoredEmpty`):** si una fila tiene fecha válida pero tanto `Último` como `% var.` están vacíos, `"-"` o `"N/D"`, se contabiliza como ignorada (`N/D ignorado`) sin bloquear el resto de filas válidas.
   - **Errores bloqueantes (con nº de línea):** fecha inválida, número malformado, periodo duplicado dentro del mismo archivo o archivo sin cabeceras reconocibles.
   - **Políticas de conflicto (`conflictPolicy`):** `overwrite_conflicts` (defecto: *"Sobrescribir datos existentes"*), `skip_conflicts` (*"Omitir existentes"*) y `replace_all` (*"Reemplazar serie completa"*).
5. **Ayuda de formato CSV obligatoria en la UI (`CsvImportDialog`):**
   - El modal `Importar históricos desde CSV` debe incluir un bloque de ayuda desplegable / botón **`¿Cómo debe ser el formato del CSV?`** visible antes de subir el archivo, que explique en español claro:
     - **Formato mensual (compatible con Investing.com):** columnas necesarias (`Fecha` y al menos `Último` o `% var.`, ignorando `Apertura`/`Máximo`/`Mínimo`), ejemplos de fecha (`Dic 2026`, `2026-12`, `12/2026`), decimales con coma o punto y ejemplo literal de 2 filas.
     - **Formato anual:** columnas `Año` (`YYYY`) y `% var.` / `Rentabilidad`, con ejemplo literal de 2 filas.
     - **Notas útiles:** separador `,` o `;`, las filas con `N/D` o vacías se ignoran automáticamente sin rellenar ceros, y el dato anual explícito siempre prevalece sobre el compuesto de 12 meses.
     - Enlace directo **`↓ Descargar plantilla CSV`** (generada localmente en el navegador según el formato elegido: mensual o anual).
6. **Evolución de Backup JSON (`schemaVersion: 2`), Reset y Demo Data (Spec 10):**
   - `ExportBackupJson` emite `schemaVersion: 2` con las 10 tablas (`analysisInstruments`, `instrumentAnnualReturns`, `instrumentMonthlyReturns` añadidas a `data`).
   - `PreviewBackupImport` e `ImportBackupJson` aceptan:
     - `schemaVersion: 1` (retrocompatible): reemplaza las 7 tablas patrimoniales y asegura el benchmark base `MSCI World` en análisis.
     - `schemaVersion: 2`: valida integridad referencial completa (`instrumentId`, `linkedVehicleId`, unicidades) y reemplaza atómicamente las 10 tablas en `UnitOfWork`.
   - `DataCountsSchema` incorpora `analysisInstruments`, `instrumentAnnualReturns` e `instrumentMonthlyReturns`.
   - `ResetAppData` borra todos los datos en `UnitOfWork` y re-siembra únicamente el benchmark `MSCI World (EUR, Acumulación)`.
   - `LoadDemoData` carga el escenario patrimonial actual + `MSCI World` + 3 instrumentos demo (un fondo indexado global vinculado al vehículo demo de Cartera, un ETF con histórico mensual detallado 2024–2026 y un plan de pensiones solo anual).

---

## 3. Contratos compartidos adicionales

### 3.1 Enums adicionales en `src/shared/contracts/enums.contract.ts`

```ts
export const MonthlyReturnOriginSchema = z.enum([
  "stored",
  "derived_from_price",
  "missing",
]);
export type MonthlyReturnOrigin = z.infer<typeof MonthlyReturnOriginSchema>;

export const CsvGranularitySchema = z.enum(["auto", "annual", "monthly"]);
export type CsvGranularity = z.infer<typeof CsvGranularitySchema>;

export const CsvDetectedFormatSchema = z.enum([
  "investing_monthly",
  "generic_monthly",
  "annual",
]);
export type CsvDetectedFormat = z.infer<typeof CsvDetectedFormatSchema>;

export const CsvConflictPolicySchema = z.enum([
  "skip_conflicts",
  "overwrite_conflicts",
  "replace_all",
]);
export type CsvConflictPolicy = z.infer<typeof CsvConflictPolicySchema>;

export const CsvPreviewRowStatusSchema = z.enum([
  "new",
  "overwrite",
  "skipped",
  "ignored_empty",
  "error",
]);
export type CsvPreviewRowStatus = z.infer<typeof CsvPreviewRowStatusSchema>;
```

### 3.2 Ampliación de `src/shared/contracts/instruments.contract.ts`

```ts
export const ClosePriceTextSchema = z
  .string()
  .regex(/^\d+(?:\.\d{1,6})?$/, "Precio decimal positivo inválido (máx. 6 decimales)")
  .refine((v) => Number(v) > 0, "El precio debe ser mayor que cero");

export const UpsertMonthlyReturnsInputSchema = z
  .object({
    entries: z
      .array(
        z
          .object({
            yearMonth: YearMonthSchema,
            closePrice: ClosePriceTextSchema.nullable().optional().transform((v) => v ?? null),
            returnBps: ReturnBpsSchema.nullable().optional().transform((v) => v ?? null),
          })
          .refine(
            (item) => item.closePrice !== null || item.returnBps !== null,
            "Cada mes debe incluir precio de cierre (Último) o variación (%)",
          ),
      )
      .max(2400)
      .default([]),
    deletions: z.array(YearMonthSchema).max(2400).default([]),
  })
  .refine((d) => d.entries.length > 0 || d.deletions.length > 0, {
    message: "Debe incluir al menos un mes a guardar o eliminar",
  });

export const CsvImportPreviewInputSchema = z.object({
  granularity: CsvGranularitySchema.default("auto"),
  conflictPolicy: CsvConflictPolicySchema.default("overwrite_conflicts"),
  csvContent: z.string().min(1, "El contenido CSV está vacío").max(900_000),
});

export const CsvImportApplyInputSchema = z.object({
  granularity: z.enum(["annual", "monthly"]),
  conflictPolicy: CsvConflictPolicySchema.default("overwrite_conflicts"),
  csvContent: z.string().min(1, "El contenido CSV está vacío").max(900_000),
});

export const CsvPreviewRowSchema = z.object({
  lineNumber: z.number().int().min(1),
  period: z.string(),
  closePrice: ClosePriceTextSchema.nullable(),
  returnBps: ReturnBpsSchema.nullable(),
  status: CsvPreviewRowStatusSchema,
  existingSource: ReturnSourceSchema.nullable(),
  errorMessage: z.string().nullable(),
});

export const CsvImportPreviewResponseSchema = z.object({
  isValid: z.boolean(),
  detectedFormat: CsvDetectedFormatSchema.nullable(),
  detectedGranularity: z.enum(["annual", "monthly"]).nullable(),
  totalDataRows: z.number().int().min(0),
  validCount: z.number().int().min(0),
  newCount: z.number().int().min(0),
  overwriteCount: z.number().int().min(0),
  skippedCount: z.number().int().min(0),
  ignoredEmptyCount: z.number().int().min(0),
  errorCount: z.number().int().min(0),
  rows: z.array(CsvPreviewRowSchema),
  errors: z.array(z.string()),
});

export const CsvImportApplyResponseSchema = z.object({
  importedCount: z.number().int().min(0),
  skippedCount: z.number().int().min(0),
  ignoredEmptyCount: z.number().int().min(0),
  granularity: z.enum(["annual", "monthly"]),
});

export const MonthlyCellDtoSchema = z.object({
  month: z.number().int().min(1).max(12),
  yearMonth: YearMonthSchema,
  closePrice: ClosePriceTextSchema.nullable(),
  storedReturnBps: ReturnBpsSchema.nullable(),
  effectiveReturnBps: ReturnBpsSchema.nullable(),
  returnOrigin: MonthlyReturnOriginSchema,
  source: ReturnSourceSchema.nullable(),
});

export const InstrumentDetailYearRowSchema = z.object({
  year: AnalysisYearSchema,
  months: z.array(MonthlyCellDtoSchema).length(12),
  explicitAnnualReturnBps: ReturnBpsSchema.nullable(),
  explicitAnnualSource: ReturnSourceSchema.nullable(),
  effectiveAnnualReturnBps: ReturnBpsSchema.nullable(),
  annualOrigin: AnnualReturnOriginSchema,
  monthsWithReturnCount: z.number().int().min(0).max(12),
});

export const InstrumentDetailResponseSchema = z.object({
  instrument: AnalysisInstrumentDtoSchema,
  availableYears: z.array(AnalysisYearSchema),
  selectedYear: AnalysisYearSchema.nullable(),
  yearRows: z.array(InstrumentDetailYearRowSchema),
  selectedYearSeries: z.array(MonthlyCellDtoSchema),
  summary: InstrumentComparisonSummarySchema,
});
```

### 3.3 Formateador adicional en `src/shared/formatters/percent.ts`

- `formatDecimalPrice(priceText: string | null): string` → devuelve `"N/D"` si es `null` o formatea `"217.572"` como `"217,572"` (con separador de miles en `es-ES` y sin perder decimales, operando sobre cadenas sin `parseFloat`).

---

## 4. Plan por sesiones (`S29`–`S31`)

### Sesión `S29` — Backend A1: Series Mensuales, Parser CSV y Detalle Mensual
- **Shared:** ampliación de `enums.contract.ts`, `instruments.contract.ts` y `percent.ts` (`formatDecimalPrice`).
- **Domain:** entidad `InstrumentMonthlyReturn`, puerto `InstrumentMonthlyReturnRepository` en `repositories.ts` y `UnitOfWork.ts`, ampliación de `ReturnMath` (derivación `% var.` desde `Último` + compuesto 12 meses), `InstrumentCsvParser` (autodetección + Investing.com ES/EN + `ignoredEmpty`), y actualización de `InstrumentAnalyticsCalculator` (Regla `2B` anual > compuesto 12m > `N/D` + matriz Año × 12 Meses).
- **Infrastructure:** tabla `instrument_monthly_returns` en `schema.ts` + migración Drizzle `0002_*`, `DrizzleInstrumentMonthlyReturnRepository`, ampliación de `container.ts` e `instruments.routes.ts`.
- **Application + HTTP:** `UpsertMonthlyReturns`, `DeleteMonthlyReturn`, `PreviewInstrumentCsvImport`, `ImportInstrumentCsv`, `GetInstrumentDetail` y actualización de `GetInstrumentComparison`.

### Sesión `S30` — Backend A2: Backup `schemaVersion: 2`, Reset y Demo Data (Spec 10)
- **Shared:** `BackupFileSchema` (unión discriminada `v1 | v2`), `DataCountsSchema` con los 3 nuevos contadores.
- **Domain:** actualización de `BackupIntegrityValidator` (FKs de `instrumentId` y `linkedVehicleId`, unicidades) y `DemoDataBuilder` (MSCI World + 3 instrumentos demo con series anuales y mensuales).
- **Application:** `ExportBackupJson`, `PreviewBackupImport`, `ImportBackupJson`, `ResetAppData` (preserva/re-siembra MSCI World) y `LoadDemoData`.
- **UI menor:** actualizar resumen de contadores en `SettingsPage` para incluir el bloque de Análisis.

### Sesión `S31` — Frontend B + E2E: Detalle Mensual (`/analysis/:id`), Modal CSV con Ayuda y Playwright
- **Integración en `/analysis` (`08`):** activar botón `Importar CSV` en cabecera, enlace clickable del nombre de instrumento hacia `/analysis/:id`, y acciones `Editar mensuales`, `Importar CSV` y `Ver detalle mensual` en el menú `⋯`.
- **Feature `src/ui/features/analysis/`:**
  - `InstrumentDetailPage.tsx` (`09`): cabecera, pill `Vinculado en Cartera →`, 4 `KpiCard`, acciones `Editar anuales`, `Editar mensuales`, `Importar CSV`.
  - `MonthlyYearChart.tsx` (**Gráfica 7**): pills de año, toggle `Variación (%)` | `Precio cierre (Último)`, barras verdes/rojas, `N/D` visible en meses vacíos sin barra y tooltip enriquecido (`Variación mensual`, `Precio cierre (Último)`, `Origen`).
  - `MonthlyMatrixTable.tsx`: matriz `Año × 12 Meses + Anual`, toggle `Mostrar % var.` | `Mostrar Último`, subtítulos de origen (`Compuesto 12m`, `Explícito`, `Manual`, `10/12 m`), botón lápiz por fila.
  - `ManualReturnsDrawer.tsx`: unifica pestañas `Anuales (%)` y `Mensuales` (filas `Dic → Ene`, `Último` y `% var.`, borrado al vaciar ambos).
  - `CsvImportDialog.tsx` (`10`): selector `Instrumento de destino`, zona de archivo/pegado, `Formato detectado`, política `Si el periodo ya existe`, **panel desplegable de ayuda del formato CSV** con ejemplos concretos + `↓ Descargar plantilla CSV` local, tabla de vista previa con resumen (`validCount` / `ignoredEmptyCount`) y badges de estado (`Nuevo`, `Actualiza manual`, `Omitido`, `Error`), y botón `Importar N registros`.
- **E2E (`e2e/analysis.spec.ts`):** flujo completo sobre build real: verificar MSCI World precargado, crear instrumento, editar celda inline y `+ Añadir año`, abrir ayuda de formato CSV e importar CSV formato Investing.com en español, inspeccionar detalle mensual `/analysis/:id` con `N/D`, comprobar backup `v2` y confirmar que el patrimonio en Dashboard/Cartera no cambia.

---

## 5. Plan TDD

- **Unitarios (`domain/` + `shared/formatters/`):** `formatDecimalPrice`, `ReturnMath` (derivación `% var.` desde `Último` incluyendo salto diciembre → enero y meses no contiguos → `null`, compuesto 12m), `InstrumentCsvParser` (formato Investing.com ES exacto, autodetección, separador `;`, BOM UTF-8, `ignoredEmpty`, duplicados, límite 5.000 filas, CSV anual), `InstrumentAnalyticsCalculator` (precedencia `2B`), `BackupIntegrityValidator` (`v1` y `v2`).
- **Integración SQLite `:memory:`:** `UpsertMonthlyReturns` (con `deletions`), `PreviewInstrumentCsvImport` sin escritura, `ImportInstrumentCsv` atómico con políticas `skip_conflicts` / `overwrite_conflicts` / `replace_all` y rollback ante fallo, `GetInstrumentDetail`, backup `v1` retrocompatible, backup `v2` roundtrip, `ResetAppData` y `LoadDemoData`.
- **UI (Testing Library) + E2E (Playwright):** `MonthlyMatrixTable`, `MonthlyYearChart`, `ManualReturnsDrawer` (`Dic → Ene` + borrado), `CsvImportDialog` (ayuda de formato CSV + preview + badges + descarga plantilla) y `e2e/analysis.spec.ts`.
