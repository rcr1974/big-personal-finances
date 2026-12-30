# Spec 23 — Plan de Jubilación, Escenarios Puente y Guía de Datos (`/retirement`, `S70`–`S75`)

> **Sesiones asignadas:**
> - `S70` (Parte A1 — Esquema SQLite `0010_*`, Entidades, Contratos Zod, Repositorio Drizzle, Backup `v9`, Demo, Reset y `sample-data`): `feat(s70-spec23): esquema, migracion 0010, entidades, repositorio y backup v9 de jubilacion`
> - `S71` (Parte A2 — Motor Puro `RetirementProjectionCalculator`: Presets por Cubos, Fiscalidad sobre Plusvalía Estimada, Palancas de Corrección y Conversor 14→12): `feat(s71-spec23): motor puro RetirementProjectionCalculator, presets cubos, palancas y conversor`
> - `S72` (Parte A3 — Simulador Monte Carlo Determinista `RetirementStressSimulator`, Casos de Uso, Módulo DI y Endpoints REST `/api/retirement/*`): `feat(s72-spec23): simulador monte carlo determinista, casos de uso, di y api /api/retirement`
> - `S73` (Parte B1 — Frontend API Hooks, Navegación `/retirement`, Capas 1–2, Comparador A vs. B, Diagnóstico, 4 KPIs y Gráfica 18): `feat(s73-spec23): pantalla plan de jubilacion, comparador a-b, diagnostico y grafica trayectoria`
> - `S74` (Parte B2 — Capa 3 Eventos Puente y Ajustes Avanzados, Bloque Estrés Monte Carlo [Gráfica 19], Tabla Anual y Drawer de Ayuda + Conversor 14→12): `feat(s74-spec23): eventos puente, ajustes avanzados, estres monte carlo y drawer de ayuda`
> - `S75` (Parte B3 — Vista Imprimible A4 `/retirement/print`, `Doc-Sync` Completo y Suite Playwright E2E): `feat(s75-spec23): vista imprimible a4 /retirement/print, doc-sync y e2e`
>
> **Dependencias de paquetes:** **Cero paquetes nuevos** (reutiliza `zod`, `drizzle-orm`, `hono`, `recharts`, `lucide-react`, `react-hook-form`, `@tanstack/react-query` y primitivos `shadcn/ui` ya instalados).
>
> **Referencias visuales (`S73`–`S75`):** `docs/design/design.md` (secciones 2, 3, 4, 6, 7 y 8) +:
> - `docs/design/screens/34-retirement-plan-overview.png`
> - `docs/design/screens/35-retirement-bridge-events-and-stress.png`
> - `docs/design/screens/36-retirement-help-drawer.png`
> - `docs/design/screens/37-retirement-print-a4.png`
>
> **Notas de alcance visual y fidelidad con las capturas Stitch:**
> - **`34-retirement-plan-overview.png`** define la vista principal **`/retirement`** (11.º enlace del sidebar: **Plan de jubilación**, ubicado entre *Test de estrés* y *Watchlist*, estado activo `#EFF0FF` / `#1E3A8A`):
>   - Cabecera `Plan de jubilación` con subtítulo en euros constantes, botones `¿De dónde saco estos datos?` e `Imprimir / PDF`, y barra de escenarios (`Escenario A` selector, `Guardar`, `+ Nuevo`, gestión de duplicar/eliminar, toggle `Comparar con escenario B` y selector `Escenario B`).
>   - Grid 2 columnas (`5/12` izquierda / `7/12` derecha):
>     - **Izquierda (3 capas progresivas):** (1) *Datos precargados de tu patrimonio* (pill `Datos reales · <mes> · Media Nm cerrados`, botón `Recargar`, `Patrimonio líquido inicial` editable inline, `Cubo 1 (Liquidez)`, `Ahorro medio real`, `Gasto medio real`); (2) *Parámetros del plan* con exactamente **5 controles siempre visibles** (edades actual/retiro, gasto neto en retiro, aportación mensual, pensión neta 12 pagas + edad inicio + enlace `Convertir desde 14 pagas brutas →`, y perfil de rentabilidad real `Prudente | Base | Optimista` derivado de cubos + enlace `Ajuste manual`); (3) dos acordeones colapsados por defecto (`Eventos puente y flujos especiales` con badge de activos y `Ajustes avanzados` con resumen inline).
>     - **Derecha (claridad y rigor):** tarjeta *Diagnóstico del plan* con borde semántico, pill informativa siempre visible **`Neto · Retención aplicada: 19% s/ plusvalía estimada`** (reflejando el `%` configurado), 3 frases estructuradas, fila de 4 `KpiCard` (con delta vs. B y subtítulo fiscal), **Gráfica 18** (`Trayectoria patrimonial real (A vs. B)` con banda sombreada *Años puente* y líneas de referencia *Retiro* y *Pensión*) y dos bloques colapsables al pie (*Prueba de estrés Monte Carlo* y *Tabla de evolución año a año*).
> - **`35-retirement-bridge-events-and-stress.png`** define la vista desplegada:
>   - Acordeón *Eventos puente y flujos especiales* con 4 plantillas rápidas de 1 clic (`+ Paro / sin ingresos`, `+ Convenio Especial SS`, `+ Ingreso / gasto puntual`, `+ Cambio de gasto base`) y lista de eventos editables con badges de tipo (`Ingreso/Gasto mensual/puntual`) e indexación (`Indexado IPC` / `No indexado (erosión X%)`).
>   - Acordeón *Ajustes avanzados* con `Edad horizonte de cálculo` (`92`), `Retención fiscal efectiva en rescates` (`19,0%`) acompañada de caja informativa azul suave explicando que el `19%` se aplica solo sobre la fracción de plusvalía acumulada estimada usando el coste base de cartera (no sobre el capital aportado), switch `Incluir activos ilíquidos (Cubo 4: X €)` e `Inflación de referencia (solo eventos no indexados)` (`2,0%`).
>   - Estado de alerta en *Diagnóstico del plan* (`Capital insuficiente`, borde rojo `#DC2626`) mostrando el sub-panel **`Palancas orientativas para cubrir hasta los 92 años (elige una):`** con 3 opciones horizontales (*Aportar más*, *Reducir gasto en retiro*, *Retrasar retiro*).
>   - Bloque desplegado *Prueba de estrés Monte Carlo (determinista)* con metadatos (`1.500 simulaciones · Semilla fija · Volatilidad cubos X,X%`), botón `Recalcular estrés`, 3 mini-KPIs (`Probabilidad de supervivencia`, `Capital mediano P50`, `Escenario adverso P10`), **Gráfica 19** (abanico `P10–P90`, `P25–P75` y mediana `P50`) y nota fiscal al pie.
> - **`36-retirement-help-drawer.png`** define el drawer lateral **`RetirementHelpDrawer`** (`<DrawerShell>`, `560px`):
>   - Bloque superior interactivo *Conversor rápido: pensión en 14 pagas brutas → 12 pagas netas* (ejecutado contra `POST /api/retirement/convert-pension`, sin cálculo en React) con botón `Aplicar al escenario`.
>   - Bloque *Fuentes oficiales en España* (Import@ss, SEPE, Convenio Especial SS, AEAT).
>   - Bloque metodológico azul suave *Cómo interpretar las cifras y la fiscalidad (19%)* explicando euros constantes, retención estimada sobre plusvalía y SWR como métrica de salida.
> - **`37-retirement-print-a4.png`** define la vista imprimible A4 **`/retirement/print`** **fuera de `<AppShell>`** (mismo estándar `@page` / `@media print` de Spec 20):
>   - Barra superior *sticky* `print:hidden` (`← Volver a Plan de jubilación` + `Imprimir / Guardar como PDF`).
>   - Hoja A4 `794px` con cabecera `FinTrack`, banner metodológico con nota explícita de retención del `19%` sobre plusvalía estimada, diagnóstico en 3 frases, 4 KPIs, tabla 2 columnas (*Supuestos del escenario principal* + *Eventos puente configurados*), Gráfica 18 estática (`isAnimationActive={false}`, sin `ResponsiveContainer`), tabla *Hitos proyectados por edad* y pie editorial.

