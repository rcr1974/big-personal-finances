# Spec 26 — Manual de Usuario Integrado, Ventana Técnica de Cálculos y Ayuda Contextual (`S88`–`S91`)

> **Sesiones asignadas:**
> - `S88` (Parte A — Contratos Zod `help.contract.ts`, Catálogo Detallado de 19 Fichas Técnicas de Cálculo verificadas contra `src/domain/services/`, Buscador Puro NFD y Tests TDD de Integridad): `feat(s88-spec26): contratos help, 19 fichas tecnicas de calculo y motor de busqueda`
> - `S89` (Parte B1 — Contenido Editorial Exhaustivo de las 13 Secciones del Manual en Módulos SRP + Tests TDD de Integridad Referencial): `feat(s89-spec26): manual detallado de las 13 secciones y tests de integridad`
> - `S90` (Parte B2 — Componente Nivel 2a `SectionHelpLink`, Pantalla `/help` y `/help/:sectionId`, Ventana Modal `CalculationDetailDialog` (`?calc=...`), Directorio de Cálculos, Buscador Instantáneo y Enlace `Ayuda` en `AppShell`): `feat(s90-spec26): pantalla de ayuda, modal tecnico de calculos y enlace en sidebar`
> - `S91` (Parte B3 — Enlaces Contextuales `<SectionHelpLink />` en las 13 Secciones + 3 Vistas de Detalle, Test Guardián `help-coverage-guard.test.ts`, Triggers `Help-Sync` en `scripts/audit-preflight.mjs`, Verificación `Doc-Sync` y Suite Playwright E2E): `feat(s91-spec26): enlaces contextuales en cabeceras, guardia help-sync y e2e`
>
> **Dependencias de paquetes:** **Cero paquetes nuevos** (reutiliza `zod`, `react-router-dom`, `lucide-react` y primitivos `shadcn/ui` como `Dialog`, `Input`, `Badge`, `Button` ya instalados; sin librerías externas de Markdown ni LaTeX).
>
> **Referencias visuales (`S90`–`S91`):** `docs/design/design.md` (secciones 2, 3, 4, 5 y 8) + capturas Google Stitch:
> - `docs/design/screens/43-help-manual-section.png` (Manual de usuario `/help/:sectionId` con índice lateral de 13 secciones y 5 tarjetas)
> - `docs/design/screens/44-help-calculation-modal.png` (Ventana modal técnica `CalculationDetailDialog` abierta sobre `?calc=...`)
> - `docs/design/screens/45-help-calculations-index-and-search.png` (Buscador instantáneo agrupado + directorio filtrable de los 19 cálculos)
> - `docs/design/screens/46-help-contextual-header-link.png` (Pill discreto `(? ) Ayuda` junto al `<h1>` en cabeceras operativas)

---

## 1. Objetivo, dependencias y análisis de impacto

- **Depende de:**
  - `Spec 00`–`Spec 25` (todas las 13 secciones operativas, 3 vistas de detalle, 2 vistas imprimibles A4 y motores de cálculo puros en `src/domain/services/`).
  - `Spec 11` (runtime único de producción + suite Playwright E2E).
- **Objetivo:**
  Integrar en FinTrack un **manual de usuario detallado, navegable y 100 % offline** accesible desde una nueva sección **`Ayuda`** (`/help` y `/help/:sectionId`) y mediante enlaces directos en la cabecera de cada pantalla, garantizando:
  1. **Manual descriptivo exhaustivo sección a sección (13/13):** cubrir de forma clara y completa todas las secciones reales de FinTrack (*Dashboard*, *Cierre Mensual*, *Cuentas y Flujo*, *Cartera*, *Transacciones*, *Objetivos*, *Cubos*, *Análisis*, *Test de estrés*, *Plan de jubilación*, *Watchlist*, *Informes* y *Ajustes y Datos*), explicando propósito, flujos paso a paso, pestañas, drawers/modales, vistas de detalle, campos (etiquetas exactas de UI, obligatoriedad, reglas e invariantes), gráficas/KPIs y casos borde.
  2. **Explicaciones técnicas detalladas en ventana modal (`CalculationDetailDialog`):** separar la lectura descriptiva diaria del detalle matemático riguroso mediante **19 fichas técnicas de cálculo** fieles a `src/domain/services/` (incluyendo Correlación de Pearson, Solapamiento X-Ray, Modified Dietz, Drawdown/Regímenes, Sharpe/Sortino/Calmar, Beta/Alpha/`R²`/Capture, Rolling Returns, Cascada de 3 niveles de Test de estrés, Replay de crisis, Jubilación en euros constantes + 19% + Monte Carlo, Saldos en cascada, *Carry-forward*, Objetivos/Pace y Dividendos). Cada ficha se abre en una ventana modal limpia con `?calc=<calculationId>`, mostrando fórmula legible, algoritmo paso a paso, ejemplo numérico en `es-ES` (`tabular-nums`) y casos borde.
  3. **Acceso contextual inmediato desde cualquier sección:** insertar el componente compartido Nivel 2a `<SectionHelpLink sectionId="..." />` junto al título `<h1>` en las **13 pantallas principales y 3 vistas de detalle** (captura `46`), llevando directamente a `/help/<sectionId>`.
  4. **Buscador instantáneo y directorio de cálculos:** búsqueda local sin latencia insensible a acentos (NFD) sobre secciones, opciones, campos y cálculos, más una vista dedicada del **Índice de cálculos técnicos (19)** filtrable por área (captura `45`).
  5. **Mantenimiento continuo garantizado (`Help-Sync`):** blindar el manual frente a futura deriva mediante la política `Help-Sync` en `AGENTS.md` §5.5, el test guardián automático `help-coverage-guard.test.ts` (falla en `pnpm test:run` si una futura Spec crea una feature/página sin manual ni `<SectionHelpLink />`), `Help-Sync Triggers` en `scripts/audit-preflight.mjs` y las skills `close-spec-audit` / `full-project-audit`.
