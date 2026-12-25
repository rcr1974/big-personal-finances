# Plan Maestro de Refactorización Clean Code, SRP y Reducción de Tokens (`R1`–`R7`)

> **Documento temporal de trabajo** para ejecutar las Fases 1–3 de saneamiento técnico antes de abrir la Spec 18.
> Cada sesión (`R2`–`R7`) está diseñada para ejecutarse en un **hilo limpio** y en **modo `/plan`**, tocando únicamente los archivos listados para mantener el consumo de tokens al mínimo.

---

## Reglas Innegociables para Todas las Sesiones (`R2`–`R7`)

1. **Cero cambios de comportamiento funcional:** refactor estructural puro; toda la lógica, contratos Zod, endpoints REST, esquema SQLite y comportamiento UI deben permanecer 100 % idénticos.
2. **Principio de Responsabilidad Única (SRP) + Arquitectura Hexagonal + Clean Code:**
   - Respetar estrictamente las fronteras de `AGENTS.md` (`eslint-plugin-boundaries`).
   - Todo archivo nuevo o refactorizado debe pasar **sin warnings ni errores** las reglas de `eslint.config.js`:
     - Prod `.ts`: `max-lines: 350`, `max-lines-per-function: 80`, `complexity: 15`, `max-depth: 4`, `max-params: 4`.
     - Prod `.tsx`: `max-lines: 350`, `max-lines-per-function: 150`, `complexity: 15`, `max-depth: 4`, `max-params: 4`.
     - Tests: `max-lines: 500`.
3. **Burndown de `eslint.legacy-clean-code.mjs`:**
   - **Prohibido** añadir archivos nuevos a `eslint.legacy-clean-code.mjs`.
   - En cada sesión, **eliminar** de `eslint.legacy-clean-code.mjs` todos los archivos que queden saneados y comprobar con `pnpm exec eslint <archivos-tocados>` que devuelven **0 errores y 0 warnings**.
4. **Tests acotados durante el trabajo:** ejecutar solo `pnpm test:run <tests-afectados>`. Al finalizar la sesión, listar cambios y preguntar al usuario si ejecuta `pnpm verify` en PowerShell.
5. **Control de Git:** verificar siempre `git branch --show-current` antes de editar (nunca editar en `main`; nunca ejecutar `git commit`, `git merge` ni `git push`).

---

## Estado General de Sesiones

- [x] **`R1`** — Gobernanza Clean Code, SRP, ESLint, `AGENTS.md`, `close-spec-audit` e índice de `docs/blueprint.md` *(rama `chore/clean-code-guardrails`)*.
- [ ] **`R2`** — Fase 2A: Modularizar DI (`container.ts`) y puertos (`repositories.ts`) *(rama `refactor/modularize-core-hubs`)*.
- [ ] **`R3`** — Fase 2B: Modularizar `BackupIntegrityValidator`, `DemoDataBuilder` y `generate-test-backup-5y.mjs` *(rama `refactor/modularize-core-hubs`)*.
- [ ] **`R4`** — Fase 3A: Trocear los 5 grandes monolitos UI de Históricos y Watchlist/Análisis *(rama `refactor/ui-historical-monoliths`)*.
- [ ] **`R5a`** — Fase 3B-1: Trocear monolitos UI de Cartera, Transacciones y Objetivos *(rama `refactor/ui-core-monoliths`)*.
- [ ] **`R5b`** — Fase 3B-2: Trocear monolitos UI restantes (Cierre mensual, Cuentas, Cubos, Ajustes, Detalles/Gráficas) *(rama `refactor/ui-core-monoliths`)*.
- [ ] **`R6`** — Fase 3C: Aplicar SRP a servicios de Dominio, Casos de Uso, Rutas y Contratos legacy *(rama `refactor/domain-and-tests-clean`)*.
- [ ] **`R7`** — Fase 3D: Partir suites de Tests monolíticas (>500 L) y eliminar `eslint.legacy-clean-code.mjs` *(rama `refactor/domain-and-tests-clean`)*.

---

## Detalle de Cada Sesión y Prompts para Modo `/plan`

### Sesión `R2` — Modularizar DI (`container.ts`) y Puertos (`repositories.ts`)

- **Preparación en PowerShell (tras fusionar `R1` en `main`):**
  ```powershell
  git checkout main
  git checkout -b refactor/modularize-core-hubs
  ```