---

## 1. Objetivo y dependencias

- **Depende de:**
  - `Spec 00`–`Spec 01` (seguridad OWASP, `sessionAuthMiddleware`, CSP `connect-src 'self'`, `Money`, `YearMonth`, `DomainError`, `Clock`, `UnitOfWork`).
  - `Spec 02`–`Spec 06` (`accounts`, `monthly_flows`, `vehicles`, `valuations`, `capital_transactions`, `BalanceCalculator`, `PortfolioCalculator`).
  - `Spec 10` (Backup JSON, `BackupIntegrityValidator`, Demo y Reset — evoluciona a `schemaVersion: 9`).
  - `Spec 11` (runtime único + Playwright E2E).
  - `Spec 16` (`BucketsCalculator`, los 4 cubos patrimoniales `PatrimonialBucket`).
  - `Spec 20` (estándar de vista imprimible A4 fuera de `AppShell` en `globals.css`).
  - `Spec 21` (patrón `collectClosedMonthsUpToAsOf` en `stress-test-runway.ts` para medias de meses cerrados).
- **Objetivo:**
  Incorporar la pantalla **`/retirement`** de planificación de jubilación y años puente bajo el principio de **simplicidad en la entrada (3 capas progresivas) y rigor en el cálculo (100 % backend)**:
  1. Precarga automática y editable desde SQLite del patrimonio líquido (excluyendo Cubo 4 ilíquidos por defecto), Cubo 1 de liquidez, coste base agregado de cartera + cuentas, y medias reales de gasto/ahorro de los últimos hasta 12 meses cerrados.
  2. Proyección en **euros constantes de hoy** e **importes netos**, con derivación de los presets `Prudente / Base / Optimista` desde los pesos reales de los 4 cubos (y override manual), modelado genérico de **eventos puente** (paro, Convenio Especial SS, flujos puntuales, cambio de gasto base) y retención fiscal estimada configurable (defecto **`19%`**) aplicada únicamente sobre la fracción de plusvalía acumulada y siempre señalada de forma visible.
  3. **SWR como métrica de salida**, diagnóstico estructurado en 3 frases claras (incluyendo las **3 palancas independientes** cuando el capital se agota), comparador **A vs. B** sobre escenarios persistidos en SQLite, **prueba de estrés Monte Carlo determinista** (semilla fija, bajo demanda), drawer de ayuda con conversor `14→12` pagas y vista imprimible A4 `/retirement/print`.
- **Fuera de alcance explícito (Anti-Scope):**
  - **NO** codificar normativa legal de Seguridad Social, SEPE, bases reguladoras, lagunas de cotización ni coeficientes reductores.
  - **NO** construir un motor fiscal FIFO oficial por participaciones.
  - **NO** realizar cálculos financieros en React (incluyendo la conversión `14→12` pagas, las palancas, el diagnóstico y las series).
  - **NO** realizar peticiones a APIs externas ni relajar la CSP (`connect-src 'self'`).
  - **NO** instalar paquetes nuevos ni modificar `scripts/check-guardrails.mjs`, `eslint.config.js` o migraciones SQLite anteriores (`0000`–`0009`).

---

## 2. Reglas de negocio, cálculos e invariantes

### 2.1 Precarga automática desde SQLite (`retirement-defaults.ts`)
- **Fecha de corte (`asOfMonth`):** `clock.currentYearMonth()`.
- **Foto patrimonial (reutilizando `BucketsCalculator` + `PortfolioCalculator`):**
  - Activos activos positivos agrupados por `PatrimonialBucket`:
    - `safetyBucketCents` = Cubo 1 (`safety_liquidity`).
    - `illiquidAssetsCents` = Cubo 4 (`alternatives_illiquid`).
    - `initialLiquidCapitalCents` = suma de activos positivos en Cubos 1 + 2 + 3 + `Sin asignar` (excluye Cubo 4 por defecto).
    - `totalCashAccountsCents` = saldo positivo en cuentas bancarias (informativo si Cubo 1 es `0` por falta de clasificación).
    - `pensionPlansInLiquidCents` = suma de vehículos con `type === "pension_plan"` asignados a cubos líquidos (aviso informativo no bloqueante).
  - **Coste base agregado inicial (`initialLiquidCostBasisCents` / `initialIlliquidCostBasisCents`):**
    - Para cada cuenta bancaria positiva: coste base = saldo actual (el efectivo no genera plusvalía latente).
    - Para cada vehículo activo positivo: coste base = `clamp(netContributedCents, 0, currentValueCents)` obtenido con `PortfolioCalculator.calculateVehiclePosition` (si no hay aportaciones registradas o es negativo tras reembolsos, se acota en `[0, currentValueCents]`).
    - Si el usuario edita manualmente el capital inicial en UI sin cambiar su cartera, el motor escala proporcionalmente el coste base inicial para mantener la misma ratio de plusvalía latente observada (acotada en `[0, capital]`).
