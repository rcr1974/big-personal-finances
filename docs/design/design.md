# Sistema de Diseño y Arquitectura Frontend — FinTrack (`docs/design/design.md`)

Este documento es la **fuente única de verdad visual y técnica** para el frontend de **FinTrack** (Finanzas Personales MVP v1.0). Fusiona la identidad visual del prototipo de Google Stitch (*minimalismo suave europeo + precisión financiera*) con la arquitectura de **Tailwind CSS v4**, **shadcn/ui**, **Recharts** y los **3 niveles de componentes** verificados por ESLint.

---

## 1. Identidad Visual, Principios y Tono de Voz

- **Personalidad:** Minimalismo suave europeo orientado a un ritual de cierre mensual rápido, sereno y sin fricción cognitiva.
- **Jerarquía orientada al dato:** Abundante aire visual sobre lienzo gris hielo (`#F8FAFC`), tarjetas en blanco puro (`#FFFFFF`) delimitadas por bordes sutiles (`#E2E8F0`) sin sombras pesadas ni ruido decorativo.
- **Contención cromática:** El azul índigo profundo (`#1E3A8A`) y el azul de acción (`#2563EB`) se reservan para el CTA *Cierre Mensual*, acciones primarias y navegación activa. Los colores semánticos (`positive`, `negative`, `warning`) solo comunican variación patrimonial, ahorro o alertas reales.
- **Tono de voz y microcopy (`es-ES`):**
  - Español natural de España, sereno, claro y directo (sin tecnicismos innecesarios).
  - **Mayúsculas:** Tipo oración (*Sentence case*) en títulos, botones y cabeceras de tabla.
  - **Verbos de acción orientados a resultado:** *Iniciar cierre mensual*, *Añadir movimiento*, *Revisar cartera*, *Cuadrar saldo*.
- **Regla técnica estricta:** Todo estilado se implementa con utilidades de **Tailwind CSS v4** y `cn()` (`clsx` + `tailwind-merge`). **Prohibido** copiar HTML/CSS estático de *sticker sheets* de Stitch o crear archivos CSS sueltos por componente.

---

## 2. Tokens de Diseño — Tailwind CSS v4 (`src/ui/styles/globals.css`)

Copiar este bloque exacto en `src/ui/styles/globals.css` en la Spec 00:

```css
@import "@fontsource/inter/400.css";
@import "@fontsource/inter/500.css";
@import "@fontsource/inter/600.css";
@import "@fontsource/inter/700.css";
@import "@fontsource/plus-jakarta-sans/600.css";
@import "@fontsource/plus-jakarta-sans/700.css";
@import "tailwindcss";

@theme {
  /* Superficies y bordes (Nivel 0, 1 y 2) */
  --color-canvas: #f8fafc;
  --color-surface: #ffffff;
  --color-surface-subtle: #f1f5f9;
  --color-surface-hover: #f1f5f9;
  --color-border: #e2e8f0;
  --color-border-strong: #cbd5e1;

  /* Tipografía */
  --color-ink-primary: #0f172a;
  --color-ink-secondary: #475569;
  --color-ink-muted: #627188;

  /* Acento principal (Índigo profundo + Azul de acción) */
  --color-brand: #1e3a8a;
  --color-brand-hover: #2563eb;
  --color-brand-soft: #eff0ff;
  --color-action: #2563eb;
  --color-action-soft: #dbeafe;

  /* Semántica financiera (contrastes AA en texto + acento gráfico) */
  --color-positive: #059669;
  --color-positive-text: #047857;
  --color-positive-soft: #ecfdf5;
  --color-positive-ink: #065f46;

  --color-negative: #dc2626;
  --color-negative-soft: #fef2f2;
  --color-negative-ink: #991b1b;

  --color-warning: #d97706;
  --color-warning-text: #b45309;
  --color-warning-soft: #fffbeb;
  --color-warning-ink: #92400e;

  /* Paleta discreta multi-serie (Comparador de Análisis — Spec 12) */
  --color-series-1: #1e3a8a;  /* Referencia / MSCI World (índigo profundo) */
  --color-series-2: #2563eb;  /* Azul de acción */
  --color-series-3: #059669;  /* Esmeralda */
  --color-series-4: #d97706;  /* Ámbar */
  --color-series-5: #7c3aed;  /* Violeta sereno */
  --color-series-6: #0891b2;  /* Cian pizarra */
  --color-series-7: #db2777;  /* Frambuesa contenida */
  --color-series-8: #475569;  /* Pizarra neutro */

  /* Familias tipográficas */
  --font-display: "Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif;
  --font-sans: "Inter", ui-sans-serif, system-ui, -apple-system, sans-serif;

  /* Radios (Geometría fintech europea) */
  --radius-sm: 0.375rem;      /* 6px */
  --radius-control: 0.5rem;   /* 8px — botones, inputs, enlaces nav */
  --radius-card: 0.75rem;     /* 12px — tarjetas, gráficos, tablas */
  --radius-overlay: 1rem;     /* 16px — modales y drawers */

  /* Elevación sutil */
  --shadow-card: 0 1px 2px 0 rgb(15 23 42 / 0.04);
  --shadow-overlay: 0 12px 32px 0 rgb(15 23 42 / 0.08);

  /* Transiciones funcionales */
  --ease-drawer-enter: cubic-bezier(0.2, 0, 0, 1);
  --ease-drawer-exit: cubic-bezier(0.3, 0, 1, 1);
}
```

---

## 3. Tipografía, Números y Localización (`es-ES`)

Cargar **Plus Jakarta Sans** (`600`, `700`) e **Inter** (`400`, `500`, `600`, `700`) de forma **100 % autoalojada (offline)** vía `@fontsource/plus-jakarta-sans` y `@fontsource/inter` importados en `src/ui/styles/globals.css` (sin dependencias de Google Fonts CDN en `index.html` ni en la CSP).

| Rol tipográfico | Familia | Tamaño / Peso | Altura de línea / Tracking | Uso en FinTrack |
|---|---|---|---|---|
| `display-lg` | `font-display` (`Plus Jakarta Sans`) | `36px` (`28px` móvil) / `700` | `42px` / `-0.75px` | Cifra principal de Patrimonio Neto / KPI hero |
| `headline-lg` | `font-display` (`Plus Jakarta Sans`) | `24px` / `600` | `32px` / `-0.35px` | Título `h1` de pantalla y KPIs secundarios |
| `headline-md` | `font-display` (`Plus Jakarta Sans`) | `18px` / `600` | `26px` / `-0.2px` | Títulos de tarjeta, gráfica y sección |
| `title-md` | `font-sans` (`Inter`) | `15px` / `600` | `22px` / `-0.1px` | Subtítulos, encabezados de bloque y drawers |
| `body-md` | `font-sans` (`Inter`) | `14px` / `400` | `20px` / `0` | Texto principal, celdas de tabla y formularios |
| `body-sm` | `font-sans` (`Inter`) | `13px` / `400` | `18px` / `0` | Subtítulos secundarios, notas y descripciones |
| `label-lg` | `font-sans` (`Inter`) | `13px` / `500` | `18px` / `0` | Etiquetas de input, navegación y botones |
| `label-sm` | `font-sans` (`Inter`) | `11px` / `600` | `16px` / `+0.4px` | Cabeceras de tabla, badges y metadatos |

