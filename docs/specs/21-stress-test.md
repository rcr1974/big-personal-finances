# Spec 21 — Pantalla de Test de Estrés Histórico y Sensibilidad a Caídas (`/stress-test`, `S59`–`S64`)

> **Sesiones asignadas:**
> - `S59` (Parte A1 — Esquema SQLite, Migración `0008_*`, Entidades, Contratos Zod, Repositorios, Backup `v7` y `sample-data`): `feat(s59-spec21): esquema, migracion 0008, entidades, repositorios y backup v7 de test de estres`
> - `S60` (Parte A2 — Motor Puro `StressTestCalculator`: Presets EUR, Sensibilidad 3 Niveles, Replay de Crisis y Colchón de Liquidez): `feat(s60-spec21): motor puro StressTestCalculator, cascada 3 niveles, replay crisis eur y colchon`
> - `S61` (Parte A3 — Casos de Uso, Módulo DI y Endpoints REST `/api/stress-test/*` con Tests de Integración SQLite `:memory:`): `feat(s61-spec21): casos de uso, di y endpoints rest /api/stress-test`
> - `S62` (Parte B1 — Frontend API Hooks, Navegación `/stress-test` y Pestaña 1 «Sensibilidad a caídas» con Desglose Vehículo a Vehículo): `feat(s62-spec21): pestana sensibilidad a caidas, graficas y desglose vehiculo a vehiculo`
> - `S63` (Parte B2 — Frontend Pestaña 2 «Replay de crisis históricas», Comparador 60/40 EUR y Desglose por Vehículo): `feat(s63-spec21): pestana replay de crisis historicas, comparador 60-40 y desglose por vehiculo`
> - `S64` (Parte B3 — Drawer de Supuestos por Vehículo, Modal de Crisis Personalizada con Guía y Validación Estricta, `Doc-Sync` y Playwright E2E): `feat(s64-spec21): drawers de supuestos y crisis personalizadas, doc-sync y e2e`
>
> **Dependencias de paquetes:** **Cero paquetes nuevos** (reutiliza `zod`, `drizzle-orm`, `hono`, `recharts`, `lucide-react`, `react-hook-form`, `@tanstack/react-query` y primitivos `shadcn/ui` ya instalados).
>
> **Referencias visuales (`S62`–`S64`):** `docs/design/design.md` (secciones 2, 3, 4, 6, 7 y 8) +:
> - `docs/design/screens/30-stress-test-sensitivity.png`
> - `docs/design/screens/31-stress-test-crisis-replay.png`
> - `docs/design/screens/32-stress-test-assumption-drawer-1.png`
> - `docs/design/screens/32-stress-test-assumption-drawer-2.png`
> - `docs/design/screens/33-stress-test-custom-crisis-drawer.png`
>
> **Notas de alcance visual y fidelidad con el dominio real:**
> - **`30-stress-test-sensitivity.png`** define la vista **`/stress-test`** (10.º enlace del sidebar: **Test de estrés** con icono `ShieldAlert`, ubicado entre *Análisis* y *Watchlist*, estado activo `#EFF0FF` / `#1E3A8A`) en la pestaña **«Sensibilidad a caídas»**:
>   - Cabecera `Test de estrés histórico`, enlace secundario `Completar históricos en Análisis →` (`/analysis`), aviso metodológico sobrio permanente, barra de control de escenario (`-10% | -20% | -30% | -X %` frente a MSCI World EUR + input editable `Gasto mensual de referencia (colchón)` con botón `Restablecer`), fila de 4 KPIs (`Patrimonio analizado`, `Pérdida temporal estimada`, `Patrimonio en escenario`, `Colchón de liquidez`), bloque central de 2 tarjetas (`Impacto por cubo patrimonial` + `Concentración de riesgo por vehículo` destacando los mayores contribuidores en `€`) y tabla protagonista a ancho completo **`Desglose vehículo a vehículo — Sensibilidad frente a MSCI World EUR`** con filtros por cubo/origen, métricas (`Downside Capture · R² · Muestra`), barra proporcional de peso en la pérdida total y acción `Configurar`.
>   - *Fidelidad con el dominio:* en la implementación real, **todos los vehículos activos con valor `> 0`** aparecen en la tabla vehículo a vehículo (ordenados por defecto por mayor pérdida estimada en `€`), mientras que las cuentas bancarias/efectivo (`checking`, `savings`, `cash`, `broker_cash`, siempre con shock `0,0%`) se resumen al pie de la tabla para cuadrar al céntimo con el patrimonio analizado sin mezclar cuentas con vehículos configurables.
> - **`31-stress-test-crisis-replay.png`** define la pestaña **«Replay de crisis históricas»**:
>   - Tarjeta selectora de episodios en EUR (4 episodios curados del sistema + episodios personalizados con pill `Personalizado` + CTA `+ Añadir episodio histórico`), 4 KPIs (`Caída estimada de tu cartera`, `Vs. MSCI World (EUR)`, `Vs. Cartera 60/40 (EUR)` y `Colchón vs. recuperación`), bloque central de 2 tarjetas (`Comparativa del episodio — Cartera vs. Referencias y Cubos` + `Resumen comparativo de episodios históricos` clicable con editar/eliminar en los personalizados) y tabla protagonista **`Impacto vehículo a vehículo en <Episodio>`** con desglose de fuentes (`X reales · Y proxy · Z manual`) en la fila de totales.
>   - *Fidelidad con el dominio:* las cuentas bancarias/efectivo (`assetKind === "account"`) aplican siempre `0,0%` (`Efectivo · 0%`) sin configuración manual y se muestran en la línea resumen de efectivo al pie de la tabla, reservando la acción `Configurar` estrictamente para vehículos de inversión.
> - **`32-stress-test-assumption-drawer-1.png` y `32-stress-test-assumption-drawer-2.png`** definen el drawer lateral a altura completa **`StressTestAssumptionDrawer`** (`<DrawerShell>`):
>   - Tarjeta de contexto del vehículo, bloque diagnóstico `Calidad del histórico propio frente a MSCI World (EUR)` (`Muestra común`, `Ajuste R²`, `Downside Capture` y explicación explícita cuando degrada a proxy), selector de 3 modos (`Automático (recomendado)` / `Proxy de categoría` / `Estimación manual`), desplegable de los 6 proxies en EUR con tarjeta de vista previa (`Downside Capture` + tira `2008 | 2018 | 2020 | 2022`), sección `Campos de estimación manual` (habilitada en modo manual: sensibilidad a bolsa `%` con ejemplo en vivo ante `-20%`, caída en crisis histórica `%` y notas opcionales) y pie sticky (`Restablecer por defecto`, `Cancelar`, `Guardar supuesto`).
> - **`33-stress-test-custom-crisis-drawer.png`** define el modal ancho en 2 columnas **`CustomCrisisDialog`**:
>   - Cabecera sticky con pill en vivo `X de 10 datos obligatorios completos` *(en la captura de maqueta se mostraba «de 9», pero los campos marcados con `*` son exactamente 10: nombre, mes pico, mes valle, meses de recuperación y las 6 caídas en EUR)*, panel izquierdo **«Cómo preparar un episodio válido en EUR»** (4 pasos numerados + caja de fuentes recomendadas: Curvo Backtest, JustETF, Morningstar, Investing.com), panel derecho con formulario estricto en 4 bloques (Identificación y ventana pico-valle + meses recuperación; Índices de referencia MSCI World EUR y 60/40 EUR; 4 proxies de categoría restantes en EUR; Nota descriptiva opcional) y pie sticky con aviso de campos pendientes y botón `Guardar episodio` deshabilitado hasta completar válidamente `10/10` campos obligatorios.