- **Medias de los últimos hasta 12 meses cerrados (`monthly_flows`):**
  - Se agrupan las filas de `monthly_flows` con `yearMonth <= asOfMonth` y se seleccionan exclusivamente los meses cerrados (`monthFlows.length > 0 && monthFlows.every((f) => f.isClosed)`), ordenados descendentemente y tomando hasta los `12` más recientes (`closedMonthsSampleCount`).
  - Se calculan en `BigInt` (`roundHalfAwayFromZero`):
    - `averageClosedMonthlyIncomeCents`
    - `averageClosedMonthlyExpenseCents`
    - `averageClosedMonthlySavingsCents` (`income - expense`, con signo)
    - `suggestedMonthlyContributionCents = Math.max(0, averageClosedMonthlySavingsCents)`

### 2.2 Derivación de rentabilidad real y volatilidad por cubos (`retirement-presets.ts`)
Supuestos transparentes a largo plazo en términos **reales** (descontando inflación) en `bps` enteros:

| Cubo (`PatrimonialBucket`) | `prudent` (`bps`) | `base` (`bps`) | `optimistic` (`bps`) | Volatilidad anual (`bps`) |
|---|---:|---:|---:|---:|
| `safety_liquidity` (Cubo 1) | `-50` (`-0,5%`) | `0` (`0,0%`) | `50` (`+0,5%`) | `100` (`1,0%`) |
| `defensive_income` (Cubo 2) | `50` (`+0,5%`) | `150` (`+1,5%`) | `250` (`+2,5%`) | `550` (`5,5%`) |
| `liquid_growth` (Cubo 3) | `300` (`+3,0%`) | `500` (`+5,0%`) | `650` (`+6,5%`) | `1550` (`15,5%`) |
| `alternatives_illiquid` (Cubo 4) | `200` (`+2,0%`) | `350` (`+3,5%`) | `500` (`+5,0%`) | `1100` (`11,0%`) |

- **Activos `Sin asignar` (`bucketKey === null`):** cuentas bancarias usan la fila `safety_liquidity`; vehículos sin asignar usan perfil equilibrado `60/40` (`200 / 350 / 480 bps`, volatilidad `1000 bps`).
- **Ponderación por activos incluidos en el plan:**
  - Si `includeIlliquidAssets === false`, los pesos se normalizan sobre el patrimonio líquido (excluyendo Cubo 4). Si `includeIlliquidAssets === true`, se incluyen los 4 cubos + `Sin asignar`.
  - Si el patrimonio analizado es `0`, se aplican presets de referencia por defecto (`prudent: 200`, `base: 350`, `optimistic: 500`, volatilidad `1000 bps`, `returnSource = "default_preset"`).
  - La rentabilidad real efectiva del preset es la media ponderada por peso real en `bps`.
  - La volatilidad anual efectiva combina la matriz de volatilidades por cubo con una correlación prudente entre cubos (`ρ = 0,25` entre Cubo 2 y Cubo 3, `0,0` con Cubo 1, `0,40` con Cubo 4), garantizando un valor acotado en `[100, 2000] bps` y 100 % determinista.
  - Si `marketProfile === "custom"`, se utiliza `customRealReturnBps` (`-500..1500 bps`) con `returnSource = "manual_override"` manteniendo la volatilidad derivada de cubos (o `1000 bps` si no hay activos).

### 2.3 Motor de proyección mensual en euros constantes (`RetirementProjectionCalculator`)
- **Horizonte temporal:** simula **mes a mes** desde `currentAge` hasta `horizonAge` (inclusive el año de `horizonAge`, es decir `(horizonAge - currentAge + 1) * 12` meses; ej. `45..92` → `48` años), etiquetando cada año con su fase dominante:
  - `"accumulation"` si `age < targetRetirementAge`
  - `"bridge"` si `age >= targetRetirementAge && age < publicPensionStartAge`
  - `"pension"` si `age >= targetRetirementAge && age >= publicPensionStartAge` (si `publicPensionStartAge <= targetRetirementAge`, no hay años puente: `bridgeYearsCount = 0`).
- **Capitalización mensual real:** `r_m = Math.pow(1 + realReturnBps / 10000, 1 / 12) - 1`, aislada en `retirement-math.ts`.
- **Eventos de flujo de caja (`CashFlowEvent`):**
  - `frequency === "one_time"`: se aplica una única vez en el primer mes de `startAge`.
  - `frequency === "monthly"`: se aplica todos los meses mientras `startAge <= age <= endAge` (o `< endAge` — **convención explícita e inequívoca:** inclusivo en `startAge` y **exclusivo** en `endAge` cuando `endAge > startAge`, de modo que «De 58 a 65 años» cubre exactamente `7` años = `84` meses hasta cumplir los 65; si `endAge === startAge`, cubre los `12` meses de esa edad). Documentar esta regla en la UI (*«De 58 a 65 años (7 años)»*) y en los tests.
  - **Eventos no indexados (`isInflationIndexed === false`):** en el año `t = age - currentAge`, su valor real equivalente se descuenta por `1 / (1 + referenceInflationBps / 10000)^t` (con `referenceInflationBps = 200`, i.e., `2,0%` por defecto).
- **Flujo mensual y fiscalidad sobre la fracción de plusvalía estimada (`withdrawalTaxRateBps`, defecto `1900` = `19,0%`):**
  - En cada mes:
    1. **Ingresos del mes:** `pension` (si `age >= publicPensionStartAge`) + eventos `income` activos + `monthlyContributionCents` (solo si `age < targetRetirementAge`).
    2. **Gastos del mes:** `monthlyRetirementExpenseCents` (solo si `age >= targetRetirementAge`) + eventos `expense` activos.
    3. **Flujo neto antes de cartera:** `netCashFlow = ingresos - gastos`.
    4. Si `netCashFlow >= 0` (aportación / excedente neto): se suma tanto a `capital` como a `costBasis`.
    5. Si `netCashFlow < 0` (necesidad de rescate neto `N = -netCashFlow`):
       - Fracción de plusvalía latente: `gainFraction = capital > 0 ? Math.max(0, (capital - costBasis) / capital) : 0`.
       - Tipo efectivo sobre rescate bruto: `effectiveTaxRate = (withdrawalTaxRateBps / 10000) * gainFraction` (acotado en `[0, 0.5]`, por lo que `1 - effectiveTaxRate >= 0.5`).
       - Rescate bruto necesario: `grossNeeded = N / (1 - effectiveTaxRate)`.
       - Si `capital >= grossNeeded`: se rescata `grossWithdrawal = grossNeeded`, `estimatedTax = grossWithdrawal - N`, se reduce `costBasis` proporcionalmente (`costBasis *= (capital - grossWithdrawal) / capital`) y `capital -= grossWithdrawal`.
       - Si `capital < grossNeeded`: el capital se agota (`depletionAge` registrado la primera vez que ocurre si no se ha fijado aún), se rescata todo el `capital` disponible (`estimatedTax = capital * effectiveTaxRate`), `capital = 0`, `costBasis = 0`.
    6. **Crecimiento real del mes:** sobre el capital remanente (`capital > 0`), `capital *= (1 + r_m)` (el `costBasis` no crece con la rentabilidad).