### Reglas numéricas obligatorias
- **`tabular-nums` obligatorio (`font-feature-settings: "tnum" 1`):** En todos los KPIs, tablas, badges de porcentaje, tooltips de Recharts e inputs monetarios. Las columnas numéricas se alinean siempre a la **derecha**.
- **Formateo centralizado (`src/shared/formatters/`):**
  - Moneda: `142.850,00 €`, `+2.450,00 €`, `-4,50 €` (`formatCentsToEur`).
  - Porcentajes: `+1,74%`, `-3,2%` (`formatRatioToPercent`), `+12,34%`, `-2,98%` o `N/D` (`formatBpsToPercent` en análisis histórico).
  - Precios decimales informativos: `217,572` o `N/D` (`formatDecimalPrice`).
  - Nivel medio de riesgo KID: `3,82 / 7`, `0,7 / 7` o `N/D` (`formatKidHundredths`, aritmética entera en centésimas).
  - Fechas: `11 dic 2026`, `Noviembre 2026` (`formatYearMonthLong`), `Nov 26` (`formatYearMonthShort`).
- **Cero recálculos financieros en React:** La UI únicamente formatea y presenta DTOs validados del servidor.

---

## 4. Layout, Espaciado, Elevación y Movimiento (`AppShell`)

- **Escala espacial:** Múltiplos estrictos de `4px` (`4, 8, 12, 16, 24, 32, 48`).
- **Lienzo base:** Desktop-first (`1440×900 px`), adaptable a tablet y móvil:
  - **Sidebar izquierda fija:** `240px` (`w-60`) en escritorio (`bg-surface border-r border-border`), colapsable a barra compacta de iconos (`72px`) en pantallas medianas o `Sheet` en móvil.
  - **Contenido principal:** Grid fluido de 12 columnas con ancho máximo `1200px` (`max-w-[1200px] mx-auto`), margen de página `32px` (`p-8`, `px-4 py-6` en móvil) y separación constante de `24px` (`gap-6`) entre tarjetas y bloques.
  - **Padding interno de tarjetas:** `24px` (`p-6`) en tarjetas generales y gráficas; `20px` (`p-5`) en tarjetas KPI compactas.
- **Jerarquía de Elevación:**
  - **Nivel 0 (Lienzo):** `bg-canvas` (`#F8FAFC`), sin borde.
  - **Nivel 1 (Tarjetas y sidebar):** `bg-surface border border-border rounded-card shadow-card`.
  - **Nivel 2 (Drawers, modales y popovers):** `bg-surface border border-border rounded-overlay shadow-overlay`.
- **Movimiento silencioso:** Animar únicamente `transform`, `opacity` y `color` (nada decorativo):
  - Cambios de estado (hover, tabs, badges): `120ms ease-out`.
  - Apertura de drawers/modales: `240ms var(--ease-drawer-enter)`.
  - Cierre de drawers/modales: `160ms var(--ease-drawer-exit)`.
- **Estructura del Sidebar (`AppShell`):**
  1. Logotipo minimalista **FinTrack** (emblema vectorial `FinTrackMark` / `public/favicon.svg` + marca tipográfica).
  2. Botón CTA a ancho completo: **"Cierre Mensual"** (`/monthly-close`, `bg-brand text-white hover:bg-brand-hover rounded-control`).
  3. 11 enlaces principales: **Dashboard** (`/`), **Cuentas y Flujo** (`/accounts`), **Cartera** (`/portfolio`), **Transacciones** (`/transactions`), **Objetivos** (`/goals`), **Cubos** (`/buckets`, Spec 16), **Análisis** (`/analysis`, Spec 12), **Test de estrés** (`/stress-test`, icono `ShieldAlert`, Spec 21), **Plan de jubilación** (`/retirement`, icono `Compass`, Spec 23), **Watchlist** (`/watchlist`, Spec 14) e **Informes** (`/reports`, icono `FileText`, Spec 20). Estado activo: `bg-brand-soft text-brand font-medium`.
  4. Separador inferior + **Ajustes y Datos** (`/settings`) y **Ayuda** (`/help`, icono `CircleHelp`, Spec 26).
  5. Pie de sidebar: `HealthIndicator` (punto verde/rojo + versión local) y botón **"Apagar aplicación"** (Spec 11).
- **Convención de acceso contextual al Manual (`SectionHelpLink`, Spec 26):**
  - En las 13 pantallas principales y las 3 vistas de detalle (`/portfolio/:id`, `/analysis/:id`, `/watchlist/:id`), junto al título `<h1>` de la cabecera superior se coloca el pill discreto **`(? ) Ayuda`** (`SectionHelpLink`, Nivel 2a en `src/ui/components/SectionHelpLink.tsx`), enlazando directamente a `/help/<sectionId>` sin competir con los botones operativos alineados a la derecha (en `/retirement` convive limpiamente con el botón existente *«¿De dónde saco estos datos?»*).
- **Estándar de Vista Imprimible A4 (`@media print`, Specs 20 y 23):**
  - Las rutas `/reports/executive/print` (Spec 20) y `/retirement/print` (Spec 23) se renderizan **fuera de `AppShell`** (vía `<Outlet />` en `src/ui/App.tsx`), sobre lienzo `bg-surface-subtle` (`#F1F5F9`) en pantalla y fondo blanco puro en impresión (`@page { size: A4 portrait; margin: 12mm; }` + `print-color-adjust: exact` en `src/ui/styles/globals.css`).
  - La barra superior de acciones (*Volver a Informes* / *Volver a Plan de jubilación* + *Imprimir / Guardar como PDF*) es *sticky* en pantalla y oculta al imprimir (`print:hidden`).
  - La hoja editorial mide `w-[794px]` en pantalla (`print:w-full print:shadow-none print:border-0 print:p-0`) y aplica `break-inside-avoid` en cada sección para paginación natural sin saltos artificiales.
  - Las gráficas Recharts en vista imprimible utilizan dimensiones explícitas fijas (`width`/`height`), `isAnimationActive={false}` y **sin `ResponsiveContainer`** para garantizar trazado SVG completo en PDF.

---

## 5. Referencias Visuales de Google Stitch (`docs/design/screens/`)

Usar estas capturas como guía de composición, densidad visual y jerarquía en cada Spec:

| Captura | Pantalla / Ruta | Specs asociadas |
|---|---|---|
| `01-dashboard.png` | `AppShell`, Dashboard `/` y pie de sidebar | `Spec 00`, `Spec 09`, `Spec 11` |
| `02-monthly-close.png` | Asistente de Cierre Mensual (`/monthly-close`) | `Spec 07` |
| `03-accounts-flow.png` | Catálogo de Cuentas y Flujo Mensual (`/accounts`) | `Spec 02`, `Spec 05` |
| `04-portfolio.png` | Cartera de Inversiones (`/portfolio` y `/portfolio/:id`) | `Spec 03`, `Spec 06` |
| `05-transactions.png` | Movimientos de Capital (`/transactions`) | `Spec 04` |
| `06-goals.png` | Objetivos Anuales (`/goals`) | `Spec 08` |
| `07-settings.png` | Ajustes, Catálogos de tipos, Backup JSON y Zona de Peligro (`/settings`) | `Spec 10`, `Spec 22` |
| `08-instrument-analysis.png` | Análisis de Instrumentos: Comparador Anual, Gráficas y Tabla Excel (`/analysis`) | `Spec 12`, `Spec 13` |
| `09-mensual-instrument-analysis.png` | Detalle Mensual de Instrumento y Drawer de Edición Manual (`/analysis/:id`) | `Spec 13` |
| `10-import-csv-instrument-analisis.png` | Modal de Importación CSV en 2 Fases con Vista Previa y Ayuda de Formato | `Spec 13`, `Spec 15` |
| `11-watchlist-overview.png` | Watchlist de Instrumentos (`/watchlist`): filtros por tipo/etiqueta/cartera, badges y tabla *(referencia de layout; mantiene exactamente las Gráficas 5 y 6 y columnas resumen de Spec 12, sin Drawdown ni bandas de regímenes)* | `Spec 14` |
| `12-watchlist-detail-and-copy.png` | Detalle de Instrumento en Watchlist (`/watchlist/:id`): ficha enriquecida, enlaces externos, matriz mensual y modal «Copiar histórico a Análisis» *(mantiene los 4 KPIs de Spec 13, sin Máximo Drawdown)* | `Spec 15` |
| `13-watchlist-form-drawer.png` | Drawer Lateral de Alta/Edición en Watchlist (ISIN, Morningstar ID, TER, Benchmark, Descripción, Notas, Etiquetas y Enlaces `https://`) | `Spec 14` |
| `14-patrimonial-buckets.png` | Cubos Patrimoniales (`/buckets`): 4 KPIs, tabla expandible de estado y rebalanceo, Gráfica 8 Real vs. Objetivo y tabla de rentabilidad anual YTD + histórico | `Spec 16` |
| `15-bucket-targets-drawer.png` | Drawer Lateral «Editar objetivos y bandas»: suma en vivo (`100,00%`), barra segmentada y tolerancia absoluta por cubo *(en implementación usa `<DrawerShell>` a altura completa)* | `Spec 16` |
| `16-bucket-assign-and-kid-drawer.png` | Drawer Lateral «Asignar cubos y nivel KID»: filtros (`Sin asignar`, cuentas, vehículos), buscador y selector segmentado `KidRiskSelector` (`0–7`) | `Spec 16` |
| `17-yahoo-range-import.png` | Modal `YahooMarketDataDialog` — Pestaña «Histórico por rango»: filtros (ámbito, instrumento, ticker Yahoo, granularidad, fechas), metadatos, alertas de conflictos/divisa, checkboxes fila a fila y columna `Dato actual en BD` | `Spec 17` |
| `18-yahoo-monthly-batch.png` | Modal `YahooMarketDataDialog` — Pestaña «Actualización mensual (lote)»: `MonthNavigator`, filtro `Todos \| Análisis \| Watchlist`, edición inline de ticker Yahoo, avisos no bloqueantes de divisa ≠ `EUR` e integración atómica multi-ámbito | `Spec 17` |
| `19-analysis-risk-benchmark.png` | Pestaña «Riesgo y Benchmark» en `/analysis` y `/watchlist`: selector de Benchmark, control al vuelo `Rf`, Gráfica 9 (Base 100 mensual + bandas de regímenes), Gráfica 10 (Drawdown Underwater), tabla cuantitativa ordenable y episodios de crisis `DD ≤ -10%` | `Spec 18` |
| `20-analysis-correlation-rolling.png` | Pestaña «Correlación y Rolling» en `/analysis` y `/watchlist`: Gráfica 11 (Matriz de correlación mensual `-1..+1` hasta 12 instrumentos con tooltip de meses comunes) y Gráfica 12 (Rolling Returns `3A / 5A` + tabla resumen) | `Spec 18` |
| `21-instrument-detail-quantitative.png` | Pestaña «Análisis cuantitativo» en `/analysis/:id` y `/watchlist/:id`: controles `Frente a:` y `Rf:`, 2 filas de 4 KPIs (Riesgo + Calidad vs. Benchmark con interpretación automática de `R²`), Gráficas 9 y 10 en 2 series, Rolling `3A / 5A` individual y crisis con `Dif. (pp)` | `Spec 18` |
| `22-yahoo-ticker-search.png` | Componente compartido `YahooTickerSearchPopover` (Nivel 2b): botón `Buscar en Yahoo`, pre-relleno desde ISIN/nombre, búsqueda explícita bajo demanda, badges de divisa (`EUR` verde / otras ámbar) y tipo (`ETF`, `Fondo`, `Acción`, `Índice`) con selección en 1 clic | `Spec 18` |
| `23-watchlist-yahoo-profile-enrich.png` | Modal `WatchlistYahooProfileDialog` (2 fases): tabla comparativa de 6 campos (`Gestora`, `Categoría`, `TER`, `AUM`, `Rentabilidad por dividendo`, `Descripción`) con badges `Nuevo` / `Conflicto` / `Sin dato`, preselección solo en vacíos y `WatchlistDossierCard` ampliado | `Spec 19` |
| `24-instrument-xray.png` | Pestaña «Radiografía (X-Ray)» en `/analysis/:id` y `/watchlist/:id`: badge de cobertura (`completa` / `parcial` / `sin desglose`), reparto por clase de activo, valoración `PER`/`P/B`, Gráfica 13 (Pesos por sector) y tabla Top 10 posiciones | `Spec 19` |
| `25-instrument-dividends-splits.png` | Pestaña «Dividendos y splits» en `/analysis/:id` y `/watchlist/:id`: badge de divisa nativa, aviso analítico sin IRPF, 3 KPIs, Gráfica 14 (Evolución anual de dividendos), tabla anual expandible con pagos ex-dividendo y tarjeta `Historial de splits` | `Spec 19` |
| `26-xray-overlap-detector.png` | 4.ª pestaña «Solapamiento (X-Ray)» en `/analysis` (modos `Ponderado por Cartera \| Comparativa equitativa`) y `/watchlist` (modo equitativo): banner transparente de cobertura `%` y límite inferior Top 10, 3 KPIs, tabla de empresas repetidas, exposición sectorial agregada y tabla de solapamiento por pares | `Spec 19` |
| `27-monthly-close-yahoo-suggest.png` | Asistencia opcional en `/monthly-close` Paso 3: botón `Sugerir valoraciones desde Yahoo`, modal `MonthlyCloseYahooSuggestDialog` (elegibles en `EUR` con precio `close` y lista inferior de excluidos con motivo) y badge `Sugerencia Yahoo` sobre el borrador editable | `Spec 19` |
| `28-reports-overview.png` | Pantalla **Informes y exportación** (`/reports`, 9.º enlace del sidebar): grid `lg:grid-cols-12` (7/5) con tarjeta `Dossier de situación y evolución` (4 presets de periodo, cobertura y 4 bloques opcionales) y tarjeta `Libro contable y cartera` (mes de corte, 8 pestañas y descarga `.xlsx`) | `Spec 20` |
| `29-reports-executive-print.png` | Vista previa imprimible A4 (`/reports/executive/print`) **fuera de `AppShell`**: barra *sticky* `print:hidden`, cabecera `FinTrack`, 4 KPIs, gráficas Recharts estáticas (patrimonio, cubos, ahorro), distribución al cierre y bloques opcionales con paginación natural `@media print` | `Spec 20` |
| `30-stress-test-sensitivity.png` | Pantalla **Test de estrés histórico** (`/stress-test`, 10.º enlace del sidebar) — Pestaña «Sensibilidad a caídas»: aviso metodológico, barra de controles (`-10%/-20%/-30%/-X%` + gasto mensual editable), 4 KPIs (incl. Colchón de liquidez), Gráficas 15 y 16 y tabla protagonista vehículo a vehículo con pie resumen de efectivo | `Spec 21` |
| `31-stress-test-crisis-replay.png` | Pantalla `/stress-test` — Pestaña «Replay de crisis históricas»: selector de 4 episodios curados EUR + personalizados (`+ Añadir episodio histórico`), 4 KPIs (vs. MSCI World EUR, vs. 60/40 EUR y colchón vs. recuperación), Gráfica 17, tabla comparativa de episodios y desglose vehículo a vehículo | `Spec 21` |
| `32-stress-test-assumption-drawer-1.png` | Drawer lateral `StressTestAssumptionDrawer` (`<DrawerShell>`, parte superior): tarjeta de contexto del vehículo, diagnóstico de `Dato real` (`Muestra común`, `Ajuste R²`, `Downside Capture` y explicación de degradación) y selector de 3 modos (`Automático / Proxy / Manual`) | `Spec 21` |
| `32-stress-test-assumption-drawer-2.png` | Drawer lateral `StressTestAssumptionDrawer` (parte inferior): selector de los 6 proxies EUR con tarjeta preview (`Downside Capture` + `2008 \| 2018 \| 2020 \| 2022`), campos manuales con ejemplo en vivo ante `-20%`, notas opcionales y pie sticky (`Restablecer por defecto`) | `Spec 21` |
| `33-stress-test-custom-crisis-drawer.png` | Modal ancho en 2 columnas `CustomCrisisDialog`: contador en vivo `X de 10 datos obligatorios completos`, panel guía de 4 pasos + fuentes recomendadas (`Curvo Backtest`, `JustETF`, `Morningstar`, `Investing.com`), formulario estricto en 4 bloques y bloqueo de `Guardar episodio` hasta `10/10` válidos | `Spec 21` |
| `34-retirement-plan-overview.png` | Pantalla **Plan de jubilación** (`/retirement`, 11.º enlace del sidebar): barra de escenarios A vs. B, grid `5/7` con Capas 1–2 (precarga real editable + 5 controles básicos y presets derivados de cubos), acordeones colapsados de Capa 3, tarjeta de diagnóstico con pill fiscal del `19%`, 4 KPIs y Gráfica 18 | `Spec 23` |
| `35-retirement-bridge-events-and-stress.png` | Pantalla `/retirement` desplegada: acordeón *Eventos puente y flujos especiales* (4 plantillas rápidas de 1 clic + lista editable), acordeón *Ajustes avanzados* (caja explicativa fiscal del `19%`, switch Cubo 4 ilíquidos e inflación de referencia), diagnóstico en alerta `Capital insuficiente` con 3 palancas orientativas y bloque *Prueba de estrés Monte Carlo* (Gráfica 19) | `Spec 23` |
| `36-retirement-help-drawer.png` | Drawer lateral `RetirementHelpDrawer` (`<DrawerShell>`, `560px`): conversor rápido `14 pagas brutas → 12 pagas netas` conectado a `/api/retirement/convert-pension` con botón `Aplicar al escenario`, guía de fuentes oficiales en España (Import@ss, SEPE, Convenio Especial SS, AEAT) y nota metodológica/fiscal del `19%` | `Spec 23` |
| `37-retirement-print-a4.png` | Vista previa imprimible A4 (`/retirement/print`) **fuera de `AppShell`**: barra *sticky* `print:hidden`, cabecera `FinTrack`, banner metodológico con retención estimada del `19%` sobre plusvalía acumulada, diagnóstico en 3 frases, 4 KPIs (incl. supervivencia estrés P50), grid de supuestos + eventos puente, Gráfica 18 estática sin `ResponsiveContainer`, tabla de hitos por edad y pie editorial | `Spec 23` |
| `38-vehicle-drawer-xray.png` | Ampliación de `VehicleDrawer` (`/portfolio` y `/portfolio/:id`): tarjeta colapsable `Composición y posiciones (X-Ray)` con pill resumen, botón `Obtener de Yahoo` (`preview`), `Pegado rápido`, atajo `100% este valor`, lista compacta con badges `Yahoo`/`Editado`/`Manual`, alta rápida inline con autocompletado y acordeón colapsado `Sectores y reparto de activos (opcional)` | `Spec 24` |
| `39-vehicle-detail-xray.png` | Ficha `/portfolio/:id` (`VehicleDetailPage`): tarjeta protagonista `Composición del vehículo (X-Ray)` con badge de cobertura híbrida/manual, botones `Actualizar desde Yahoo` y `Editar composición`, banda resumen 3 columnas (reparto, principales sectores y desglose Yahoo/Manuales), tabla `Posición \| Ticker \| Origen \| Peso` con toggle `Ver las N posiciones ↓` y nota de preservación manual | `Spec 24` |
| `40-xray-editor-holdings-drawer.png` | Drawer reutilizable `XRayCompositionEditorDrawer` (`<DrawerShell>`, `640px`) — Pestaña `Posiciones (N / 50)`: botón `Fusionar desde Yahoo`, caja de progreso `% / 100,00%`, pills `Yahoo`/`Manuales`, `Pegado rápido (CSV/texto)` con vista previa en vivo, atajo `100% este valor`, autocompletado local, badges `Yahoo`/`Editado` (con botón restaurar)/`Manual` y pie sticky (`Restablecer a datos de Yahoo`) | `Spec 24` |
| `41-xray-editor-sectors-drawer.png` | Drawer reutilizable `XRayCompositionEditorDrawer` — Pestaña `Sectores y reparto (opcional)`: bloque `Reparto por clase de activo` (grid 2×2 + barra apilada en vivo + badge `Suma`), bloque `Pesos por sector` (11 sectores GICS en 2 columnas + `Limpiar sectores`) y aviso de bloques opcionales | `Spec 24` |
| `42-xray-overlap-hybrid.png` | Pestaña `Solapamiento (X-Ray)` híbrida en `/analysis` y `/watchlist`: botón `Actualizar X-Ray (Yahoo) (conserva manuales)`, banda interactiva `XRayOverlapCoverageStrip` con chips cubiertos (`Yahoo`/`Híbrido (N)`/`Manual`) y excluidos (`+ Añadir composición`) colapsables, tabla `Mostrando 10 de N` con toggle `Ver todas (N)` y etiquetas `(Manual)` / `(Editado)` en desglose | `Spec 24` |
| `43-help-manual-section.png` | Pantalla **Manual de usuario** (`/help` y `/help/:sectionId`, enlace `Ayuda` en bloque inferior del sidebar): cabecera con buscador instantáneo, índice lateral *sticky* de 5 grupos / 13 secciones + `Índice de cálculos técnicos (19)` y 5 tarjetas de lectura detallada (resumen + `Ir a <Sección> →`, opciones/pestañas, tabla de campos y reglas, bloque de cálculos técnicos con `Ver cálculo detallado →` y consejos/casos borde) | `Spec 26` |
| `44-help-calculation-modal.png` | Ventana modal técnica `CalculationDetailDialog` (`max-w-2xl`, sincronizada con `?calc=<calculationId>`): badges de categoría y precisión, *Qué mide en la práctica*, bloque monoespaciado *Fórmula aplicada*, lista numerada *Paso a paso*, *Ejemplo numérico guiado* (`tabular-nums`), callout *Casos borde* y pie con *Secciones relacionadas*, *Ver todos los cálculos* y *Entendido* | `Spec 26` |
| `45-help-calculations-index-and-search.png` | Vista del **Buscador instantáneo** (popover agrupado en *Cálculos técnicos* + *Secciones y campos*) y **Índice de cálculos y metodología (19)** con chips de filtro por categoría y tarjetas de acceso directo a la ventana técnica | `Spec 26` |
| `46-help-contextual-header-link.png` | Integración del componente compartido Nivel 2a `SectionHelpLink` (`(? ) Ayuda`) junto al `<h1>` en cabeceras operativas (`/analysis`, `/`, `/retirement` conviviendo con *«¿De dónde saco estos datos?»*) | `Spec 26` |