---

## 1. Objetivo y dependencias

- **Depende de:**
  - `Spec 00`–`Spec 01` (seguridad OWASP, `sessionAuthMiddleware`, CSP `connect-src 'self'`, `Money`, `YearMonth`, `DomainError`, `Clock`, `UnitOfWork`).
  - `Spec 02`–`Spec 06` (`accounts`, `monthly_flows`, `vehicles`, `valuations`, `capital_transactions`, `BalanceCalculator`, `PortfolioCalculator`).
  - `Spec 10` (Backup JSON, `BackupIntegrityValidator`, Demo y Reset — evoluciona a `schemaVersion: 7`).
  - `Spec 11` (runtime único + Playwright E2E).
  - `Spec 12`–`Spec 13` (`analysis_instruments`, `instrument_monthly_returns`, enlace `linked_vehicle_id`, benchmark `msci_world_eur`).
  - `Spec 16` (`BucketsCalculator`, los 4 cubos patrimoniales, `bucketKey`, `kidRiskLevel`).
  - `Spec 18` (`MonthlyReturnSeriesResolver`, `BenchmarkRegressionCalculator` para `downsideCaptureBps`, `rSquaredBps`, `beta`, `commonMonthsCount`, `downMonthsCount`).
- **Objetivo:**
  Añadir la pantalla dedicada **`/stress-test`** de **solo lectura / simulación no destructiva** que evalúe cómo responderían la **cartera actual, cada cubo patrimonial y cada vehículo individual** ante:
  1. **Sensibilidad a caídas (`-10%`, `-20%`, `-30%`, `-X%` editable) frente a MSCI World EUR**, usando `Downside Capture Ratio` y exponiendo `R²` y meses observados.
  2. **Replay de crisis históricas reales en EUR** (4 episodios curados del sistema + episodios personalizados creados por el usuario con validación estricta de completitud), comparando frente a **MSCI World EUR** y una cartera **60/40 global EUR**.
  3. **Cascada transparente de 3 niveles** (`Dato real` → `Proxy de categoría` → `Estimación manual`) con supuestos persistibles por vehículo y desglose vehículo a vehículo en primer plano para detectar concentraciones de riesgo ocultas dentro de un cubo.
  4. **Colchón de liquidez (runway)** traduciendo el cubo `safety_liquidity` a meses/años de gasto cubiertos según la media de los últimos 12 meses cerrados (con gasto mensual de referencia editable al vuelo) y comparándolo con tiempos orientativos de recuperación.
- **Fuera de alcance explícito (Anti-Scope):**
  - **NO** implementar simulación Monte Carlo ni trayectorias aleatorias.
  - **NO** modificar saldos reales, transacciones, valoraciones, cubos ni cierres mensuales al ejecutar escenarios.
  - **NO** realizar peticiones a APIs externas desde navegador ni desde `/api/stress-test/*` (100 % local-first y offline; CSP `connect-src 'self'` intacta).
  - **NO** introducir `parseFloat` en `src/domain/` ni relajar `scripts/check-guardrails.mjs` o `eslint.config.js`.
  - **NO** modificar ni regenerar migraciones SQLite existentes (`0000`–`0007`).

---

## 2. Reglas de negocio, cálculos e invariantes

### 2.1 Alcance de activos y exclusiones (Coherente con `BucketsCalculator`)
- **Fecha de evaluación (`asOfMonth`):** `clock.currentYearMonth()` (foto actual del patrimonio calculada con `BalanceCalculator` + `PortfolioCalculator` + `BucketsCalculator`).
- **Excluidos del análisis:**
  - Cuentas archivadas (`archivedAt !== null`) y vehículos archivados o liquidados con valor `0,00 €`.
  - Vehículos activos con valor actual `0,00 €` se excluyen del denominador y de las tablas de pérdida (se informa contador si existen).