- **SWR como métrica de salida (por año de retiro):**
  - Para cada año con `age >= targetRetirementAge` y `startingCapitalCents > 0`:
    `realWithdrawalRateBps = round((annualGrossWithdrawalCents / startingCapitalCents) * 10000)`.
  - Se calculan `peakSwrBridgeBps` (máximo en años de fase `"bridge"`, o `null` si no hay fase puente) y `peakSwrPostPensionBps` (máximo en fase `"pension"`, o `null` si el capital ya se agotó antes).
- **Cobertura del Cubo 1 en años puente:**
  - Si `bridgeYearsCount > 0`: `averageBridgeMonthlyDeficitCents` = media mensual de los rescates netos (`netWithdrawalNeeded`) durante la fase `"bridge"`.
  - `coveredMonthsTenths = round((safetyBucketCents / averageBridgeMonthlyDeficitCents) * 10)` en `BigInt` (`null` si no hay déficit en fase puente).
  - Semáforo: `strong` (`>= 240` décimas = `≥ 24` meses o cubre el 100 % de la fase puente), `moderate` (`120..239` décimas = `12–23,9` meses), `insufficient` (`< 120` décimas = `< 12` meses).

### 2.4 Palancas de corrección cuando el capital se agota (`retirement-levers.ts`)
Cuando `depletionAge !== null` (el capital llega a `0` antes o en `horizonAge`), el backend calcula de forma determinista las **3 palancas independientes** (cada una asumiendo que las otras dos no cambian) para lograr `finalCapitalCents >= 0` hasta `horizonAge`:
1. **`extraMonthlyContributionCents` (`number | null`):** búsqueda binaria en `[100..5_000_000]` céntimos/mes sobre `monthlyContributionCents` (redondeada al múltiplo de `5 €` = `500` céntimos hacia arriba para lectura limpia). Devuelve `null` si `targetRetirementAge <= currentAge` (ya retirado, no hay fase de acumulación).
2. **`monthlyExpenseReductionCents` (`number | null`):** búsqueda binaria en `[100..monthlyRetirementExpenseCents]` céntimos/mes restando de `monthlyRetirementExpenseCents` (redondeada al múltiplo de `5 €` hacia arriba). Devuelve `null` si ni reduciendo el gasto base a `0` se cubre (p. ej. por un evento puente de gasto superior al capital).
3. **`extraRetirementYears` (`number | null`):** búsqueda discreta `delta = 1..(horizonAge - targetRetirementAge)` incrementando `targetRetirementAge + delta` (manteniendo `publicPensionStartAge` y eventos del usuario; devuelve el menor entero que vuelve sostenible el plan, o `null` si no existe).

### 2.5 Diagnóstico estructurado (3 frases sin cálculos en React)
`RetirementProjectionCalculator` devuelve el objeto tipado `diagnostic` con todos los valores precalculados y sus estados semánticos:
1. **`solvency`:**
   - `status`: `"surplus"` (`finalCapitalCents >= 12 * monthlyRetirementExpenseCents`), `"tight"` (`isSustainable && finalCapitalCents < 12 * monthlyRetirementExpenseCents`), `"depleted"` (`!isSustainable`).
   - `horizonAge`, `finalCapitalCents`, `depletionAge`, `yearsShortOfHorizon`, `levers` (`null` si sostenible).
2. **`bridgeLiquidity`:**
   - `status`: `"not_applicable"` | `"strong"` | `"moderate"` | `"insufficient"`.
   - `bridgeYearsCount`, `safetyBucketCents`, `averageBridgeMonthlyDeficitCents`, `coveredMonthsTenths`, `coversFullBridgePhase: boolean`.
3. **`withdrawalAndStress`:**
   - `peakSwrBridgeBps`, `peakSwrPostPensionBps`, `swrStatus`: `"comfortable"` (`<= 400 bps`), `"elevated"` (`401..550 bps`), `"high"` (`> 550 bps`) evaluado sobre el pico máximo aplicable.
   - `survivalProbabilityBps: number | null`, `stressStatus`: `"robust"` (`>= 8000 bps`), `"moderate"` (`6000..7999 bps`), `"fragile"` (`< 6000 bps`) o `null` si aún no se ejecutó estrés.

### 2.6 Simulador Monte Carlo Determinista (`RetirementStressSimulator`)
- **Ejecución:** bajo demanda (`includeStressTest: true` en `POST /api/retirement/evaluate`), `DEFAULT_RETIREMENT_STRESS_ITERATIONS = 1500`, `DEFAULT_RETIREMENT_STRESS_SEED = 20260419`.
- **Generador determinista puro:** `Mulberry32` (enteros 32-bit sin `Math.random()`) + transformación Box-Muller para normales estándar `Z ~ N(0, 1)`.
- **Dinámica anual/mensual:** utiliza modelo log-normal real (`μ_real`, `σ_portfolio` derivada de cubos) sobre los mismos flujos, eventos puente, pensión y **fiscalidad del `%` sobre plusvalía estimada** en cada rescate, asegurando coherencia total con la trayectoria determinista.
- **Salidas:** `seed`, `iterations`, `annualVolatilityBps`, `survivalProbabilityBps` (fracción de trayectorias con capital `> 0` al final de `horizonAge`), `p10FinalCapitalCents`, `p50FinalCapitalCents`, `p90FinalCapitalCents`, `p10DepletionAge: number | null`, y `fanSeries[]` por edad (`age`, `p10Cents`, `p25Cents`, `p50Cents`, `p75Cents`, `p90Cents`).
- **Reproducibilidad:** mismos parámetros + misma semilla producen resultados bit a bit idénticos en cualquier máquina y en Vitest (`< 20 ms` en Node).