- **Análisis de impacto arquitectónico (0 impacto en BD / Backup / REST):**
  - **SQLite (`schema.ts`) y migraciones `drizzle/`:** **0 tablas nuevas, 0 columnas nuevas, 0 migraciones** (se mantienen **24 tablas**).
  - **Backup JSON portable (`Spec 10`):** **0 cambios** (se mantiene `schemaVersion: 11`, retrocompatible `v1`–`v10`, sin impacto en `BackupIntegrityValidator`, `LoadDemoData`, `ResetAppData` ni `sample-data`).
  - **Backend / Endpoints REST (`/api/*`):** **0 endpoints nuevos** (manual 100 % estático tipado en `src/shared/contracts/help.contract.ts` + `src/ui/features/help/content/`, 0 latencia, 100 % offline instantáneo, 0 superficie OWASP adicional).
  - **Gráficas Recharts:** **0 gráficas nuevas** (se mantienen **19 gráficas**).
  - **Componentes compartidos UI:** **1 nuevo componente Nivel 2a** (`src/ui/components/SectionHelpLink.tsx`).
  - **Pruebas E2E:** **1 nueva suite** (`e2e/help-manual.spec.ts`).
- **Fuera de alcance explícito (Anti-Scope):**
  - **NO** añadir tablas SQLite, endpoints REST ni estado persistido de lectura/favoritos del manual (KISS/YAGNI).
  - **NO** renderizar HTML crudo ni Markdown sin parseo declarativo (`dangerouslySetInnerHTML` e `innerHTML` están estrictamente prohibidos por `scripts/check-guardrails.mjs` y OWASP XSS).
  - **NO** eliminar ni sustituir `RetirementHelpDrawer` (*«¿De dónde saco estos datos?»* con el conversor `14→12` y fuentes oficiales en España en `/retirement`): el nuevo `<SectionHelpLink sectionId="retirement" />` coexiste junto a él.
  - **NO** introducir librerías externas de renderizado matemático/Markdown (`katex`, `marked`, `react-markdown`, etc.).
  - **NO** modificar `eslint.config.js`, `tsconfig.json`, `scripts/check-guardrails.mjs` ni migraciones SQLite previas (`0000`–`0012`).

---

## 2. Reglas de negocio, contratos tipados e invariantes

### 2.1 Contratos Zod compartidos (`src/shared/contracts/help.contract.ts`)
Se define un nuevo contrato compartido con 3 enums cerrados Zod y los esquemas estructurados de validación del catálogo:

- **`HelpSectionGroupSchema` (5 grupos):**
  - `"overview"` (*Vista global*), `"daily_wealth"` (*Patrimonio diario*), `"planning"` (*Planificación*), `"market"` (*Mercado*), `"outputs_system"` (*Salidas y sistema*).
- **`HelpSectionIdSchema` (13 secciones reales):**
  - `"dashboard"`, `"monthly-close"`, `"accounts"`, `"portfolio"`, `"transactions"`, `"goals"`, `"buckets"`, `"stress-test"`, `"retirement"`, `"analysis"`, `"watchlist"`, `"reports"`, `"settings"`.
- **`HelpCalculationCategorySchema` (4 categorías del directorio de cálculos):**
  - `"wealth_flow"` (*Patrimonio y flujo*, 5 fichas)
  - `"goals_buckets"` (*Objetivos y cubos*, 3 fichas)
  - `"quantitative_market"` (*Cuantitativa y mercado*, 8 fichas)
  - `"stress_retirement"` (*Estrés y jubilación*, 3 fichas)
- **`HelpCalculationIdSchema` (19 fichas técnicas de cálculo):**
  - `"balance-cascade"`, `"savings-rate"`, `"portfolio-carry-forward"`, `"net-worth-distribution"`, `"monthly-close-anomalies"`, `"goals-pace"`, `"buckets-rebalance-kid"`, `"buckets-modified-dietz"`, `"returns-compound-rule-2b"`, `"drawdown-regimes"`, `"risk-ratios"`, `"benchmark-regression"`, `"rolling-returns"`, `"correlation-matrix"`, `"xray-overlap"`, `"dividends-analytics"`, `"stress-sensitivity-runway"`, `"stress-crisis-replay"`, `"retirement-projection-mc"`.