- **Cuentas bancarias y efectivo (`checking`, `savings`, `cash`, `broker_cash`):**
  - Incluidas con **shock fijo `0 bps` (`0,0%`)** (no sujetas a caída de mercado).
  - `broker_cash` computa en el cubo que tenga asignado (o en `Sin asignar` si `bucketKey === null`).
  - Las cuentas con saldo `> 0` suman al patrimonio analizado y, si pertenecen a `safety_liquidity`, al colchón de liquidez.
  - **Cuentas con saldo negativo (`closingBalanceCents < 0`):** no existen cuentas `liability` en `AccountType`; si una cuenta corriente tuviera saldo negativo, **no se le aplica shock porcentual ni infla el colchón**, y se expone explícitamente en `warnings[]` + resumen informativo `negativeAccountsTotalCents`.
- **Activos `Sin asignar` (`bucketKey === null`):**
  - Incluidos en el patrimonio total analizado para cuadrar al céntimo con el Dashboard y `BucketsCalculator`.
  - Aparecen en una fila/grupo separado `Sin asignar` con aviso visual, infiriendo su proxy por defecto mediante `VehicleType` y `kidRiskLevel`.

### 2.2 Catálogo cerrado de 6 Proxies de Categoría en EUR (`StressTestProxyKey`)
Cada proxy define una sensibilidad de referencia (`defaultDownsideCaptureBps`) y su rentabilidad/caída acumulada en EUR para los 4 episodios curados del sistema:

| `proxyKey` | Etiqueta UI (`es-ES`) | Downside Capture ref. | Crisis 2007–09 | Corrección 2018 | COVID 2020 | Inflación 2022 |
|---|---|---:|---:|---:|---:|---:|
| `equity_global_eur` | Renta variable global (EUR) | `10000` (`100%`) | `-4850` (`-48,5%`) | `-1210` (`-12,1%`) | `-2010` (`-20,1%`) | `-1670` (`-16,7%`) |
| `bond_eur_aggregate` | Renta fija agregada (EUR) | `2000` (`20%`) | `+250` (`+2,5%`) | `+60` (`+0,6%`) | `-210` (`-2,1%`) | `-1640` (`-16,4%`) |
| `cash_money_market_eur` | Monetario y liquidez (EUR) | `0` (`0%`) | `+600` (`+6,0%`) | `-10` (`-0,1%`) | `-10` (`-0,1%`) | `-20` (`-0,2%`) |
| `mixed_balanced_eur` | Mixto equilibrado 60/40 (EUR) | `6400` (`64%`) | `-2720` (`-27,2%`) | `-680` (`-6,8%`) | `-1190` (`-11,9%`) | `-1560` (`-15,6%`) |
| `gold_eur` | Oro / materias primas refugio (EUR) | `1000` (`10%`) | `+3800` (`+38,0%`) | `+850` (`+8,5%`) | `+220` (`+2,2%`) | `+680` (`+6,8%`) |
| `alternatives_illiquid` | Alternativos e ilíquidos | `5000` (`50%`) | `-2500` (`-25,0%`) | `-800` (`-8,0%`) | `-1500` (`-15,0%`) | `-1200` (`-12,0%`) |

- **Heurística determinista de proxy por defecto (cuando el usuario no ha configurado uno):**
  1. Si `bucketKey === "safety_liquidity"` → `cash_money_market_eur`.
  2. Si `bucketKey === "defensive_income"` → `bond_eur_aggregate`.
  3. Si `bucketKey === "liquid_growth"` → `equity_global_eur`.
  4. Si `bucketKey === "alternatives_illiquid"` → `alternatives_illiquid`.
  5. Si `bucketKey === null` (`Sin asignar`):
     - Si `kidRiskLevel !== null`: `0–1` → `cash_money_market_eur`, `2–3` → `bond_eur_aggregate`, `4` → `mixed_balanced_eur`, `5–7` → `equity_global_eur`.
     - Si `kidRiskLevel === null`: `pension_plan` → `mixed_balanced_eur`; `stock | etf | fund` → `equity_global_eur`.

### 2.3 Cascada transparente de 3 niveles y umbral de fiabilidad
#### Serie de referencia MSCI World EUR para regresión
- Se busca el instrumento de análisis del usuario con `benchmarkKey === "msci_world_eur"` y se resuelve su serie mensual en `instrument_monthly_returns` vía `MonthlyReturnSeriesResolver`.
- **Fallback local-first:** si el usuario aún no tiene serie mensual cargada para MSCI World EUR en BD (o tiene `< 24` meses), `stress-test-presets.ts` proporciona una **serie mensual curada estática de referencia de MSCI World EUR (`2007-01` a `2025-12`)** usada en memoria como benchmark de regresión (indicando `benchmarkSeriesSource: "user_monthly_series" | "system_reference_series"` en la respuesta).

#### Resolución en Modo Sensibilidad (`-10%`, `-20%`, `-30%`, `-X%`)
- Parámetros de umbral de fiabilidad (constantes con nombre en dominio):
  - `STRESS_MIN_COMMON_MONTHS = 24`
  - `STRESS_MIN_DOWN_MONTHS = 6`
  - `STRESS_MIN_RSQUARED_BPS = 3000` (`30,00%`)