### 2.7 Conversor de pensión `14 pagas brutas → 12 pagas netas` (`PensionConverter`)
- Entrada: `grossMonthly14PaymentsCents` (`> 0`), `estimatedIrpfBps` (`0..5000`, ej. `1400` = `14,0%`).
- Fórmula exacta en `BigInt`:
  - `grossAnnualCents = grossMonthly14PaymentsCents * 14`
  - `netAnnualCents = roundHalfAwayFromZero(BigInt(grossAnnualCents) * BigInt(10000 - estimatedIrpfBps), 10000n)`
  - `netMonthly12PaymentsCents = roundHalfAwayFromZero(BigInt(netAnnualCents), 12n)`

### 2.8 Aislamiento numérico, seguridad OWASP y Guardrails
- **Cero cambios en `scripts/check-guardrails.mjs` ni `eslint.config.js`:**
  - Todas las columnas SQLite, contratos Zod y entidades usan enteros (`*_cents`, `*_bps`, `*_tenths`, edades enteras). Cero `REAL` en SQLite, cero `parseFloat`, cero `Date.now()` / `new Date()` en `domain/` y `application/` (uso estricto de `Clock`).
  - La aritmética flotante de capitalización (`Math.pow`), Box-Muller (`Math.log`, `Math.sqrt`, `Math.cos`) y búsqueda binaria queda encapsulada exclusivamente en `src/domain/services/retirement/retirement-math.ts` y `RetirementStressSimulator.ts`, redondeando siempre a enteros al salir.
- **Seguridad OWASP:**
  - Todas las rutas `/api/retirement/*` pasan por `sessionAuthMiddleware` (`c.get("userId")`), validación `Host`/`Origin` + `X-Cierre-Client: web`, `secureHeaders`, `noStoreCacheMiddleware` y `bodyLimit`.
  - `POST /api/retirement/evaluate` y `POST /api/retirement/convert-pension` son **estrictamente de solo lectura** (cero escrituras en SQLite).
  - Máximo `20` escenarios guardados por usuario (`MAX_RETIREMENT_SCENARIOS = 20`) y máximo `30` eventos por escenario (`MAX_RETIREMENT_EVENTS_PER_SCENARIO = 30`) para evitar abuso de memoria/CPU (OWASP API4).

---

## 3. Esquema SQLite (`0010_*`), Contratos y Endpoints

### 3.1 Nueva tabla en `src/infrastructure/persistence/drizzle/schema.ts` (Migración `0010_*`, 22 tablas totales)

#### Tabla 3.22 — `retirement_scenarios`
*(Definida en módulo dedicado `schema-retirement.ts` igual que `schema-stress-test.ts` y `schema-catalog-options.ts` para mantener `schema.ts` por debajo del límite Clean Code).*

| Columna SQL (`snake_case`) | Dominio/DTO (`camelCase`) | Tipo SQLite | Restricciones |
|---|---|---|---|
| `id` | `id` | `TEXT` | `PRIMARY KEY` |
| `user_id` | `userId` | `TEXT` | `NOT NULL DEFAULT 'local-user'` |
| `name` | `name` | `TEXT` | `NOT NULL` (`1..80`) |
| `is_default` | `isDefault` | `INTEGER` | `NOT NULL DEFAULT 0` (boolean) |
| `current_age` | `currentAge` | `INTEGER` | `NOT NULL` (`18..90`) |
| `target_retirement_age` | `targetRetirementAge` | `INTEGER` | `NOT NULL` (`current_age..95`) |
| `horizon_age` | `horizonAge` | `INTEGER` | `NOT NULL DEFAULT 92` (`target_retirement_age + 1..110`) |
| `initial_liquid_capital_cents` | `initialLiquidCapitalCents` | `INTEGER` | `NULL` *(si `null`, usa precarga en vivo; si entero `>= 0`, override manual)* |
| `include_illiquid_assets` | `includeIlliquidAssets` | `INTEGER` | `NOT NULL DEFAULT 0` (boolean) |
| `monthly_contribution_cents` | `monthlyContributionCents` | `INTEGER` | `NOT NULL DEFAULT 0` (`>= 0`) |
| `monthly_retirement_expense_cents` | `monthlyRetirementExpenseCents` | `INTEGER` | `NOT NULL` (`> 0`) |
| `public_pension_monthly_net_cents` | `publicPensionMonthlyNetCents` | `INTEGER` | `NOT NULL DEFAULT 0` (`>= 0`) |
| `public_pension_start_age` | `publicPensionStartAge` | `INTEGER` | `NOT NULL DEFAULT 65` (`55..80`) |
| `market_profile` | `marketProfile` | `TEXT` | `NOT NULL DEFAULT 'base'` (`RetirementMarketProfile`) |
| `custom_real_return_bps` | `customRealReturnBps` | `INTEGER` | `NULL` (`-500..1500`; obligatorio si `market_profile === "custom"`) |
| `withdrawal_tax_rate_bps` | `withdrawalTaxRateBps` | `INTEGER` | `NOT NULL DEFAULT 1900` (`0..5000`) |
| `reference_inflation_bps` | `referenceInflationBps` | `INTEGER` | `NOT NULL DEFAULT 200` (`0..1000`) |
| `events_json` | `events` | `TEXT` | `NOT NULL DEFAULT '[]'` (JSON array validado de `CashFlowEvent`, máx. `30`) |
| `created_at` | `createdAt` | `TEXT` | `NOT NULL` |
| `updated_at` | `updatedAt` | `TEXT` | `NOT NULL` |

- **Backup JSON (`schemaVersion: 9`, 22 tablas):**
  - `ExportBackupJson` emite `schemaVersion: 9` incluyendo `data.retirementScenarios[]` y `DataCountsSchema.retirementScenarios`.
  - `BackupIntegrityValidator` añade `retirement.validator.ts` validando unicidad de `id`, coherencia de edades, `marketProfile`/`customRealReturnBps`, límites de eventos y formato de cada `CashFlowEvent`.
  - Retrocompatibilidad total en `PreviewBackupImport` e `ImportBackupJson` para `v1`–`v8` (importa `[]` si el backup es anterior a `v9`).
  - `LoadDemoData` incluye 2 escenarios demo listos para comparar (*«Retiro 58 con convenio»* y *«Retiro 58 sin convenio»*).
  - `ResetAppData` borra `retirement_scenarios` dentro del `UnitOfWork` atómico junto al resto de tablas.