- **Esquemas estructurados de contenido (100 % declarativos, sin HTML crudo):**
  - `HelpSectionOptionSchema`: `{ title, badge?, summary, details: readonly string[] }` (pestañas, vistas secundarias, drawers y flujos paso a paso).
  - `HelpFieldDocSchema`: `{ name, requirement: "Obligatorio" | "Opcional" | "Condicional" | "Filtro" | "Editable al vuelo" | "Calculado" | "Solo lectura", description, rule?: string }`.
  - `HelpWorkflowStepSchema`: `{ title, description }`.
  - `HelpTipSchema`: `{ variant: "info" | "warning", title, body }`.
  - `HelpSectionEntrySchema`:
    - `id: HelpSectionId`
    - `group: HelpSectionGroup`
    - `title: string`, `shortLabel: string`, `appRoute: string` (ruta operativa real de `App.tsx`, ej. `"/analysis"`), `summary: string`, `whenToUse: string`
    - `workflowSteps: readonly HelpWorkflowStep[]` (flujo práctico paso a paso)
    - `options: readonly HelpSectionOption[]` (todas las pestañas, acciones, drawers y subvistas de la sección)
    - `fields: readonly HelpFieldDoc[]` (tabla exhaustiva de campos, controles y reglas)
    - `kpisAndCharts?: readonly { name: string; description: string }[]` (KPIs y gráficas de la sección)
    - `calculationIds: readonly HelpCalculationId[]` (enlaces a `CalculationDetailDialog`)
    - `tips: readonly HelpTip[]` (consejos prácticos y casos borde)
    - `keywords: readonly string[]` (términos adicionales para mejorar la búsqueda)
  - `HelpCalculationEntrySchema`:
    - `id: HelpCalculationId`
    - `category: HelpCalculationCategory`
    - `title: string`, `shortSummary: string`
    - `precisionBadge: string` (ej. `"Céntimos enteros · BalanceCalculator"`, `"Puntos básicos (bps) · BigInt"`, `"En memoria · Regla 2B"`, `"Monte Carlo determinista · Mulberry32"`)
    - `whatItMeasures: string`
    - `formula: string` (bloque monoespaciado limpio en texto/Unicode matemático legible)
    - `formulaLegend: readonly { symbol: string; meaning: string }[]`
    - `steps: readonly string[]` (algoritmo paso a paso fiel al código real en `src/domain/services/`)
    - `numericExample: { title: string; rows: readonly { label: string; value: string; emphasis?: "default" | "positive" | "negative" | "brand" }[]; takeaway: string }`
    - `edgeCases: readonly string[]`
    - `relatedSections: readonly HelpSectionId[]`
    - `keywords: readonly string[]`

### 2.2 Nivel de detalle obligatorio por sección (13 secciones reales)
Cada módulo de sección en `src/ui/features/help/content/sections/` debe documentar con precisión la funcionalidad real en producción (verificada contra `src/ui/features/<modulo>/` y `docs/blueprint.md`):