- Para cada vehículo activo vinculado opcionalmente a `analysis_instruments` (`linkedVehicleId === vehicle.id`):
  1. Se calculan sus métricas estadísticas reales delegando en **`BenchmarkRegressionCalculator.calculate`** (`commonMonthsCount`, `downMonthsCount`, `rSquaredBps`, `downsideCaptureBps`, `beta`) — **siempre devueltas en el DTO para transparencia**, incluso si acaba degradando a proxy.
  2. Se evalúa el modo configurado (`auto` por defecto, `proxy` o `manual` en `stress_test_assumptions`, o `temporaryOverride` en memoria):
     - **`manual`:** `resolvedSource = "manual_override"`, `effectiveSensitivityBps = manualSensitivityBps`.
     - **`proxy`:** `resolvedSource = "category_proxy"`, `effectiveSensitivityBps = PROXY[proxyKey].defaultDownsideCaptureBps`, `degradationReason = "forced_proxy"`.
     - **`auto`:**
       - Si no existe `analysis_instruments` vinculado → degrada a `category_proxy` (`degradationReason = "no_analysis_instrument"`).
       - Si `commonMonthsCount < 24` o `downMonthsCount < 6` → degrada a `category_proxy` (`degradationReason = "insufficient_sample"`).
       - Si `rSquaredBps === null || rSquaredBps < 3000` → degrada a `category_proxy` (`degradationReason = "low_r_squared"`).
       - Si `downsideCaptureBps === null` → degrada a `category_proxy` (`degradationReason = "missing_capture_ratio"`).
       - En caso contrario → **`resolvedSource = "real_data"`**, `effectiveSensitivityBps = downsideCaptureBps`, `degradationReason = null`.
  3. **Fórmula de shock en sensibilidad (`BigInt`):**
     - `shockBps` de escenario: entero estrictamente negativo en rango `-9000..-100` (`-90,0%` a `-1,0%`; presets `-1000`, `-2000`, `-3000`).
     - `vehicleShockBps = clamp(roundHalfAwayFromZero(BigInt(shockBps) * BigInt(effectiveSensitivityBps), 10000n), -9900, 5000)`.
     - `estimatedLossCents = Number(roundHalfAwayFromZero(BigInt(currentValueCents) * BigInt(vehicleShockBps), 10000n))` (negativo si es pérdida, positivo si el activo actúa como cobertura con captura negativa).
     - `postStressValueCents = Math.max(0, currentValueCents + estimatedLossCents)`.

#### Resolución en Modo Replay de Crisis Históricas (EUR)
- **4 episodios curados del sistema (`isSystem: true`, inmutables):**
  1. `gfc_2007_2009` — *Crisis financiera global (2007–2009)*: `2007-05` → `2009-02`, recuperación orientativa `49` meses.
  2. `correction_2018` — *Corrección de tipos y comercio (2018)*: `2018-09` → `2018-12`, recuperación orientativa `4` meses.
  3. `covid_2020` — *Caída rápida COVID-19 (2020)*: `2020-01` → `2020-03`, recuperación orientativa `10` meses.
  4. `inflation_rates_2022` — *Shock de inflación y tipos (2022)*: `2021-12` → `2022-09`, recuperación orientativa `18` meses.
- **Episodios personalizados del usuario (`stress_test_custom_crises`, `isSystem: false`):**
  - Se integran con el mismo contrato unificado de episodio y comparador (`MSCI World EUR` y `60/40 global EUR`), con soporte completo de creación, edición y borrado.
- **Cascada por vehículo para un episodio concreto (`peakMonth`..`troughMonth`):**
  - **`manual`:** aplica `manualCrisisShockBps` (`resolvedSource = "manual_override"`).
  - **`proxy`:** aplica `episode.proxyDrawdownsBps[proxyKey]` (`resolvedSource = "category_proxy"`).
  - **`auto`:**
    - Construye la lista exacta de meses de la ventana `[peakMonth.next()..troughMonth]` (o `[peakMonth..troughMonth]` si `peakMonth === troughMonth`).
    - Si el vehículo tiene `analysis_instruments` vinculado y su serie mensual en `instrument_monthly_returns` cubre **el 100 % de los meses de la ventana** → compone la caída acumulada real (`computeCompoundReturnBps`) con `resolvedSource = "real_data"`.
    - En caso contrario → aplica `episode.proxyDrawdownsBps[proxyKey]` con `resolvedSource = "category_proxy"` y `degradationReason = "incomplete_crisis_window"` (o `"no_analysis_instrument"`).
- **Desglose vehículo a vehículo y concentración de riesgo:**
  - En ambos modos, cada vehículo devuelve: `currentValueCents`, `portfolioWeightBps`, `estimatedShockBps`, `estimatedImpactCents`, `postStressValueCents`, **`lossContributionBps`** (porcentaje en `bps` que aporta ese vehículo sobre la suma de pérdidas negativas de la cartera, `0` si `estimatedImpactCents >= 0`) y `isHighRiskContributor` (`true` si pertenece a un cubo conservador/defensivo y su caída supera `-10%`, o si concentra `≥ 25%` de la pérdida total de la cartera).
  - Se ordenan por defecto por **mayor pérdida en `€`** (`estimatedImpactCents` ascendente, más negativo primero) y se precalcula también el resumen `topTwoLossShareBps` para la tarjeta *Concentración de riesgo por vehículo*.

### 2.4 Colchón de liquidez (`stress-test-runway.ts`)
- **Base de liquidez:** valor total positivo actual del cubo `safety_liquidity` (`safetyBucketCents`: cuentas y vehículos monetarios asignados al Cubo 1). Además se informa `totalCashAccountsCents` (efectivo total en cuentas bancarias aunque esté en otro cubo o sin asignar).
- **Gasto mensual medio real (`averageClosedMonthlyExpenseCents`):**
  - Se agrupan los `monthly_flows` de todas las cuentas por `yearMonth` y se seleccionan los meses cerrados (`isClosed === true` en los flujos del mes) hasta `asOfMonth`, tomando los **últimos 12 meses cerrados** (o los disponibles si hay `< 12`; `closedMonthsSampleCount`).
  - Se calcula la media entera en `BigInt` (`roundHalfAwayFromZero(sumExpenseCents, BigInt(count))`).
- **Gasto mensual efectivo (`effectiveMonthlyExpenseCents`):**
  - Si la petición incluye `customMonthlyExpenseCents` (`> 0`), se usa ese importe; si no, `averageClosedMonthlyExpenseCents`.
