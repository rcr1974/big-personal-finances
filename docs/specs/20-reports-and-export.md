# Spec 20 — Pantalla de Informes (`/reports`), Dossier Imprimible A4 y Exportación Excel `.xlsx` (`S55`–`S58`)

> **Sesiones asignadas:**
> - `S55` (Parte A1 — Backend Contratos Zod, Metadatos de Periodo, Motor Puro `ExecutiveReportBuilder` y Endpoints `GET /api/reports/metadata` + `GET /api/reports/executive`): `feat(s55-spec20): contratos de informes, builder del dossier ejecutivo y api json`
> - `S56` (Parte A2 — Backend Puerto `SpreadsheetGenerator`, Adaptador `write-excel-file` con Defensa OWASP Formula Injection, `LedgerWorkbookBuilder` de 8 Pestañas y `GET /api/reports/ledger.xlsx`): `feat(s56-spec20): puerto spreadsheet, adaptador xlsx seguro y libro contable de 8 pestanas`
> - `S57` (Parte B1 — Frontend `apiDownloadBlob`, Pantalla `/reports` con Configurador de Periodo/Bloques, Descarga Excel y Navegación en `AppShell`): `feat(s57-spec20): pantalla de informes, selector de periodo y descarga excel`
> - `S58` (Parte B2 — Frontend Vista Imprimible A4 `/reports/executive/print` fuera de `AppShell`, Gráficas Estáticas Recharts, `@media print`, `Doc-Sync` y Playwright E2E): `feat(s58-spec20): dossier imprimible a4, estilos print, doc-sync y e2e`
>
> **Prerrequisito de dependencia (aprobación manual antes de `S56`):**
> - Instalar `write-excel-file` (`pnpm add write-excel-file`), librería de solo escritura (~19 KB, soporte TypeScript y `write-excel-file/node`, sin binarios nativos ni árbol de parseo XML/ZIP con CVEs).
>
> **Referencias visuales (`S57`–`S58`):** `docs/design/design.md` (secciones 2, 3, 4, 6, 7 y 8) + `docs/design/screens/28-reports-overview.png` + `docs/design/screens/29-reports-executive-print.png`.
>
> **Notas de alcance visual:**
> - `28-reports-overview.png` define la pantalla **`/reports`** dentro de `AppShell` (9.º enlace del sidebar: **Informes** con icono `FileText` en estado activo `#EFF0FF` / `#1E3A8A`): cabecera `Informes y exportación` y grid de 2 tarjetas equilibradas (`lg:grid-cols-12`, 7 columnas izquierda / 5 columnas derecha):
>   - **Tarjeta 1 — `Dossier de situación y evolución`** (pill `PDF · Hoja A4`): selector segmentado de 4 presets (`Último mes cerrado` | `Trimestre` | `Año` | `Personalizado`), controles dinámicos de periodo + resumen de cobertura (`Cobertura: Enero 2026 – Diciembre 2026 (12 meses)`), nota del bloque base siempre incluido, grid 2×2 de 4 checkboxes en tarjetas (`Cubos patrimoniales y riesgo KID`, `Cuentas y evolución del ahorro`, `Resumen de vehículos en cartera`, `Estado de objetivos anuales`) y CTA primario índigo `Abrir vista previa e imprimir PDF`.
>   - **Tarjeta 2 — `Libro contable y cartera`** (pill `Excel · .xlsx`): selector `Mes de corte`, grid 2×4 con las 8 pestañas incluidas (`1. Resumen`, `2. Cuentas`, `3. Flujo mensual`, `4. Vehículos`, `5. Valoraciones`, `6. Transacciones`, `7. Objetivos`, `8. Cubos y rebalanceo`), callout informativo sobre inclusión de activos y archivados con formatos numéricos EUR y cabeceras fijas, y CTA `Descargar libro Excel (.xlsx)`.
> - `29-reports-executive-print.png` define la vista previa imprimible **`/reports/executive/print`** **fuera de `AppShell`** (sin sidebar): fondo `#F1F5F9` en pantalla (`print:bg-white`), barra superior *sticky* (`print:hidden`) con `← Volver a Informes`, etiqueta central `Vista previa A4 · Dossier <Periodo>` y botón primario `Imprimir / Guardar como PDF` (`window.print()`). Debajo, documento editorial A4 centrado (`w-[794px]` en pantalla, `w-full` en impresión) con cabecera `FinTrack`, 4 KPIs, gráfica estática `Evolución del patrimonio`, distribución al cierre (`Por tipo de activo` | `Por entidad`) y los bloques opcionales activos (*Cubos patrimoniales y riesgo KID*, *Cuentas y evolución del ahorro*, *Resumen de vehículos en cartera*, *Estado de objetivos anuales*).
> - **Aclaraciones de fidelidad con el dominio real:**
>   - En `29-reports-executive-print.png`, la nota al pie de vehículos liquidados muestra texto de ejemplo con «plusvalía realizada». En implementación se expresará con la terminología exacta del dominio sin connotación fiscal FIFO: p. ej. *«Vehículo liquidado en el periodo: <Nombre> (reembolso: X €, resultado acumulado registrado: ±Y €)»*.
>   - En `29-reports-executive-print.png`, el pie muestra «Página 1 de 2» como maqueta estática. En `@media print` real, como el usuario puede activar/desactivar bloques opcionales y tener distinta cantidad de activos, la paginación fluye de forma natural mediante `break-inside-avoid` en cada bloque/tarjeta (y saltos limpios solo cuando proceda), evitando hojas en blanco artificiales.

