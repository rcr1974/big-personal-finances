# Spec 24 — Composición Híbrida de Vehículos y X-Ray Manual (`S76`–`S81`)

> **Sesiones asignadas:**
> - `S76` (Parte A1 — Esquema SQLite `0011_*`, Entidad `InstrumentXRaySnapshot` Ampliada, Contratos Zod, Repositorio Drizzle y Backup `schemaVersion: 10`): `feat(s76-spec24): esquema 0011, snapshot xray hibrido por vehiculo, contratos y backup v10`
> - `S77` (Parte A2 — Motor Puro de Dominio: `XRayCompositionMerger`, `XRayHoldingMatcher`, Parser de Pegado Rápido, `XRayCoverageEvaluator` y `XRayOverlapCalculator` Ampliado): `feat(s77-spec24): motor puro de fusion yahoo-manual, matching por nombre y parser pegado`
> - `S78` (Parte A3 — Resolución Canónica por Vehículo, `PreviewYahooXRay`, `SaveManualXRayComposition`, `ListKnownXRayHoldings`, `CreateVehicle`/`UpdateVehicle` Atómicos, Rutas REST y `sample-data` `v10`): `feat(s78-spec24): casos de uso xray hibrido, rutas api, vehiculos atomicos y sample-data v10`
> - `S79` (Parte B1 — Capa API UI y Drawer Reutilizable `XRayCompositionEditorDrawer`: Pestaña Posiciones con Autocompletado/Pegado Rápido + Pestaña Sectores y Reparto): `feat(s79-spec24): hooks api y drawer reutilizable de edicion de composicion xray`
> - `S80` (Parte B2 — Cartera `/portfolio`: Sección Composición en `VehicleDrawer` con Precarga Yahoo/Manual y Tarjeta «Composición del vehículo (X-Ray)» en `/portfolio/:id`): `feat(s80-spec24): composicion xray en creacion de vehiculos y detalle de cartera`
> - `S81` (Parte B3 — Radiografía y Solapamiento Híbrido en `/analysis` y `/watchlist`, `Doc-Sync` Completo y Suite Playwright E2E): `feat(s81-spec24): solapamiento xray hibrido, edicion rapida en analisis/watchlist, doc-sync y e2e`
>
> **Dependencias de paquetes:** **Cero paquetes nuevos** (reutiliza `zod`, `drizzle-orm`, `hono`, `recharts`, `lucide-react`, `react-hook-form`, `@tanstack/react-query`, `yahoo-finance2` y primitivos `shadcn/ui` ya instalados).
>
> **Referencias visuales (`S79`–`S81`):** `docs/design/design.md` (secciones 2, 3, 4, 6, 7 y 8) +:
> - `docs/design/screens/38-vehicle-drawer-xray.png`
> - `docs/design/screens/39-vehicle-detail-xray.png`
> - `docs/design/screens/40-xray-editor-holdings-drawer.png`
> - `docs/design/screens/41-xray-editor-sectors-drawer.png`
> - `docs/design/screens/42-xray-overlap-hybrid.png`
>
> **Notas de alcance visual y fidelidad con las capturas Stitch:**
> - **`38-vehicle-drawer-xray.png`** define la ampliación del drawer **`VehicleDrawer`** (`/portfolio` y `/portfolio/:id`):
>   - Debajo de la sección *Cubo patrimonial y riesgo KID*, incorpora la tarjeta colapsable **`Composición y posiciones (X-Ray)`** con pill de resumen (`12 posiciones · 31,40% cubierto`), botón secundario `Obtener de Yahoo` (previsualización sin guardar vía `POST /api/market-data/yahoo/xray/preview`), enlace `Pegado rápido`, lista editable compacta mostrando badges `Yahoo` / `Editado` (con icono de restaurar) / `Manual`, fila de alta rápida inline (`Nombre o buscar conocida...`, `Ticker`, `Peso %`, `+`) y acordeón secundario colapsado `Sectores y reparto de activos (opcional)`.
> - **`39-vehicle-detail-xray.png`** define la ficha **`/portfolio/:id`** (`VehicleDetailPage`):
>   - Debajo de la gráfica *Histórico del vehículo* y encima de *Valoraciones mensuales*, incorpora la tarjeta protagonista **`Composición del vehículo (X-Ray)`** con badge de cobertura (`Cobertura completa (híbrida)` / `parcial` / `manual`), fecha de actualización, botones `Actualizar desde Yahoo` y `Editar composición`, banda resumen de 3 columnas (*Reparto de activos* con barra apilada, *Principales sectores* en pills y *Posiciones registradas* con desglose `X Yahoo · Y Manuales`), tabla de posiciones con columnas `POSICIÓN | TICKER | ORIGEN | PESO` (microbarra azul + `%` `tabular-nums`), nota al pie confirmando preservación de datos manuales y botón `Ver las N posiciones ↓` cuando haya más de 10.
> - **`40-xray-editor-holdings-drawer.png`** define el drawer reutilizable **`XRayCompositionEditorDrawer`** (`<DrawerShell>`, `640px`, promovido a `src/ui/components/domain/historical/xray/editor/`) en la pestaña **`Posiciones (N / 50)`**:
>   - Cabecera con nombre del instrumento/vehículo, ticker Yahoo, badge de cobertura y botón `Fusionar desde Yahoo`.
>   - Pestañas segmentadas `Posiciones (N / 50)` | `Sectores y reparto (opcional)`.
>   - Caja resumen con `Peso total registrado: X% / 100,00%`, barra de progreso, pills `X Yahoo` y `Y Manuales`, botón `Pegado rápido (CSV/texto)` y acción rápida `100% este valor` (visible especialmente para acciones directas o vehículos de un solo activo).
>   - Panel desplegable `Pegado rápido (CSV / texto)` con textarea monoespaciada (`Ticker; Nombre; Peso%` o `Nombre; Peso%`), contador en vivo (`N posiciones válidas detectadas (+X,XX%)`) y botón `Añadir como manuales`.
>   - Lista editable con **autocompletado local** al escribir en `Posición` (`Coincidencias en tu cartera / Watchlist (para mejorar el solapamiento)`), badge `Yahoo` / `Editado` (con botón circular *Restaurar valor de Yahoo*) / `Manual` y pie sticky con `Restablecer a datos de Yahoo`, `Cancelar` y `Guardar composición`.
> - **`41-xray-editor-sectors-drawer.png`** define la segunda pestaña **`Sectores y reparto (opcional)`** de `XRayCompositionEditorDrawer`:
>   - Bloque `Reparto por clase de activo` con barra apilada en vivo, badge `Suma: X,XX%` y grid 2×2 (`Renta variable`, `Renta fija`, `Liquidez`, `Otros`).
>   - Bloque `Pesos por sector` con los **11 sectores GICS** en grid 2 columnas con inputs `%` `tabular-nums`, badge `Suma: X,XX%` y acción `Limpiar sectores`.
>   - Nota al pie: *«Los bloques vacíos se omiten sin bloquear el guardado.»*
> - **`42-xray-overlap-hybrid.png`** define la pestaña **`Solapamiento (X-Ray)`** actualizada en `/analysis` (y su equivalente equitativo en `/watchlist`):
>   - Barra superior con `Actualizar X-Ray (Yahoo)` indicando *(conserva manuales)*.
>   - Banda de cobertura enriquecida con chips interactivos por vehículo (`Yahoo`, `Híbrido (N)`, `Manual (100%)` con icono lápiz para editar en 1 clic; vehículos excluidos en ámbar con enlace directo `+ Añadir composición`; colapsable si hay muchos vehículos para no empujar los KPIs).
>   - Tabla `Empresas repetidas y concentración oculta` con contador `Mostrando 10 de N`, toggle `Ver todas (N)` / `Mostrar las N posiciones ↓` (superando el corte previo de 15 hasta 50) y desglose por vehículo mostrando etiquetas `(Manual)` / `(Editado)`.