---

## 6. Estados Obligatorios de UI (En Todas las Pantallas)

1. **Loading:** Skeletons estructurados (`TableSkeleton`, `KpiCard isLoading`, `ChartCard isLoading`), nunca pantallas en blanco ni spinners genéricos.
2. **Empty:** `EmptyState` con icono Lucide discreto, explicación clara en 1 línea y botón CTA accionable hacia el siguiente paso lógico.
3. **Error de API:** `InlineBanner` variante `error` mostrando `ApiClientError.message` exacto del servidor + botón **"Reintentar"** (`refetch`).
4. **Validación de formularios:** Validación Zod en cliente (React Hook Form) con mensajes inline debajo de cada campo y `aria-invalid="true"`.

---

## 7. Estándar de Gráficas Recharts y Analítica Visual (19 Gráficas)

Todas las gráficas se envuelven en `<ChartCard>` con selector de rango (`6M | 1A | Todo` en patrimonio; `5A | 10A | Todo | Personalizado` en análisis) y usan `<ChartTooltip>` personalizado (`tabular-nums`). Reglas comunes:
- `ResponsiveContainer` a `width="100%"` y altura fija (`h-72` por defecto).
- `CartesianGrid` horizontal únicamente (`vertical={false}`), trazo sutil `stroke="var(--color-border)"` discontinuo (`strokeDasharray="3 3"`).
- Eje X: `formatYearMonthShort` (o año natural `YYYY` / mes abreviado `Ene..Dic` en Specs 12–13), sin líneas de eje (`axisLine={false}`, `tickLine={false}`), fuente `12px` en `--color-ink-muted`.
- Eje Y: `formatCentsCompactEur` (`0 €`, `15k €`, `140k €`) en patrimonio; porcentaje entero (`-20%`, `0%`, `+20%`) o índice Base 100 / precio en Specs 12–13, `axisLine={false}`, `tickLine={false}`.