| # | `HelpSectionId` | Cobertura mínima obligatoria en el manual |
|---|---|---|
| 1 | `dashboard` | 4 KPIs consolidados, selector `6M / 1A / Todo`, Gráfica 1 (Patrimonio Neto apilado + `isEstimated`), distribución por tipo de cuenta/vehículo, pulso de objetivos del año, resumen de cuentas y CTA a Cierre Mensual. |
| 2 | `monthly-close` | Asistente completo en 4 pasos (Selección de mes y meses saltados + *Cerrar mes vacío*, Flujo mensual y cuadre por cuenta, Valoraciones de vehículos + asistencia opcional solo-lectura *Sugerir valoraciones desde Yahoo* `infoUnits × close` en `EUR`, Resumen + detector de anomalías ±25% configurable y guardado de borrador vs. cierre definitivo). |
| 3 | `accounts` | Dos pestañas (*Flujo mensual* y *Catálogo de cuentas*), saldos calculados en cascada sin sobrescritura, edición inline de ingresos/gastos, popover *Cuadrar saldo* (ajuste automático), `warnings[]` al editar meses pasados, Gráfica 2 (Ingresos/Gastos/Ahorro), alta/edición con catálogo dinámico de tipos, Cubo/KID `0–7`, *Zero-Balance Gate* y bloqueo de borrado con historial (`HistoryExistsError`). |
| 4 | `portfolio` | Vista general `/portfolio` (KPIs, Gráfica 3 *Valor vs. Aportado* con puntos huecos estimados, tabla y filtros) + detalle `/portfolio/:id` con sus 2 pestañas (**«Mi posición»**: Gráfica 4, tabla de valoraciones manuales y transacciones vinculadas; **«Ficha del fondo»**: perfil unificado Yahoo, estrellas Morningstar, TER vs categoría, 52s/medias, rentabilidad y riesgo 3/5/10A, ratios RV, calidad crediticia RF, histórico mensual puro y **Composición híbrida X-Ray** hasta 50 posiciones con `XRayCompositionEditorDrawer`, pegado rápido CSV/texto, atajo *100% este valor*, sectores y fusión no destructiva), alta/edición en `VehicleDrawer` con duplicados activos/archivados, `YahooTickerSearchPopover`, Política 2.B (sync en segundo plano) y *Zero-Balance Gate*. |
| 5 | `transactions` | 4 tipos (`transfer`, `buy`, `sell`, `switch`), filtros por fechas/tipo/cuenta/vehículo, tabla completa, *Venta total atómica* (`isFullLiquidation` poniendo valoración a `0,00 €` y archivando el vehículo en `UnitOfWork`), traspasos neutros en aportado global y recálculo en cascada al editar/borrar. |
| 6 | `goals` | Selector de año, 3 tipos (`annual_savings`, `net_worth_target`, `spending_cap`), 4 alcances (`global`, `accounts`, `vehicles`, `vehicle_types` dinámicos), `priorAccumulatedCents`, 6 estados (`completed`, `ahead`, `on_track`, `behind`, `warning`, `exceeded`) y lectura de la barra de ritmo esperado (`ProgressBarWithPace`). |
| 7 | `buckets` | Los 4 cubos fijos + `Sin asignar`, 4 KPIs (patrimonio, alertas, KID medio ponderado `0–7`, YTD), tabla expandible por cubo con desviación en `pp` y ajuste sugerido en `€`, Gráfica 8 *Real vs. Objetivo* (`% | €`), tabla de rentabilidad anual (`YTD` + histórico Modified Dietz), drawer *Editar objetivos y bandas* (`Σ = 100,00%`) y drawer *Asignar cubos y nivel KID*. |
| 8 | `analysis` | Aislamiento 100 % respecto al patrimonio, vínculo 1:1 con vehículos de Cartera + índices de referencia (semilla MSCI World EUR `2001–2025`), las 4 pestañas principales (*Comparativa anual* con tabla Excel, edición inline, `+ Añadir año`, Gráficas 5 y 6; *Riesgo y Benchmark* con `Rf`, Gráficas 9 y 10 y crisis `DD ≤ -10%`; *Correlación y Rolling* con Gráficas 11 y 12; *Solapamiento X-Ray* ponderado por Cartera vs. equitativo con banda interactiva de cobertura), carga CSV 2 fases (Investing.com ES / Yahoo `Adj Close`), carga Yahoo Finance 2 fases (rango y lote mensual) y las 5 pestañas del detalle `/analysis/:id` (Histórico mensual Gráfica 7, Cuantitativo, Radiografía X-Ray Gráfica 13, Dividendos y splits Gráfica 14, Ficha de mercado Política 1.A/2.B). |
| 9 | `stress-test` | Naturaleza no destructiva 100 % offline, Pestaña 1 (*Sensibilidad a caídas* `-10% / -20% / -30% / -X%` frente a MSCI World EUR, gasto mensual editable, 4 KPIs + colchón de liquidez, Gráficas 15 y 16, tabla vehículo a vehículo con badges `Dato real / Proxy / Manual` y pie de efectivo), Pestaña 2 (*Replay de crisis históricas* con 4 episodios curados EUR + episodios personalizados `10/10`, Gráfica 17 vs MSCI World y 60/40 EUR), `StressTestAssumptionDrawer` (6 proxies EUR y modo manual) y `CustomCrisisDialog`. |
| 10 | `retirement` | Operación en euros constantes de hoy e importes netos, Capas 1–3 progresivas (precarga real editable excluyendo Cubo 4 por defecto, 5 controles base, perfiles `Prudente / Base / Optimista / Ajuste manual` derivados de cubos, comparador **Escenario A vs. B** con escenarios guardados máx. 20), eventos puente (4 plantillas de 1 clic + máx. 30 eventos, indexación), ajustes avanzados (retención fiscal estimada `19%` sobre plusvalía acumulada, switch ilíquidos, inflación de referencia), diagnóstico + 3 palancas de corrección, Gráfica 18, prueba de estrés Monte Carlo determinista (Gráfica 19), tabla anual, relación con `RetirementHelpDrawer` (`14→12` pagas) y vista imprimible A4 `/retirement/print`. |
| 11 | `watchlist` | Catálogo desacoplado de seguimiento (estén o no en cartera), ficha enriquecida (ISIN, ticker, Yahoo ticker, Morningstar ID, gestora, categoría, TER, AUM, yield, benchmark, descripción, notas, etiquetas y enlaces estrictos `https://`), filtros por tipo/etiqueta/cartera, autocompletado en 2 fases desde Yahoo protegiendo valores manuales, las 4 pestañas comparativas (solapamiento equitativo), las 5 pestañas de `/watchlist/:id` y *Copiar histórico a Análisis* (atómico sin borrar de Watchlist). |
| 12 | `reports` | Los 2 informes patrimoniales fijos (sin informes fiscales): (1) **Dossier de situación y evolución** (4 presets de periodo, cobertura y 4 bloques opcionales → vista A4 `/reports/executive/print` vía `@media print` y PDF del navegador); (2) **Libro contable y cartera Excel (`.xlsx`)** con mes de corte y descripción de sus 8 pestañas (`Resumen`, `Cuentas`, `Flujo mensual`, `Vehículos`, `Valoraciones`, `Transacciones`, `Objetivos`, `Cubos y rebalanceo`) y protección OWASP CWE-1236. |
| 13 | `settings` | Preferencias locales (umbral de anomalías `5%–100%` y activación de alertas), **Catálogos de tipos** (`account_type` y `vehicle_type`, máx. 30 opciones, semillas protegidas, ocultar preservando `(Oculto)`, borrado condicionado a `usageCount === 0`), **Backup JSON portable** (`schemaVersion: 11`, retrocompatible `v1`–`v10`, exportación + importación en 2 fases con vista previa atómica), **Datos de ejemplo** (`LoadDemoData`) y **Zona de peligro / Reset** (confirmación literal `"BORRAR"`). |

