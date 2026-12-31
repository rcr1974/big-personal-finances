# FinTrack — Finanzas Personales (Local-First)

Aplicación web **local-first** de gestión patrimonial, flujo mensual, cartera de inversiones, objetivos anuales, cubos patrimoniales, análisis histórico de cartera, test de estrés histórico, plan de jubilación con escenarios puente y Watchlist de instrumentos financieros diseñada bajo **Spec-Driven Development (SDD)**, **Arquitectura Hexagonal** y **TDD estricto**. Todos los datos residen en una base de datos SQLite local (`data/finanzas.db`) con exportación/importación portable en JSON (`schemaVersion: 11` desde Spec 25, retrocompatible con `schemaVersion: 1`–`10`).

---

## 1. Stack Tecnológico

- **Runtime y gestor de paquetes:** Node.js LTS + `pnpm` + TypeScript estricto.
- **Backend:** Hono (`127.0.0.1:3456`) + Zod + Drizzle ORM + SQLite (`@libsql/client`).
- **Frontend:** React + Vite (`127.0.0.1:5173`) + React Router + TanStack Query + React Hook Form + Tailwind CSS v4 (`@tailwindcss/vite`) + shadcn/ui + Lucide Icons + Recharts.
- **Calidad y testing:** ESLint (`eslint-plugin-boundaries`), Vitest + Testing Library (SQLite `:memory:` en integración) y Playwright E2E (sobre build real de producción).

---

## 2. Mapa de Documentación del Repositorio

Toda decisión técnica, visual o funcional vive en estos archivos (fuente única de verdad para el equipo y para agentes de IA):

| Archivo | Propósito |
|---|---|
| `AGENTS.md` | Guardrails obligatorios, árbol de carpetas, fronteras ESLint, TDD y `pnpm verify`. |
| `docs/architecture.md` | Arquitectura hexagonal, flujo de datos, decisiones técnicas (ADRs) y estrategia de testing. |
| `docs/blueprint.md` | Roadmap de las 27 Specs / 91 sesiones (`S01`–`S91`), glosario único de las 24 tablas, enums, catálogos configurables y mapa REST. |
| `docs/design/design.md` | Sistema de diseño (*Minimalismo Suave*), tokens Tailwind v4, reglas Recharts (19 gráficas), estándar `@media print` y arquitectura UI de 3 niveles. |
| `docs/design/screens/` | 47 capturas de referencia visual de Google Stitch (`01-dashboard.png` a `46-help-contextual-header-link.png`). |
| `docs/specs/00..26-*.md` | Especificaciones ejecutables por corte vertical con contratos Zod, plan por capas y plan TDD. |
| `docs/sample-data/synthetic-5y.backup.json` | Copia de seguridad sintética de 5 años (`schemaVersion: 11`) lista para importar y probar toda la app. |

---

## 3. Alcance del MVP v1.0 y Fuera de Alcance