- **Alcance exacto:**
  1. Partir `src/infrastructure/di/container.ts` (875 L) en módulos SRP por *bounded context* dentro de `src/infrastructure/di/modules/` (`repositories.module.ts`, `accounts.module.ts`, `portfolio.module.ts`, `monthly-close.module.ts`, `goals-dashboard.module.ts`, `instruments.module.ts`, `watchlist.module.ts`, `buckets.module.ts`, `market-data.module.ts`, `backup-settings.module.ts`), dejando `container.ts` como ensamblador <120 L.
  2. Partir `src/domain/ports/repositories.ts` (445 L) en `src/domain/ports/repositories/` (`accounts.ports.ts`, `portfolio.ports.ts`, `instruments.ports.ts`, `watchlist.ports.ts`, `buckets.ports.ts`, `settings.ports.ts`) y convertir `src/domain/ports/repositories.ts` en un barrel puro que reexporta todo (cero breaking changes en imports).
  3. Retirar `src/infrastructure/di/container.ts` y `src/domain/ports/repositories.ts` de `eslint.legacy-clean-code.mjs`.
  4. Marcar `[x]` en `R2` de este documento.
- **Prompt para copiar en un hilo limpio (modo `/plan`):**
  ```text
  /plan Estamos en la rama `refactor/modularize-core-hubs`. Lee `@docs/refactor-clean-code-plan.md` (solo las reglas y la sección Sesión R2) y prepara el plan detallado para ejecutar la Sesión R2: modularizar `src/infrastructure/di/container.ts` por bounded context y partir `src/domain/ports/repositories.ts` por agregado aplicando SRP, sin cambios funcionales y retirando ambos de `eslint.legacy-clean-code.mjs`. No edites archivos hasta que apruebe el plan.
  ```

---

### Sesión `R3` — Modularizar Backup Validator, DemoDataBuilder y Generador 5y

- **Rama:** continuar en `refactor/modularize-core-hubs` (después de tu commit de `R2`).
- **Alcance exacto:**
  1. Partir `src/domain/services/BackupIntegrityValidator.ts` (1.128 L) en `src/domain/services/backup-validation/` (`field-validators.ts`, `accounts-flows.validator.ts`, `portfolio-goals.validator.ts`, `instruments.validator.ts`, `watchlist.validator.ts`, `buckets.validator.ts`) con un `BackupIntegrityValidator.ts` orquestador <100 L.
  2. Partir `src/domain/services/DemoDataBuilder.ts` (1.122 L) en `src/domain/services/demo-data/` (`deterministic-ids.ts`, `accounts-flows.demo.ts`, `portfolio-goals.demo.ts`, `instruments.demo.ts`, `watchlist.demo.ts`, `buckets.demo.ts`) con un `DemoDataBuilder.ts` ensamblador <120 L.
  3. Modularizar `scripts/generate-test-backup-5y.mjs` (2.565 L) en `scripts/sample-data/` por subdominio manteniendo intacto el CLI y validando con `pnpm run sample-data:generate` + `pnpm run sample-data:validate`.
  4. Retirar `BackupIntegrityValidator.ts` y `DemoDataBuilder.ts` de `eslint.legacy-clean-code.mjs` y marcar `[x]` en `R3`.
- **Prompt para copiar en un hilo limpio (modo `/plan`):**
  ```text
  /plan Seguimos en la rama `refactor/modularize-core-hubs` (R2 ya commiteada). Lee `@docs/refactor-clean-code-plan.md` (solo reglas y sección Sesión R3) y prepara el plan detallado para ejecutar la Sesión R3: aplicar SRP para modularizar `BackupIntegrityValidator.ts`, `DemoDataBuilder.ts` y `scripts/generate-test-backup-5y.mjs`, retirando los archivos saneados de `eslint.legacy-clean-code.mjs` y validando con `sample-data:validate`. No edites archivos hasta que apruebe el plan.
  ```
- **Al cerrar `R3`:** ejecutar `pnpm verify`, hacer commit y fusionar `refactor/modularize-core-hubs` en `main`.

---

### Sesión `R4` — Trocear los 5 Grandes Monolitos UI (Históricos + Watchlist/Análisis)

- **Preparación en PowerShell (tras fusionar `R3` en `main`):**
  ```powershell
  git checkout main
  git checkout -b refactor/ui-historical-monoliths
  ```