---

## 1. Objetivo y dependencias

- **Depende de:** `Spec 00` (seguridad OWASP, `sessionAuthMiddleware`, `X-Cierre-Client: web`, CSP `connect-src 'self'`, `AppShell`, componentes Nivel 1/2a), `Spec 01` (`Money`, `YearMonth`, `DomainError`, `Clock`), `Spec 02`–`Spec 09` (`BalanceCalculator`, `PortfolioCalculator`, `DistributionCalculator`, `GoalCalculator`, cuentas, vehículos, valoraciones, transacciones, flujos mensuales, objetivos), `Spec 11` (runtime único + Playwright E2E) y `Spec 16` (`BucketsCalculator`, `bucket_targets`, `bucketKey`, `kidRiskLevel`).
- **Objetivo:** Dotar a **FinTrack** de una pantalla ligera de informes (`/reports`) con **2 informes fijos patrimoniales** orientados exclusivamente a consultar y exportar la situación y evolución real del usuario (sin tablas nuevas en SQLite ni constructor dinámico):
  1. **Dossier de Situación y Evolución (PDF vía `@media print`):**
     - DTO precalculado al 100 % en backend (`GET /api/reports/executive`) reutilizando todos los calculadores de dominio vigentes (`BalanceCalculator`, `PortfolioCalculator`, `DistributionCalculator`, `BucketsCalculator`, `GoalCalculator`), con cero cálculos financieros en React.
     - Ruta dedicada `/reports/executive/print` fuera de `AppShell` optimizada para papel A4 vertical (`@page`, `print:hidden` en controles, gráficas Recharts SVG con dimensiones fijas e `isAnimationActive={false}`).
     - 4 presets de periodo (`Último mes cerrado`, `Trimestre`, `Año`, `Personalizado`) y 4 casillas simples para incluir/ocultar bloques opcionales.
  2. **Libro Contable y Cartera Completo (Excel `.xlsx` multi-pestaña):**
     - Descarga directa generada en backend (`GET /api/reports/ledger.xlsx`) tras el puerto hexagonal `SpreadsheetGenerator` implementado con `write-excel-file`.
     - **8 pestañas tabulares limpias** (`Resumen`, `Cuentas`, `Flujo mensual`, `Vehículos`, `Valoraciones`, `Transacciones`, `Objetivos`, `Cubos y rebalanceo`) con celdas numéricas reales en formato moneda europea (`#,##0.00" €"`), porcentajes reales (`0.00%`), fechas reales de Excel (`dd/mm/yyyy`), cabeceras congeladas (`stickyRowsCount: 1`) y defensa obligatoria OWASP contra *Excel Formula Injection* (CWE-1236).
- **Fuera de alcance explícito (Anti-Scope):**
  - **Cero informes fiscales** (ningún resumen AEAT, FIFO, IRPF, dividendos fiscales ni retenciones).
  - **Sin constructor dinámico de informes** ni tablas nuevas en SQLite para guardar plantillas o filtros (no cambia `schema.ts` ni `schemaVersion: 6` del Backup JSON).
  - **Sin generación PDF en backend** (`pdfkit`, `jsPDF`, `Puppeteer`/`Playwright` en runtime).
  - **Sin pestañas analíticas ajenas al patrimonio** en el Libro Excel (quedan fuera `Análisis Histórico`, `Watchlist`, `X-Ray` y `Dividendos Yahoo`, ya cubiertos por sus vistas y por el Backup JSON `v6`).
  - **Sin recálculos financieros en React.**

---

## 2. Reglas de negocio, cálculos e invariantes

### 2.1 Metadatos de periodo (`GET /api/reports/metadata`)
- Endpoint ligero 100 % local y de solo lectura que devuelve:
  - `currentMonth`: `clock.currentYearMonth().toString()`.
  - `latestClosedMonth`: último `yearMonth` con al menos un registro `monthly_flows.isClosed === true` (o `null` si aún no hay meses cerrados).
  - `earliestMonth`: menor `startMonth` entre todas las cuentas y vehículos del usuario (o `null` si no hay datos).
  - `availableYears`: años naturales descendentes desde `currentMonth.year` hasta `earliestMonth.year` (si no hay datos, `[currentMonth.year]`).
  - `hasData`: `accounts.length > 0 || vehicles.length > 0`.
- **Regla del preset `Último mes cerrado`:** si `latestClosedMonth !== null`, usa `fromMonth = latestClosedMonth, toMonth = latestClosedMonth`; si no hay meses cerrados todavía, hace fallback a `currentMonth` mostrando un aviso discreto en la tarjeta.

### 2.2 Cálculos del Dossier Ejecutivo (`ExecutiveReportBuilder`)
1. **Validación de rango:**
   - `fromMonth` y `toMonth` deben cumplir `YearMonthSchema`, `fromMonth <= toMonth` y `toMonth <= clock.currentYearMonth()` (`ValidationError` → HTTP `400` en caso contrario).
   - Longitud máxima de rango razonable: hasta `240` meses (20 años) para proteger memoria/renderizado SVG.