### Incluido en MVP v1.0
- Catálogo y ciclo de vida de **cuentas bancarias** y **vehículos de inversión** con *Zero-Balance Gate* y protección frente a borrado con historial.
- **Movimientos de capital** (`transfer`, `buy`, `sell`, `switch`) incluyendo **Venta Total atómica**.
- **Flujo mensual agregado** por cuenta con cálculo de saldos en cascada, cuadre contra saldo real del banco y gráfica histórica de ahorro.
- **Cartera de inversiones** con valoraciones mensuales, *carry-forward*, traspasos neutros, ficha individual de vehículo y gráficas *Valor vs. Aportado*.
- **Asistente de Cierre Mensual** en 4 pasos con detector de erratas configurable (±25%) y cierre rápido de meses sin actividad.
- **Objetivos anuales** (`annual_savings`, `net_worth_target`, `spending_cap`) con barra de ritmo esperado.
- **Dashboard patrimonial** consolidado, **backup JSON portable** (`schemaVersion: 11` desde Spec 25, retrocompatible `v1`–`v10`) y arranque local en modo ventana (`scripts/start-app.ps1`).
- **Cubos patrimoniales y nivel de riesgo KID (`Spec 16`):** clasificación 1:1 de cuentas y vehículos en 4 cubos fijos (*Seguridad y liquidez*, *Renta defensiva y generación de renta*, *Crecimiento líquido*, *Alternativos e ilíquidos*) con indicador de riesgo **KID (`0–7`)**, objetivos y bandas de tolerancia absolutas configurables (`Σ = 100%`), detección de rebalanceo con ajuste sugerido en `€`, gráfica comparativa *Real vs. Objetivo* y tabla de rentabilidad anual (`YTD` + histórico) calculada por Modified Dietz en aritmética entera.
- **Análisis histórico de Cartera (`Specs 12–14`):** seguimiento del *track record* histórico puro de los vehículos presentes en Cartera e índices de referencia (con **MSCI World EUR Acumulación** precargado `2001–2025`), comparador anual tipo Excel con edición inline, gráficas comparativas (barras y líneas), detalle mensual por año y carga manual o desde CSV con ayuda de formato (Investing.com ES y Yahoo Finance `Adj Close`), 100 % aislado del patrimonio personal.
- **Watchlist de instrumentos (`Specs 14–15`):** catálogo desacoplado para seguimiento histórico de fondos, ETF, acciones, planes de pensiones e índices (estén o no en cartera) con ficha enriquecida (ISIN, ticker, ID Morningstar, gestora, TER, benchmark, descripción, notas, etiquetas personales y enlaces seguros `https://`), mismas gráficas/tablas comparativas que Análisis con filtros por categoría/etiqueta/cartera, importación CSV y copia atómica de históricos hacia Análisis cuando el vehículo forma parte de la Cartera.
- **Carga histórica y mensual bajo demanda desde Yahoo Finance (`Spec 17`):** consulta explícita en 2 fases (*Consultar y previsualizar → Seleccionar e integrar*) mediante `yahoo-finance2` en el backend para importar históricos por rango (mensual o anual) y actualizaciones mensuales en lote entre Análisis y Watchlist, usando el último día hábil con cierre ajustado (`Adj Close`), detección explícita de conflictos contra BD, aviso no bloqueante ante divisas ≠ `EUR` y separación limpia entre **ISIN** (tablas) y **Ticker Yahoo Finance** (formularios y fichas de detalle), 100 % aislado del patrimonio personal.
- **Analítica cuantitativa avanzada y buscador asistido de Ticker Yahoo (`Spec 18`):** motor cuantitativo 100 % local en memoria sobre las series mensuales de `/analysis` y `/watchlist` (Drawdown *underwater* y recuperación, detección de regímenes y episodios de crisis `DD ≤ -10%`, Volatilidad, Sharpe, Sortino, Calmar con `Rf` configurable al vuelo, Beta, Alpha de Jensen, `R²`, Upside/Downside Capture Morningstar, Rolling Returns consecutivos `3A / 5A` y Matriz de correlación `-1..+1` hasta 12 instrumentos), junto al buscador asistido bajo demanda por ISIN o nombre priorizando cotizaciones en `EUR` y bolsas europeas (`YahooTickerSearchPopover`), sin alterar el patrimonio personal ni añadir tablas SQLite.
- **Enriquecimiento de ficha Watchlist, Radiografía X-Ray, Dividendos/Splits y Asistencia en Cierre Mensual (`Spec 19`):** autocompletado en 2 fases de metadatos Watchlist (`Gestora`, `Categoría`, `TER`, `Patrimonio AUM`, `Rentabilidad por dividendo`, `Descripción`) protegiendo datos manuales existentes; snapshots X-Ray persistidos bajo demanda (`instrument_xray_snapshots`) con degradación elegante para fondos UCITS europeos, pestaña individual «Radiografía (X-Ray)» (Gráfica 13) y 4.ª pestaña «Solapamiento (X-Ray)» ponderada por cartera real o equitativa (empresas repetidas, sectores agregados y solapamiento mínimo por pares sobre Top 10); historial analítico de dividendos y splits (`instrument_dividend_snapshots`, Gráfica 14, CAGR 5A y pagos expandibles en `BigInt`, sin fiscalidad/IRPF); y asistencia opcional solo-lectura en `/monthly-close` Paso 3 (`Sugerir valoraciones desde Yahoo`) usando el precio de cierre real `close` en `EUR` (`infoUnits × close` en `BigInt`) antes de la revisión manual y el detector de anomalías ±25%, respaldado en Backup JSON `schemaVersion: 6` (18 tablas).
- **Informes patrimoniales y exportación (`Spec 20`):** pantalla `/reports` (9.º enlace del sidebar) con 2 informes fijos orientados a situación y evolución patrimonial (sin informes fiscales ni constructor dinámico): (1) **Dossier imprimible A4 (PDF vía `@media print`)** en `/reports/executive/print` fuera de `AppShell`, con 4 presets de periodo, 4 bloques opcionales, DTO 100 % precalculado en backend y gráficas Recharts SVG estáticas; y (2) **Libro contable y cartera Excel (`.xlsx`)** de 8 pestañas (`Resumen`, `Cuentas`, `Flujo mensual`, `Vehículos`, `Valoraciones`, `Transacciones`, `Objetivos`, `Cubos y rebalanceo`) con importes EUR numéricos, porcentajes y fechas reales, cabeceras fijas y defensa OWASP contra *Excel Formula Injection* (CWE-1236).
- **Test de estrés histórico y sensibilidad a caídas (`Spec 21`):** pantalla `/stress-test` (10.º enlace del sidebar) 100 % local-first y no destructiva sobre el patrimonio actual con dos pestañas: (1) **Sensibilidad a caídas (`-10%`, `-20%`, `-30%`, `-X%` editable frente a MSCI World EUR)** usando `Downside Capture`, `R²` y muestra observada con cascada transparente de 3 niveles (`Dato real → Proxy de categoría → Estimación manual`), 6 proxies cerrados en EUR, colchón de liquidez (meses de gasto cubiertos con media de los últimos 12 meses cerrados editable al vuelo), Gráficas 15 y 16 y desglose vehículo a vehículo con concentración de riesgo; y (2) **Replay de crisis históricas en EUR** (4 episodios curados: 2007–09, 2018, COVID 2020 e Inflación 2022 + episodios personalizados con guía paso a paso y validación estricta `10/10`), comparativa frente a **MSCI World EUR** y **Cartera 60/40 global EUR** (Gráfica 17) y supuestos persistibles por vehículo (`stress_test_assumptions` y `stress_test_custom_crises`, respaldados en Backup JSON `schemaVersion: 7` con 20 tablas).
- **Catálogos configurables de tipos de cuenta y vehículo (`Spec 22`):** gestión desde **Ajustes y Datos (`/settings`)** de los dos selectores puramente descriptivos (`account_type` y `vehicle_type`, tabla `catalog_options` en migración `0009_*`, máx. `30` opciones por catálogo), con 9 semillas base del sistema (4 tipos de cuenta + 5 tipos de vehículo incluyendo **«Cartera de fondos» / `fund_portfolio`**), creación con clave slug inmutable, renombrado, reordenación, ocultación segura (protegiendo siempre `≥ 1` opción activa y preservando registros existentes con `«(Oculto)»`), borrado físico bloqueado si es semilla o tiene uso (`409 HISTORY_EXISTS`), propagación dinámica transversal a Cartera, Cuentas, Objetivos, Análisis, Watchlist (manteniendo `index` reservado e inmutable), Cubos, Test de estrés, Dashboard e Informes, y respaldo en Backup JSON `schemaVersion: 8` (21 tablas, retrocompatible `v1`–`v7`).
- **Plan de jubilación, escenarios puente y guía de datos (`Spec 23`):** pantalla `/retirement` (11.º enlace del sidebar) y vista imprimible A4 `/retirement/print` fuera de `AppShell`, 100 % local-first y en **euros constantes de hoy e importes netos**, organizada en 3 capas progresivas: (1) precarga automática editable desde SQLite del patrimonio líquido (excluyendo Cubo 4 ilíquidos por defecto), Cubo 1 de liquidez, coste base agregado y medias reales de los últimos hasta 12 meses cerrados; (2) 5 controles siempre visibles con perfiles `Prudente / Base / Optimista` derivados de los pesos reales de los 4 cubos y comparador **Escenario A vs. B** sobre escenarios guardados (`retirement_scenarios`, migración `0010_*`); (3) eventos puente con 4 plantillas rápidas de 1 clic (*Paro*, *Convenio Especial SS*, *Ingreso/gasto puntual*, *Cambio de gasto base*) y ajustes avanzados (horizonte, retención fiscal estimada del `19%` sobre la fracción de plusvalía acumulada siempre señalada de forma visible, switch de activos ilíquidos e inflación de referencia). Incluye **SWR como métrica de salida**, diagnóstico en 3 frases con **3 palancas de corrección** cuando el capital se agota, Gráfica 18 (*Trayectoria patrimonial real A vs. B*), **prueba de estrés Monte Carlo determinista** bajo demanda (`1.500` iteraciones con semilla fija, Gráfica 19), tabla anual detallada, drawer de ayuda contextual con conversor exacto `14 pagas brutas → 12 pagas netas` en `BigInt`, vista editorial A4 `/retirement/print` y respaldo en Backup JSON `schemaVersion: 9` (22 tablas, retrocompatible `v1`–`v8`).
- **Composición híbrida de vehículos y X-Ray manual (`Spec 24`):** evolución del sistema X-Ray hacia un **modelo híbrido Yahoo + Manual con fuente única de verdad por vehículo** (`scope = "vehicle"` en `instrument_xray_snapshots`, migración `0011_*`) compartido automáticamente entre `/portfolio/:id`, `/analysis/:id` y *Solapamiento (X-Ray)* sin duplicidades: precarga bajo demanda (`POST /api/market-data/yahoo/xray/preview`) y edición de posiciones en `VehicleDrawer`, tarjeta protagonista *Composición del vehículo (X-Ray)* en `/portfolio/:id`, drawer reutilizable `XRayCompositionEditorDrawer` (hasta `50` posiciones, autocompletado local desde `GET /api/instruments/xray-known-holdings`, **pegado rápido CSV/texto** puro en `bps` sin `parseFloat`, atajo **«100% este valor»** para acciones directas y pestaña opcional de **reparto por clase de activo y 11 sectores GICS** para fondos UCITS europeos sin cobertura en Yahoo), **fusión no destructiva** al pulsar *Actualizar desde Yahoo* (preservando posiciones manuales, overrides editados con restauración en 1 clic y bloques manuales de sectores/reparto), cruce secundario unívoco por nombre normalizado en Solapamiento (`XRayHoldingMatcher`, banda interactiva de cobertura con chips editables y tabla paginada hasta `50` posiciones) y respaldo en Backup JSON `schemaVersion: 10` (retrocompatible `v1`–`v9`).
- **Ficha Unificada de Mercado del Fondo/ETF y Sincronización Automática con Yahoo Finance (`Spec 25`):** desacoplamiento total entre el comportamiento puro de mercado del instrumento (`market_fund_sheets` y `market_fund_monthly_quotes`, migración `0012_*`, 24 tablas totales) y la posición patrimonial del usuario (`vehicles`, `valuations`, `capital_transactions`), con **fuente única por `(user_id, yahoo_ticker)`** compartida entre **Cartera** (`/portfolio/:id`, pestañas *«Mi posición»* \| *«Ficha del fondo»*), **Watchlist** (`/watchlist/:id`, 5.ª pestaña *«Ficha de mercado»*) y **Análisis** (`/analysis/:id`, 5.ª pestaña *«Ficha de mercado»*). Explota `quoteSummary` ampliado + `chart` unificado (`events: "div|split"`) para mostrar estrellas Morningstar, TER vs categoría, gestor, rango 52s y medias 50/200d, rentabilidades `YTD`–`10A` y riesgo oficial `3A/5A/10A` (`Alpha`, `Beta`, `R²`, `Sharpe`, `Treynor`, volatilidad) vs categoría, ratios ampliados de renta variable (`P/E`, `P/B`, `P/S`, `P/CF`, cap. mediana, crecimiento 3y), calidad crediticia de renta fija (`AAA`–`<B`) y serie mensual pura de mercado. Aplica **Política 2.B** (sincronización automática no bloqueante en segundo plano al crear o vincular `yahooTicker` con reutilización instantánea de caché entre módulos) y **Política 1.A** (reemplazo atómico en `UnitOfWork` al refrescar desde Yahoo propagando a X-Ray, dividendos, históricos `yahoo_finance` y campos vacíos de Watchlist mientras protege intactos los datos manuales, overrides y CSV, sin tocar nunca la posición patrimonial), respaldado en Backup JSON `schemaVersion: 11` (retrocompatible `v1`–`v10`).
- **Manual de usuario integrado, ventana técnica de cálculos y ayuda contextual (`Spec 26`):** sección **Ayuda** (`/help` y `/help/:sectionId`, enlazada en el bloque inferior del sidebar junto a *Ajustes y Datos*) 100 % local-first y sin tablas adicionales, con cobertura detallada de las **13 secciones** reales de FinTrack (opciones, pestañas, flujos paso a paso, tablas de campos y reglas, KPIs/gráficas y casos borde), buscador instantáneo insensible a acentos, **directorio y ventana modal técnica** (`CalculationDetailDialog`, `?calc=<id>`) con **19 fichas matemáticas** verificadas frente a `src/domain/services/` (correlación de Pearson, solapamiento X-Ray, Modified Dietz, drawdown/regímenes, ratios de riesgo, regresión, rolling returns, test de estrés, jubilación + Monte Carlo, saldos en cascada, *carry-forward*, etc.) y enlace directo contextual `(? ) Ayuda` (`SectionHelpLink`) junto al `<h1>` en las 13 secciones y 3 vistas de detalle, protegido por la política continua `Help-Sync`.