- **Alcance exacto (separando custom hooks + helpers puros + subcomponentes SRP):**
  1. `src/ui/components/domain/historical/YahooMarketDataDialog.tsx` (2.180 L) → `yahoo-dialog/` (`useResizableDialog.ts`, `useYahooRangeImport.ts`, `useYahooMonthlyBatch.ts`, `YahooRangeTab.tsx`, `YahooMonthlyBatchTab.tsx`, `YahooPreviewTables.tsx`, `yahoo-dialog.helpers.ts` + diálogo fachada <150 L).
  2. `src/ui/components/domain/historical/CsvImportDialog.tsx` (1.060 L) → `csv-dialog/` (`useCsvImportDialog.ts`, `CsvUploadSection.tsx`, `CsvPreviewTable.tsx`, `csv-dialog.helpers.ts`).
  3. `src/ui/features/watchlist/WatchlistPage.tsx` (1.178 L) y `src/ui/features/analysis/AnalysisPage.tsx` (935 L) → extraer lógica repetida de filtros/selección del comparador en un hook compartido en `src/ui/components/domain/historical/` + subcomponentes locales cohesivos (`Toolbar`, `CatalogSection`, `ComparisonSection`, `DrawersHost`).
  4. `src/ui/features/watchlist/WatchlistFormDrawer.tsx` (1.073 L) → extraer `WatchlistIdentityFields.tsx`, `WatchlistMetadataFields.tsx`, `WatchlistTagsEditor.tsx`, `WatchlistLinksEditor.tsx` y schema/helpers.
  5. Retirar los 5 archivos de `eslint.legacy-clean-code.mjs` y marcar `[x]` en `R4`.
  *(Nota: si en `/plan` se ve que los 5 juntos exceden ~18 archivos, ejecutar `YahooMarketDataDialog + CsvImportDialog` primero y `WatchlistPage + AnalysisPage + WatchlistFormDrawer` en un segundo commit dentro de la misma rama).*
- **Prompt para copiar en un hilo limpio (modo `/plan`):**
  ```text
  /plan Estamos en la rama `refactor/ui-historical-monoliths`. Lee `@docs/refactor-clean-code-plan.md` (solo reglas y sección Sesión R4) y prepara el plan detallado para ejecutar la Sesión R4 aplicando SRP en UI (custom hooks + helpers puros + subcomponentes presentacionales) sobre `YahooMarketDataDialog.tsx`, `CsvImportDialog.tsx`, `WatchlistPage.tsx`, `AnalysisPage.tsx` y `WatchlistFormDrawer.tsx`, retirándolos de `eslint.legacy-clean-code.mjs`. Si ves mejor dividirlo en 2 sub-pasos por presupuesto de archivos, indícamelo en el plan. No edites archivos hasta que apruebe el plan.
  ```
- **Al cerrar `R4`:** ejecutar `pnpm verify`, hacer commit y fusionar `refactor/ui-historical-monoliths` en `main`.

---

### Sesión `R5a` — Trocear Monolitos UI de Cartera, Transacciones y Objetivos

- **Preparación en PowerShell (tras fusionar `R4` en `main`):**
  ```powershell
  git checkout main
  git checkout -b refactor/ui-core-monoliths
  ```
- **Alcance exacto:**
  - `src/ui/components/domain/TransactionDrawer.tsx` (937 L)
  - `src/ui/features/portfolio/PortfolioPage.tsx` (904 L), `VehicleDetailPage.tsx` (710 L), `VehicleDrawer.tsx` (681 L), `ValuationDrawer.tsx` (448 L), `PortfolioEvolutionChart.tsx`, `VehicleHistoryChart.tsx`
  - `src/ui/features/transactions/TransactionsPage.tsx` (553 L)
  - `src/ui/features/goals/GoalModal.tsx` (701 L), `GoalsPage.tsx` (386 L)
  - Retirar todos los archivos saneados de `eslint.legacy-clean-code.mjs` y marcar `[x]` en `R5a`.
- **Prompt para copiar en un hilo limpio (modo `/plan`):**
  ```text
  /plan Estamos en la rama `refactor/ui-core-monoliths`. Lee `@docs/refactor-clean-code-plan.md` (solo reglas y sección Sesión R5a) y prepara el plan detallado para ejecutar la Sesión R5a: refactorizar con SRP (hooks + subcomponentes + helpers) los archivos UI legacy de Cartera, Transacciones y Objetivos, retirándolos de `eslint.legacy-clean-code.mjs` sin cambios funcionales. No edites archivos hasta que apruebe el plan.
  ```

