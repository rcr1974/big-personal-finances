# FinTrack — Finanzas Personales (Local-First)

Aplicación web **local-first** de gestión patrimonial, flujo mensual, cartera de inversiones, objetivos anuales, cubos patrimoniales, análisis histórico de cartera y Watchlist de instrumentos financieros diseñada bajo **Spec-Driven Development (SDD)**, **Arquitectura Hexagonal** y **TDD estricto**. Todos los datos residen en una base de datos SQLite local (`data/finanzas.db`) con exportación/importación portable en JSON (`schemaVersion: 6` desde Spec 19, retrocompatible con `schemaVersion: 1`, `2`, `3`, `4` y `5`).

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
| `docs/blueprint.md` | Roadmap de las 21 Specs / 58 sesiones (`S01`–`S58`), glosario único de las 18 tablas, enums y mapa REST. |
| `docs/design/design.md` | Sistema de diseño (*Minimalismo Suave*), tokens Tailwind v4, reglas Recharts (14 gráficas), estándar `@media print` y arquitectura UI de 3 niveles. |
| `docs/design/screens/` | 29 capturas de referencia visual de Google Stitch (`01-dashboard.png` a `29-reports-executive-print.png`). |
| `docs/specs/00..20-*.md` | Especificaciones ejecutables por corte vertical con contratos Zod, plan por capas y plan TDD. |
| `docs/sample-data/synthetic-5y.backup.json` | Copia de seguridad sintética de 5 años (`schemaVersion: 6`) lista para importar y probar toda la app. |

---

## 3. Alcance del MVP v1.0 y Fuera de Alcance

### Incluido en MVP v1.0
- Catálogo y ciclo de vida de **cuentas bancarias** y **vehículos de inversión** con *Zero-Balance Gate* y protección frente a borrado con historial.
- **Movimientos de capital** (`transfer`, `buy`, `sell`, `switch`) incluyendo **Venta Total atómica**.
- **Flujo mensual agregado** por cuenta con cálculo de saldos en cascada, cuadre contra saldo real del banco y gráfica histórica de ahorro.
- **Cartera de inversiones** con valoraciones mensuales, *carry-forward*, traspasos neutros, ficha individual de vehículo y gráficas *Valor vs. Aportado*.
- **Asistente de Cierre Mensual** en 4 pasos con detector de erratas configurable (±25%) y cierre rápido de meses sin actividad.
- **Objetivos anuales** (`annual_savings`, `net_worth_target`, `spending_cap`) con barra de ritmo esperado.
- **Dashboard patrimonial** consolidado, **backup JSON portable** (`schemaVersion: 6` desde Spec 19, retrocompatible `v1`–`v5`) y arranque local en modo ventana (`scripts/start-app.ps1`).
- **Cubos patrimoniales y nivel de riesgo KID (`Spec 16`):** clasificación 1:1 de cuentas y vehículos en 4 cubos fijos (*Seguridad y liquidez*, *Renta defensiva y generación de renta*, *Crecimiento líquido*, *Alternativos e ilíquidos*) con indicador de riesgo **KID (`0–7`)**, objetivos y bandas de tolerancia absolutas configurables (`Σ = 100%`), detección de rebalanceo con ajuste sugerido en `€`, gráfica comparativa *Real vs. Objetivo* y tabla de rentabilidad anual (`YTD` + histórico) calculada por Modified Dietz en aritmética entera.
- **Análisis histórico de Cartera (`Specs 12–14`):** seguimiento del *track record* histórico puro de los vehículos presentes en Cartera e índices de referencia (con **MSCI World EUR Acumulación** precargado `2001–2025`), comparador anual tipo Excel con edición inline, gráficas comparativas (barras y líneas), detalle mensual por año y carga manual o desde CSV con ayuda de formato (Investing.com ES y Yahoo Finance `Adj Close`), 100 % aislado del patrimonio personal.
- **Watchlist de instrumentos (`Specs 14–15`):** catálogo desacoplado para seguimiento histórico de fondos, ETF, acciones, planes de pensiones e índices (estén o no en cartera) con ficha enriquecida (ISIN, ticker, ID Morningstar, gestora, TER, benchmark, descripción, notas, etiquetas personales y enlaces seguros `https://`), mismas gráficas/tablas comparativas que Análisis con filtros por categoría/etiqueta/cartera, importación CSV y copia atómica de históricos hacia Análisis cuando el vehículo forma parte de la Cartera.
- **Carga histórica y mensual bajo demanda desde Yahoo Finance (`Spec 17`):** consulta explícita en 2 fases (*Consultar y previsualizar → Seleccionar e integrar*) mediante `yahoo-finance2` en el backend para importar históricos por rango (mensual o anual) y actualizaciones mensuales en lote entre Análisis y Watchlist, usando el último día hábil con cierre ajustado (`Adj Close`), detección explícita de conflictos contra BD, aviso no bloqueante ante divisas ≠ `EUR` y separación limpia entre **ISIN** (tablas) y **Ticker Yahoo Finance** (formularios y fichas de detalle), 100 % aislado del patrimonio personal.
- **Analítica cuantitativa avanzada y buscador asistido de Ticker Yahoo (`Spec 18`):** motor cuantitativo 100 % local en memoria sobre las series mensuales de `/analysis` y `/watchlist` (Drawdown *underwater* y recuperación, detección de regímenes y episodios de crisis `DD ≤ -10%`, Volatilidad, Sharpe, Sortino, Calmar con `Rf` configurable al vuelo, Beta, Alpha de Jensen, `R²`, Upside/Downside Capture Morningstar, Rolling Returns consecutivos `3A / 5A` y Matriz de correlación `-1..+1` hasta 12 instrumentos), junto al buscador asistido bajo demanda por ISIN o nombre priorizando cotizaciones en `EUR` y bolsas europeas (`YahooTickerSearchPopover`), sin alterar el patrimonio personal ni añadir tablas SQLite.
- **Enriquecimiento de ficha Watchlist, Radiografía X-Ray, Dividendos/Splits y Asistencia en Cierre Mensual (`Spec 19`):** autocompletado en 2 fases de metadatos Watchlist (`Gestora`, `Categoría`, `TER`, `Patrimonio AUM`, `Rentabilidad por dividendo`, `Descripción`) protegiendo datos manuales existentes; snapshots X-Ray persistidos bajo demanda (`instrument_xray_snapshots`) con degradación elegante para fondos UCITS europeos, pestaña individual «Radiografía (X-Ray)» (Gráfica 13) y 4.ª pestaña «Solapamiento (X-Ray)» ponderada por cartera real o equitativa (empresas repetidas, sectores agregados y solapamiento mínimo por pares sobre Top 10); historial analítico de dividendos y splits (`instrument_dividend_snapshots`, Gráfica 14, CAGR 5A y pagos expandibles en `BigInt`, sin fiscalidad/IRPF); y asistencia opcional solo-lectura en `/monthly-close` Paso 3 (`Sugerir valoraciones desde Yahoo`) usando el precio de cierre real `close` en `EUR` (`infoUnits × close` en `BigInt`) antes de la revisión manual y el detector de anomalías ±25%, respaldado en Backup JSON `schemaVersion: 6` (18 tablas).
- **Informes patrimoniales y exportación (`Spec 20`):** pantalla `/reports` (9.º enlace del sidebar) con 2 informes fijos orientados a situación y evolución patrimonial (sin informes fiscales ni constructor dinámico): (1) **Dossier imprimible A4 (PDF vía `@media print`)** en `/reports/executive/print` fuera de `AppShell`, con 4 presets de periodo, 4 bloques opcionales, DTO 100 % precalculado en backend y gráficas Recharts SVG estáticas; y (2) **Libro contable y cartera Excel (`.xlsx`)** de 8 pestañas (`Resumen`, `Cuentas`, `Flujo mensual`, `Vehículos`, `Valoraciones`, `Transacciones`, `Objetivos`, `Cubos y rebalanceo`) con importes EUR numéricos, porcentajes y fechas reales, cabeceras fijas y defensa OWASP contra *Excel Formula Injection* (CWE-1236).