---

## 1. Objetivo y dependencias

- **Depende de:**
  - `Spec 00`–`Spec 01` (seguridad OWASP, `sessionAuthMiddleware`, CSP `connect-src 'self'`, `DomainError`, `Clock`, `UnitOfWork`).
  - `Spec 03` y `Spec 06` (`vehicles`, `CreateVehicle`, `UpdateVehicle`, `GetVehicleDetail`, `/portfolio` y `/portfolio/:id`).
  - `Spec 10` (Backup JSON, `BackupIntegrityValidator`, `LoadDemoData` y `ResetAppData` — evoluciona a `schemaVersion: 10`).
  - `Spec 11` (runtime único + Playwright E2E).
  - `Spec 17`–`Spec 19` (`MarketDataProvider`, `YahooTickerSearchPopover`, `instrument_xray_snapshots`, `RefreshInstrumentXRay`, `RefreshInstrumentXRayBatch`, `GetInstrumentXRay`, `GetXRayOverlap`, `CopyWatchlistToAnalysis`).
- **Objetivo:**
  Evolucionar el sistema X-Ray actual (hasta ahora limitado a Top 10 solo-Yahoo en Análisis/Watchlist) hacia un **modelo híbrido Yahoo + Manual con fuente única de verdad por vehículo**:
  1. **Composición visible y editable desde Cartera (`/portfolio` y `/portfolio/:id`):** poder precargar posiciones desde Yahoo y/o introducirlas manualmente al crear o editar un vehículo (incluso sin ticker Yahoo), y consultar la composición detallada en la ficha del vehículo.
  2. **Fuente única de verdad entre Cartera y Análisis:** un único snapshot canónico por vehículo (`scope = "vehicle"`) consumido automáticamente por `/portfolio/:id`, `/analysis/:id` y la pestaña **Solapamiento (X-Ray)** sin duplicidades ni desincronizaciones (manteniendo snapshots propios para índices en Análisis y registros en Watchlist).
  3. **Fusión no destructiva al actualizar desde Yahoo:** al pulsar *Actualizar desde Yahoo* (individual o en lote), refrescar las posiciones procedentes de Yahoo **preservando intactas las posiciones manuales y los overrides editados**, con trazabilidad por origen (`yahoo`, `manual`, `manual_override`) y opción explícita de restaurar el valor de Yahoo.
  4. **X-Ray más fino y mayor cobertura:** elevar el límite de `10` a **`50` posiciones** por vehículo/instrumento y hasta `50` filas en Solapamiento, añadir **pegado rápido CSV/texto**, permitir editar opcionalmente los **11 sectores GICS** y el **reparto por clase de activo** (clave para fondos UCITS europeos sin datos en Yahoo), soportar el atajo **«100% este valor»** para acciones individuales, y mejorar el emparejamiento en Solapamiento mediante **autocompletado local + cruce secundario por nombre normalizado**.
- **Fuera de alcance explícito (Anti-Scope):**
  - **NO** realizar llamadas síncronas a Yahoo Finance dentro de `POST /api/vehicles` ni `PATCH /api/vehicles/:id` (las consultas externas siguen siendo 100 % bajo demanda vía `/api/market-data/yahoo/*` para preservar determinismo y funcionamiento offline).
  - **NO** introducir scraping de Morningstar, JustETF ni APIs externas adicionales a `yahoo-finance2`.
  - **NO** añadir un motor de «X-Ray recursivo» multi-nivel automático (fondos de fondos expandidos automáticamente desde otros vehículos); en carteras de fondos/roboadvisors el usuario introduce manualmente su desglose o posiciones subyacentes.
  - **NO** modificar `AGENTS.md`, `eslint.config.js`, `scripts/check-guardrails.mjs` ni migraciones SQLite previas (`0000`–`0010`).

---

## 2. Reglas de negocio, modelo de datos e invariantes

### 2.1 Modelo de datos: Fuente única de verdad y migración SQLite `0011_*`
Se evoluciona la tabla existente `instrument_xray_snapshots` (sin añadir tablas extra; el total sigue siendo **22 tablas**):

| Columna SQL (`snake_case`) | Propiedad Dominio/DTO (`camelCase`) | Tipo SQLite | Cambio respecto a Spec 19 |
|---|---|---|---|
| `scope` | `scope` | `TEXT NOT NULL` | Amplía enum a `XRaySnapshotScope`: `"vehicle" \| "analysis" \| "watchlist"` *(nota: `MarketDataScope` sigue siendo `"analysis" \| "watchlist"` para dividendos e históricos)*. |
| `vehicle_id` | `vehicleId` | `TEXT NULL` | **NUEVA.** `FK -> vehicles(id) ON DELETE CASCADE` + índice `UNIQUE(user_id, vehicle_id)`. |
| `analysis_instrument_id` | `analysisInstrumentId` | `TEXT NULL` | Sin cambio (`FK -> analysis_instruments(id) ON DELETE CASCADE`, solo cuando `scope = "analysis"` y el instrumento **no** tiene `linked_vehicle_id`, ej. índices). |
| `watchlist_instrument_id` | `watchlistInstrumentId` | `TEXT NULL` | Sin cambio (`FK -> watchlist_instruments(id) ON DELETE CASCADE`, solo cuando `scope = "watchlist"`). |
| `yahoo_ticker` | `yahooTicker` | `TEXT NULL` | **Pasa de `NOT NULL` a `NULL`** para permitir snapshots 100 % manuales sin ticker Yahoo. |
| `asset_allocation_source` | `assetAllocationSource` | `TEXT NOT NULL DEFAULT 'yahoo'` | **NUEVA.** `XRayBlockSource`: `"yahoo" \| "manual"`. |
| `sector_weights_source` | `sectorWeightsSource` | `TEXT NOT NULL DEFAULT 'yahoo'` | **NUEVA.** `XRayBlockSource`: `"yahoo" \| "manual"`. |
| `top_holdings_json` | `topHoldings` | `TEXT NOT NULL DEFAULT '[]'` | JSON array de hasta **`50`** `XRayHolding` (antes `10`), cada uno con `source: "yahoo" \| "manual" \| "manual_override"` y `yahooWeightBps?: number \| null`. |
| `sector_weights_json` | `sectorWeights` | `TEXT NOT NULL DEFAULT '[]'` | Sin cambio de formato (`<= 11` sectores GICS en `bps`). |
| `fetched_at` | `fetchedAt` | `TEXT NULL` | **Pasa de `NOT NULL` a `NULL`** (fecha ISO UTC de última consulta Yahoo; `null` si el snapshot es 100 % manual y nunca se consultó Yahoo). |
| `updated_at` | `updatedAt` | `TEXT NOT NULL` | Siempre ISO UTC de última modificación (Yahoo o manual). |