2. **Base de comparación de variación patrimonial del periodo:**
   - Sea `firstStartMonth` el menor `startMonth` entre todas las cuentas y vehículos del usuario (activos y archivados).
   - Se calcula la serie mensual completa en el rango `[fromMonth..toMonth]` usando `BalanceCalculator.calculateAllAccountsUpToMonth` y `PortfolioCalculator` (incluyendo entidades que se archivaron después para garantizar el cuadre histórico al céntimo).
   - **Patrimonio de referencia inicial (`startNetWorthCents`):**
     - Si `fromMonth.isAfter(firstStartMonth)`: corresponde al cierre del mes inmediatamente anterior `fromMonth.previous()` (así un informe `2026-01..2026-12` mide la variación exacta generada durante todo 2026 frente al cierre de `2025-12`, y un informe de 1 mes `2026-12..2026-12` coincide 1:1 con el MoM del Dashboard).
     - Si `!fromMonth.isAfter(firstStartMonth)`: corresponde a la suma del patrimonio inicial de apertura del primer mes con actividad (`openingBalanceCents` de cuentas activas en `firstStartMonth` + `initialValueCents` de vehículos que arrancan en `firstStartMonth`, o el primer punto de la serie si coincide).
   - `periodDeltaCents = endNetWorthCents - startNetWorthCents`.
   - `periodDeltaRatio = startNetWorthCents > 0 ? Money.fromCents(periodDeltaCents).ratioTo(Money.fromCents(startNetWorthCents)) : null`.
3. **Ahorro del periodo y tasa media:**
   - Suma exacta en `Money` de `incomeCents`, `expenseCents`, `adjustmentCents` y `netSavingsCents = incomeCents - expenseCents` a lo largo de todos los meses de `[fromMonth..toMonth]` (incluyendo flujos de cuentas que pudieran haberse archivado durante el periodo).
   - `savingsRateRatio = periodIncomeCents > 0 ? Money.fromCents(periodNetSavingsCents).ratioTo(Money.fromCents(periodIncomeCents)) : null`.
4. **Política de cuentas archivadas y vehículos liquidados en el Dossier PDF:**
   - **Series históricas (`netWorthSeries`, `savingsSeries`) y totales de flujo del periodo:** incluyen **todas** las cuentas y vehículos que existían durante el periodo, aunque hoy estén archivados.
   - **Tablas de foto al cierre (`accounts`, `vehicles` a `toMonth`):** muestran únicamente entidades **activas** (`archivedAt === null`) o cuyo saldo/valor al cierre `toMonth` sea distinto de `0,00 €` (p. ej. al consultar un periodo pasado anterior a su liquidación).
   - **Nota de liquidaciones del periodo (`liquidatedVehiclesInPeriod[]`):** recoge los vehículos con transacción `sell` + `isFullLiquidation === true` cuya fecha caiga en `[fromMonth..toMonth]`, exponiendo `{ vehicleId, name, liquidationMonth, totalReimbursedCents, registeredNetResultCents }` (donde `registeredNetResultCents` es el resultado acumulado registrado en FinTrack al liquidar, claramente etiquetado como dato de seguimiento y nunca como cálculo fiscal).
   - **Nota de cuentas archivadas en el periodo (`archivedAccountsInPeriodCount`):** contador entero informativo para nota discreta al pie de la tabla de cuentas si `> 0`.
5. **Reutilización estricta de módulos estratégicos al corte `toMonth`:**
   - **Distribución (`DistributionCalculator`):** desglose por clase de activo y por entidad financiera a `toMonth`.
   - **Cubos patrimoniales y riesgo KID (`BucketsCalculator.calculateOverview(..., asOfMonth: toMonth)`):** los 4 cubos fijos + `unassigned`, desviaciones en `bps`, ajuste sugerido en `*_cents`, estado `on_target` / `rebalance_required`, KID medio ponderado en centésimas (`weightedKidHundredths`), cobertura KID en `bps` y rendimiento YTD Modified Dietz del año `toMonth.year`.
   - **Objetivos anuales (`GoalCalculator.evaluateAnnualGoals(goals, toMonth.year, { ..., currentYearMonth: toMonth })`):** metas configuradas para el año `toMonth.year` evaluadas con corte exacto en `toMonth`.
6. **Bloques opcionales:**
   - El endpoint `GET /api/reports/executive` devuelve el DTO completo del periodo (es ligero y determinista); las 4 casillas opcionales (`buckets`, `accounts_savings`, `vehicles`, `goals`) controlan qué bloques renderiza e imprime la vista `/reports/executive/print` vía query param `?blocks=...`.