### Fuera de alcance (Prohibido implementar por iniciativa propia)
- Informes fiscales (AEAT, IRPF, FIFO, retenciones), constructor dinámico de informes o generación de PDF en backend (los informes de Spec 20 son 2 salidas patrimoniales fijas: vista imprimible A4 `@media print` y libro Excel `.xlsx`).
- Categorización granular de gastos ticket a ticket o presupuestos por subcategorías (supermercado, ocio, etc.).
- Conexión bancaria automática (Open Banking / PSD2) o importación automática de extractos CSV/Excel bancarios (la carga CSV manual de series históricas de instrumentos de Spec 13 sí está soportada de forma offline).
- Descarga automática en segundo plano / *polling* de cotizaciones en tiempo real, búsqueda automática tecla a tecla contra Yahoo Finance, escritura o modificación automática de valoraciones patrimoniales sin confirmación manual en `/monthly-close`, conversión automática de divisas (FX), scraping HTML o cálculo fiscal de dividendos (retenciones, IRPF, FIFO, plusvalías). (Las consultas puntuales **bajo demanda** a Yahoo Finance de Specs 17–19 operan únicamente sobre históricos, búsqueda de tickers, metadatos/snapshots de Análisis/Watchlist y sugerencias de solo lectura en el borrador del Paso 3 de `/monthly-close` estrictamente en `EUR`).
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
- Realiza copias periódicas desde **Ajustes y Datos → Exportar copia JSON**. El archivo generado es autocontenido (`schemaVersion: 6` desde Spec 19, compatible con importación `schemaVersion: 1`, `2`, `3`, `4` y `5`) y puede restaurarse de forma atómica en cualquier momento.
- **Dataset de prueba listo para importar (5 años de histórico):** el repositorio incluye `docs/sample-data/synthetic-5y.backup.json` con 5 años cerrados completos + el mes en curso abierto cubriendo las 18 tablas, todos los enums y los principales casos borde. Puedes importarlo desde **Ajustes y Datos → Importar copia JSON**, o generar un horizonte distinto (`1..20` años) ejecutando `pnpm run sample-data:generate -- --years <N>` (admite también `--as-of YYYY-MM-DD` y `--out <ruta>`) y validarlo con `pnpm run sample-data:validate -- --file <ruta>`.