- **Invariante XOR estricta de claves foráneas (verificada en entidad `InstrumentXRaySnapshot` y `BackupIntegrityValidator`):**
  - `scope === "vehicle"` → `vehicleId !== null`, `analysisInstrumentId === null`, `watchlistInstrumentId === null`.
  - `scope === "analysis"` → `analysisInstrumentId !== null`, `vehicleId === null`, `watchlistInstrumentId === null`.
  - `scope === "watchlist"` → `watchlistInstrumentId !== null`, `vehicleId === null`, `analysisInstrumentId === null`.
- **Migración de datos en `0011_*.sql`:**
  - Al aplicar `0011_*`, cualquier snapshot existente con `scope = 'analysis'` cuyo `analysis_instruments.linked_vehicle_id IS NOT NULL` se promueve automáticamente a `scope = 'vehicle'`, `vehicle_id = linked_vehicle_id`, `analysis_instrument_id = NULL`.
  - Las filas de índices (`linked_vehicle_id IS NULL`) y de Watchlist permanecen intactas con `asset_allocation_source = 'yahoo'` y `sector_weights_source = 'yahoo'`.
- **Regla de resolución canónica (`resolveCanonicalXRayTarget`):**
  - Para `scope = "vehicle"`: opera siempre sobre `(scope = "vehicle", vehicleId)`.
  - Para `scope = "analysis"`: carga `analysisInstrument`; si `linkedVehicleId !== null`, **resuelve transparentemente** a `(scope = "vehicle", vehicleId = linkedVehicleId)`; si `linkedVehicleId === null` (índice o vehículo borrado), opera sobre `(scope = "analysis", analysisInstrumentId)`.
  - Para `scope = "watchlist"`: opera sobre `(scope = "watchlist", watchlistInstrumentId)`.
  - Si en `UpdateAnalysisInstrument` se cambia `linkedVehicleId`, el instrumento de Análisis pasa a leer automáticamente el snapshot del nuevo vehículo vinculado.

### 2.2 Límites, formatos y trazabilidad por origen
- **Límites máximos (constantes en `src/shared/contracts/xray.contract.ts`):**
  - `MAX_XRAY_HOLDINGS = 50` posiciones por vehículo/instrumento (anteriormente `10`).
  - `MAX_XRAY_OVERLAP_COMBINED_HOLDINGS = 50` filas en la respuesta de Solapamiento (anteriormente `15`; en UI se muestran las 10 primeras con toggle *«Mostrar las N posiciones»*).
  - `MAX_XRAY_PASTE_LINES = 100` líneas por pegado rápido.
- **Origen de cada posición (`XRayHoldingSource`):**
  - `"yahoo"`: importada de Yahoo Finance sin modificar por el usuario.
  - `"manual"`: creada manualmente por el usuario (alta fila a fila, pegado rápido CSV/texto o botón *«100% este valor»*).
  - `"manual_override"`: posición que coincide con Yahoo Finance pero cuyo peso, nombre o ticker fue editado manualmente por el usuario; conserva `yahooWeightBps: number | null` para ofrecer la acción *«Restaurar Yahoo (X,XX%)»*.
  - Compatibilidad retroactiva: cualquier JSON legado sin `source` se normaliza al leer como `source: "yahoo"` y `yahooWeightBps: null`.
- **Origen agregado del snapshot (`XRayCompositionOrigin`, calculado en dominio, no almacenado):**
  - `"empty"`: sin posiciones, ni sectores ni reparto de activos.
  - `"yahoo"`: tiene datos y todos los bloques/posiciones proceden de Yahoo.
  - `"manual"`: tiene datos y todas las posiciones/bloques son manuales (`fetchedAt === null` o cero posiciones `yahoo`).
  - `"hybrid"`: combina posiciones/bloques de Yahoo con posiciones `manual` o `manual_override` (o bloques manuales de sectores/reparto).
- **Validación de sumas de pesos (`bps` enteros, cero `parseFloat`):**
  - **En guardado manual (`SaveManualXRayComposition`, `CreateVehicle`, `UpdateVehicle`):**
    - Cada posición: `weightBps` entero `1..10000`, `name` `1..120` chars, `symbol` nullable `1..24` chars (normalizado a mayúsculas).
    - Prohibido guardar dos posiciones duplicadas con la misma clave canónica dentro del mismo snapshot (`400 VALIDATION_ERROR`).
    - `Σ topHoldings.weightBps <= 10000` (`100,00%`) → `400 VALIDATION_ERROR` si supera `100,00%`.
    - `Σ (stockBps + bondBps + cashBps + otherBps) <= 10000` → `400 VALIDATION_ERROR` si supera `100,00%`.
    - `Σ sectorWeights.weightBps <= 10000` → `400 VALIDATION_ERROR` si supera `100,00%`.
    - Los bloques vacíos (sin sectores o sin reparto de activos) se guardan como `[]` / `null` sin bloquear el guardado.
  - **En fusión automática desde Yahoo (`XRayCompositionMerger`):**
    - Nunca falla ni borra posiciones manuales si la suma tras fusionar supera `100,00%`. Persiste hasta `MAX_XRAY_HOLDINGS = 50` posiciones (priorizando manuales + overrides y completando con Yahoo ordenadas por peso) y calcula en DTO `totalHoldingsWeightBps` y `hasWeightOverflow = totalHoldingsWeightBps > 10000` para mostrar un aviso ámbar no bloqueante invitando a ajustar los pesos en el editor.