### 2.3 Catálogo de 19 Fichas Técnicas de Cálculo (verificación 1:1 con `src/domain/services/`)
Durante `S88`, el agente debe verificar los umbrales y constantes reales directamente en el archivo de `src/domain/services/` correspondiente antes de escribir cada ficha:

1. `balance-cascade` → `BalanceCalculator.ts` + `balance-cascade.helpers.ts`
2. `savings-rate` → `BalanceCalculator.ts` (`GetMonthlyFlowsHistory`)
3. `portfolio-carry-forward` → `PortfolioCalculator.ts` + `portfolio-history.ts`
4. `net-worth-distribution` → `DistributionCalculator.ts`
5. `monthly-close-anomalies` → `AnomalyDetector.ts` + `MonthlyCloseValuationSuggester.ts`
6. `goals-pace` → `GoalCalculator.ts`
7. `buckets-rebalance-kid` → `buckets/buckets-allocation.ts` + `buckets/buckets-math.ts`
8. `buckets-modified-dietz` → `buckets/buckets-annual-performance.ts`
9. `returns-compound-rule-2b` → `ReturnMath.ts` + `instrument-analytics/rule-2b.ts` + `InstrumentAnalyticsCalculator.ts` + `MarketHistoryAggregator.ts`
10. `drawdown-regimes` → `quantitative/DrawdownCalculator.ts` + `quantitative/MarketRegimeDetector.ts`
11. `risk-ratios` → `quantitative/RiskMetricsCalculator.ts`
12. `benchmark-regression` → `quantitative/BenchmarkRegressionCalculator.ts`
13. `rolling-returns` → `quantitative/RollingReturnsCalculator.ts`
14. `correlation-matrix` → `quantitative/CorrelationMatrixCalculator.ts`
15. `xray-overlap` → `enrichment/XRayCompositionMerger.ts` + `XRayHoldingMatcher.ts` + `XRayOverlapCalculator.ts` + `XRayCoverageEvaluator.ts`
16. `dividends-analytics` → `enrichment/DividendAnalyticsCalculator.ts`
17. `stress-sensitivity-runway` → `stress-test/stress-test-sensitivity.ts` + `stress-test-runway.ts` + `stress-test-presets.ts`
18. `stress-crisis-replay` → `stress-test/stress-test-crisis-replay.ts`
19. `retirement-projection-mc` → `retirement/RetirementProjectionCalculator.ts` + `retirement-presets.ts` + `retirement-levers.ts` + `PensionConverter.ts` + `RetirementStressSimulator.ts`

### 2.4 Buscador instantáneo, deep-linking y seguridad
- **Normalización de búsqueda (`help-search.helpers.ts`):** normaliza NFD eliminando diacríticos y pasando a minúsculas (`"correlacion"` encuentra `"Correlación"`, `"xray"` / `"x-ray"` encuentra `"X-Ray"`), devolviendo resultados agrupados en **Cálculos técnicos** (prioritarios con acción directa *«Abrir ventana técnica →»*) y **Secciones y campos** (con salto directo a `/help/<sectionId>`).
- **Deep-linking URL:**
  - `/help` → redirige o muestra `/help/dashboard` por defecto (o `/help?view=calculations` para el directorio de los 19 cálculos).
  - `/help/:sectionId` → muestra la sección indicada; si `:sectionId` no pertenece a `HelpSectionIdSchema`, muestra un `InlineBanner` informativo no bloqueante y carga `dashboard` sin romper la navegación.
  - `?calc=<calculationId>` → si pertenece a `HelpCalculationIdSchema`, abre automáticamente `CalculationDetailDialog` con esa ficha; cerrar el modal limpia el query param `calc` preservando la sección activa.
- **Seguridad OWASP y Clean Code:**
  - Todo el texto del manual y las fórmulas se renderizan como nodos React declarativos (cero `dangerouslySetInnerHTML`, cero `eval`, cero enlaces externos no confiables).
  - Cada archivo de contenido (`sections/*.help.ts` y `calculations/*.calc.ts`) se mantiene en **Zona Verde (`≤ 350 L`)**; las secciones o fichas especialmente extensas se dividen limpiamente en sub-archivos cohesivos (p. ej. `analysis.help.ts` + `analysis-fields.help.ts`).