### 3.2 Nuevos enums cerrados (`src/shared/contracts/enums.contract.ts`)
- `RetirementMarketProfileSchema = z.enum(["prudent", "base", "optimistic", "custom"])`
- `RetirementReturnSourceSchema = z.enum(["buckets_weighted", "default_preset", "manual_override"])`
- `RetirementEventKindSchema = z.enum(["income", "expense"])`
- `RetirementEventFrequencySchema = z.enum(["one_time", "monthly"])`
- `RetirementEventTemplateKeySchema = z.enum(["unemployment", "ss_special_agreement", "lump_sum", "base_expense_change", "custom"])`
- `RetirementPhaseSchema = z.enum(["accumulation", "bridge", "pension"])`
- `RetirementSolvencyStatusSchema = z.enum(["surplus", "tight", "depleted"])`
- `RetirementBridgeLiquidityStatusSchema = z.enum(["not_applicable", "strong", "moderate", "insufficient"])`
- `RetirementSwrStatusSchema = z.enum(["comfortable", "elevated", "high"])`
- `RetirementStressStatusSchema = z.enum(["robust", "moderate", "fragile"])`

### 3.3 Mapa de Endpoints REST (`/api/retirement`)

| Método y Ruta | Caso de uso | Respuesta | Notas |
|---|---|---|---|
| `GET /api/retirement/defaults` | `GetRetirementDefaults` | `200 JSON` | Precarga real desde SQLite: `asOfMonth`, patrimonio líquido, Cubo 1, ilíquidos Cubo 4, coste base inicial, medias últimos `≤ 12` meses cerrados (`closedMonthsSampleCount`), presets `prudent/base/optimistic` derivados de cubos y escenario inicial sugerido. |
| `POST /api/retirement/evaluate` | `EvaluateRetirementProjection` | `200 JSON` | **Solo lectura.** Body: `{ scenarioA, scenarioB?, includeStressTest?, stressSeed? }`. Devuelve proyección completa A, opcional B, `comparisonDelta`, `diagnostic` estructurado (con 3 palancas si agota), trayectoria anual y (si `includeStressTest: true`) resultados Monte Carlo deterministas. |
| `POST /api/retirement/convert-pension` | `ConvertRetirementPension` | `200 JSON` | **Solo lectura.** Body: `{ grossMonthly14PaymentsCents, estimatedIrpfBps }`. Devuelve `{ grossAnnualCents, netAnnualCents, netMonthly12PaymentsCents }`. |
| `GET /api/retirement/scenarios` | `ListRetirementScenarios` | `200 JSON` | Lista escenarios guardados del `userId` ordenados (`isDefault` primero, luego `updatedAt` desc). |
| `POST /api/retirement/scenarios` | `CreateRetirementScenario` | `201 JSON` | Alta de escenario persistido (`400` si supera `20` escenarios o invariantes inválidos). |
| `PATCH /api/retirement/scenarios/:id` | `UpdateRetirementScenario` | `200 JSON` | Actualización de escenario propio (`404` si inexistente o de otro `userId`). |
| `DELETE /api/retirement/scenarios/:id` | `DeleteRetirementScenario` | `204` | Eliminación de escenario propio (`404` si inexistente o ajeno). |

---

## 4. Plan por sesiones acotadas (`S70`–`S75`)

### Sesión `S70` — Backend A1: Esquema `0010_*`, Entidades, Contratos Zod, Repositorio y Backup `v9` (~16 archivos)
- **Shared:**
  - Ampliar `src/shared/contracts/enums.contract.ts` con los enums de jubilación.
  - Crear `src/shared/contracts/retirement.contract.ts` (escenario, eventos, defaults, evaluate, diagnostic, stress, convert-pension) y exportar en `src/shared/contracts/index.ts`.
  - Crear `src/shared/contracts/backup-v9.contract.ts` y actualizar `src/shared/contracts/backup.contract.ts` a `schemaVersion: 9` (retrocompatible `v1`–`v8`) y `DataCountsSchema` en `settings.contract.ts`.
- **Domain:**
  - Crear `src/domain/entities/RetirementScenario.ts` (invariantes de edades, eventos, fiscalidad, perfil de mercado).
  - Crear `src/domain/ports/repositories/retirement.ports.ts` y registrar en `repositories.ts` y `UnitOfWork.ts`.
  - Crear `src/domain/services/backup-validation/retirement.validator.ts` y registrar en `BackupIntegrityValidator.ts`.
  - Crear `src/domain/services/demo-data/retirement.demo.ts` (2 escenarios demo: *Retiro 58 con convenio* y *Retiro 58 sin convenio*) y registrar en `DemoDataBuilder.ts`.
- **Infrastructure & Scripts:**
  - Crear `src/infrastructure/persistence/drizzle/schema-retirement.ts`, registrar en `schema.ts` y generar migración `drizzle/0010_*.sql` (sin tocar `0000`–`0009`).
  - Crear `src/infrastructure/persistence/drizzle/DrizzleRetirementScenarioRepository.ts` y registrar en `unit-of-work.ts` y `container.ts`.
  - Actualizar `ExportBackupJson`, `PreviewBackupImport`, `ImportBackupJson`, `LoadDemoData`, `ResetAppData` y `backup-restore-mappers.ts`.
  - Actualizar incrementalmente `scripts/sample-data/` y `scripts/validate-test-backup-5y.ts` para `schemaVersion: 9` (`pnpm run sample-data:generate` + `sample-data:validate`).
- **Tests:**
  - `src/domain/entities/__tests__/RetirementScenario.test.ts`
  - `src/infrastructure/persistence/drizzle/__tests__/DrizzleRetirementScenarioRepository.test.ts` (SQLite `:memory:` con migraciones `0000`–`0010`, CRUD, aislamiento `userId` y round-trip Backup `v8` → `v9`).

### Sesión `S71` — Backend A2: Motor Puro `RetirementProjectionCalculator`, Presets, Palancas y Conversor (~11 archivos)
- **Domain (`src/domain/services/retirement/`):**
  - `retirement-presets.ts` (tabla de rentabilidades reales y volatilidades por cubo, ponderación real y fallback).
  - `retirement-math.ts` (núcleo numérico aislado: capitalización mensual real, cálculo proporcional de plusvalía + retención efectiva, erosión real de eventos no indexados, redondeo entero, cero `parseFloat`).
  - `retirement-defaults.ts` (precarga real desde `BucketsCalculator`, `PortfolioCalculator` y últimos hasta 12 meses cerrados de `monthly_flows`).
  - `retirement-levers.ts` (búsqueda determinista de las 3 palancas de corrección cuando `depletionAge !== null`).
  - `RetirementProjectionCalculator.ts` (proyección mensual agregada por edad, fases `accumulation/bridge/pension`, SWR pico puente/pensión, cobertura Cubo 1, diagnóstico estructurado en 3 frases y `comparisonDelta` A vs. B).
  - `PensionConverter.ts` (conversor exacto `14 pagas brutas` + `irpfBps` → `12 pagas netas` en `BigInt`).