### 2.3 Motor de fusión no destructiva (`XRayCompositionMerger`)
Servicio puro en `src/domain/services/enrichment/XRayCompositionMerger.ts`:
1. **Si `resetManual === true`:** descarta todas las entradas `manual` y `manual_override`, sustituye `topHoldings` por el resultado fresco de Yahoo (`source: "yahoo"`), y restablece `assetAllocationSource = "yahoo"` y `sectorWeightsSource = "yahoo"` con los datos frescos de Yahoo.
2. **Si `resetManual === false` (comportamiento por defecto en «Actualizar desde Yahoo» individual y en lote):**
   - **Holdings:**
     - Se construye el mapa de equivalencias canónicas (`XRayHoldingMatcher`) entre las posiciones existentes y las nuevas de Yahoo.
     - Para cada posición existente `manual` o `manual_override`:
       - **Se conserva siempre** con su `name`, `symbol` y `weightBps` manuales.
       - Si Yahoo devuelve una posición equivalente (mismo ticker o mismo nombre normalizado cuando falta ticker): la posición queda como `source: "manual_override"` actualizando su `yahooWeightBps` al nuevo peso de Yahoo (y si el registro manual no tenía `symbol`, mantiene su `symbol` o puede quedar referenciado).
       - Si Yahoo ya no la incluye y era `manual_override`: permanece como `source: "manual"` con `yahooWeightBps: null` (nunca se pierde).
     - Para cada posición nueva de Yahoo que **no** coincida con ninguna `manual` / `manual_override`:
       - Se incorpora con `source: "yahoo"`, `yahooWeightBps: null` (sustituyendo así las antiguas posiciones `source: "yahoo"` por la foto actualizada de Yahoo).
     - El resultado se ordena por `weightBps` descendente (desempate alfabético `es-ES`) y se acota a `MAX_XRAY_HOLDINGS = 50` preservando siempre las entradas manuales.
   - **Reparto por clase de activo (`stockBps`, `bondBps`, `cashBps`, `otherBps`):**
     - Si `existing.assetAllocationSource === "manual"` y tiene al menos un campo no nulo → **se conserva intacto**.
     - En caso contrario → se actualiza con Yahoo y `assetAllocationSource = "yahoo"`.
   - **Pesos por sector (`sectorWeights`):**
     - Si `existing.sectorWeightsSource === "manual"` y `existing.sectorWeights.length > 0` → **se conserva intacto**.
     - En caso contrario → se actualiza con Yahoo y `sectorWeightsSource = "yahoo"`.
   - **Valoración (`peHundredths`, `pbHundredths`, categoría):** siempre se refresca desde Yahoo (solo informativa de mercado).
   - **Cobertura (`coverageStatus`):** se recalcula siempre con `XRayCoverageEvaluator.evaluate(...)` sobre el resultado fusionado.

### 2.4 Mejora de emparejamiento (`XRayHoldingMatcher`) y `XRayOverlapCalculator`
Servicio puro en `src/domain/services/enrichment/XRayHoldingMatcher.ts`:
1. Cada posición genera:
   - `symbolKey`: `holding.symbol?.trim().toUpperCase() || null`.
   - `nameKey`: nombre normalizado (NFD sin diacríticos, minúsculas, sin sufijos societarios `inc/corp/plc/ltd/sa/nv/ag/co/company` ni `class A/B`).
2. **Resolución de equivalencias sin falsos positivos:**
   - Sobre el conjunto de posiciones evaluadas (ya sea un merge o el universo de instrumentos en `XRayOverlapCalculator`), se indexa `nameKey -> Set<symbolKey>` para todas las posiciones que poseen ambos.
   - Si un `nameKey` mapea **unívocamente** a exactamente un `symbolKey` (ej. `"apple" -> "AAPL"`), cualquier posición manual sin ticker (`{ symbol: null, name: "Apple" }`) hereda la clave canónica `"AAPL"`.
   - Si un `nameKey` fuera ambiguo (dos tickers distintos con idéntico nombre normalizado) o nunca aparece con ticker, usa `nameKey` tal cual.
3. **Coherencia en `XRayOverlapCalculator`:**
   - `GetXRayOverlapUseCase` (en `scope = "analysis"`) carga los snapshots tanto de `scope = "vehicle"` (para instrumentos con `linkedVehicleId`) como de `scope = "analysis"` (para índices), resolviendo la clave canónica por instrumento.
   - `XRayOverlapHoldingBreakdownSchema` añade `source: XRayHoldingSource` para que la UI etiquete `(Manual)` o `(Editado)` junto a cada contribución en la tabla de empresas repetidas.
   - `XRayOverlapCoveredInstrumentSchema` añade `vehicleId: string | null`, `compositionOrigin: XRayCompositionOrigin`, `holdingsCount: number`, `hasWeightOverflow: boolean` y hace `fetchedAt` nullable (`updatedAt` siempre presente).
   - `XRayOverlapExcludedInstrumentSchema` añade `vehicleId: string | null` para permitir abrir el editor en 1 clic sobre cualquier vehículo excluido.
   - `XRayOverlapResponseSchema` eleva `holdings` a máximo `50` y añade `totalHoldingsCount: number` (total real antes de acotar a 50).

### 2.5 Parser puro de Pegado Rápido (`src/shared/formatters/xray-holdings-paste.ts`)
- **Compartido entre frontend y tests/dominio**, 100 % puro y **sin `parseFloat`** (aritmética decimal entera sobre cadenas):
  - Delimitadores aceptados por línea: `;`, `\t`, `|` o `,` (si hay coma decimal europea `4,12%` sin `;`, detecta automáticamente separación por tabulador / múltiples espacios / última coma).
  - Formatos soportados:
    - 3 columnas: `Ticker; Nombre; Peso%` (ej. `AAPL; Apple Inc.; 4,12%`).
    - 2 columnas: `Nombre; Peso%` (ej. `Microsoft Corp.; 3,78%`).
  - Ignora líneas vacías y cabeceras estándar (`Posición`, `Nombre`, `Ticker`, `Peso`, `Holding`, `Weight`).
  - Valida peso entero en `bps` (`1..10000`, redondeando a 2 decimales `%`), nombre (`1..120`), ticker opcional (`1..24` mayúsculas) y devuelve `{ items, errors, totalWeightBps }` para vista previa en tiempo real.

### 2.6 Backup JSON `schemaVersion: 10`, Demo y Reset
- **`ExportBackupJson`:** emite `schemaVersion: 10` con el array `instrumentXraySnapshots[]` actualizado (`scope`, `vehicleId`, `yahooTicker` nullable, `assetAllocationSource`, `sectorWeightsSource`, `topHoldings` hasta `50` con `source` y `yahooWeightBps`, `fetchedAt` nullable).
- **Retrocompatibilidad `v1`–`v9` en `PreviewBackupImport` e `ImportBackupJson`:**
  - Backups `v1`–`v5`: `instrumentXraySnapshots = []`.
  - Backups `v6`–`v9`: valida con esquema v6–v9 y normaliza en importación: rellena `assetAllocationSource = "yahoo"`, `sectorWeightsSource = "yahoo"`, `holding.source = "yahoo"`, y **promueve automáticamente** cualquier snapshot `scope = "analysis"` cuyo `analysisInstrument` tenga `linkedVehicleId !== null` a `scope = "vehicle"` (`vehicleId = linkedVehicleId`, `analysisInstrumentId = null`).
- **`BackupIntegrityValidator`:** valida XOR estricta de `scope` (`vehicle` / `analysis` / `watchlist`), existencia de `vehicleId` en `data.vehicles`, `<= 50` holdings por snapshot y rangos `bps`.
- **`LoadDemoData`:** añade un ejemplo híbrido realista en el escenario demo (p. ej. un fondo UCITS con posiciones manuales + sectores manuales, un ETF híbrido con posición editada y una acción directa al 100%) para que `/portfolio/:id`, `/analysis` y Solapamiento luzcan completos de inmediato.
- **`CopyWatchlistToAnalysis`:** al copiar hacia un vehículo destino `targetVehicleId`, escribe el snapshot X-Ray en la clave canónica `(scope = "vehicle", vehicleId = targetVehicleId)` respetando la regla de frescura y sin destruir datos manuales si el vehículo destino ya tiene composición manual más reciente.

---

## 3. Contratos REST y Casos de Uso