---

## 3. Rutas SPA y Componentes Compartidos

| Ruta SPA / Componente | Nivel / Ubicación | Comportamiento |
|---|---|---|
| `/help` y `/help/:sectionId` | Nivel 3 (`src/ui/features/help/HelpPage.tsx`) | Renderizadas dentro de `<AppShellLayout>`. Soportan `?view=calculations` y `?calc=<HelpCalculationId>`. |
| `SectionHelpLink` | **Nivel 2a (`src/ui/components/SectionHelpLink.tsx`)** | Presentacional puro (cero imports de `src/ui/api/`). Recibe `sectionId: HelpSectionId`, `calculationId?: HelpCalculationId`, `label?: string` (default `"Ayuda"`), `className?: string`. Enlaza a `/help/${sectionId}` (o con `?calc=...`) con `aria-label="Abrir manual de <Nombre sección>"` y estilo pill discreto junto al `<h1>` (captura `46`). |
| Enlace `Ayuda` en `AppShell` | Layout (`src/ui/layout/AppShell.tsx`) | Ubicado en el bloque inferior del sidebar entre *Ajustes y Datos* y *Apagar aplicación*, icono `CircleHelp`, estado activo `bg-brand-soft text-brand font-medium` (captura `43`). |

---

## 4. Escenarios funcionales y criterios de aceptación (`Given / When / Then`)

### Escenario 1 — Acceso contextual directo desde la cabecera de una sección
- **Given** el usuario está en `/analysis` (o en cualquiera de las otras 12 secciones y 3 vistas de detalle).
- **When** pulsa el enlace discreto `Ayuda` junto al título `<h1>` de la pantalla.
- **Then** navega directamente a `/help/analysis`, el índice lateral marca *Análisis* como activa, se muestra el manual detallado completo (resumen, pestañas, tabla de campos, cálculos técnicos y consejos) y el botón *«Ir a Análisis →»* permite volver de inmediato a `/analysis`.

### Escenario 2 — Apertura de ventana técnica de cálculo y sincronización de URL (`?calc=...`)
- **Given** el usuario está leyendo `/help/analysis`.
- **When** pulsa *«Ver cálculo detallado →»* en **Matriz de correlación mensual de Pearson (-1 a +1)** (o en **Radiografía X-Ray y Detector de solapamiento**).
- **Then** la URL se actualiza a `/help/analysis?calc=correlation-matrix` y se abre `CalculationDetailDialog` mostrando qué mide, la fórmula matemática en bloque monoespaciado, el algoritmo paso a paso, el ejemplo numérico en `tabular-nums`, los casos borde y chips de secciones relacionadas. Al pulsar `Entendido` o la tecla `Esc`, el modal se cierra y se limpia `?calc` permaneciendo en `/help/analysis`.

### Escenario 3 — Deep-link directo a un cálculo técnico
- **Given** el usuario navega directamente a `/help/analysis?calc=xray-overlap`.
- **When** se monta `HelpPage`.
- **Then** la sección activa es *Análisis* y `CalculationDetailDialog` se abre automáticamente mostrando la ficha de *Radiografía X-Ray híbrida y Detector de solapamiento*.

### Escenario 4 — Buscador instantáneo insensible a acentos y directorio de 19 cálculos
- **Given** el usuario está en `/help`.
- **When** escribe `"correlacion"` (sin tilde) o `"solapamiento"` en el buscador superior.
- **Then** aparece el desplegable de resultados instantáneos agrupado en *Cálculos técnicos* y *Secciones y campos*; pulsar sobre el cálculo abre directamente la ventana modal técnica, y pulsar *«Índice de cálculos técnicos (19)»* muestra el directorio completo filtrable por las 4 categorías.

### Escenario 5 — Navegación desde el sidebar y ruta de sección desconocida
- **Given** el usuario pulsa **Ayuda** en el bloque inferior del sidebar (`AppShell`).
- **When** entra en `/help` o introduce una ruta inexistente como `/help/seccion-inventada`.
- **Then** `/help` muestra por defecto la sección *Dashboard* con todo el índice lateral operativo, y una ruta desconocida muestra un aviso discreto no bloqueante con fallback limpio a *Dashboard* sin pantallas rotas.

### Escenario 6 — Convivencia limpia en Plan de jubilación (`/retirement`)
- **Given** el usuario está en `/retirement`.
- **When** observa la cabecera de la pantalla.
- **Then** el nuevo enlace `(? ) Ayuda` aparece junto al título `Plan de jubilación` llevando a `/help/retirement`, mientras el botón existente *«¿De dónde saco estos datos?»* sigue abriendo `RetirementHelpDrawer` con el conversor `14→12` y las fuentes oficiales sin regresiones.