| # | Gráfica | Spec / Ruta | Tipo Recharts | Series y detalle visual |
|---|---|---|---|---|
| **1** | Evolución Patrimonio Neto | `Spec 09` (`/`) | `AreaChart` apilado | `liquidityCents` (`--color-positive` suave) + `portfolioCents` (`--color-brand` en trazo/leyenda con degradado `--color-action`), `stackId="netWorth"`. |
| **2** | Ingresos, Gastos y Ahorro | `Spec 05` (`/accounts`) | `ComposedChart` | Barras `incomeCents` (`--color-positive`) y `expenseCents` (`--color-negative`), radio superior `4px` + línea `netSavingsCents` (`--color-brand`, `2px`). |
| **3** | Evolución de Cartera | `Spec 06` (`/portfolio`) | `ComposedChart` | Área `totalValueCents` (`--color-action` con degradado suave) + línea discontinua `netContributedCents` (`--color-ink-muted`, `4 4`). **Punto hueco** si `isEstimated === true`. |
| **4** | Histórico del Vehículo | `Spec 06` (`/portfolio/:id`) | `ComposedChart` | Misma gramática que Gráfica 3 + `monthlyChangeCents` en `ChartTooltip`. **Punto hueco** si `isEstimated === true`. |
| **5** | Comparativa Anual en Barras | `Spec 12` (`/analysis`), `Spec 14` (`/watchlist`) | `BarChart` | Hasta 5 instrumentos seleccionados (MSCI World por defecto, deseleccionable), paleta consistente por instrumento `--color-series-1..8`, `ReferenceLine y={0}`, `null` (`N/D`) sin barra. |
| **6** | Evolución Anual en Líneas | `Spec 12` (`/analysis`), `Spec 14` (`/watchlist`) | `LineChart` | Todos los instrumentos seleccionados por defecto (incl. MSCI World, deseleccionables), toggle `% anual` / `Base 100`, `connectNulls={false}` ante `N/D`, MSCI World destacado con trazo `--color-series-1` discontinuo sutil o grosor `2.5px`. |
| **7** | Evolución Mensual por Año | `Spec 13` (`/analysis/:id`), `Spec 15` (`/watchlist/:id`) | `BarChart` / `LineChart` | Selector de año; barras mensuales `% var.` (`--color-positive` / `--color-negative`, `ReferenceLine y={0}`, `N/D` explícito sin barra) y conmutador a línea de precio `Último` (`EmptyState` con CTA si el año no tiene precios de cierre). |
| **8** | Distribución Real vs. Objetivo por Cubo | `Spec 16` (`/buckets`) | `BarChart` | Barras agrupadas por cada uno de los 4 cubos patrimoniales: `Real` (`--color-action`, radio superior `4px`) frente a `Objetivo` (`--color-border-strong`), con toggle segmentado `Porcentaje (%) | Importe (€)` y `ChartTooltip` mostrando valor real, objetivo, desviación en `pp` y banda de tolerancia. |
| **9** | Evolución Base 100 mensual y regímenes de mercado | `Spec 18` (`/analysis`, `/watchlist`, `/analysis/:id`, `/watchlist/:id`) | `LineChart` + `ReferenceArea` | Hasta 6 series mensuales (o 2 series Instrumento vs. Benchmark discontinuo en detalle) sobre `ReferenceLine y={100}` con bandas de régimen `Crisis` (`--color-negative-soft`) y `Recuperación` (`--color-warning-soft`), `connectNulls={false}` y `ChartTooltip` con régimen activo. |
| **10** | Drawdown comparativo (Underwater) | `Spec 18` (`/analysis`, `/watchlist`, `/analysis/:id`, `/watchlist/:id`) | `LineChart` | Curvas de caída acumulada desde máximo (`drawdownBps <= 0`) con `ReferenceLine y={0}` y dominio `["auto", 0]` hasta 6 series (2 series con benchmark discontinuo en detalle). |
| **11** | Matriz de correlación mensual (`-1` a `+1`) | `Spec 18` (`/analysis`, `/watchlist`) | Heatmap accesible (tabla HTML) | Matriz cuadrada hasta 12 instrumentos (selector `Instrumentos (N de 12)`), escala sobria `--color-negative` → `--color-surface-subtle` → `--color-brand`, diagonal neutra `1,00`, `N/D` si `< 12` m, aviso `*` si `< 24` m y detalle interactivo con meses comunes. |
| **12** | Retornos móviles anualizados (Rolling Returns) | `Spec 18` (`/analysis`, `/watchlist`, `/analysis/:id`, `/watchlist/:id`) | `LineChart` | CAGR móvil en ventanas estrictamente consecutivas con toggle `3 años (36 m) \| 5 años (60 m)` (`3A \| 5A` en detalle), `ReferenceLine y={0}`, hasta 6 series en comparativa + tabla resumen (`Ventanas válidas`, `Peor`, `Mediana`, `Mejor`, `% positivas`) o 3 mini-KPIs en detalle. |
| **13** | Pesos por sector (X-Ray) | `Spec 19` (`/analysis/:id`, `/watchlist/:id`) | `BarChart` (`layout="vertical"`) | Barras horizontales ordenadas descendentemente con etiquetas `es-ES` (`XRAY_SECTOR_LABELS`), relleno `--color-action`, `LabelList` con `%` `tabular-nums` a la derecha y `ChartTooltip` personalizado. |
| **14** | Evolución anual de dividendos por participación | `Spec 19` (`/analysis/:id`, `/watchlist/:id`) | `BarChart` | Barras verticales con total bruto anual por participación en divisa nativa reportada por Yahoo (`--color-action` para años completos, diferenciación visual suave para año parcial `En curso`), radio superior `4px` y `ChartTooltip` con número de pagos y variación interanual. |
| **15** | Impacto por cubo patrimonial (Sensibilidad) | `Spec 21` (`/stress-test`) | `BarChart` (`layout="vertical"`) | Barras horizontales por cubo patrimonial (`--color-negative` / `--color-positive`), `<ReferenceLine>` discontinua con el shock de `MSCI World EUR`, `LabelList` con `%` y `€` `tabular-nums` y `ChartTooltip` con valor post-estrés. |
| **16** | Concentración de riesgo por vehículo | `Spec 21` (`/stress-test`) | `BarChart` (`layout="vertical"`) | Top 6 vehículos por peso en la pérdida total (`lossContributionBps`), destacando en `--color-warning` vehículos de cubos conservadores con caída `> 10%`, `LabelList` en `%` / `€` y leyenda resumen de concentración de los 2 mayores contribuidores. |
| **17** | Comparativa del episodio histórico | `Spec 21` (`/stress-test`) | `BarChart` (`layout="vertical"`, doble sección) | Comparación visual de `Mi cartera` frente a `MSCI World EUR` y `Cartera 60/40 EUR` seguida del desglose por los cubos patrimoniales (incluyendo `Sin asignar` si hay activos sin cubo) en el episodio seleccionado, con badge de alerta en renta defensiva y nota contextual histórica. |
| **18** | Trayectoria patrimonial real (A vs. B) | `Spec 23` (`/retirement`, `/retirement/print`) | `ComposedChart` | Área de Escenario A (`--color-brand` con degradado suave `--color-action`), línea discontinua opcional de Escenario B (`--color-positive`), banda `<ReferenceArea>` de *Años puente*, líneas `<ReferenceLine>` de *Retiro* y *Pensión* y `ChartTooltip` con SWR real; versión A4 estática (`width`/`height` fijos, `isAnimationActive={false}`, sin `ResponsiveContainer`). |
| **19** | Abanico de estrés Monte Carlo (`P10–P90`) | `Spec 23` (`/retirement`) | `ComposedChart` | Simulación paramétrica determinista (`1.500` iteraciones, semilla fija) con banda exterior `P10–P90`, banda intercuartil `P25–P75`, mediana `P50` (`--color-brand`), referencias de retiro/pensión y marcador de agotamiento `P10` si existe. |