| Método y Ruta | Caso de uso | Respuesta | Notas |
|---|---|---|---|
| `POST /api/market-data/yahoo/xray/preview` | `PreviewYahooXRay` | `200 JSON` | **Solo lectura** (cero escrituras en BD). Body `{ yahooTicker }`; devuelve desglose Yahoo normalizado + `coverageStatus` para precargar `VehicleDrawer` antes de crear/guardar el vehículo. |
| `GET /api/vehicles/:id/xray` | `GetInstrumentXRay` | `200 JSON` | 100 % local/offline; devuelve snapshot canónico `scope = "vehicle"`, `compositionOrigin`, `totalHoldingsWeightBps`, `hasWeightOverflow` y metadatos del vehículo (`404` si ajeno o inexistente). |
| `PUT /api/vehicles/:id/xray` | `SaveManualXRayComposition` | `200 JSON` | Persistencia atómica (`UnitOfWork`) de posiciones (`<= 50`, `Σ <= 100%`), reparto de activos (`Σ <= 100%`) y sectores (`Σ <= 100%`) para un vehículo (con o sin `yahooTicker`). |
| `PUT /api/instruments/:id/xray` | `SaveManualXRayComposition` | `200 JSON` | Resuelve al snapshot canónico del vehículo si `linkedVehicleId !== null`, o al snapshot `analysis` si es un índice. |
| `PUT /api/watchlist/:id/xray` | `SaveManualXRayComposition` | `200 JSON` | Persistencia manual/híbrida en Watchlist. |
| `GET /api/instruments/xray-known-holdings` | `ListKnownXRayHoldings` | `200 JSON` | 100 % local/offline; catálogo deduplicado `{ symbol, name, instrumentsCount }` construido desde todos los snapshots X-Ray del `userId` para autocompletado del editor. |
| `POST /api/market-data/yahoo/xray/refresh` | `RefreshInstrumentXRay` | `200 JSON` | Ampliado: acepta `scope: "vehicle" \| "analysis" \| "watchlist"` (o `targetId` / `instrumentId`) y `resetManual?: boolean` (defecto `false`, fusión no destructiva con `XRayCompositionMerger`). |
| `POST /api/market-data/yahoo/xray/refresh-batch` | `RefreshInstrumentXRayBatch` | `200 JSON` | Ampliado: resuelve target canónico por vehículo y aplica `XRayCompositionMerger` sin borrar datos manuales. |
| `POST /api/vehicles` / `PATCH /api/vehicles/:id` | `CreateVehicle` / `UpdateVehicle` | `201` / `200` | Aceptan `xrayComposition` opcional; si viene informado, guardan vehículo + snapshot `scope = "vehicle"` atómicamente en `UnitOfWork` (100 % offline). |
| `GET /api/instruments/xray-overlap` / `GET /api/watchlist/xray-overlap` | `GetXRayOverlap` | `200 JSON` | Resuelve snapshots canónicos, aplica `XRayHoldingMatcher`, expone origen híbrido, `vehicleId` y hasta `50` empresas combinadas (`totalHoldingsCount`). |

- **Seguridad OWASP:** todas las rutas nuevas/ampliadas exigen `sessionAuthMiddleware` (`c.get("userId")`), validación `Host`/`Origin` + `X-Cierre-Client: web`, `noStoreCacheMiddleware`, `bodyLimit` y validación estricta con Zod (`YahooTickerSchema` anti-SSRF en `preview`/`refresh`).

---

## 4. Escenarios funcionales y criterios de aceptación (Given / When / Then)

### Escenario 1 — Alta de vehículo nuevo precargando Yahoo Finance y complementando manualmente
- **Given** el usuario abre el drawer *Nuevo vehículo* en `/portfolio` e introduce un ETF/fondo con `yahooTicker = "VWCE.DE"`.
- **When** pulsa **«Obtener de Yahoo»** (llamando a `POST /api/market-data/yahoo/xray/preview`), revisa las 10 posiciones devueltas por Yahoo, añade 2 posiciones adicionales manualmente (`ASML Holding N.V. · ASML · 1,15%` y `Novo Nordisk A/S · NOVO-B.CO · 1,08%`) y pulsa **«Crear vehículo»**.
- **Then** el vehículo y su snapshot `scope = "vehicle"` se persisten **atómicamente** en `UnitOfWork` (sin volver a llamar a Yahoo en `POST /api/vehicles`), el snapshot queda con 12 posiciones (`10` `yahoo` + `2` `manual`), `compositionOrigin = "hybrid"`, y al entrar en `/portfolio/:id` se muestran inmediatamente en la tarjeta *Composición del vehículo (X-Ray)*.

### Escenario 2 — Alta de fondo UCITS europeo o plan de pensiones sin cobertura Yahoo (100 % manual, sin ticker)
- **Given** el usuario crea un vehículo tipo `fund` o `pension_plan` **sin** `yahooTicker` (o con un ticker cuyo `preview` devuelve `coverageStatus = "unavailable"`).
- **When** introduce manualmente 12 posiciones (fila a fila o mediante **Pegado rápido**) y opcionalmente rellena `Renta variable: 98,50%`, `Liquidez: 1,50%` y pesos sectoriales en la pestaña *Sectores y reparto*, y guarda.
- **Then** el snapshot se guarda con `yahooTicker = null`, `fetchedAt = null`, `assetAllocationSource = "manual"`, `sectorWeightsSource = "manual"`, `compositionOrigin = "manual"` y `coverageStatus = "full"` (o `"partial"` si omitió sectores/reparto). El vehículo aparece cubierto tanto en `/portfolio/:id` como en el Solapamiento X-Ray de `/analysis`.

### Escenario 3 — Acción individual con atajo «100% este valor»
- **Given** el usuario tiene una acción directa en Cartera (`ASML Holding N.V.`, `type = "stock"`, `yahooTicker = "ASML.AS"` o ISIN).
- **When** abre `Editar composición` y pulsa el botón rápido **«100% este valor»** y guarda.
- **Then** se registra una posición manual `{ name: "ASML Holding N.V.", symbol: "ASML.AS" (o sin sufijo editable), weightBps: 10000, source: "manual" }`; al consultar **Solapamiento (X-Ray)** en modo *Ponderado por Cartera*, su exposición directa a ASML se suma a la exposición indirecta a ASML dentro de sus fondos/ETFs.

### Escenario 4 — Fusión no destructiva al pulsar «Actualizar desde Yahoo» (individual y en lote)
- **Given** un vehículo tiene 10 posiciones `yahoo` (incluyendo `Microsoft Corp. MSFT` editada manualmente a `3,90%` con `source = "manual_override"` y `yahooWeightBps = 378`) más 4 posiciones `manual` adicionales (fuera del Top 10) y sectores editados manualmente (`sectorWeightsSource = "manual"`).
- **When** el usuario pulsa **«Actualizar desde Yahoo»** en `/portfolio/:id`, `/analysis/:id` o **«Actualizar X-Ray»** en lote desde *Solapamiento*, y Yahoo devuelve nuevos pesos (`Apple: 4,25%`, `Microsoft: 3,82%`, y una posición nueva `Eli Lilly: 1,20%`).
- **Then**:
  1. `Apple` (`yahoo`) se actualiza a `4,25%`.
  2. `Eli Lilly` se añade como `yahoo` (`1,20%`).
  3. `Microsoft` (`manual_override`) **mantiene su peso manual `3,90%`** y actualiza `yahooWeightBps = 382` (para poder restaurarla al valor más reciente).
  4. Las 4 posiciones `manual` se conservan intactas.
  5. Los sectores manuales (`sectorWeightsSource = "manual"`) **no se sobrescriben**.