### Escenario 7 — Guardia automática `Help-Sync` ante futuras features
- **Given** la suite de tests unitarios `help-coverage-guard.test.ts` se ejecuta en `pnpm test:run`.
- **When** se verifica la estructura del repositorio.
- **Then** confirma automáticamente que (1) toda carpeta de feature en `src/ui/features/*` (excepto `help`) tiene su entrada en `HELP_SECTION_IDS` y `HELP_SECTIONS`, (2) toda página `*Page.tsx` (excepto `*PrintPage.tsx` y `HelpPage.tsx`) incluye `SectionHelpLink`, y (3) todas las 19 fichas de cálculo y sus referencias cruzadas son válidas.

### Escenario 8 — Verificación E2E en build real de producción
- **Given** el servidor único de producción (`dist/server` + `dist/web`) arranca en Playwright.
- **When** se ejecuta `e2e/help-manual.spec.ts`.
- **Then** valida de extremo a extremo el acceso desde cabeceras de múltiples secciones, la navegación lateral, el buscador instantáneo, la apertura/cierre de los modales técnicos de Correlación y Solapamiento con `?calc=...` y el retorno operativo sin errores de consola ni de red.

---

## 5. Plan por sesiones acotadas (`S88`–`S91`)

### Sesión `S88` — Parte A: Contratos Zod, 19 Fichas Técnicas de Cálculo y Motor de Búsqueda (~14 archivos)
- **Shared:**
  - Crear `src/shared/contracts/help.contract.ts` (`HelpSectionGroupSchema`, `HelpSectionIdSchema`, `HelpCalculationCategorySchema`, `HelpCalculationIdSchema` y esquemas de secciones/cálculos).
- **Contenido técnico verificado contra `src/domain/services/` (`src/ui/features/help/content/calculations/`):**
  - `wealth-flow.calc.ts` (`balance-cascade`, `savings-rate`, `net-worth-distribution`, `monthly-close-anomalies`)
  - `portfolio-goals.calc.ts` (`portfolio-carry-forward`, `goals-pace`)
  - `buckets.calc.ts` (`buckets-rebalance-kid`, `buckets-modified-dietz`)
  - `returns-drawdown.calc.ts` (`returns-compound-rule-2b`, `drawdown-regimes`, `rolling-returns`)
  - `risk-regression.calc.ts` (`risk-ratios`, `benchmark-regression`, `correlation-matrix`)
  - `xray-dividends.calc.ts` (`xray-overlap`, `dividends-analytics`)
  - `stress-test.calc.ts` (`stress-sensitivity-runway`, `stress-crisis-replay`)
  - `retirement.calc.ts` (`retirement-projection-mc`)
  - `index.ts` (registro tipado `HELP_CALCULATIONS` y `HELP_CALCULATIONS_BY_ID`)
- **Buscador puro:**
  - Crear `src/ui/features/help/help-search.helpers.ts` (normalización NFD sin acentos, búsqueda sobre secciones, opciones, campos y cálculos, ranking determinista).
- **Tests TDD:**
  - `src/shared/contracts/__tests__/help.contract.test.ts`
  - `src/ui/features/help/__tests__/help-calculations-integrity.test.ts` (19/19 cubiertas, validación Zod estricta, `relatedSections` válidas, cero HTML crudo)
  - `src/ui/features/help/__tests__/help-search.helpers.test.ts` (acentos, mayúsculas, términos como `"correlacion"`, `"solapamiento"`, `"dietz"`, límite de resultados y query vacía).

### Sesión `S89` — Parte B1: Manual Detallado de las 13 Secciones + Tests de Integridad (~17 archivos)
- **Contenido editorial exhaustivo (`src/ui/features/help/content/sections/`):**
  - 1 archivo SRP por sección (`dashboard.help.ts`, `monthly-close.help.ts`, `accounts.help.ts`, `portfolio.help.ts`, `transactions.help.ts`, `goals.help.ts`, `buckets.help.ts`, `analysis.help.ts`, `stress-test.help.ts`, `retirement.help.ts`, `watchlist.help.ts`, `reports.help.ts`, `settings.help.ts`), extrayendo sub-archivo `*-fields.help.ts` si alguna sección muy extensa se acerca a 320 líneas para mantenerse holgadamente en Zona Verde (`≤ 350 L`).
  - `index.ts` (orden canónico por los 5 grupos, `HELP_SECTIONS`, `HELP_SECTIONS_BY_ID`, `HELP_SECTION_GROUPS`).
- **Tests TDD:**
  - `src/ui/features/help/__tests__/help-sections-integrity.test.ts` (valida las 13/13 secciones con `HelpSectionEntrySchema`, que todo `calculationId` enlazado existe en `HELP_CALCULATIONS_BY_ID`, que todas las 19 fichas están referenciadas al menos desde una sección, que todas las `appRoute` son rutas válidas, que cada sección tiene opciones, campos, pasos y consejos no vacíos, y cero HTML crudo).

### Sesión `S90` — Parte B2: Pantalla `/help`, Modal Técnico, Buscador, `SectionHelpLink` y Sidebar (~14 archivos)
- **Componente Nivel 2a:**
  - Crear `src/ui/components/SectionHelpLink.tsx` (reutilizable en todas las pantallas; solo importa `shared`, `ui-primitives`, `lucide-react`, `react-router-dom`).