### 2.3 Libro Contable y Cartera Completo (`LedgerWorkbookBuilder` + `SpreadsheetGenerator`)
1. **Fecha de corte (`asOfMonth`):**
   - Opcional en `GET /api/reports/ledger.xlsx?asOfMonth=YYYY-MM` (por defecto `clock.currentYearMonth()`, validado `<= currentYearMonth`).
   - Las fotografías de estado (`Resumen`, saldo al corte en `Cuentas`, valoración/aportado/plusvalía/peso en `Vehículos`, y `Cubos y rebalanceo`) se calculan exactamente a `asOfMonth`.
   - Las hojas de histórico (`Flujo mensual`, `Valoraciones`, `Transacciones`) incluyen todos los registros hasta `asOfMonth` ordenados cronológicamente (para facilitar filtros y tablas dinámicas en Excel).
   - La hoja `Objetivos` incluye todos los objetivos anuales registrados en todos los años (`<= asOfMonth.year`), evaluando cada año al cierre de diciembre (`YYYY-12`) o a `asOfMonth` si `year === asOfMonth.year`.
2. **Las 8 pestañas exactas del libro `.xlsx`:**
   1. **`Resumen`**: bloque de KPIs al corte (`Mes de corte`, `Fecha generación`, `Patrimonio neto`, `Liquidez`, `Peso liquidez`, `Cartera`, `Aportado neto cartera`, `Plusvalía cartera`, `Rentabilidad cartera`, `KID medio ponderado`, `Cobertura KID`, `Cuentas activas`, `Vehículos activos`, `Contiene estimados`), seguido de tablas limpias `Distribución por tipo de activo` y `Distribución por entidad`.
   2. **`Cuentas`** *(activas + archivadas)*: `ID`, `Nombre`, `Entidad`, `Tipo`, `Cubo`, `KID (0-7)`, `Mes inicio`, `Saldo inicial`, `Saldo al corte`, `Estado` (`Activo` / `Archivado`), `Fecha archivo`.
   3. **`Flujo mensual`** *(histórico completo por cuenta y mes)*: `Mes`, `Año`, `Cuenta`, `Entidad`, `Saldo apertura`, `Ingresos`, `Gastos`, `Ahorro neto`, `Tasa ahorro`, `Transferencias netas`, `Flujos cartera netos`, `Ajuste cuadre`, `Saldo cierre`, `Mes cerrado`.
   4. **`Vehículos`** *(activos + archivados/liquidados)*: `ID`, `Nombre`, `ISIN / Ticker`, `Ticker Yahoo`, `Tipo`, `Entidad`, `Cubo`, `KID (0-7)`, `Mes inicio`, `Valor inicial`, `Aportado neto`, `Valor al corte`, `Plusvalía / Minusvalía`, `Rentabilidad`, `Peso cartera`, `Estimado`, `Última valoración`, `Participaciones (info)`, `Estado` (`Activo` / `Archivado`), `Fecha archivo`.
   5. **`Valoraciones`** *(histórico completo de `valuations`)*: `Mes`, `Año`, `Vehículo`, `ISIN / Ticker`, `Entidad`, `Tipo`, `Valor total`, `Variación mensual`, `Variación mensual %`, `Participaciones (info)`, `Precio unitario (info)`, `Actualizado`.
   6. **`Transacciones`** *(histórico completo de `capital_transactions`)*: `Fecha`, `Mes`, `Año`, `Tipo`, `Origen`, `Entidad origen`, `Destino`, `Entidad destino`, `Importe`, `Liquidación total`, `Notas`.
   7. **`Objetivos`** *(todas las metas anuales)*: `Año`, `Nombre`, `Tipo`, `Ámbito`, `Acumulado previo`, `Progreso actual`, `Objetivo`, `Completado`, `Restante`, `Estado`.
   8. **`Cubos y rebalanceo`**: tabla principal de los 4 cubos + fila `Sin asignar` (`Cubo`, `Valor real`, `Peso real`, `Peso objetivo`, `Tolerancia`, `Desviación`, `Valor objetivo`, `Ajuste sugerido`, `Estado`, `KID ponderado`, `Nº activos`), seguida de una fila separadora y la tabla `Rendimiento anual por cubo (Modified Dietz)` (`Año`, `Total %`, `Total €`, `Cubo 1 %`, `Cubo 2 %`, `Cubo 3 %`, `Cubo 4 %`).
3. **Invariante de tipos en dominio vs. serialización en infraestructura:**
   - El puerto `SpreadsheetGenerator` recibe celdas tipadas discriminadas:
     - `{ kind: "string", value: string | null }`
     - `{ kind: "currency_cents", cents: number | null }` → en adaptador: `Number` real `cents / 100` con formato `#,##0.00" €"`.
     - `{ kind: "bps_percent", bps: number | null }` → en adaptador: `Number` real `bps / 10000` con formato `0.00%`.
     - `{ kind: "ratio_percent", ratio: number | null }` → en adaptador: `Number` real `ratio` con formato `0.00%`.
     - `{ kind: "integer", value: number | null }` → en adaptador: `Number` real con formato `#,##0`.
     - `{ kind: "kid_hundredths", hundredths: number | null }` → en adaptador: `Number` real `hundredths / 100` con formato `0.00`.
     - `{ kind: "decimal_text", value: string | null, format?: string }` → para `infoUnits`, parseado **únicamente en infraestructura** (nunca `parseFloat` en `src/domain/`).
     - `{ kind: "date_iso", isoDate: string | null }` (`YYYY-MM-DD`) → en adaptador: `new Date(Date.UTC(y, m - 1, d))` con formato `dd/mm/yyyy` (cero `new Date()` en `domain/` ni `application/`).
     - `{ kind: "boolean_es", value: boolean }` → `"Sí"` / `"No"`.
   - Toda pestaña tabular lleva `stickyRowsCount: 1` (cabecera congelada en negrita sobre fondo sutil `#F1F5F9` con borde inferior `#CBD5E1`) y anchos de columna calculados de forma legible.