### Escenario 5 — Restaurar una posición editada o restablecer toda la composición a Yahoo
- **Given** el usuario edita una posición `yahoo` (pasa a badge `Editado` con icono de restaurar mostrando el último valor Yahoo).
- **When** pulsa el icono **«Restaurar Yahoo (3,82%)»** en esa fila, la fila vuelve a `weightBps = 382` y `source = "yahoo"`.
- **And When** pulsa **«Restablecer a datos de Yahoo»** en el pie del drawer (previa confirmación), se ejecuta `refresh` con `resetManual: true` y el snapshot vuelve 100 % a los datos puros de Yahoo (borrando manuales y overrides).

### Escenario 6 — Exceso de suma (> 100,00%) tras fusión con Yahoo vs. bloqueo en guardado manual
- **Given** un vehículo tiene posiciones manuales que suman `75,00%`.
- **When** el usuario pulsa **«Actualizar desde Yahoo»** y Yahoo devuelve 10 posiciones no coincidentes que suman `32,00%` (total fusionado `107,00%`).
- **Then** la actualización **no falla ni borra datos**: persiste el snapshot fusionado marcando `hasWeightOverflow = true` (`totalHoldingsWeightBps = 10700`) y muestra un banner ámbar no bloqueante indicando que la suma supera el `100,00%`.
- **And When** el usuario abre `Editar composición` e intenta pulsar *Guardar composición* manteniendo `107,00%`, el guardado manual queda bloqueado (`400 VALIDATION_ERROR` + error inline) hasta ajustar los pesos a `≤ 100,00%`.

### Escenario 7 — Pegado rápido CSV / texto multilínea
- **Given** el usuario abre el panel **«Pegado rápido (CSV/texto)»** dentro del drawer de vehículo o del editor X-Ray.
- **When** pega 5 líneas mezclando formatos (`ASML; ASML Holding N.V.; 1,15%`, `Novo Nordisk A/S; 1,08%`, una cabecera `Nombre; Peso` y una línea inválida `SinPeso`).
- **Then** la vista previa muestra en vivo las líneas válidas detectadas, el peso añadido exacto y el error de la línea inválida sin bloquear las válidas (o permitiendo corregirla); al confirmar *Añadir como manuales*, se insertan sin duplicar posiciones ya existentes (si ya existía una por clave canónica, actualiza su peso marcándola manual/override).

### Escenario 8 — Autocompletado local y cruce secundario por nombre en Solapamiento
- **Given** un ETF de la cartera tiene `{ symbol: "AAPL", name: "Apple Inc.", weightBps: 412 }` desde Yahoo.
- **When** el usuario abre el editor de otro fondo y escribe `"App"` en *Posición*, el autocompletado sugiere `Apple Inc. (AAPL) · En 1 instrumento`.
- **And Even If** el usuario ignora el autocompletado y guarda `{ symbol: null, name: "Apple", weightBps: 350, source: "manual" }`, al abrir **Solapamiento (X-Ray)** `XRayHoldingMatcher` cruza `"apple"` unívocamente con `"AAPL"` y agrupa ambos vehículos bajo `Apple Inc. (AAPL)` con `instrumentsCount = 2`.

### Escenario 9 — Fuente única de verdad entre `/portfolio/:id`, `/analysis/:id` y Solapamiento
- **Given** un vehículo `V` está vinculado a un instrumento de Análisis `A` (`linkedVehicleId = V.id`).
- **When** el usuario edita la composición en `/portfolio/:id` (añadiendo 3 posiciones manuales).
- **Then** al navegar a `/analysis/:id` (pestaña *Radiografía X-Ray*) o a `/analysis` (pestaña *Solapamiento X-Ray*), los cambios se reflejan de inmediato sin sincronización manual; y si edita desde el acceso rápido en *Solapamiento*, `/portfolio/:id` muestra el mismo estado al instante.

### Escenario 10 — Vehículo de Cartera aún no dado de alta en `/analysis`
- **Given** el usuario crea un vehículo `V` en `/portfolio` con composición X-Ray (Yahoo o manual), pero todavía no lo ha añadido a `/analysis`.
- **When** entra en `/portfolio/:id`, visualiza y edita toda su composición normalmente.
- **And When** más adelante da de alta `V` en `/analysis` (`CreateAnalysisInstrument`), la pestaña *Radiografía (X-Ray)* y *Solapamiento* heredan automáticamente la composición ya guardada del vehículo `V`.

### Escenario 11 — Watchlist y `CopyWatchlistToAnalysis`
- **Given** el usuario edita manualmente la composición de un fondo en `/watchlist/:id` (guardando 15 posiciones y sectores manuales).
- **When** usa *Solapamiento (X-Ray)* en `/watchlist`, el fondo aparece cubierto con sus datos manuales; y cuando ejecuta **Copiar a Análisis** hacia un vehículo `V`, si `V` no tenía snapshot más reciente, copia el snapshot hacia `(scope = "vehicle", vehicleId = V.id)` conservando `source`, sectores y reparto.

### Escenario 12 — Backup JSON `schemaVersion: 10` y retrocompatibilidad `v1`–`v9`
- **Given** una cartera con snapshots `scope = "vehicle"` híbridos (30 posiciones, sectores manuales, `yahooTicker = null` en un fondo UCITS) y snapshots `watchlist`.
- **When** se exporta el backup JSON (`schemaVersion: 10`), se ejecuta `ResetAppData` (`BORRAR`) y se reimporta el backup en `UnitOfWork`, se recuperan exactamente las 30 posiciones con su `source` (`yahoo` / `manual` / `manual_override`), `yahooWeightBps`, `assetAllocationSource`, `sectorWeightsSource` y `fetchedAt` nullable.
- **And When** se importa un backup antiguo `schemaVersion: 6..9` que contiene snapshots `scope = "analysis"` de vehículos vinculados, `ImportBackupJson` los promueve atómicamente a `scope = "vehicle"` sin errores ni pérdida de datos.

---

## 5. Plan por sesiones acotadas (`S76`–`S81`)