- **Cobertura (`runwayMonthsTenths` en décimas de mes para evitar flotantes en contrato):**
  - Si `effectiveMonthlyExpenseCents > 0`: `runwayMonthsTenths = Number(roundHalfAwayFromZero(BigInt(safetyBucketCents) * 10n, BigInt(effectiveMonthlyExpenseCents)))` (ej. `113` → `11,3 meses`, `0,9 años`).
  - Si no hay meses cerrados ni gasto manual (`effectiveMonthlyExpenseCents <= 0`): `runwayMonthsTenths = null` (UI muestra `N/D` con aviso para introducir gasto de referencia o cerrar un mes).
  - Frente al episodio activo (`recoveryMonths`): `recoveryCoverageBps = Number(roundHalfAwayFromZero(BigInt(safetyBucketCents) * 10000n, BigInt(effectiveMonthlyExpenseCents) * BigInt(recoveryMonths)))` (ej. `6300` → `63%`).

### 2.5 Validación estricta de episodios personalizados (Cero datos incompletos)
Para impedir simulaciones rotas o inconsistentes, un episodio personalizado **solo puede crearse o guardarse si los 10 campos obligatorios pasan todas las reglas** (en Zod en cliente/servidor y en `createCustomStressCrisis` en dominio):
1. `name`: string recortado `3..80` caracteres.
2. `peakMonth`: `YYYY-MM` válido (`1970-01`..mes actual).
3. `troughMonth`: `YYYY-MM` válido (`troughMonth >= peakMonth` y `<=` mes actual).
4. `recoveryMonths`: entero `1..240`.
5. `msciWorldDrawdownBps`: entero estrictamente negativo `-9900..-1` (equivale al proxy `equity_global_eur`).
6. `balanced6040DrawdownBps`: entero `-9900..5000` (equivale al proxy `mixed_balanced_eur`).
7. `bondEurDrawdownBps`: entero `-9900..5000` (proxy `bond_eur_aggregate`).
8. `cashEurDrawdownBps`: entero `-2000..2000` (proxy `cash_money_market_eur`).
9. `goldEurDrawdownBps`: entero `-9900..15000` (proxy `gold_eur`).
10. `alternativesDrawdownBps`: entero `-9900..5000` (proxy `alternatives_illiquid`).
*(El único campo opcional es `description`, máx. `400` caracteres. Cualquier campo vacío o fuera de rango devuelve `400 VALIDATION_ERROR` con detalle por campo y mantiene bloqueado el botón `Guardar episodio` en la UI).*

### 2.6 Precisión numérica, seguridad OWASP y Guardrails
- **Cero cambios en `scripts/check-guardrails.mjs` ni `eslint.config.js`:**
  - Toda aritmética estadística (`R²`, `Downside Capture`) reutiliza `BenchmarkRegressionCalculator` (que opera sobre `bps` enteros sin `parseFloat`).
  - Toda proyección monetaria (`valueCents × shockBps`, contribuciones a la pérdida, medias de gasto y `runway`) usa `BigInt` en `stress-test-math.ts`.
  - Todos los contratos Zod y columnas SQLite usan `INTEGER` (`*_cents`, `*_bps`, `*_tenths`).
- **Seguridad OWASP:**
  - Todas las rutas `/api/stress-test/*` pasan por `sessionAuthMiddleware` (`c.get("userId")`), `Host` validation, CSRF (`Origin` + `X-Cierre-Client: web`), `secureHeaders`, `noStoreCacheMiddleware` y `bodyLimit`.
  - Aislamiento estricto por `userId` en lecturas, mutaciones y claves foráneas (`vehicles.id` pertenece al mismo `userId`).
  - `POST /api/stress-test/evaluate` es estrictamente de solo lectura (cero escrituras en SQLite).

---

## 3. Esquema SQLite (`0008_*`), Contratos y Endpoints

### 3.1 Nuevas tablas en `src/infrastructure/persistence/drizzle/schema.ts` (Migración `0008_*`)

#### Tabla 3.19 — `stress_test_assumptions`
| Columna SQL (`snake_case`) | Dominio/DTO (`camelCase`) | Tipo SQLite | Restricciones |
|---|---|---|---|
| `id` | `id` | `TEXT` | `PRIMARY KEY` |
| `user_id` | `userId` | `TEXT` | `NOT NULL DEFAULT 'local-user'` |
| `vehicle_id` | `vehicleId` | `TEXT` | `NOT NULL`, `FK -> vehicles(id) ON DELETE CASCADE` |
| `mode` | `mode` | `TEXT` | `NOT NULL` (`StressTestEstimationMode`: `auto \| proxy \| manual`) |
| `proxy_key` | `proxyKey` | `TEXT` | `NULL` (`StressTestProxyKey`) |
| `manual_sensitivity_bps` | `manualSensitivityBps` | `INTEGER` | `NULL` (`-20000..30000`; obligatorio si `mode === "manual"`) |
| `manual_crisis_shock_bps` | `manualCrisisShockBps` | `INTEGER` | `NULL` (`-9900..5000`; obligatorio si `mode === "manual"`) |
| `notes` | `notes` | `TEXT` | `NULL` (máx. `400`) |
| `updated_at` | `updatedAt` | `TEXT` | `NOT NULL` |

- **Índice único:** `UNIQUE(user_id, vehicle_id)`.

#### Tabla 3.20 — `stress_test_custom_crises`
| Columna SQL (`snake_case`) | Dominio/DTO (`camelCase`) | Tipo SQLite | Restricciones |
|---|---|---|---|
| `id` | `id` | `TEXT` | `PRIMARY KEY` |
| `user_id` | `userId` | `TEXT` | `NOT NULL DEFAULT 'local-user'` |
| `name` | `name` | `TEXT` | `NOT NULL` (`3..80`) |
| `peak_month` | `peakMonth` | `TEXT` | `NOT NULL` (`YYYY-MM`) |
| `trough_month` | `troughMonth` | `TEXT` | `NOT NULL` (`YYYY-MM`, `>= peak_month`) |
| `recovery_months` | `recoveryMonths` | `INTEGER` | `NOT NULL` (`1..240`) |
| `msci_world_drawdown_bps` | `msciWorldDrawdownBps` | `INTEGER` | `NOT NULL` (`-9900..-1`) |
| `balanced_6040_drawdown_bps` | `balanced6040DrawdownBps` | `INTEGER` | `NOT NULL` (`-9900..5000`) |
| `bond_eur_drawdown_bps` | `bondEurDrawdownBps` | `INTEGER` | `NOT NULL` (`-9900..5000`) |
| `cash_eur_drawdown_bps` | `cashEurDrawdownBps` | `INTEGER` | `NOT NULL` (`-2000..2000`) |
| `gold_eur_drawdown_bps` | `goldEurDrawdownBps` | `INTEGER` | `NOT NULL` (`-9900..15000`) |
| `alternatives_drawdown_bps` | `alternativesDrawdownBps` | `INTEGER` | `NOT NULL` (`-9900..5000`) |
| `description` | `description` | `TEXT` | `NULL` (máx. `400`) |
| `created_at` | `createdAt` | `TEXT` | `NOT NULL` |
| `updated_at` | `updatedAt` | `TEXT` | `NOT NULL` |