---

### Sesión `R5b` — Trocear Monolitos UI Restantes (Cierre Mensual, Cuentas, Cubos, Ajustes, Detalles y Gráficas)

- **Rama:** continuar en `refactor/ui-core-monoliths` (después de tu commit de `R5a`).
- **Alcance exacto:**
  - Limpiar el resto de entradas `src/ui/**` (producción) que queden en `eslint.legacy-clean-code.mjs`:
    - `ManualReturnsDrawer.tsx`, `MonthlyYearChart.tsx`, `ComparisonExcelTable.tsx`, `AnnualComparisonBarChart.tsx`, `AnnualComparisonLineChart.tsx`, `AddYearBatchDrawer.tsx`, `AnnualCellPopover.tsx`, `AnnualReturnsEditorForm.tsx`, `MonthlyMatrixTable.tsx`, `historical-utils.ts`, `DataTableCard.tsx`, `watchlist.api.ts`.
    - `MonthlyClosePage.tsx`, `MonthlyCloseStepper.tsx`, `Step2AccountFlows.tsx`, `Step4ReviewAndClose.tsx`.
    - `AccountDrawer.tsx`, `AccountsCatalogTab.tsx`, `AccountsPage.tsx`, `MonthlyFlowTab.tsx`.
    - `BucketsPage.tsx`, `BucketsStatusTable.tsx`, `BucketTargetsDrawer.tsx`, `BulkAssignBucketsDrawer.tsx`.
    - `DashboardPage.tsx`, `DistributionCard.tsx`, `NetWorthChart.tsx`, `BackupCard.tsx`, `PreferencesCard.tsx`.
    - `InstrumentDetailPage.tsx`, `InstrumentFormDrawer.tsx`, `WatchlistDetailPage.tsx`, `WatchlistDossierCard.tsx`, `CopyToAnalysisDialog.tsx`.
  - *(Nota: si el volumen supera ~15–18 archivos, dividir en 2 sublotes dentro de la misma rama: primero `components/domain/historical` + `analysis/watchlist`, y luego `monthly-close + accounts + buckets + dashboard + settings`).*
  - Objetivo al terminar `R5b`: **0 archivos de producción de `src/ui/` restantes en `eslint.legacy-clean-code.mjs`**.
- **Prompt para copiar en un hilo limpio (modo `/plan`):**
  ```text
  /plan Seguimos en la rama `refactor/ui-core-monoliths` (R5a ya commiteada). Lee `@docs/refactor-clean-code-plan.md` (solo reglas y sección Sesión R5b) y revisa los archivos de producción `src/ui/` que siguen en `eslint.legacy-clean-code.mjs`. Prepara un plan acotado (dividido en 2 sublotes si supera ~15 archivos) para dejar 0 archivos prod de `src/ui/` en la lista legacy aplicando SRP. No edites archivos hasta que apruebe el plan.
  ```
- **Al cerrar `R5b`:** ejecutar `pnpm verify`, hacer commit y fusionar `refactor/ui-core-monoliths` en `main`.

---

### Sesión `R6` — SRP en Servicios de Dominio, Casos de Uso, Rutas y Contratos Legacy

- **Preparación en PowerShell (tras fusionar `R5b` en `main`):**
  ```powershell
  git checkout main
  git checkout -b refactor/domain-and-tests-clean
  ```
- **Alcance exacto:**
  - Limpiar **todos los archivos de producción no-UI** restantes en `eslint.legacy-clean-code.mjs`:
    - `domain/services/`: `InstrumentCsvParser.ts` (separar Investing vs Yahoo + utilidades), `BucketsCalculator.ts` (asignación/rebalanceo vs Modified Dietz anual), `PortfolioCalculator.ts`, `InstrumentAnalyticsCalculator.ts`, `MarketHistoryAggregator.ts`, `GoalCalculator.ts`, `BalanceCalculator.ts`, `AnomalyDetector.ts`, `ReturnMath.ts`.
    - `domain/entities/`: `AnnualGoal.ts`, `CapitalTransaction.ts`, `Vehicle.ts`, `WatchlistInstrument.ts` (extraer validadores/helpers puros para cumplir `max-lines-per-function` y `complexity`).
    - `application/use-cases/`: extraer helpers cohesivos y sustituir constructores con >4 parámetros por un objeto `deps` tipado (`max-params: 4`), manteniendo intacta la semántica de los casos de uso.
    - `infrastructure/` y `shared/`: `server.ts`, `instruments.routes.ts`, `watchlist.routes.ts`, `YahooFinanceMarketDataProvider.ts`, `FakeMarketDataProvider.ts`, `DrizzleCapitalTransactionRepository.ts`, `schema.ts` (si procede dividir por tablas manteniendo `schema.ts` como barrel), contratos >350 L y `percent.ts`.
  - *(Nota: si supera ~18 archivos, dividir en `R6a` = `domain/ + shared/ + infrastructure/` y `R6b` = `application/use-cases/` dentro de la misma rama).*
  - Objetivo al terminar `R6`: **0 archivos de producción en `eslint.legacy-clean-code.mjs`**.