- **Tests unitarios puros:**
  - `retirement-presets.test.ts`
  - `retirement-defaults.test.ts`
  - `RetirementProjectionCalculator.test.ts` (acumulación, años puente con déficit + paro + convenio, llegada de pensión, fiscalidad `19%` solo sobre plusvalía vs. `0%`, agotamiento y 3 palancas, comparativa A vs. B)
  - `PensionConverter.test.ts`

### Sesión `S72` — Backend A3: `RetirementStressSimulator`, Casos de Uso, Módulo DI y Rutas `/api/retirement/*` (~14 archivos)
- **Domain (`src/domain/services/retirement/`):**
  - `RetirementStressSimulator.ts` (PRNG `Mulberry32` + Box-Muller, `1.500` iteraciones deterministas con semilla fija, misma lógica de eventos/pensión/retención `19%` sobre plusvalía, supervivencia y abanico `P10/P25/P50/P75/P90`).
- **Application (`src/application/use-cases/retirement/`):**
  - `GetRetirementDefaults.ts`
  - `EvaluateRetirementProjection.ts`
  - `ConvertRetirementPension.ts`
  - `ListRetirementScenarios.ts`
  - `CreateRetirementScenario.ts`
  - `UpdateRetirementScenario.ts`
  - `DeleteRetirementScenario.ts`
  - `index.ts`
- **Infrastructure:**
  - `src/infrastructure/di/modules/retirement.module.ts` + registro en `src/infrastructure/di/container.ts`.
  - `src/infrastructure/http/routes/retirement.routes.ts` + montaje en `src/infrastructure/http/server.ts`.
- **Tests:**
  - `src/domain/services/retirement/__tests__/RetirementStressSimulator.test.ts` (reproducibilidad exacta con misma semilla, monotonicidad de supervivencia al subir gasto o bajar rentabilidad, coherencia con fiscalidad).
  - `src/infrastructure/http/routes/__tests__/retirement.routes.test.ts` (integración SQLite `:memory:` `0000`–`0010`: `GET /defaults`, `POST /evaluate` solo lectura sin mutación de BD, `POST /convert-pension`, CRUD `/scenarios`, seguridad OWASP `401`/`403`/`400`/`404` y aislamiento `userId`).

### Sesión `S73` — Frontend B1: API Hooks, Navegación `/retirement`, Capas 1–2, Diagnóstico y Gráfica 18 (~14 archivos)
- **API & Routing:**
  - `src/ui/api/retirement.api.ts` (hooks TanStack Query + invalidación de escenarios).
  - Añadir 11.º enlace **Plan de jubilación** (`/retirement`, icono `Compass`, entre *Test de estrés* y *Watchlist*) en `src/ui/layout/AppShell.tsx` y registrar rutas `/retirement` y `/retirement/print` en `src/ui/App.tsx`.
- **Feature `src/ui/features/retirement/` (fiel a `34-retirement-plan-overview.png`):**
  - `retirement.helpers.ts` (etiquetas, formateo de diagnóstico en 3 frases desde DTO sin recálculos, nota fiscal dinámica según `withdrawalTaxRateBps`).
  - `useRetirementController.ts` (estado de Escenario A editable + guardado/creación/eliminación, toggle y selector Escenario B, recarga desde defaults, disparo `evaluate` con debounce corto `250ms` y disparo de estrés bajo demanda).
  - `RetirementPage.tsx` (cabecera, barra de escenarios, grid `5/7`, estados Loading/Empty/Error).
  - `RetirementScenarioBar.tsx` + `ScenarioNameDialog.tsx`.
  - `PreloadedSnapshotCard.tsx` (Capa 1 con edición inline de patrimonio líquido y botón `Recargar`).
  - `CoreParametersCard.tsx` (Capa 2 con los 5 controles básicos y presets derivados de cubos).
  - `RetirementDiagnosticCard.tsx` (pill fiscal `19% s/ plusvalía estimada`, 3 frases y sub-panel de 3 palancas si agota).
  - `RetirementKpiRow.tsx` (4 `KpiCard` con delta vs. B y subtítulo fiscal).
  - `RetirementTrajectoryChart.tsx` (**Gráfica 18** — trayectoria A vs. B, banda *Años puente*, líneas *Retiro* y *Pensión*).
- **Tests:**
  - `src/ui/features/retirement/__tests__/retirement.helpers.test.ts`
  - `src/ui/features/retirement/__tests__/RetirementPage.overview.test.tsx`

### Sesión `S74` — Frontend B2: Capa 3 (Eventos Puente + Ajustes Avanzados), Estrés Monte Carlo [Gráfica 19], Tabla Anual y Drawer de Ayuda (~13 archivos)
- **Capa 3 (`src/ui/features/retirement/events/` y `advanced/` — fiel a `35-retirement-bridge-events-and-stress.png`):**
  - `BridgeEventsAccordion.tsx` (4 plantillas rápidas de 1 clic + lista editable de eventos con badges de tipo e indexación).
  - `CashFlowEventDialog.tsx` (formulario validado con Zod para crear/editar evento puente).
  - `AdvancedSettingsAccordion.tsx` (horizonte `92`, retención fiscal `19%` con caja explicativa azul suave, switch Cubo 4 ilíquidos e inflación de referencia `2,0%`).
- **Estrés y detalle (`src/ui/features/retirement/stress/`):**
  - `StressTestAccordion.tsx` (disparo bajo demanda al desplegar o pulsar `Recalcular estrés`, 3 mini-KPIs, nota fiscal).
  - `RetirementStressFanChart.tsx` (**Gráfica 19** — abanico `P10–P90` / `P25–P75` / `P50`).
  - `AnnualTrajectoryAccordion.tsx` (tabla año a año `45–92` con columnas `tabular-nums`: Edad, Fase, Capital inicial, Aportación/Flujo, Pensión, Impuesto est., Capital final, SWR real).
- **Ayuda contextual (`src/ui/features/retirement/help/` — fiel a `36-retirement-help-drawer.png`):**
  - `RetirementHelpDrawer.tsx` + `PensionConverterCard.tsx` (conectado a `POST /api/retirement/convert-pension` + botón `Aplicar al escenario`, guía oficial Import@ss/SEPE/Convenio/AEAT y nota metodológica/fiscal del `19%`).