- **Backup JSON (`schemaVersion: 7`):** exporta las **20 tablas** (las 18 de `v6` + `stressTestAssumptions` + `stressTestCustomCrises`), manteniendo retrocompatibilidad total en importación con `v1`–`v6` (importando arrays vacíos para las 2 nuevas tablas cuando proceden de backups anteriores).

### 3.2 Nuevos enums (`src/shared/contracts/enums.contract.ts`)
- `StressTestEstimationModeSchema = z.enum(["auto", "proxy", "manual"])`
- `StressTestResolvedSourceSchema = z.enum(["real_data", "category_proxy", "manual_override"])`
- `StressTestProxyKeySchema = z.enum(["equity_global_eur", "bond_eur_aggregate", "cash_money_market_eur", "mixed_balanced_eur", "gold_eur", "alternatives_illiquid"])`
- `StressTestDegradationReasonSchema = z.enum(["no_analysis_instrument", "insufficient_sample", "low_r_squared", "missing_capture_ratio", "incomplete_crisis_window", "forced_proxy"])`

### 3.3 Mapa de Endpoints REST (`/api/stress-test`)

| Método y Ruta | Caso de uso | Respuesta | Notas |
|---|---|---|---|
| `POST /api/stress-test/evaluate` | `EvaluateStressTest` | `200 JSON` (`EvaluateStressTestResponseSchema`) | **Solo lectura** (cero escrituras en BD). Body opcional: `{ shockBps?, crisisId?, customMonthlyExpenseCents? }`. Devuelve sensibilidad, replay de crisis, resumen de todos los episodios, cubos, vehículos, colchón y catálogo de proxies. |
| `PUT /api/stress-test/assumptions/:vehicleId` | `UpsertStressTestAssumption` | `200 JSON` (`StressTestAssumptionDto`) | Crea o actualiza supuesto persistido para un vehículo activo/existente del `userId`. Valida `mode`, `proxyKey` y campos manuales obligatorios si `mode === "manual"`. |
| `DELETE /api/stress-test/assumptions/:vehicleId` | `DeleteStressTestAssumption` | `204` | Restablece el supuesto del vehículo al comportamiento automático por defecto. |
| `POST /api/stress-test/custom-crises` | `CreateCustomStressCrisis` | `201 JSON` (`CustomStressCrisisDto`) | Crea episodio personalizado tras validación estricta de completitud (`400` si falta cualquier dato). |
| `PATCH /api/stress-test/custom-crises/:id` | `UpdateCustomStressCrisis` | `200 JSON` (`CustomStressCrisisDto`) | Actualiza episodio personalizado del usuario (`404` si no existe o es de otro `userId`). |
| `DELETE /api/stress-test/custom-crises/:id` | `DeleteCustomStressCrisis` | `204` | Elimina episodio personalizado del usuario (los 4 episodios del sistema nunca se pueden borrar ni editar). |

---

## 4. Plan por sesiones acotadas (`S59`–`S64`)

### Sesión `S59` — Backend A1: Esquema, Migración `0008_*`, Entidades, Contratos, Repositorios y Backup `v7` (~16 archivos)
- **Shared:**
  - Ampliar `src/shared/contracts/enums.contract.ts` con los 4 nuevos enums.
  - Crear `src/shared/contracts/stress-test.contract.ts` y exportar en `src/shared/contracts/index.ts`.
  - Actualizar `src/shared/contracts/backup.contract.ts` a `schemaVersion: 7` (retrocompatible `v1`–`v6`).
- **Domain:**
  - Crear `src/domain/entities/StressTestAssumption.ts` y `src/domain/entities/CustomStressCrisis.ts` (con validaciones de invariantes y completitud).
  - Crear `src/domain/ports/repositories/stress-test.ports.ts` y registrar en `repositories.ts` y `UnitOfWork.ts`.
  - Crear `src/domain/services/backup-validation/stress-test.validator.ts` y conectar en `BackupIntegrityValidator.ts`.
  - Crear `src/domain/services/demo-data/stress-test.demo.ts` y conectar en `DemoDataBuilder.ts`.
- **Infrastructure & Scripts:**
  - Añadir `stressTestAssumptions` y `stressTestCustomCrises` en `src/infrastructure/persistence/drizzle/schema.ts` y generar migración `drizzle/0008_*.sql` (sin tocar `0000`–`0007`).
  - Crear `src/infrastructure/persistence/drizzle/DrizzleStressTestRepository.ts` (o separados por agregado: `DrizzleStressTestAssumptionsRepository.ts` y `DrizzleStressTestCustomCrisesRepository.ts`), registrar en `unit-of-work.ts` y `container.ts`.
  - Actualizar `ExportBackupJson`, `PreviewBackupImport`, `ImportBackupJson`, `LoadDemoData`, `ResetAppData` y `backup-restore-mappers.ts`.
  - Actualizar incrementalmente `scripts/sample-data/` y `scripts/validate-test-backup-5y.ts` para `schemaVersion: 7` (con `pnpm run sample-data:generate` + `sample-data:validate`).