- **Prompt para copiar en un hilo limpio (modo `/plan`):**
  ```text
  /plan Estamos en la rama `refactor/domain-and-tests-clean`. Lee `@docs/refactor-clean-code-plan.md` (solo reglas y sección Sesión R6) y revisa los archivos de producción que quedan en `eslint.legacy-clean-code.mjs`. Prepara un plan por sublotes (R6a: domain/shared/infrastructure, R6b: application/use-cases) aplicando SRP y objetos `deps` para eliminar el 100 % de archivos de producción de `eslint.legacy-clean-code.mjs`. No edites archivos hasta que apruebe el plan.
  ```

---

### Sesión `R7` — Partir Suites de Tests Monolíticas (>500 L) y Cierre Final

- **Rama:** continuar en `refactor/domain-and-tests-clean` (después de tu commit de `R6`).
- **Alcance exacto:**
  1. Revisar las 34 entradas de `LEGACY_CLEAN_CODE_TEST_FILES` en `eslint.legacy-clean-code.mjs` (empezando por los >900 L: `backup-import.use-cases.test.ts`, `BackupIntegrityValidator.test.ts`, `instruments.routes.test.ts`, `watchlist.use-cases.test.ts`, `settings-data.use-cases.test.ts`, `watchlist.routes.test.ts`, `instruments.use-cases.test.ts`, `market-data.use-cases.test.ts`, `execute-monthly-close.use-case.test.ts`, `SettingsPage.test.tsx`).
  2. Dividir cada suite grande por subdominio o caso de uso en archivos ≤500 líneas compartiendo builders/fixtures ligeros en `__tests__/fixtures/` (sin perder ni un solo caso de prueba ni debilitar aserciones).
  3. *(Si supera ~15 suites, dividir en 2 sublotes: primero tests de dominio/persistencia/HTTP y luego tests de UI).*
  4. Al quedar `eslint.legacy-clean-code.mjs` completamente vacío (cierre limpio, cero basura temporal en el repo):
     - Eliminar `eslint.legacy-clean-code.mjs` y su import/bloque temporal de `eslint.config.js`.
     - **Eliminar este archivo temporal `docs/refactor-clean-code-plan.md`** una vez completado el plan.
     - Limpiar las referencias temporales a `LEGACY_CLEAN_CODE_WARN_FILES` / `eslint.legacy-clean-code.mjs` en `AGENTS.md` y `.agent/skills/close-spec-audit/SKILL.md`.
- **Prompt para copiar en un hilo limpio (modo `/plan`):**
  ```text
  /plan Seguimos en la rama `refactor/domain-and-tests-clean` (R6 ya commiteada). Lee `@docs/refactor-clean-code-plan.md` (solo reglas y sección Sesión R7) y revisa `LEGACY_CLEAN_CODE_TEST_FILES` en `eslint.legacy-clean-code.mjs`. Prepara el plan por sublotes para dividir los tests monolíticos (>500 L) en suites cohesivas con fixtures compartidos sin perder ninguna aserción. Como paso final obligatorio al vaciar la lista, elimina `eslint.legacy-clean-code.mjs`, el bloque temporal de `eslint.config.js`, `docs/refactor-clean-code-plan.md` y las referencias temporales en `AGENTS.md` y `close-spec-audit/SKILL.md`. No edites archivos hasta que apruebe el plan.
  ```
- **Al cerrar `R7`:** ejecutar `pnpm verify` (debe pasar con **0 errores y 0 warnings de Clean Code**), hacer commit y fusionar `refactor/domain-and-tests-clean` en `main`.