### Fuera de alcance (Prohibido implementar por iniciativa propia)
- Informes fiscales (AEAT, IRPF, FIFO, retenciones), constructor dinámico de informes o generación de PDF en backend (los informes de Spec 20 son 2 salidas patrimoniales fijas: vista imprimible A4 `@media print` y libro Excel `.xlsx`).
- Categorización granular de gastos ticket a ticket o presupuestos por subcategorías (supermercado, ocio, etc.).
- Conexión bancaria automática (Open Banking / PSD2) o importación automática de extractos CSV/Excel bancarios (la carga CSV manual de series históricas de instrumentos de Spec 13 sí está soportada de forma offline).
- *Polling* periódico o cotizaciones en tiempo real, búsqueda automática tecla a tecla contra Yahoo Finance, escritura o modificación automática de valoraciones patrimoniales sin confirmación manual en `/monthly-close`, conversión automática de divisas (FX), scraping HTML o cálculo fiscal de dividendos (retenciones, IRPF, FIFO, plusvalías). (Las consultas a Yahoo Finance de Specs 17–19 y 24–25 operan exclusivamente bajo demanda o mediante sincronización puntual no bloqueante en segundo plano de la Ficha de Mercado al crear/editar un `yahooTicker`, 100 % aisladas de las valoraciones patrimoniales y sin alterar la operación offline-first de los CRUD locales).
- Cálculo de TIR / MWRR / TWRR / Sharpe / Beta / Drawdown sobre el **patrimonio personal** (cuentas, cartera o valoraciones) o aproximaciones intranuales a partir de datos exclusivamente anuales (la analítica cuantitativa de Spec 18 opera estrictamente sobre las series mensuales de `/analysis` y `/watchlist`).
- Multi-divisa (moneda única `EUR` e interfaz 100% en `es-ES`).
- Autenticación remota, nube o empaquetado nativo Tauri/Electron (preparado arquitectónicamente vía `userId` y puertos `async`, pero fuera de esta versión).