### Sesión `S76` — Backend A1: Esquema `0011_*`, Entidad, Contratos Zod, Repositorio y Backup `v10` (~15 archivos)
- **Shared:**
  - `src/shared/contracts/enums.contract.ts`: añadir `XRaySnapshotScopeSchema` (`vehicle | analysis | watchlist`), `XRayHoldingSourceSchema` (`yahoo | manual | manual_override`), `XRayBlockSourceSchema` (`yahoo | manual`) y `XRayCompositionOriginSchema` (`empty | yahoo | manual | hybrid`).
  - `src/shared/contracts/xray.contract.ts`: elevar `MAX_XRAY_HOLDINGS = 50` y `MAX_XRAY_OVERLAP_COMBINED_HOLDINGS = 50`, ampliar `XRayHoldingSchema` (`source` default `"yahoo"`, `yahooWeightBps`), ampliar `InstrumentXRaySnapshotDtoSchema` (`scope`, `targetId`, `yahooTicker` nullable, `fetchedAt` nullable, `assetAllocationSource`, `sectorWeightsSource`, `compositionOrigin`, `totalHoldingsWeightBps`, `hasWeightOverflow`), añadir `SaveManualXRayCompositionInputSchema`, `PreviewYahooXRayInputSchema`, `PreviewYahooXRayResponseSchema`, `KnownXRayHoldingDtoSchema` y ampliar `RefreshInstrumentXRayInputSchema` (`resetManual`).
  - `src/shared/contracts/backup-v10.contract.ts` + actualizar `src/shared/contracts/backup.contract.ts` a `schemaVersion: 10` (retrocompatible `v1`–`v9`).
- **Domain:**
  - Actualizar `src/domain/entities/InstrumentXRaySnapshot.ts` (XOR de 3 scopes, `vehicleId`, `yahooTicker` nullable, `fetchedAt` nullable, `MAX_HOLDINGS = 50`, `source` y `yahooWeightBps`, `assetAllocationSource`, `sectorWeightsSource`).
  - Actualizar `src/domain/ports/repositories/enrichment.ports.ts` (soporte `XRaySnapshotScope`, `findByVehicleId`, `findByVehicleIds`).
  - Actualizar `src/domain/services/backup-validation/enrichment.validator.ts` (XOR 3 scopes, FK `vehicleId`, límite 50).
- **Infrastructure:**
  - Actualizar `src/infrastructure/persistence/drizzle/schema.ts` (`instrument_xray_snapshots`) y generar migración incremental `drizzle/0011_*.sql` con promoción SQL de snapshots `analysis` vinculados a `scope = 'vehicle'` (sin tocar `0000`–`0010`).
  - Actualizar `instrument-xray-snapshot.mapper.ts` y `DrizzleInstrumentXRaySnapshotRepository.ts`.
  - Actualizar `ExportBackupJson`, `PreviewBackupImport`, `ImportBackupJson` (normalización `v6`–`v9` → `v10`) y `backup-restore-mappers.ts`.
- **Tests:**
  - `src/domain/entities/__tests__/InstrumentXRaySnapshot.test.ts`
  - `src/infrastructure/persistence/drizzle/__tests__/DrizzleInstrumentXRaySnapshotRepository.test.ts` (SQLite `:memory:` `0000`–`0011`, promoción en migración, aislamiento `userId` y round-trip Backup `v9` → `v10`).

### Sesión `S77` — Backend A2: Motor Puro de Fusión, Matching por Nombre, Parser de Pegado y Overlap (~11 archivos)
- **Shared:**
  - Crear `src/shared/formatters/xray-holdings-paste.ts` (parser puro multilínea/CSV sin `parseFloat`, aritmética entera en `bps`) y exportar en `src/shared/formatters/index.ts`.
- **Domain (`src/domain/services/enrichment/`):**
  - Crear `XRayHoldingMatcher.ts` (clave primaria por ticker + resolución secundaria unívoca por nombre normalizado).
  - Crear `XRayCompositionMerger.ts` (fusión no destructiva Yahoo + manual, tracking `manual_override`/`yahooWeightBps`, preservación de bloques manuales de sectores/reparto, modo `resetManual: true` y cómputo de `compositionOrigin` / `hasWeightOverflow`).
  - Actualizar `XRayCoverageEvaluator.ts`, `xray-overlap-helpers.ts`, `xray-overlap-aggregation.ts` (techo `50`, `totalHoldingsCount`, `source` en `breakdown`) y `XRayOverlapCalculator.ts` (uso de `XRayHoldingMatcher` y metadatos `compositionOrigin` / `vehicleId` / `holdingsCount`).
- **Tests unitarios puros:**
  - `src/shared/formatters/__tests__/xray-holdings-paste.test.ts`
  - `src/domain/services/enrichment/__tests__/XRayHoldingMatcher.test.ts`
  - `src/domain/services/enrichment/__tests__/XRayCompositionMerger.test.ts`
  - Ampliar `XRayOverlapCalculator.test.ts` (matching sin ticker, > 15 holdings, `source` en breakdown).

### Sesión `S78` — Backend A3: Casos de Uso, Resolución Canónica, Vehículos Atómicos, Rutas REST y `sample-data` `v10` (~16 archivos)
- **Application:**
  - Crear `src/application/use-cases/enrichment/xray-canonical-target.helpers.ts` (resolución canónica `analysis` con `linkedVehicleId` → `vehicle`).
  - Crear `PreviewYahooXRay.ts` (solo lectura), `SaveManualXRayComposition.ts` (validación estricta `Σ <= 100%` y upsert atómico) y `ListKnownXRayHoldings.ts` (catálogo deduplicado local para autocompletado).
  - Actualizar `GetInstrumentXRay.ts`, `RefreshInstrumentXRay.ts`, `RefreshInstrumentXRayBatch.ts`, `GetXRayOverlap.ts`, `enrichment-dto.mapper.ts` y `copy-watchlist-snapshots.ts`.
  - Actualizar `CreateVehicle.ts` y `UpdateVehicle.ts` (+ `vehicles.contract.ts`) para aceptar `xrayComposition` opcional y persistirlo atómicamente en `UnitOfWork` sin llamadas de red.
  - Actualizar `src/domain/services/demo-data/` (`LoadDemoData`) con ejemplos híbridos/manuales.
- **Infrastructure & Scripts:**
  - Actualizar DI (`enrichment.module.ts` / `vehicles.module.ts` / `container.ts`) y rutas (`vehicles.routes.ts`, `instruments.routes.ts`, `watchlist.routes.ts`, `market-data.routes.ts`).
  - Actualizar incrementalmente `scripts/sample-data/` y `scripts/validate-test-backup-5y.ts` a `schemaVersion: 10`, regenerar y validar `synthetic-5y.backup.json`.
- **Tests integración SQLite `:memory:` (`0000`–`0011`):**
  - `src/infrastructure/http/__tests__/s78-xray-manual-composition.routes.test.ts` (preview solo lectura, CRUD composición en vehicle/analysis/watchlist, resolución canónica vehículo↔análisis, merge no destructivo en refresh/batch, overflow > 100%, `CreateVehicle` atómico, known-holdings y seguridad OWASP `401`/`403`/`400`/`404`).

### Sesión `S79` — Frontend B1: API Hooks y Drawer Reutilizable `XRayCompositionEditorDrawer` (~14 archivos)
- **API UI:**
  - Ampliar `src/ui/api/enrichment.api.ts` con `useVehicleXRay`, `usePreviewYahooXRay`, `useSaveManualXRayComposition`, `useKnownXRayHoldings` e invalidación cruzada (`vehicles`, `portfolio`, `instruments`, `watchlist`, `xray`, `xray-overlap`).