- **Tests:**
  - `src/ui/features/retirement/__tests__/BridgeEventsAccordion.test.tsx`
  - `src/ui/features/retirement/__tests__/RetirementHelpDrawer.test.tsx`
  - `src/ui/features/retirement/__tests__/StressTestAccordion.test.tsx`

### Sesión `S75` — Frontend B3: Vista Imprimible A4 `/retirement/print`, `Doc-Sync` y Playwright E2E (~11 archivos)
- **Vista Imprimible A4 (`src/ui/features/retirement/print/` — fiel a `37-retirement-print-a4.png`):**
  - `RetirementPrintPage.tsx` (fuera de `AppShell`, lee `scenarioAId` y `scenarioBId` opcional vía query params o estado persistido, barra sticky `print:hidden`, hoja A4 `794px` con `@page` / `@media print`).
  - `PrintRetirementHeader.tsx` (cabecera `FinTrack` + banner metodológico con nota explícita del `19%` sobre plusvalía estimada).
  - `PrintRetirementParametersGrid.tsx` (supuestos principales + eventos puente configurados).
  - `PrintRetirementTrajectoryChart.tsx` (Recharts estático con `width`/`height` explícitos, `isAnimationActive={false}`, sin `ResponsiveContainer`).
  - `PrintRetirementMilestonesTable.tsx` (hitos clave de edad: actual, inicio retiro, mitad puente, inicio pensión, retiro estable y horizonte/agotamiento).
- **Tests UI:**
  - `src/ui/features/retirement/__tests__/RetirementPrintPage.test.tsx`
- **`Doc-Sync` obligatorio:**
  - `docs/blueprint.md`: fila `Spec 23` (`S70`–`S75`) en §1, tabla `3.22` (`retirement_scenarios`, `22` tablas, `schemaVersion: 9`) en §3, nuevos enums en §4, endpoints `/api/retirement/*` en §5.2 y Gráficas 18–19 en §6.
  - `docs/architecture.md`: **ADR-17** (motor puro en euros constantes, aislamiento del núcleo matemático/Monte Carlo determinista sin debilitar guardrails, fiscalidad sobre plusvalía estimada y Backup `v9`) y actualización de §5 de testing.
  - `docs/design/design.md`: 11.º enlace **Plan de jubilación** (`/retirement`) y estándar de `/retirement/print` en §4, capturas `34`–`37` en §5, Gráficas 18–19 en §7 y registro de componentes en §8.2.
  - `README.md`: actualización del listado de pantallas/funcionalidades.
- **Playwright E2E:**
  - `e2e/retirement-plan.spec.ts` (contra servidor compilado real).

---

## 5. Plan TDD y Verificación

- **Unitarios puros (`domain/` + helpers UI):**
  - `RetirementScenario`: validación estricta de edades (`18 <= currentAge <= targetRetirementAge < horizonAge <= 110`), `customRealReturnBps` obligatorio en perfil `custom`, límite de `30` eventos y coherencia `endAge >= startAge` en eventos mensuales.
  - `RetirementProjectionCalculator`:
    - Acumulación pura + retiro estable sin años puente.
    - Años puente con déficit: aplicación simultánea de prestación por desempleo (`No indexado`, erosión `2%` anual) + Convenio Especial SS (`Indexado IPC`), verificación de `peakSwrBridgeBps`, `peakSwrPostPensionBps` y cobertura de Cubo 1 (`coveredMonthsTenths`).
    - Fiscalidad sobre plusvalía estimada (`19%`): verifica que con `capital === costBasis` (sin plusvalía) el impuesto es `0 €`, que con plusvalía acumulada solo tributa la fracción proporcional de ganancia y que el `costBasis` disminuye proporcionalmente con cada rescate.
    - Agotamiento de capital (`depletionAge !== null`): verificación de las 3 palancas (`extraMonthlyContributionCents`, `monthlyExpenseReductionCents`, `extraRetirementYears`) confirmando que al aplicar cada palanca individualmente el plan vuelve a ser sostenible (`isSustainable === true`).
    - Comparativa A vs. B (`comparisonDelta`) y `PensionConverter` (`1.950 € × 14 × (1 - 14%) / 12 = 1.956,50 €` exacto al céntimo).
  - `RetirementStressSimulator`: reproducibilidad bit a bit con semilla fija, aumento de probabilidad de supervivencia al incrementar capital/aportación y coherencia de percentiles (`p10 <= p25 <= p50 <= p75 <= p90`).
- **Integración SQLite `:memory:` (migraciones `0000`–`0010`):**
  - Endpoints `/api/retirement/*`: seguridad OWASP (`401`/`403`/`400`/`404`), aislamiento `userId`, comprobación de que `POST /api/retirement/evaluate` y `POST /api/retirement/convert-pension` nunca escriben en SQLite, CRUD de escenarios con límite de `20`, y retrocompatibilidad completa de Backup `v1`–`v8` → `v9` + `ResetAppData` + `LoadDemoData`.
- **Componentes UI (Vitest + Testing Library):**
  - `RetirementPage`: precarga real, edición de los 5 controles básicos, presencia visible de la nota fiscal (`19%`), comparador A vs. B, diagnóstico sostenible vs. agotado con 3 palancas y estados Loading/Empty/Error.
  - `BridgeEventsAccordion` + `AdvancedSettingsAccordion`: plantillas rápidas de 1 clic, creación/edición/borrado de eventos, caja explicativa de retención fiscal y toggle de ilíquidos.
  - `RetirementHelpDrawer`: conversión `14→12` vía API mockeada y botón `Aplicar al escenario`.
  - `StressTestAccordion` y `RetirementPrintPage`: carga bajo demanda del estrés y render editorial A4 completo con nota fiscal.
- **Playwright E2E (`e2e/retirement-plan.spec.ts`):**
  1. Cargar datos demo y abrir **Plan de jubilación** (`/retirement`) desde el sidebar.
  2. Comprobar precarga real desde FinTrack, nota fiscal del `19%` visible y comparativa **Escenario A vs. B** precargada del demo.
  3. Abrir **¿De dónde saco estos datos?**, convertir una pensión de `14` pagas brutas con IRPF `14%` y pulsar **Aplicar al escenario**.
  4. Añadir un evento puente usando la plantilla rápida **+ Convenio Especial SS**, guardar el escenario y recargar para verificar persistencia en SQLite.
  5. Desplegar **Prueba de estrés Monte Carlo**, comprobar probabilidad de supervivencia y percentiles, abrir **Imprimir / PDF** (`/retirement/print`) verificando la hoja A4 y la nota del `19%`, y comprobar el round-trip de Backup JSON `v9`.