### 2.4 Seguridad OWASP, CSP y Guardrails
1. **Protección OWASP CWE-1236 (*Excel/CSV Formula Injection*):**
   - Helper dedicado `src/infrastructure/reports/spreadsheet-sanitizer.ts`:
     - Toda celda `{ kind: "string" }` que comience (en el primer carácter o tras espacios/tabuladores iniciales) por `=`, `+`, `-`, `@`, `\t` (`\u0009`) o `\r` (`\u000D`) se prefija con `'` (comilla simple) para neutralizar ejecución de fórmulas en Excel/LibreOffice.
     - Se eliminan caracteres de control NUL (`\u0000`) y se valida el nombre de pestaña (máx. `31` caracteres, sin `[]:*?/\`).
     - Las celdas numéricas (`currency_cents`, `bps_percent`, `integer`, etc.) se escriben como tipo `Number` de Excel, por lo que importes negativos (ej. `-1.250,50 €`) **nunca** sufren corrupción ni pierden su carácter numérico.
2. **Seguridad HTTP y descarga binaria autenticada:**
   - Todos los endpoints `/api/reports/*` pasan por `sessionAuthMiddleware` (`c.get("userId")`), validación `Host`, `postAuthCsrfMiddleware` (exige `X-Cierre-Client: web`), `noStoreCacheMiddleware` (`Cache-Control: no-store`), `secureHeaders` (`X-Content-Type-Options: nosniff` y CSP `connect-src 'self'` intacta) y nuevo bucket `reports` en `rate-limit.ts` (`30 req/min`).
   - `Content-Disposition: attachment; filename="fintrack-libro-contable-YYYY-MM.xlsx"` se construye exclusivamente con el `YearMonth` validado por Zod (solo ASCII seguro `[a-z0-9.-]`, cero entrada libre del usuario).
   - En frontend, `apiDownloadBlob()` en `src/ui/api/http-client.ts` descarga vía `fetch(..., { credentials: "same-origin", headers: { "X-Cierre-Client": "web" } })`, gestiona reintento `401` con `bootstrapSession()`, convierte a `Blob` y dispara descarga local con `URL.createObjectURL(blob)` + `URL.revokeObjectURL` sin relajar la CSP.
3. **Clean Code y Guardrails (`AGENTS.md §5.3`):**
   - Ningún cambio en `eslint.config.js`, `scripts/check-guardrails.mjs`, `schema.ts` ni `backup.contract.ts`.
   - Todos los módulos cumplen límites por defecto: archivos prod `≤ 350` L (techo ESLint `500`), funciones `≤ 80` L (`120`), componentes `.tsx` `≤ 150` L (`220`), `complexity ≤ 15` (`20`), `max-params ≤ 4` (`5`).

---

## 3. Arquitectura de Módulos, Contratos y Rutas

### 3.1 Contratos Compartidos (`src/shared/contracts/reports.contract.ts`)
- `ReportPeriodPresetSchema = z.enum(["last_closed_month", "quarter", "year", "custom"])`.
- `ExecutiveReportBlockKeySchema = z.enum(["buckets", "accounts_savings", "vehicles", "goals"])`.
- `ReportsMetadataResponseSchema`: `{ currentMonth, latestClosedMonth, earliestMonth, availableYears, hasData }`.
- `ExecutiveReportQuerySchema`: `{ fromMonth: YearMonthSchema, toMonth: YearMonthSchema }` con `.refine` (`fromMonth <= toMonth`).
- `ExecutiveReportResponseSchema`:
  - `hasData: boolean`
  - `period: { fromMonth, toMonth, monthsCount, generatedAt, hasEstimatedValues, baselineMonth }`
  - `kpis: { netWorthCents, startNetWorthCents, periodDeltaCents, periodDeltaRatio, liquidityCents, liquidityShareRatio, portfolioCents, portfolioNetContributedCents, portfolioGainLossCents, portfolioGainLossRatio, periodIncomeCents, periodExpenseCents, periodAdjustmentCents, periodNetSavingsCents, periodSavingsRateRatio }`
  - `netWorthSeries`: reutiliza `NetWorthHistoryPointSchema`
  - `savingsSeries`: reutiliza `MonthlyFlowHistoryPointSchema`
  - `distribution`: reutiliza `DistributionSchema`
  - `buckets`: bloque de estado de cubos al cierre `toMonth` (`hasData`, `weightedKidHundredths`, `kidCoverageBps`, `rebalanceRequiredCount`, `ytdYear`, `ytdReturnBps`, `ytdGainLossCents`, `buckets`, `unassigned`)
  - `accounts`: `{ rows: ExecutiveAccountRowDto[], totals: { periodIncomeCents, periodExpenseCents, closingBalanceCents }, archivedInPeriodCount }`
  - `vehicles`: `{ positions: PortfolioPositionDto[], totals: { netContributedCents, currentValueCents, gainLossCents, gainLossRatio }, liquidatedInPeriod: LiquidatedVehicleNoteDto[] }`
  - `goals`: `{ year: number, summary, goals }` (reutilizando `GoalWithProgressSchema`)
- `LedgerReportQuerySchema`: `{ asOfMonth: YearMonthSchema.optional() }`.

### 3.2 Mapa de Endpoints REST (`/api/reports`)

| Método y Ruta | Caso de uso | Respuesta | Notas |
|---|---|---|---|
| `GET /api/reports/metadata` | `GetReportsMetadataUseCase` | `200 application/json` (`ReportsMetadataResponseSchema`) | Devuelve `currentMonth`, `latestClosedMonth`, `earliestMonth`, `availableYears`, `hasData`. |
| `GET /api/reports/executive` | `GetExecutiveReportUseCase` | `200 application/json` (`ExecutiveReportResponseSchema`) | Query `?fromMonth=YYYY-MM&toMonth=YYYY-MM`. Error `400` si rango inválido o futuro. |
| `GET /api/reports/ledger.xlsx` | `GenerateLedgerWorkbookUseCase` | `200 application/vnd.openxmlformats-officedocument.spreadsheetml.sheet` | Query opcional `?asOfMonth=YYYY-MM` (default mes actual). `Content-Disposition: attachment; filename="fintrack-libro-contable-YYYY-MM.xlsx"`. |

### 3.3 Rutas React y `@media print`
- En `src/ui/App.tsx`:
  - Rutas estándar dentro de `<AppShell>` (vía layout con `<Outlet />`), añadiendo `<Route path="/reports" element={<ReportsPage />} />`.
  - Ruta imprimible dedicada **fuera de `<AppShell>`**: `<Route path="/reports/executive/print" element={<ExecutivePrintPage />} />`.
- En `src/ui/styles/globals.css`:
  - Reglas `@page { size: A4 portrait; margin: 12mm; }` y bloque `@media print` preservando colores semánticos y gráficos (`print-color-adjust: exact`), fondo blanco puro y eliminación de sombras de hoja.
- En gráficas Recharts de `/reports/executive/print`:
  - Dimensiones explícitas fijas (`width={680} height={210}` para evolución patrimonial, `width={680} height={150}` para cubos, `width={680} height={190}` para ingresos/gastos/ahorro), **`isAnimationActive={false}`** y sin `ResponsiveContainer`.

---

## 4. Plan por sesiones acotadas (`S55`–`S58`)

### Sesión `S55` — Backend A1: Contratos, Metadatos y Dossier Ejecutivo JSON (~12 archivos)
- **Shared:**
  - Crear `src/shared/contracts/reports.contract.ts` y exportar desde `src/shared/contracts/index.ts`.
- **Domain:**
  - Crear `src/domain/services/reports/executive-period.helpers.ts` (resolución de baseline, rangos de meses y agregación de flujos del periodo).
  - Crear `src/domain/services/reports/executive-accounts-vehicles.helpers.ts` (filtrado de tablas al cierre y detección de vehículos liquidados y cuentas archivadas en el periodo).
  - Crear `src/domain/services/reports/ExecutiveReportBuilder.ts` (composición pura reutilizando `BalanceCalculator`, `PortfolioCalculator`, `DistributionCalculator`, `BucketsCalculator`, `GoalCalculator`).
- **Application:**
  - Crear `src/application/use-cases/reports/GetReportsMetadata.ts`.
  - Crear `src/application/use-cases/reports/GetExecutiveReport.ts`.
  - Crear `src/application/use-cases/reports/index.ts`.
- **Infrastructure:**
  - Crear `src/infrastructure/di/modules/reports.module.ts` y registrar `reports` en `src/infrastructure/di/container.ts`.
  - Crear `src/infrastructure/http/routes/reports.routes.ts` (`GET /metadata` y `GET /executive`), añadir bucket `reports` (`30 req/min`) en `src/infrastructure/http/middleware/rate-limit.ts` y montar `/api/reports` en `src/infrastructure/http/server.ts`.
- **Tests:**
  - `src/domain/services/reports/__tests__/ExecutiveReportBuilder.test.ts`
  - `src/infrastructure/http/routes/__tests__/reports.executive.test.ts` (SQLite `:memory:` con migraciones Drizzle reales + OWASP `401`/`403`/`400` + aislamiento `userId`).

### Sesión `S56` — Backend A2: Puerto `SpreadsheetGenerator`, Adaptador `write-excel-file` y Libro Excel 8 Pestañas (~14 archivos)
- **Prerrequisito manual previo:** `pnpm add write-excel-file`.
- **Domain:**
  - Crear `src/domain/ports/SpreadsheetGenerator.ts` (modelo de libro, pestañas, columnas y celdas tipadas discriminadas).
  - Crear `src/domain/services/reports/ledger-summary-sheets.ts` (pestaña 1 `Resumen`).
  - Crear `src/domain/services/reports/ledger-accounts-flows-sheets.ts` (pestañas 2 `Cuentas` y 3 `Flujo mensual`).
  - Crear `src/domain/services/reports/ledger-portfolio-sheets.ts` (pestañas 4 `Vehículos`, 5 `Valoraciones` y 6 `Transacciones`).
  - Crear `src/domain/services/reports/ledger-planning-sheets.ts` (pestañas 7 `Objetivos` y 8 `Cubos y rebalanceo`).
  - Crear `src/domain/services/reports/LedgerWorkbookBuilder.ts` (ensamblaje ordenado de las 8 pestañas).
- **Application:**
  - Crear `src/application/use-cases/reports/GenerateLedgerWorkbook.ts` (inyecta `SpreadsheetGenerator` + repositorios necesarios + `Clock`, valida `asOfMonth <= currentYearMonth` y genera `filename` determinista).
- **Infrastructure:**
  - Crear `src/infrastructure/reports/spreadsheet-sanitizer.ts` (mitigación OWASP CWE-1236 y sanitización de nombres de pestaña).
  - Crear `src/infrastructure/reports/WriteExcelSpreadsheetGenerator.ts` (adaptador `write-excel-file/node` con conversión de céntimos/bps/fechas ISO, formatos europeos, cabeceras fijas y negrita).
  - Actualizar `reports.module.ts`, `container.ts` (permitiendo inyectar `spreadsheetGenerator` en tests si se necesita) y `reports.routes.ts` añadiendo `GET /api/reports/ledger.xlsx` con cabeceras MIME y `Content-Disposition` seguras (`fintrack-libro-contable-YYYY-MM.xlsx`).
- **Tests:**
  - `src/infrastructure/reports/__tests__/spreadsheet-sanitizer.test.ts`
  - `src/infrastructure/reports/__tests__/WriteExcelSpreadsheetGenerator.test.ts`
  - `src/domain/services/reports/__tests__/LedgerWorkbookBuilder.test.ts`
  - `src/infrastructure/http/routes/__tests__/reports.ledger.test.ts` (SQLite `:memory:`, descarga binaria real, verificación de firma ZIP/XLSX, `Content-Disposition`, OWASP `401`/`403`/`400` y Formula Injection end-to-end).

### Sesión `S57` — Frontend B1: Pantalla `/reports`, Descarga Binaria Autenticada y Sidebar (~11 archivos)
- **API Client:**
  - Ampliar `src/ui/api/http-client.ts` con `apiDownloadBlob()` (`X-Cierre-Client: web`, reintento `401`, parseo de `ApiErrorSchema` y extracción segura de filename).
  - Crear `src/ui/api/reports.api.ts` (`useReportsMetadata`, `useExecutiveReport`, `useDownloadLedgerExcel`).
- **Layout y Routing:**
  - Añadir enlace **Informes** (`/reports`, icono `FileText`) en `src/ui/layout/AppShell.tsx`.
  - Registrar ruta `/reports` en `src/ui/App.tsx`.
- **Feature `src/ui/features/reports/` (fiel a `28-reports-overview.png`):**
  - `reports-period.helpers.ts` (resolución de presets `last_closed_month` / `quarter` / `year` / `custom`, validación `fromMonth <= toMonth`, generación/parseo de query params para `/reports/executive/print`).
  - `ExecutiveReportCard.tsx` (selector de 4 presets, pickers dinámicos, texto de cobertura en meses, grid 2×2 de 4 bloques opcionales, CTA navegación a `/reports/executive/print`).
  - `LedgerExportCard.tsx` (selector `Mes de corte`, grid 2×4 de las 8 pestañas, callout informativo, CTA descarga `.xlsx` con spinner/estado deshabilitado y toast).
  - `ReportsPage.tsx` (orquestación de estados Loading, Empty, Error de API y grid 12 cols).
- **Tests:**
  - `src/ui/api/__tests__/http-client.download.test.ts`
  - `src/ui/features/reports/__tests__/reports-period.helpers.test.ts`
  - `src/ui/features/reports/__tests__/ReportsPage.test.tsx`

### Sesión `S58` — Frontend B2: Vista Imprimible A4 `/reports/executive/print`, `Doc-Sync` y Playwright E2E (~16 archivos)
- **Estilos y Routing:**
  - Añadir `@page` y reglas `@media print` en `src/ui/styles/globals.css`.
  - Refactorizar `src/ui/App.tsx` con layout `<AppShell>` (`<Outlet />`) para que `/reports/executive/print` se renderice sin sidebar ni header móvil.
- **Vista imprimible `src/ui/features/reports/print/` (fiel a `29-reports-executive-print.png`):**
  - `ExecutivePrintPage.tsx` (barra *sticky* `print:hidden` con *Volver a Informes* + *Imprimir / Guardar como PDF* → `window.print()`, validación de query params, estados Loading/Empty/Error y montaje condicional de bloques).
  - `PrintDocumentHeader.tsx` + `PrintKpiGrid.tsx`.
  - `PrintNetWorthChart.tsx` (`AreaChart` estático `width={680} height={210}`, `isAnimationActive={false}`).
  - `PrintDistributionSection.tsx` (tablas `Por tipo de activo` y `Por entidad`).
  - `PrintBucketsSection.tsx` (resumen KID + tabla 4 cubos/`Sin asignar` + `BarChart` estático `width={680} height={150}`, `isAnimationActive={false}`).
  - `PrintAccountsSavingsSection.tsx` (`ComposedChart` estático `width={680} height={190}`, `isAnimationActive={false}` + tabla de cuentas + nota archivadas).
  - `PrintVehiclesSection.tsx` (tabla posiciones + totales + nota de liquidaciones en el periodo).
  - `PrintGoalsSection.tsx` (progreso y badges de objetivos del año).
- **`Doc-Sync` obligatorio:**
  - `docs/blueprint.md`: añadir `Spec 20` (`S55`–`S58`) en §1, los 3 endpoints `GET /api/reports/*` en §5.2 y la referencia de uso en §6.
  - `docs/architecture.md`: añadir **ADR-14** y actualizar §5 de testing.
  - `docs/design/design.md`: añadir **Informes** (`/reports`) al sidebar (§4), documentar estándar `@media print` A4, añadir capturas `28`–`29` (§5) y registrar la feature en §8.2.
  - `README.md`: actualizar lista de funcionalidades/pantallas (29 capturas Stitch, sin fiscalidad).
- **Tests UI y E2E:**
  - `src/ui/features/reports/print/__tests__/ExecutivePrintPage.test.tsx` (render de bloques según query params, disparo de `window.print()`, estados vacío/error/parámetros inválidos).
  - `e2e/reports-and-export.spec.ts` (contra servidor compilado real).

---

## 5. Plan TDD y Verificación

- **Unitarios (`domain/` + `infrastructure/reports/` + helpers UI):**
  - `ExecutiveReportBuilder`: variación patrimonial correcta para 1 mes (igual a MoM), trimestre (cierre Q vs cierre mes anterior al Q), año natural (`2026-01..2026-12` vs `2025-12`) y primer periodo sin historial previo; inclusión de cuentas/vehículos archivados en series históricas y exclusión en tabla de cierre cuando su saldo/valor es `0,00 €`; detección de vehículos liquidados en el periodo; cuadre exacto de `buckets`, `distribution` y `goals` al corte `toMonth`.
  - `LedgerWorkbookBuilder`: generación exacta de las 8 pestañas con orden, columnas y tipos discriminados correctos, inclusión de entidades activas y archivadas con estado/fecha archivo, evaluación multi-año de objetivos y cuadre de totales con `Resumen`.
  - `spreadsheet-sanitizer`: neutralización de `=SUM(A1)`, `+1+1`, `-2+3`, `@SUM(A1)`, `\t=1`, `\r=1`, `  =cmd`, preservación intacta de texto normal (`Cuenta Nómina ING`), eliminación de NUL y sanitización de nombres de hoja.
  - `WriteExcelSpreadsheetGenerator`: produce un `Uint8Array` XLSX válido (cabecera ZIP `50 4B 03 04`), convierte céntimos negativos/positivos a números Excel reales sin corromper negativos con comillas, escribe fechas nativas y respeta cabeceras fijas.
  - `reports-period.helpers`: cálculo exacto de rangos de los 4 presets (incluyendo fallback cuando `latestClosedMonth === null`) y serialización/deserialización de query params.
- **Integración SQLite `:memory:` (con migraciones Drizzle reales `0000`–`0007`):**
  - `GET /api/reports/metadata`, `GET /api/reports/executive` y `GET /api/reports/ledger.xlsx`:
    - `401` sin cookie `cierre_session`, `403` sin `X-Cierre-Client: web`, `400` ante `fromMonth > toMonth`, mes futuro o formato inválido.
    - Aislamiento estricto por `userId` (datos de otro usuario nunca aparecen ni en el dossier ni en el `.xlsx`).
    - `GET /api/reports/ledger.xlsx`: `Content-Type` OOXML exacto, `Content-Disposition` con nombre sanitizado, `Cache-Control: no-store`, `X-Content-Type-Options: nosniff` y sanitización real de un nombre/nota con fórmula `=HYPERLINK("http://evil")`.
- **Componentes UI (Vitest + Testing Library):**
  - `ReportsPage`: cambio entre los 4 presets, validación de rango personalizado inválido, toggle de las 4 casillas y navegación a `/reports/executive/print` con query params exactos; selección de mes de corte y disparo de descarga `.xlsx` con estado de carga y manejo de error de API.
  - `ExecutivePrintPage`: ocultación/visualización selectiva de los 4 bloques opcionales, llamada a `window.print()`, nota de vehículos liquidados, estado vacío y error con reintentar.
  - `apiDownloadBlob`: envía `X-Cierre-Client: web`, reintenta una vez ante `401` tras `bootstrapSession()` y propaga `ApiClientError` en `400`/`500`.
- **Playwright E2E (`e2e/reports-and-export.spec.ts`):**
  1. Navegar desde el sidebar a **Informes** (`/reports`) con datos reales/demo cargados.
  2. Seleccionar preset `Año` y desmarcar 1 bloque opcional → pulsar *Abrir vista previa e imprimir PDF* → verificar navegación a `/reports/executive/print` **sin sidebar**, presencia de los KPIs, SVGs Recharts renderizados con `width > 0`, presencia de los bloques marcados y ausencia del bloque desmarcado.
  3. Volver a `/reports`, seleccionar mes de corte y pulsar *Descargar libro Excel (.xlsx)* → interceptar/capturar descarga real, verificar nombre `fintrack-libro-contable-YYYY-MM.xlsx`, cabecera `Content-Type` OOXML y firma binaria ZIP `PK` válida no vacía.