- **Componentes compartidos Nivel 2b (`src/ui/components/domain/historical/xray/editor/` — fiel a `40` y `41`):**
  - `useXRayCompositionEditor.ts` (estado de posiciones/sectores/reparto, suma en vivo, fusión desde Yahoo, restaurar fila, restablecer a Yahoo, atajo *100% este valor* y pegado rápido).
  - `XRayCompositionEditorDrawer.tsx` (`<DrawerShell>`, `640px`, pestañas segmentadas y pie sticky).
  - `XRayHoldingsEditorTab.tsx` + `XRayHoldingEditorRow.tsx` (autocompletado local de posiciones conocidas, badges `Yahoo` / `Editado` + botón restaurar / `Manual`).
  - `XRayHoldingsQuickPastePanel.tsx` (textarea + vista previa en vivo usando `parseXRayHoldingsPaste` + botón *Añadir como manuales*).
  - `XRaySectorsAndAllocationTab.tsx` (reparto 2×2 + barra apilada + 11 sectores GICS con suma en vivo).
  - `XRayOriginBadge.tsx` (badge reutilizable `Yahoo` / `Manual` / `Editado` / `Híbrido`).
- **Tests UI:**
  - `src/ui/components/domain/historical/xray/editor/__tests__/XRayCompositionEditorDrawer.test.tsx` (alta manual, autocompletado, pegado rápido, edición + restaurar Yahoo, validación > 100%, sectores/reparto y botón *100% este valor*).

### Sesión `S80` — Frontend B2: Cartera (`/portfolio` y `/portfolio/:id`) (~12 archivos)
- **Drawer de vehículo (`src/ui/features/portfolio/` — fiel a `38-vehicle-drawer-xray.png`):**
  - `VehicleXRaySection.tsx` (sección colapsable dentro de `VehicleDrawer`: botón *Obtener de Yahoo* vía `usePreviewYahooXRay`, enlace *Pegado rápido*, lista compacta editable, fila de alta inline con autocompletado y acordeón colapsado *Sectores y reparto*).
  - Conectar en `VehicleDrawer.tsx`, `vehicle-form.helpers.ts` y `usePortfolioActions` / `useVehicleDetailActions.ts` para enviar `xrayComposition` en `POST /api/vehicles` y `PATCH /api/vehicles/:id`.
- **Detalle de vehículo (`src/ui/features/portfolio/` — fiel a `39-vehicle-detail-xray.png`):**
  - `VehicleXRayCompositionCard.tsx` (cabecera con badge cobertura híbrida + `Actualizar desde Yahoo` + `Editar composición`, banda resumen 3 columnas, tabla `POSICIÓN | TICKER | ORIGEN | PESO` con toggle `Ver las N posiciones ↓`, aviso si `hasWeightOverflow`, estado vacío con CTA *Añadir composición manual* y host de `XRayCompositionEditorDrawer`).
  - Integrar en `VehicleDetailPage.tsx` entre `VehicleHistoryChart` y `VehicleValuationsTable`.
- **Tests UI:**
  - Ampliar `VehicleDrawer.test.tsx` (precarga Yahoo + añadir posición manual + submit).
  - `src/ui/features/portfolio/__tests__/VehicleXRayCompositionCard.test.tsx` y actualización de `VehicleDetailPage.test.tsx`.

### Sesión `S81` — Frontend B3: Radiografía y Solapamiento Híbrido en `/analysis` y `/watchlist`, `Doc-Sync` y E2E (~15 archivos)
- **Radiografía individual (`src/ui/components/domain/historical/xray/`):**
  - Actualizar `InstrumentXRayDetailView.tsx`, `InstrumentXRayTabPanel.tsx` y `XRayTopHoldingsTable.tsx`: botón `Editar composición` (también en estado vacío / `unavailable` de fondos UCITS), columna `Origen` (`Yahoo` / `Manual` / `Editado`), banner de `hasWeightOverflow`, título dinámico `Posiciones (N)` cuando haya > 10 y conexión a `XRayCompositionEditorDrawer`.
- **Solapamiento híbrido (`src/ui/components/domain/historical/xray/` — fiel a `42-xray-overlap-hybrid.png`):**
  - Crear `XRayOverlapCoverageStrip.tsx` (chips interactivos cubiertos `Yahoo` / `Híbrido (N)` / `Manual` con icono lápiz + excluidos en ámbar con `+ Añadir composición`, colapsable si hay muchos vehículos).
  - Actualizar `XRayOverlapTabPanel.tsx`, `XRayOverlapToolbar.tsx` (`(conserva manuales)`), `XRayOverlapHoldingsTable.tsx` (`Mostrando 10 de N`, toggle `Ver todas (N)` / `Mostrar las N posiciones ↓`, etiquetas `(Manual)` / `(Editado)` en desglose) y `useXRayOverlapController.ts` (estado del drawer editor).
- **`Doc-Sync` obligatorio:**
  - `docs/blueprint.md`: fila `Spec 24` (`S76`–`S81`) en §1, actualización de tabla `3.17` (`instrument_xray_snapshots`, `schemaVersion: 10`), nuevos enums en §4 y nuevos endpoints en §5.2.
  - `docs/architecture.md`: **ADR-18** (fuente única de verdad por vehículo en X-Ray, fusión no destructiva Yahoo + Manual, matching por nombre normalizado y Backup `v10`).
  - `docs/design/design.md`: capturas `38`–`42` en §5 y registro de `XRayCompositionEditorDrawer` / `VehicleXRayCompositionCard` en §8.2.
  - `README.md`: actualización del alcance de X-Ray híbrido.
- **Tests UI y Playwright E2E:**
  - Actualizar `InstrumentXRayDetailView.test.tsx` y `XRayOverlapTabPanel.test.tsx`.
  - Crear `e2e/xray-manual-composition.spec.ts` cubriendo: alta de vehículo con precarga Yahoo (`FakeMarketDataProvider`) + complemento manual, visualización y edición en `/portfolio/:id`, fusión no destructiva al pulsar *Actualizar desde Yahoo*, restauración de valor editado, pegado rápido en fondo UCITS sin ticker, solapamiento híbrido en `/analysis` (incluyendo matching sin ticker y acción al 100%) y round-trip Backup `v10`.

---

## 6. Puerta de calidad y verificación

- **Durante cada sesión (`S76`–`S81`):** TDD estricto (`Red → Green → Refactor`) ejecutando primero tests acotados (`pnpm test:run <ruta>`), respetando límites Clean Code (`≤ 350 L` prod, `≤ 150 L` `.tsx`, `complexity ≤ 15`, cero `eslint-disable`, cero `any`, cero `parseFloat` en dominio/formatters).
- **Integración real:** todos los casos de uso y rutas se prueban contra SQLite `:memory:` con migraciones Drizzle `0000`–`0011` reales y `FakeMarketDataProvider` determinista (cero llamadas de red en CI/tests).
- **Al cierre de cada sesión:** `pnpm verify` completo (`pnpm guardrails && pnpm lint && pnpm typecheck && pnpm test:run && pnpm build && pnpm test:e2e`).