---

## 4. Comandos Principales

```bash
# Instalación de dependencias (sin descargas automáticas de navegadores en postinstall)
pnpm install

# Instalación explícita de Chromium de Playwright (solo necesaria la primera vez antes de pnpm test:e2e)
pnpm run e2e:install

# Desarrollo (Hono en 127.0.0.1:3456 + Vite en 127.0.0.1:5173)
pnpm dev

# Ciclo TDD interactivo y suite completa
pnpm test          # Vitest watch
pnpm test:run      # Vitest ejecución única (dominio + integración SQLite :memory: + UI)
pnpm test:e2e      # Playwright E2E sobre build real (usa data/e2e-test.db temporal)
pnpm run e2e:install  # Reinstala manualmente Chromium de Playwright si fuese necesario

# Base de datos (Drizzle)
pnpm db:generate   # Genera migraciones SQL desde schema.ts
pnpm db:migrate    # Aplica migraciones sobre data/finanzas.db

# Datos sintéticos de prueba (backup JSON completo)
pnpm run sample-data:generate                  # Genera 5 años cerrados + mes abierto en data/ y docs/sample-data/
pnpm run sample-data:generate -- --years 10    # Genera N años (1..20) en data/synthetic-<N>y.backup.json
pnpm run sample-data:validate                  # Valida el JSON contra Zod, migraciones Drizzle y dominio en SQLite :memory:

# Verificación continua y producción
pnpm verify        # guardrails + lint + typecheck + test:run + build + test:e2e
pnpm build         # Compila dist/web y dist/server
pnpm start         # Arranca servidor único local en http://127.0.0.1:3456
```