- **Tests:**
  - `src/domain/entities/__tests__/StressTestEntities.test.ts`
  - `src/infrastructure/persistence/drizzle/__tests__/DrizzleStressTestRepositories.test.ts` (SQLite `:memory:` con migraciones `0000`–`0008`, `ON DELETE CASCADE` al borrar vehículo, y prueba backup `v6` → `v7`).

### Sesión `S60` — Backend A2: Motor Puro `StressTestCalculator` (~11 archivos)
- **Domain (`src/domain/services/stress-test/`):**
  - `stress-test-math.ts` (`BigInt` para `applyShockCents`, `computeLossContributionBps`, `computeRunwayTenths`, `computeRecoveryCoverageBps`, cero `parseFloat`).
  - `stress-test-presets.ts` (6 proxies EUR, 4 episodios curados EUR, serie mensual fallback de MSCI World EUR y heurística de proxy por defecto).
  - `stress-test-sensitivity.ts` (cascada de 3 niveles delegando en `BenchmarkRegressionCalculator`, umbrales `24m / 6 baj. / R² ≥ 30%`, motivos de degradación).
  - `stress-test-crisis-replay.ts` (replay por episodio de sistema o personalizado, 100 % cobertura ventana para `Dato real`, comparativa MSCI World EUR y 60/40 EUR, tabla resumen de todos los episodios).
  - `stress-test-runway.ts` (media últimos 12 meses cerrados + override editable + cobertura del cubo `safety_liquidity`).
  - `StressTestCalculator.ts` (fachada pura que integra `BalanceCalculator`, `PortfolioCalculator`, `BucketsCalculator`, `MonthlyReturnSeriesResolver`, `Sin asignar`, exclusión de archivados y aviso de saldos negativos).
- **Tests unitarios puros:**
  - `stress-test-math.test.ts`, `stress-test-sensitivity.test.ts`, `stress-test-crisis-replay.test.ts`, `stress-test-runway.test.ts`, `StressTestCalculator.test.ts`.

### Sesión `S61` — Backend A3: Casos de Uso, Módulo DI y Rutas REST `/api/stress-test/*` (~13 archivos)
- **Application (`src/application/use-cases/stress-test/`):**
  - `EvaluateStressTest.ts`
  - `UpsertStressTestAssumption.ts`
  - `DeleteStressTestAssumption.ts`
  - `CreateCustomStressCrisis.ts`
  - `UpdateCustomStressCrisis.ts`
  - `DeleteCustomStressCrisis.ts`
  - `index.ts`
- **Infrastructure:**
  - `src/infrastructure/di/modules/stress-test.module.ts` + registro en `src/infrastructure/di/container.ts`.
  - `src/infrastructure/http/routes/stress-test.routes.ts` + montaje en `src/infrastructure/http/server.ts`.
- **Tests de integración (SQLite `:memory:` con migraciones reales `0000`–`0008`):**
  - `src/infrastructure/http/routes/__tests__/stress-test.evaluate.test.ts` (solo lectura verificando cero mutación de BD, overrides en memoria, `401`/`403`/`400`, aislamiento `userId`).
  - `src/infrastructure/http/routes/__tests__/stress-test.crud.test.ts` (CRUD de supuestos por vehículo y crisis personalizadas, rechazo `400` de crisis incompletas o `troughMonth < peakMonth` o `msciWorldDrawdownBps >= 0`, `404` ante ID ajeno).

### Sesión `S62` — Frontend B1: API Hooks, Sidebar y Pestaña 1 «Sensibilidad a caídas» (~13 archivos)
- **API & Routing:**
  - `src/ui/api/stress-test.api.ts` (hooks TanStack Query e invalidación de caché).
  - Añadir 10.º enlace **Test de estrés** (`/stress-test`, icono `ShieldAlert`, entre *Análisis* y *Watchlist*) en `src/ui/layout/AppShell.tsx` y registrar ruta en `src/ui/App.tsx`.
- **Feature `src/ui/features/stress-test/` (fiel a `30-stress-test-sensitivity.png`):**
  - `stress-test.helpers.ts` (etiquetas, formateo de métricas/badges, ordenación/filtrado puro sin cálculos financieros).
  - `useStressTestController.ts` (estado de pestaña, shock `-10/-20/-30/-X%`, gasto mensual editable + reset, crisis activa, filtros de cubo/fuente y ordenación).
  - `StressTestPage.tsx` (cabecera, banner metodológico, tabs, estados Loading/Empty/Error).
  - `SensitivityControlsBar.tsx` + `SensitivityKpiRow.tsx`.
  - `BucketImpactChartCard.tsx` + `VehicleConcentrationChartCard.tsx`.
  - `SensitivityVehiclesTable.tsx` (desglose vehículo a vehículo con barra de peso en la pérdida total, `Downside Capture · R² · Muestra`, badge de origen y línea resumen de cuentas/efectivo).
- **Tests:**
  - `src/ui/features/stress-test/__tests__/stress-test.helpers.test.ts`
  - `src/ui/features/stress-test/__tests__/StressTestPage.sensitivity.test.tsx`

### Sesión `S63` — Frontend B2: Pestaña 2 «Replay de crisis históricas» (~9 archivos)
- **Feature `src/ui/features/stress-test/crisis/` (fiel a `31-stress-test-crisis-replay.png`):**
  - `CrisisSelectorCard.tsx` (tarjetas de los 4 episodios curados + episodios personalizados con pill `Personalizado` + botón `+ Añadir episodio histórico`).
  - `CrisisKpiRow.tsx` (4 KPIs con `Vs. MSCI World EUR`, `Vs. Cartera 60/40 EUR` y `Colchón vs. recuperación`).
  - `CrisisComparisonChartCard.tsx` (comparativa gráfica Cartera vs. MSCI World EUR vs. 60/40 EUR y 4 cubos + nota contextual).
  - `CrisisSummaryTableCard.tsx` (tabla comparativa clicable de todos los episodios con editar/eliminar en personalizados + `ConfirmDialog`).
  - `CrisisVehiclesTable.tsx` (desglose vehículo a vehículo del episodio activo con filtros por cubo/fuente y resumen de cobertura `X reales · Y proxy · Z manual`).
  - `CrisisReplayTabPanel.tsx` (integración en `StressTestPage.tsx`).