---

## 8. Arquitectura UI de 3 Niveles y Mapa de Componentes

### 8.1 Los 3 Niveles (Verificados por `eslint-plugin-boundaries`)
- **Nivel 1 — Primitivos (`src/ui/components/ui/`):** Componentes base de shadcn/ui sobre Tailwind v4 (`button`, `input`, `textarea`, `sheet`, `dialog`, `tabs`, `select`, `switch`, `popover`, `badge`, `dropdown-menu`, `skeleton`, `sonner`).
- **Nivel 2a — Compartidos puros (`src/ui/components/`):** Presentacionales reutilizables en múltiples pantallas; **prohibido** importar `src/ui/api/`.
- **Nivel 2b — Compartidos de negocio (`src/ui/components/domain/`):** Componentes con lógica de dominio/API compartidos entre 2 o más features (evita cualquier import cruzado entre carpetas de `src/ui/features/*`).
- **Nivel 3 — Features (`src/ui/features/<modulo>/`):** Pantallas, formularios y gráficas específicas de un módulo, estrictamente aisladas entre sí.

### 8.2 Mapa de Nacimiento y Promoción de Componentes (Just-in-Time)
Auditar `src/ui/components/` antes de cada sesión Frontend; no crear componentes adelantados ni duplicar existentes:

| Spec | Sesión | Componentes nuevos o promovidos | Destino |
|---|---|---|---|
| **00** | `S01` | `MoneyInput`, `DrawerShell`, `PercentBadge`, `InlineBanner`, `EmptyState`, `TableSkeleton` | `src/ui/components/` |
| **02** | `S04` | `DataTableCard`, `ConfirmDialog` | `src/ui/components/` |
| **04** | `S09` | `TransactionTypeBadge` | `src/ui/components/` |
| **05** | `S11` | `MonthNavigator`, `InlineMoneyCell`, `ChartCard`, `ChartTooltip`, `ChartRangeSelector` | `src/ui/components/` |
| **06** | `S14` | `KpiCard` | `src/ui/components/` |
| **07** | `S17` | **Promoción:** `TransactionDrawer` y `ReconcilePopover` | `src/ui/components/domain/` |
| **08** | `S19` | `ProgressBarWithPace` | `src/ui/components/` |
| **10** | `S24` | **Ampliación:** prop `confirmKeyword?: string` en `ConfirmDialog` | `src/ui/components/` |
| **12** | `S28` | **Ampliación:** prop `subtitle?: string` en `DataTableCard`; reutilización de `ChartCard`, `ChartTooltip`, `DrawerShell`, `ConfirmDialog`, `EmptyState`, `InlineBanner`, `TableSkeleton`; comparador anual, popover inline y carga batch aislados en `src/ui/features/analysis/` | `src/ui/components/` y `src/ui/features/analysis/` |
| **13** | `S31` | Pantalla de detalle mensual (`InstrumentDetailPage` en `/analysis/:id`), `MonthlyYearChart`, `MonthlyMatrixTable`, `ManualReturnsDrawer` (doble pestaña Anual/Mensual) y `CsvImportDialog` (panel de ayuda de formato CSV + descarga de plantilla + `DataTable`) aislados en `src/ui/features/analysis/` | `src/ui/features/analysis/` |
| **14** | `S34` | **Ampliación:** prop `contentClassName?: string` en `DrawerShell`; **Promoción:** `AnnualComparisonBarChart`, `AnnualComparisonLineChart`, `ComparisonExcelTable`, `AnnualCellPopover`, `AddYearBatchDrawer`, `AnnualReturnsEditorForm` y `historical-utils.ts` en `src/ui/components/domain/historical/`; pantalla `/watchlist` (`WatchlistPage`), `WatchlistFormDrawer` y `WatchlistAnnualReturnsDrawer` aislados en `src/ui/features/watchlist/` | `src/ui/components/`, `src/ui/components/domain/historical/` y `src/ui/features/watchlist/` |
| **15** | `S37` | **Promoción:** `MonthlyYearChart`, `MonthlyMatrixTable`, `ManualReturnsDrawer` (sustituye y retira `WatchlistAnnualReturnsDrawer`) y `CsvImportDialog` promovidos a `src/ui/components/domain/historical/`; detalle `/watchlist/:id` (`WatchlistDetailPage`, `WatchlistDossierCard`) y modal `CopyToAnalysisDialog` aislados en `src/ui/features/watchlist/` | `src/ui/components/domain/historical/` y `src/ui/features/watchlist/` |
| **16** | `S40` | **Nuevo Nivel 2a:** `KidRiskSelector` (selector segmentado `0–7` reutilizado en `/accounts`, `/portfolio` y `/buckets`); pantalla `/buckets` (`BucketsPage`, `BucketsStatusTable`, `BucketsComparisonChart`, `BucketsAnnualPerformanceTable`, `BucketTargetsDrawer`, `BulkAssignBucketsDrawer`) aislada en `src/ui/features/buckets/` | `src/ui/components/` y `src/ui/features/buckets/` |
| **17** | `S43` | **Nuevo Nivel 2b:** `YahooMarketDataDialog` (modal compartido en 2 pestañas *Histórico por rango* y *Actualización mensual (lote)* reutilizado en `/analysis`, `/analysis/:id`, `/watchlist` y `/watchlist/:id`); campos opcionales `Ticker Yahoo Finance` en `VehicleDrawer`, `InstrumentFormDrawer` y `WatchlistFormDrawer` (y cabeceras/dossiers de detalle, manteniendo solo ISIN en tablas) | `src/ui/components/domain/historical/` |
| **18** | `S47`–`S48` | **Nuevo Nivel 2b (Market Data):** `YahooTickerSearchPopover` (`useYahooTickerSearch`, `YahooCandidateRow`) integrado en `VehicleDrawer`, `InstrumentFormFields`, `WatchlistIdentityFields` y `YahooRangeFilterCard`. **Nuevo Nivel 2b (Cuantitativo):** `HistoricalComparisonViewTabs`, `QuantitativeComparisonPanels`, `QuantitativeToolbarRow`, `MonthlyBase100RegimeChart`, `MonthlyBase100ChartCanvas`, `UnderwaterDrawdownChart`, `QuantitativeMetricsTable`, `CrisisEpisodesTable`, `RiskBenchmarkTabPanel`, `CorrelationInstrumentPicker`, `CorrelationMatrixGrid`, `CorrelationHeatmapCard`, `RollingReturnsChart`, `RollingReturnsChartCanvas`, `RollingReturnsSummaryTable`, `CorrelationRollingTabPanel`, `HistoricalDetailViewTabsShell`, `DetailQuantitativeControls`, `QuantitativeDetailKpiGrid`, `DetailRollingCard`, `DetailRollingChartCanvas`, `DetailCrisisTable`, `InstrumentQuantitativeDetailView` reutilizados entre `/analysis`, `/analysis/:id`, `/watchlist` y `/watchlist/:id` | `src/ui/components/domain/market-data/` y `src/ui/components/domain/historical/quantitative/` |
| **19** | `S52`–`S54` | **Features (`S52`):** `WatchlistYahooProfileDialog` (`useWatchlistYahooProfileDialog`, `WatchlistYahooProfileTable`) + ampliación de `WatchlistDossierCard` y `WatchlistMetadataFields` en `/watchlist`; `MonthlyCloseYahooSuggestDialog` (`useMonthlyCloseYahooSuggestDialog`, `MonthlyCloseYahooSuggestSections`) + badge `Sugerencia Yahoo` en `Step3Valuations` de `/monthly-close`. **Ampliación y Nuevo Nivel 2b (`S53`–`S54`):** ampliación a 4 pestañas de `HistoricalDetailViewTabsShell` y `HistoricalComparisonViewTabs`; `EnrichmentTickerPrompt`, `InstrumentXRayTabPanel`, `InstrumentXRayDetailView`, `XRayAssetAllocationCard`, `XRayValuationCard`, `XRaySectorWeightsChart` (Gráfica 13), `XRayTopHoldingsTable`, `XRayOverlapTabPanel` (`useXRayOverlapController`), `XRayOverlapToolbar`, `XRayOverlapHoldingsTable`, `XRayAggregatedSectorsCard`, `XRayPairOverlapTable`, `InstrumentDividendsTabPanel`, `InstrumentDividendsDetailView`, `DividendsAnnualChart` (Gráfica 14), `DividendsAnnualTable` y `SplitsHistoryCard` reutilizados entre `/analysis`, `/analysis/:id`, `/watchlist` y `/watchlist/:id` | `src/ui/features/watchlist/yahoo-profile/`, `src/ui/features/monthly-close/yahoo-suggest/`, `src/ui/components/domain/historical/xray/` y `src/ui/components/domain/historical/dividends/` |
| **20** | `S57`–`S58` | **Nuevo Nivel 2a:** `FinTrackMark` (emblema vectorial reutilizado en `AppShell` y `PrintDocumentHeader`). **Features (`S57`):** pantalla `/reports` (`ReportsPage`, `ExecutiveReportCard`, `useExecutiveReportConfig`, `ExecutivePeriodControls`, `LedgerExportCard`, `reports-period.helpers.ts`) + `apiDownloadBlob` en `http-client.ts` y 9.º enlace **Informes** en `AppShell`. **Vista imprimible A4 (`S58`):** `ExecutivePrintPage`, `PrintDocumentHeader`, `PrintKpiGrid`, `PrintNetWorthChart`, `PrintDistributionSection`, `PrintBucketsSection`, `PrintAccountsSavingsSection`, `PrintVehiclesSection`, `PrintGoalsSection` y `print-formatters.helpers.ts` renderizados fuera de `AppShell` | `src/ui/components/`, `src/ui/features/reports/` y `src/ui/features/reports/print/` |
| **21** | `S62`–`S64` | **Features (`S62`):** 10.º enlace **Test de estrés** (`/stress-test`) en `AppShell`, hooks `stress-test.api.ts`, pantalla `StressTestPage` (`useStressTestController`, `SensitivityControlsBar`, `SensitivityKpiRow`, `BucketImpactChartCard` [Gráfica 15], `VehicleConcentrationChartCard` [Gráfica 16], `SensitivityTableFilters`, `SensitivityVehiclesTable`, `SensitivityVehicleRow`, `stress-test.helpers.ts`, `stress-test-charts.helpers.ts`). **Replay de crisis (`S63`):** `CrisisReplayTabPanel`, `CrisisSelectorCard`, `CrisisKpiRow`, `CrisisComparisonChartCard` [Gráfica 17], `CrisisComparisonBarSection`, `CrisisSummaryTableCard`, `CrisisSummaryRow`, `CrisisVehiclesTable`, `CrisisVehicleRow`, `CrisisVehiclesTableFooter`, `crisis-replay.helpers.ts`. **Modales (`S64`):** `StressTestAssumptionDrawer` (`useStressTestAssumptionForm`, `AssumptionDiagnosticsCard`, `AssumptionProxyPreviewCard`, `AssumptionManualFields`), `CustomCrisisDialog` (`useCustomCrisisForm`, `custom-crisis-validation.ts`, `CustomCrisisGuidePanel`, `CustomCrisisFormFields`) y `stress-test-modals.helpers.ts` | `src/ui/api/`, `src/ui/features/stress-test/`, `src/ui/features/stress-test/crisis/` y `src/ui/features/stress-test/modals/` |
| **22** | `S68`–`S69` | **Compartido (`S68`):** utilidades puras de etiquetas y selectores `catalog-labels.ts` (`getAccountTypeLabel`, `getVehicleTypeLabel`, `getVehicleTypeShortLabel`, `getSelectableCatalogOptions`, `buildInstrumentTypeOptions`, `formatCatalogUsageCount`) en `src/shared/formatters/` y hooks TanStack Query `catalog-options.api.ts` con invalidación transversal. **Features (`S68`):** gestión en `/settings` con `CatalogOptionsCard`, `CatalogOptionRow`, `CatalogOptionDialog` y `useCatalogOptionsController` (reutilizando `ConfirmDialog`, `InlineBanner`, `EmptyState`, `Tabs`, `Dialog`, `Skeleton`). **Integración transversal (`S69`):** conexión dinámica en `/accounts`, `/`, `/monthly-close`, `/portfolio`, `/portfolio/:id`, `/goals`, `/analysis`, `/analysis/:id`, `/watchlist`, `/watchlist/:id`, `/buckets`, `/stress-test` y `/reports/executive/print` | `src/shared/formatters/`, `src/ui/api/` y `src/ui/features/settings/` |
| **23** | `S73`–`S75` | **API y Navegación (`S73`):** hooks `retirement.api.ts` y 11.º enlace **Plan de jubilación** (`/retirement`, icono `Compass`) en `AppShell`. **Capas 1–2 y Gráfica 18 (`S73`):** `RetirementPage`, `RetirementWorkspace`, `useRetirementController`, `useRetirementMutations`, `retirement.helpers.ts`, `RetirementScenarioBar`, `ScenarioNameDialog`, `PreloadedSnapshotCard`, `CoreParametersCard`, `MarketProfileSelector`, `RetirementDiagnosticCard`, `RetirementKpiRow`, `RetirementTrajectoryChart` [Gráfica 18], `RetirementAccordionCard`. **Capa 3, Estrés y Ayuda (`S74`):** `BridgeEventsAccordion`, `CashFlowEventDialog`, `CashFlowEventFormFields`, `event-templates.ts`, `AdvancedSettingsAccordion`, `StressTestAccordion`, `RetirementStressFanChart` [Gráfica 19], `AnnualTrajectoryAccordion`, `RetirementHelpDrawer` (`<DrawerShell>`) y `PensionConverterCard`. **Vista imprimible A4 (`S75`):** `RetirementPrintPage`, `PrintRetirementHeader`, `PrintRetirementSummary`, `PrintRetirementParametersGrid`, `PrintRetirementTrajectoryChart`, `PrintRetirementMilestonesTable` y `retirement-print.helpers.ts` renderizados fuera de `AppShell` en `/retirement/print` | `src/ui/api/`, `src/ui/features/retirement/`, `events/`, `advanced/`, `stress/`, `help/` y `print/` |
| **24** | `S79`–`S81` | **Nuevo Nivel 2b — Editor X-Ray (`S79`):** ampliación de `enrichment.api.ts` (`useVehicleXRay`, `usePreviewYahooXRay`, `useSaveManualXRayComposition`, `useKnownXRayHoldings`) y drawer reutilizable `XRayCompositionEditorDrawer` (`useXRayCompositionEditor`, `XRayEditorDrawerHeader`, `XRayHoldingsEditorTab`, `XRayHoldingsSummaryCard`, `XRayHoldingEditorRow`, `XRayHoldingAutocompleteList`, `XRayHoldingsQuickPastePanel`, `XRaySectorsAndAllocationTab`, `XRayOriginBadge`, `xray-editor.helpers.ts`, `xray-editor-validation.helpers.ts`). **Features Cartera (`S80`):** `VehicleXRaySection` (`useVehicleDrawerXRay`, `VehicleXRayCompactRow`, `VehicleXRayInlineAddRow`) integrado en `VehicleDrawer`, y `VehicleXRayCompositionCard` (`VehicleXRaySummaryBand`, `VehicleXRayHoldingsTable`, `vehicle-xray.helpers.ts`) en `/portfolio/:id`. **Ampliación Nivel 2b — Radiografía y Solapamiento Híbrido (`S81`):** `XRayOverlapCoverageStrip` y evolución híbrida de `InstrumentXRayDetailView`, `InstrumentXRayTabPanel`, `XRayTopHoldingsTable`, `XRayOverlapTabPanel`, `XRayOverlapToolbar`, `XRayOverlapHoldingsTable` y `useXRayOverlapController` | `src/ui/api/`, `src/ui/components/domain/historical/xray/`, `xray/editor/` y `src/ui/features/portfolio/xray/` |
| **25** | `S85`–`S87` | **API y Sync en Segundo Plano (`S85`):** `market-fund-sheet.api.ts` (`useMarketFundSheet`, `useSyncMarketFundSheet`, `useBackgroundFundSheetSync`, `useIsMarketFundSheetSyncing`, `useMarketFundSheetBackgroundError`). **Nuevo Nivel 2b — Ficha Unificada de Mercado (`S85`):** `MarketFundSheetView`, `MarketFundSheetContent`, `MarketFundSheetHeader`, `MarketFundSheetStates`, `MarketFundOverviewCards`, `MarketFundRange52wCard`, `MarketFundPerformanceRiskSection`, `MarketFundRiskStatsCard`, `MarketFundMonthlyHistorySection` (reutilizando `MonthlyYearChart` y `MonthlyMatrixTable`), `MarketFundValuationAndBondsSection`, `MarketFundBondCreditCard`, `market-sheet-formatters.ts` y `market-sheet-tables.helpers.ts`. **Features Cartera (`S86`):** `VehicleDetailTabsShell` (pestañas «Mi posición» \| «Ficha del fondo»), `ArchivedDuplicateConfirmDialog` y `useArchivedDuplicatePrompt` (validación de identificadores duplicados), y conexión de `useBackgroundFundSheetSync` en `usePortfolioActions` y `useVehicleDetailActions`. **Ampliación Nivel 2b — Watchlist y Análisis (`S87`):** 5.ª pestaña «Ficha de mercado» en `HistoricalDetailViewTabsShell` (ocultando `monthlyHistory` ya presente en su pestaña dedicada y manteniendo el botón «Actualizar desde Yahoo Finance» y el estado de sincronización) + conexión de `useBackgroundFundSheetSync` en `useWatchlistPageActions`, `useWatchlistDetailController`, `useAnalysisPageActions` y `useInstrumentDetailController` | `src/ui/api/`, `src/ui/components/domain/market-sheet/`, `src/ui/components/domain/historical/quantitative/` y `src/ui/features/portfolio/` |
| **26** | `S88`–`S91` | **Nuevo Nivel 2a (`S90`):** `SectionHelpLink` (pill discreto `(? ) Ayuda` enlazando a `/help/<sectionId>`, integrado en las 13 pantallas principales y 3 vistas de detalle en `S91`). **Features Ayuda (`S88`–`S90`):** catálogo modular `content/sections/*` (13 secciones) y `content/calculations/*` (19 fichas técnicas), `help-search.helpers.ts`, `help-ui.helpers.ts`, `HelpPage`, `HelpSidebarNav`, `HelpSearchBar`, `HelpSearchResultsPopover`, `HelpSectionArticle`, `HelpSectionOptionsCard`, `HelpSectionFieldsCard`, `CalculationDetailDialog`, `CalculationDetailDialogBody` y `HelpCalculationsIndexView` en `src/ui/features/help/` + enlace **Ayuda** (`/help`, icono `CircleHelp`) en `AppShell` | `src/ui/components/`, `src/ui/layout/` y `src/ui/features/help/` |