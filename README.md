# Finanzas Personales — MVP v1.0 (Local-First)

Aplicación web **local-first** de gestión patrimonial, flujo mensual, cartera de inversiones, objetivos anuales, cubos patrimoniales, análisis histórico de cartera y Watchlist de instrumentos financieros diseñada bajo **Spec-Driven Development (SDD)**, **Arquitectura Hexagonal** y **TDD estricto**. Todos los datos residen en una base de datos SQLite local (`data/finanzas.db`) con exportación/importación portable en JSON (`schemaVersion: 4` desde Spec 16, retrocompatible con `schemaVersion: 1`, `2` y `3`).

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
| `docs/blueprint.md` | Roadmap de las 17 Specs / 40 sesiones (`S01`–`S40`), glosario único de las 16 tablas, enums y mapa REST. |
| `docs/design/design.md` | Sistema de diseño (*Minimalismo Suave*), tokens Tailwind v4, reglas Recharts y arquitectura UI de 3 niveles. |
| `docs/design/screens/` | 16 capturas de referencia visual de Google Stitch (`01-dashboard.png` a `16-bucket-assign-and-kid-drawer.png`). |
| `docs/specs/00..16-*.md` | Especificaciones ejecutables por corte vertical con contratos Zod, plan por capas y plan TDD. |
| `docs/sample-data/synthetic-5y.backup.json` | Copia de seguridad sintética de 5 años (`schemaVersion: 4`) lista para importar y probar toda la app. |

---

## 3. Alcance del MVP v1.0 y Fuera de Alcance

### Incluido en MVP v1.0
- Catálogo y ciclo de vida de **cuentas bancarias** y **vehículos de inversión** con *Zero-Balance Gate* y protección frente a borrado con historial.
- **Movimientos de capital** (`transfer`, `buy`, `sell`, `switch`) incluyendo **Venta Total atómica**.
- **Flujo mensual agregado** por cuenta con cálculo de saldos en cascada, cuadre contra saldo real del banco y gráfica histórica de ahorro.
- **Cartera de inversiones** con valoraciones mensuales, *carry-forward*, traspasos neutros, ficha individual de vehículo y gráficas *Valor vs. Aportado*.
- **Asistente de Cierre Mensual** en 4 pasos con detector de erratas configurable (±25%) y cierre rápido de meses sin actividad.
- **Objetivos anuales** (`annual_savings`, `net_worth_target`, `spending_cap`) con barra de ritmo esperado.
- **Dashboard patrimonial** consolidado, **backup JSON portable** (`schemaVersion: 4` desde Spec 16, retrocompatible `v1`/`v2`/`v3`) y arranque local en modo ventana (`scripts/start-app.ps1`).
- **Cubos patrimoniales y nivel de riesgo KID (`Spec 16`):** clasificación 1:1 de cuentas y vehículos en 4 cubos fijos (*Seguridad y liquidez*, *Renta defensiva y generación de renta*, *Crecimiento líquido*, *Alternativos e ilíquidos*) con indicador de riesgo **KID (`0–7`)**, objetivos y bandas de tolerancia absolutas configurables (`Σ = 100%`), detección de rebalanceo con ajuste sugerido en `€`, gráfica comparativa *Real vs. Objetivo* y tabla de rentabilidad anual (`YTD` + histórico) calculada por Modified Dietz en aritmética entera.
- **Análisis histórico de Cartera (`Specs 12–14`):** seguimiento del *track record* histórico puro de los vehículos presentes en Cartera e índices de referencia (con **MSCI World EUR Acumulación** precargado `2001–2025`), comparador anual tipo Excel con edición inline, gráficas comparativas (barras y líneas), detalle mensual por año y carga manual o desde CSV con ayuda de formato (Investing.com ES y Yahoo Finance `Adj Close`), 100 % aislado del patrimonio personal.
- **Watchlist de instrumentos (`Specs 14–15`):** catálogo desacoplado para seguimiento histórico de fondos, ETF, acciones, planes de pensiones e índices (estén o no en cartera) con ficha enriquecida (ISIN, ticker, ID Morningstar, gestora, TER, benchmark, descripción, notas, etiquetas personales y enlaces seguros `https://`), mismas gráficas/tablas comparativas que Análisis con filtros por categoría/etiqueta/cartera, importación CSV y copia atómica de históricos hacia Análisis cuando el vehículo forma parte de la Cartera.

### Fuera de alcance (Prohibido implementar por iniciativa propia)
- Categorización granular de gastos ticket a ticket o presupuestos por subcategorías (supermercado, ocio, etc.).
- Conexión bancaria automática (Open Banking / PSD2) o importación automática de extractos CSV/Excel bancarios (la carga CSV manual de series históricas de instrumentos de Spec 13 sí está soportada de forma offline).
- Descarga automática de cotizaciones de mercado en tiempo real, APIs externas, scraping o cálculo fiscal (IRPF, FIFO, plusvalías).
- Cálculo financiero personal avanzado de TIR / MWRR / TWRR / Sharpe o drawdown intranual a partir de datos anuales.
- Multi-divisa (moneda única `EUR` e interfaz 100% en `es-ES`).
- Autenticación remota, nube o empaquetado nativo Tauri/Electron (preparado arquitectónicamente vía `userId` y puertos `async`, pero fuera de esta versión).

---

## 4. Comandos Principales

```bash
# Instalación de dependencias (incluye descarga automática de Chromium para Playwright)
pnpm install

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
Ejecuta `scripts/start-app.ps1` (o crea un acceso directo en el escritorio apuntando a `powershell.exe -ExecutionPolicy Bypass -File ".\scripts\start-app.ps1"`). Arranca el servidor local si no está activo y abre la aplicación en modo ventana (`--app`). Para cerrar de forma segura, utiliza el botón **"Apagar aplicación"** en el pie de la barra lateral.

---

## 5. Datos Locales y Copias de Seguridad

- La base de datos SQLite se guarda en `data/finanzas.db` (excluida de Git).
- Realiza copias periódicas desde **Ajustes y Datos → Exportar copia JSON**. El archivo generado es autocontenido (`schemaVersion: 4` desde Spec 16, compatible con importación `schemaVersion: 1`, `2` y `3`) y puede restaurarse de forma atómica en cualquier momento.
- **Dataset de prueba listo para importar (5 años de histórico):** el repositorio incluye `docs/sample-data/synthetic-5y.backup.json` con 5 años cerrados completos + el mes en curso abierto cubriendo las 16 tablas, todos los enums y los principales casos borde. Puedes importarlo desde **Ajustes y Datos → Importar copia JSON**, o generar un horizonte distinto (`1..20` años) ejecutando `pnpm run sample-data:generate -- --years <N>` (admite también `--as-of YYYY-MM-DD` y `--out <ruta>`) y validarlo con `pnpm run sample-data:validate -- --file <ruta>`.