### Lanzador diario en Windows (Spec 11)
Ejecuta `scripts/start-app.ps1` (o crea un acceso directo en el escritorio apuntando a `powershell.exe -ExecutionPolicy Bypass -File ".\scripts\start-app.ps1"`). Verifica la identidad del puerto en `/api/health`, genera un nonce efímero de sesión (`CIERRE_BOOTSTRAP_NONCE`), arranca el servidor local en modo producción (`NODE_ENV=production`, `SERVE_STATIC=true`) con logs en `data\logs\server.log` y abre la aplicación en modo ventana (`--app`) con `#bootstrap=<nonce>` (que la SPA consume una sola vez y limpia de la URL). Para cerrar de forma segura, utiliza el botón **"Apagar aplicación"** en el pie de la barra lateral.

---

## 5. Datos Locales y Copias de Seguridad

- La base de datos SQLite se guarda en `data/finanzas.db` (excluida de Git).
- Realiza copias periódicas desde **Ajustes y Datos → Exportar copia JSON**. El archivo generado es autocontenido (`schemaVersion: 11` desde Spec 25, compatible con importación `schemaVersion: 1`–`10`) y puede restaurarse de forma atómica en cualquier momento.
- **Dataset de prueba listo para importar (5 años de histórico):** el repositorio incluye `docs/sample-data/synthetic-5y.backup.json` con 5 años cerrados completos + el mes en curso abierto cubriendo las 24 tablas, todos los enums, catálogos configurables, escenarios de jubilación y fichas unificadas de mercado, y los principales casos borde. Puedes importarlo desde **Ajustes y Datos → Importar copia JSON**, o generar un horizonte distinto (`1..20` años) ejecutando `pnpm run sample-data:generate -- --years <N>` (admite también `--as-of YYYY-MM-DD` y `--out <ruta>`) y validarlo con `pnpm run sample-data:validate -- --file <ruta>`.