- **Tests:**
  - `src/ui/features/stress-test/__tests__/CrisisReplayTabPanel.test.tsx`

### Sesión `S64` — Frontend B3: Drawers/Modales Interactivos, `Doc-Sync` y Playwright E2E (~14 archivos)
- **Drawers y Modales (`src/ui/features/stress-test/modals/`):**
  - `useStressTestAssumptionForm.ts` + `StressTestAssumptionDrawer.tsx` (fiel a `32-stress-test-assumption-drawer-1.png` y `32-stress-test-assumption-drawer-2.png`).
  - `useCustomCrisisForm.ts` + `CustomCrisisGuidePanel.tsx` + `CustomCrisisDialog.tsx` (fiel a `33-stress-test-custom-crisis-drawer.png`: guía paso a paso, contador `X de 10 datos obligatorios completos`, bloqueo estricto hasta 10/10 válidos, soporte alta y edición).
- **Tests UI:**
  - `src/ui/features/stress-test/__tests__/StressTestAssumptionDrawer.test.tsx`
  - `src/ui/features/stress-test/__tests__/CustomCrisisDialog.test.tsx`
- **`Doc-Sync` obligatorio:**
  - `docs/blueprint.md`: fila `Spec 21` (`S59`–`S64`) en §1, tablas `3.19` y `3.20` (`schemaVersion: 7`) en §3, nuevos enums en §4, endpoints `/api/stress-test/*` en §5.2 y nuevas gráficas en §6.
  - `docs/architecture.md`: **ADR-15** y actualización de §5 de testing.
  - `docs/design/design.md`: 10.º enlace **Test de estrés** (`/stress-test`) en §4, capturas `30`–`33` en §5, nuevas gráficas en §7 y registro de componentes en §8.2.
  - `README.md`: actualización del listado de funcionalidades y capturas Stitch.
- **Playwright E2E:**
  - `e2e/stress-test.spec.ts` (contra servidor compilado real).

---

## 5. Plan TDD y Verificación

- **Unitarios puros (`domain/` + helpers UI):**
  - `StressTestEntities`: rechazo estricto de crisis con campos ausentes, `troughMonth < peakMonth`, `msciWorldDrawdownBps >= 0`, `recoveryMonths <= 0` o supuesto `mode = "manual"` sin shocks manuales.
  - `StressTestCalculator`:
    - Cascada 3 niveles: usa `Dato real` con `≥ 24` m, `≥ 6` bajistas y `R² ≥ 30%`; degrada a `Proxy de categoría` si `R² = 29%` o `commonMonths = 23` o `downMonths = 5`, devolviendo igualmente las métricas observadas y el `degradationReason` exacto.
    - Replay de crisis: usa `Dato real` solo si cubre el 100 % de meses de la ventana; usa `Proxy de categoría` si falta un solo mes; aplica `manualCrisisShockBps` en modo `manual`; calcula comparativa exacta frente a MSCI World EUR y 60/40 EUR (incluyendo 2022 estresando renta fija).
    - Desglose vehículo a vehículo: `Σ estimatedImpactCents` de vehículos + cuentas (`0`) cuadra al céntimo con la pérdida total y con `Σ` cubos + `Sin asignar`; `lossContributionBps` suma `10000 bps` (salvo redondeo ±1 bps); cuentas con saldo negativo emiten aviso sin shock porcentual.
    - Colchón de liquidez: media exacta de los últimos 12 meses cerrados (`isClosed = true`), fallback con `< 12` meses cerrados, override con `customMonthlyExpenseCents` y `null` (`N/D`) sin meses cerrados.
- **Integración SQLite `:memory:` (migraciones `0000`–`0008`):**
  - Endpoints `/api/stress-test/*`: seguridad OWASP (`401`/`403`/`400`/`404`), aislamiento estricto por `userId`, verificación de que `POST /api/stress-test/evaluate` no modifica ninguna tabla patrimonial, `ON DELETE CASCADE` al eliminar un vehículo con supuesto, y retrocompatibilidad completa de Backup `v1`–`v6` → `v7`.
- **Componentes UI (Vitest + Testing Library):**
  - `StressTestPage` (pestaña 1 y pestaña 2): presets `-10/-20/-30/-X%`, gasto editable + reset, filtros por cubo/fuente, ordenación vehículo a vehículo, estados Loading/Empty/Error.
  - `StressTestAssumptionDrawer`: cambio de modo, preview del proxy elegido, validación manual y reset a defaults.
  - `CustomCrisisDialog`: guía paso a paso visible, contador `X de 10`, botón `Guardar episodio` deshabilitado mientras falte 1 campo o haya incoherencia de fechas/signo, y guardado habilitado al completar `10/10`.
- **Playwright E2E (`e2e/stress-test.spec.ts`):**
  1. Cargar datos demo y navegar desde el sidebar a **Test de estrés** (`/stress-test`).
  2. Cambiar escenario entre `-10%`, `-20%`, `-30%` y `-25%` editable, modificar el gasto mensual de referencia del colchón y filtrar la tabla vehículo a vehículo por cubo.
  3. Abrir **Configurar** en un vehículo → cambiar a `Estimación manual` → guardar → verificar actualización del badge `Manual` y del impacto tras recargar.
  4. Cambiar a **Replay de crisis históricas** → seleccionar *Inflación y tipos 2022* → pulsar **+ Añadir episodio histórico** → comprobar que el botón está bloqueado con formulario incompleto → rellenar los 10 campos obligatorios → guardar → seleccionar el nuevo episodio en el selector y verificar su cálculo, y finalmente eliminarlo.