- **Feature `/help` (`src/ui/features/help/`):**
  - `HelpPage.tsx` (rutas `/help` y `/help/:sectionId`, estado `?view=calculations` y `?calc=...`, fallback ante sección desconocida).
  - `HelpSidebarNav.tsx` (índice *sticky* agrupado en 5 bloques + acceso a `Índice de cálculos técnicos (19)` + selector compacto en móvil).
  - `HelpSearchBar.tsx` (input con popover de resultados instantáneos agrupados, cierre con `Esc` y limpieza con `×`).
  - `HelpSectionArticle.tsx` (las 5 tarjetas fieles a captura `43`: cabecera + `Ir a <Sección> →`, opciones/pestañas, flujo paso a paso, tabla de campos/reglas, bloque de cálculos técnicos con `Ver cálculo detallado →` y consejos/casos borde).
  - `CalculationDetailDialog.tsx` (ventana modal fiel a captura `44`: badges, qué mide, fórmula monoespaciada + leyenda, algoritmo numerado, ejemplo numérico `tabular-nums`, callout de casos borde y pie con secciones relacionadas / ver todos / entendido).
  - `HelpCalculationsIndexView.tsx` (directorio filtrable de las 19 fichas fiel a captura `45`).
- **Integración SPA y Layout:**
  - `src/ui/App.tsx`: añadir rutas `/help` y `/help/:sectionId` dentro de `<AppShellLayout>`.
  - `src/ui/layout/AppShell.tsx`: añadir enlace **Ayuda** (`/help`, icono `CircleHelp`) en el bloque inferior junto a *Ajustes y Datos*.
- **Tests UI (Vitest + Testing Library):**
  - `src/ui/components/__tests__/SectionHelpLink.test.tsx`
  - `src/ui/features/help/__tests__/HelpPage.test.tsx` (navegación entre secciones, fallback sección desconocida, buscador, directorio de cálculos, deep-link `?calc=...` y cierre de modal).
  - `src/ui/features/help/__tests__/CalculationDetailDialog.test.tsx` (renderizado completo de fórmula, pasos, ejemplo numérico, navegación a sección relacionada).

### Sesión `S91` — Parte B3: Enlaces Contextuales en 16 Cabeceras, Guardia `Help-Sync`, `audit-preflight.mjs` y E2E (~18 archivos)
- **Integración de `<SectionHelpLink />` junto al `<h1>` (captura `46`):**
  - 13 pantallas principales: `DashboardPage`, `MonthlyClosePage`, `AccountsPage`, `PortfolioPage`, `TransactionsPage`, `GoalsPage`, `BucketsPage`, `AnalysisPage`, `StressTestPage`, `RetirementPage` (coexistiendo con `RetirementHelpDrawer`), `WatchlistPage`, `ReportsPage`, `SettingsPage`.
  - 3 vistas de detalle: `VehicleDetailPage` (`portfolio`), `InstrumentDetailPage` (`analysis`), `WatchlistDetailPage` (`watchlist`).
- **Guardia automática `Help-Sync` (Vitest + Preflight):**
  - Crear `src/ui/features/help/__tests__/help-coverage-guard.test.ts` (verifica paridad automática entre carpetas `src/ui/features/*` y `HELP_SECTION_IDS`, y presencia de `SectionHelpLink` en todas las páginas `*Page.tsx` no imprimibles).
  - Actualizar `scripts/audit-preflight.mjs` añadiendo el bloque **`## Help-Sync Triggers`** (detecta cambios en `src/ui/features/*`, `src/ui/App.tsx`, `src/domain/services/*` o `src/shared/contracts/*` sin actualización paralela de `src/ui/features/help/content/*`, y añade el inventario de secciones/cálculos en `--all`).
- **Suite Playwright E2E:**
  - Crear `e2e/help-manual.spec.ts` cubriendo acceso desde cabeceras de múltiples secciones, navegación del índice, buscador instantáneo, ventana técnica de Correlación y Solapamiento con `?calc=...` y retorno operativo.
- **Verificación `Doc-Sync` final:**
  - Confirmar coherencia exacta de nombres de archivos/componentes con `docs/blueprint.md`, `docs/design/design.md`, `docs/architecture.md` y `README.md`.

---

## 6. Puerta de calidad y verificación

- **Durante cada sesión (`S88`–`S91`):** TDD estricto (`Red → Green → Refactor`) ejecutando primero tests acotados (`pnpm test:run <ruta>`), manteniendo todos los archivos en Zona Verde (`≤ 350 L` prod, `≤ 150 L` `.tsx`, `complexity ≤ 15`, cero `eslint-disable`, cero `any`, cero `dangerouslySetInnerHTML`).
- **Al cierre de cada sesión:** `pnpm verify` completo (`pnpm guardrails && pnpm lint && pnpm typecheck && pnpm test:run && pnpm build && pnpm test:e2e`).
