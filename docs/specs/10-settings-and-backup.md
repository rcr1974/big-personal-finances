# Spec 10 — Ajustes, Backup Portable JSON, Datos Demo y Reset (`S22`, `S23` y `S24`)

> **Sesiones asignadas:**
> - `S22` (Parte A1 — Backend Utilidades): `feat(s22-spec10): ajustes, exportacion backup json, datos demo y reset`
> - `S23` (Parte A2 — Backend Complejo #4): `feat(s23-spec10): previsualizacion e importacion atomica de backup json`
> - `S24` (Parte B — Frontend): `feat(s24-spec10): pantalla ajustes, flujo backup y confirmacion destructiva`
> **Referencia visual (`S24`):** `docs/design/design.md` (secciones 2, 3, 4 y 8) + `docs/design/screens/07-settings.png`.

---

## 1. Objetivo y dependencias

- **Depende de:** `Spec 00` a `Spec 09` (los 7 repositorios Drizzle reales y `DrizzleUnitOfWork` completamente operativos).
- **Objetivo:** Implementar la gestión de preferencias (`GetSettings`, `UpdateSettings`), la portabilidad local-first mediante backup JSON `schemaVersion: 1` (`ExportBackupJson`, `PreviewBackupImport`, `ImportBackupJson` con validación íntegra de claves foráneas y reemplazo atómico de las 7 tablas), el generador determinista de datos de demostración (`LoadDemoData`), el borrado total protegido (`ResetAppData`), la ampliación de `ConfirmDialog` con `confirmKeyword="BORRAR"` y la pantalla `/settings`.
- **Fuera de alcance de esta Spec:** Botón *"Apagar aplicación"* del sidebar, servidor único de producción y suite Playwright E2E (corresponden a la `Spec 11`).

---

## 2. Reglas de negocio e invariantes

1. **Aislamiento por usuario (`userId`):** Todas las lecturas, borrados masivos e inserciones filtran o inyectan explícitamente `userId`. Al importar un backup JSON, cualquier dato restaurado se vincula siempre al `userId` local activo (el JSON portable no depende de `userId` externos).
2. **Preferencias y valores por defecto (`GetSettings` / `UpdateSettings` — `S22`):**
   - Si no existe fila en `app_settings` para `userId`, `GetSettings` devuelve defaults sin fallar: `currency: "EUR"`, `anomalyThresholdPct: 25`, `anomalyAlertsEnabled: true`, `lastBackupAt: null`.
   - `anomalyThresholdPct`: entero entre `5` y `100` (inclusive).
   - `currency`: fija en `"EUR"` en MVP v1.0 (solo lectura).
3. **Exportación portable (`ExportBackupJson` — `S22`):**
   - Genera un JSON con `schemaVersion: 1`, `exportedAt: clock.nowIso()`, `appVersion` y el bloque `data` con las **7 colecciones completas** del usuario (`settings`, `accounts`, `monthlyFlows`, `vehicles`, `valuations`, `transactions`, `goals`), omitiendo `userId` para garantizar portabilidad.
   - Al exportar, actualiza `lastBackupAt = clock.nowIso()` en `app_settings` (creando la fila con defaults si aún no existía).
4. **Orden estricto por Claves Foráneas (`PRAGMA foreign_keys = ON`):**
   - **Orden obligatorio de borrado (hijos → padres):**
     1. `capital_transactions`
     2. `monthly_flows`
     3. `valuations`
     4. `annual_goals`
     5. `accounts`
     6. `vehicles`
   - **Orden obligatorio de inserción (padres → hijos):**
     1. `app_settings` (upsert)
     2. `accounts`
     3. `vehicles`
     4. `monthly_flows`
     5. `valuations`
     6. `capital_transactions`
     7. `annual_goals`
5. **Datos de demostración deterministas (`LoadDemoData` — `S22`):**
   - Ejecutado íntegramente dentro de `unitOfWork.run(async (repos) => ...)`: borra los datos previos del usuario en orden FK e inserta un escenario realista anclado en `clock.currentYearMonth()` (últimos 6 meses):
     - 3 cuentas activas (`checking`, `savings`, `broker_cash`),
     - 4 vehículos (`fund`, `etf`, `stock`, `pension_plan`),
     - 6 meses de `monthly_flows` (5 cerrados + mes actual abierto),
     - `valuations` coherentes para todos los vehículos,
     - `capital_transactions` cubriendo los 4 tipos (`transfer`, `buy`, `sell`, `switch`),
     - 3 objetivos en `annual_goals` (`annual_savings`, `net_worth_target`, `spending_cap`).
6. **Reset total (`ResetAppData` — `S22`):**
   - Ejecutado en `unitOfWork.run(...)`: borra las 6 tablas de datos del usuario en orden FK y restablece `app_settings` a sus valores por defecto (`anomalyThresholdPct: 25`, `anomalyAlertsEnabled: true`, `lastBackupAt: null`).
7. **Validación íntegra de backup (`BackupIntegrityValidator` — `S23`, 100% puro en `src/domain/services/`):**
   - Antes de aceptar cualquier importación, verifica:
     1. `schemaVersion === 1`.
     2. Cero IDs duplicados dentro de `accounts`, `vehicles`, `monthlyFlows`, `valuations`, `transactions` y `goals`.
     3. Cero claves únicas duplicadas: `(accountId, yearMonth)` en `monthlyFlows` y `(vehicleId, yearMonth)` en `valuations`.
     4. **Integridad referencial completa:**
        - Todo `monthlyFlow.accountId` existe en `data.accounts`.
        - Todo `valuation.vehicleId` existe en `data.vehicles`.
        - En cada `transaction`: los IDs no nulos (`sourceAccountId`, `targetAccountId`, `sourceVehicleId`, `targetVehicleId`) existen en `data.accounts` / `data.vehicles`, cumplen la matriz de participantes por `type` y `yearMonth === YearMonth.fromIsoDate(date)`.
        - En cada `goal`: si `scope === "accounts"` todos sus `scopeIds` existen en `data.accounts`; si `scope === "vehicles"` existen en `data.vehicles`; cumple matriz de compatibilidad `type × scope`.
     5. Todos los importes monetarios son enteros seguros en céntimos (`Money`).
8. **Previsualización e Importación atómica (`PreviewBackupImport` / `ImportBackupJson` — `S23`):**
   - `PreviewBackupImport`: **nunca escribe en SQLite**. Valida esquema + `BackupIntegrityValidator` y devuelve `isValid`, conteos del archivo vs. conteos actuales en BD y lista detallada de errores si los hubiera.
   - `ImportBackupJson`: vuelve a ejecutar la validación completa (nunca confía en que el cliente haya llamado a preview); si hay errores lanza `ValidationError` (`400`) con `details: { errors }`. Si es válido, ejecuta borrado (hijos → padres) e inserción (padres → hijos) dentro de un único `unitOfWork.run(...)`. Ante cualquier error en mitad del proceso, SQLite revierte el 100% de la transacción conservando intactos los datos anteriores.

---

## 3. Contratos compartidos (`src/shared/contracts/`)

### `src/shared/contracts/settings.contract.ts`
```ts
import { z } from "zod";

export const AppSettingsDtoSchema = z.object({
  currency: z.literal("EUR"),
  anomalyThresholdPct: z.number().int().min(5).max(100),
  anomalyAlertsEnabled: z.boolean(),
  lastBackupAt: z.string().datetime().nullable(),
  updatedAt: z.string().datetime(),
});

export type AppSettingsDto = z.infer<typeof AppSettingsDtoSchema>;

export const UpdateSettingsInputSchema = z
  .object({
    anomalyThresholdPct: z
      .number()
      .int("Debe ser un porcentaje entero")
      .min(5, "Mínimo 5%")
      .max(100, "Máximo 100%")
      .optional(),
    anomalyAlertsEnabled: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Debe proporcionar al menos un ajuste para actualizar",
  });

export type UpdateSettingsInput = z.infer<typeof UpdateSettingsInputSchema>;

export const DataCountsSchema = z.object({
  accounts: z.number().int().min(0),
  monthlyFlows: z.number().int().min(0),
  vehicles: z.number().int().min(0),
  valuations: z.number().int().min(0),
  transactions: z.number().int().min(0),
  goals: z.number().int().min(0),
});

export type DataCountsDto = z.infer<typeof DataCountsSchema>;

export const LoadDemoDataResponseSchema = z.object({
  loaded: z.literal(true),
  counts: DataCountsSchema,
});

export type LoadDemoDataResponseDto = z.infer<typeof LoadDemoDataResponseSchema>;

export const ResetAppDataResponseSchema = z.object({
  reset: z.literal(true),
});

export type ResetAppDataResponseDto = z.infer<typeof ResetAppDataResponseSchema>;
```

### `src/shared/contracts/backup.contract.ts`
```ts
import { z } from "zod";
import { CentsSchema, IsoDateSchema, YearMonthSchema } from "./common.contract";
import {
  AccountTypeSchema,
  GoalScopeSchema,
  GoalTypeSchema,
  TransactionTypeSchema,
  VehicleTypeSchema,
} from "./enums.contract";
import { DataCountsSchema } from "./settings.contract";
import { InfoUnitsSchema, NonNegativeCentsSchema } from "./vehicles.contract";

export const BackupSettingsSchema = z.object({
  currency: z.literal("EUR"),
  anomalyThresholdPct: z.number().int().min(5).max(100),
  anomalyAlertsEnabled: z.boolean(),
});

export const BackupAccountSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1).max(80),
  institution: z.string().min(1).max(80),
  type: AccountTypeSchema,
  initialBalanceCents: CentsSchema,
  startMonth: YearMonthSchema,
  archivedAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export const BackupMonthlyFlowSchema = z.object({
  id: z.string().uuid(),
  accountId: z.string().uuid(),
  yearMonth: YearMonthSchema,
  incomeCents: NonNegativeCentsSchema,
  expenseCents: NonNegativeCentsSchema,
  adjustmentCents: CentsSchema,
  isClosed: z.boolean(),
  updatedAt: z.string().datetime(),
});

export const BackupVehicleSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1).max(100),
  isinOrTicker: z.string().max(24).nullable(),
  type: VehicleTypeSchema,
  institution: z.string().min(1).max(80),
  initialValueCents: NonNegativeCentsSchema,
  startMonth: YearMonthSchema,
  infoUnits: InfoUnitsSchema.nullable(),
  infoUnitPriceCents: NonNegativeCentsSchema.nullable(),
  infoUpdatedAt: z.string().datetime().nullable(),
  archivedAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export const BackupValuationSchema = z.object({
  id: z.string().uuid(),
  vehicleId: z.string().uuid(),
  yearMonth: YearMonthSchema,
  totalValueCents: NonNegativeCentsSchema,
  infoUnits: InfoUnitsSchema.nullable(),
  infoUnitPriceCents: NonNegativeCentsSchema.nullable(),
  updatedAt: z.string().datetime(),
});

export const BackupTransactionSchema = z.object({
  id: z.string().uuid(),
  date: IsoDateSchema,
  yearMonth: YearMonthSchema,
  type: TransactionTypeSchema,
  sourceAccountId: z.string().uuid().nullable(),
  targetAccountId: z.string().uuid().nullable(),
  sourceVehicleId: z.string().uuid().nullable(),
  targetVehicleId: z.string().uuid().nullable(),
  amountCents: CentsSchema.min(1),
  isFullLiquidation: z.boolean(),
  notes: z.string().max(500).nullable(),
  createdAt: z.string().datetime(),
});

export const BackupGoalSchema = z.object({
  id: z.string().uuid(),
  year: z.number().int().min(2000).max(2100),
  name: z.string().min(1).max(100),
  type: GoalTypeSchema,
  scope: GoalScopeSchema,
  scopeIds: z.array(z.string()),
  targetCents: CentsSchema.min(1),
  priorAccumulatedCents: NonNegativeCentsSchema,
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export const BackupFileSchema = z.object({
  schemaVersion: z.literal(1),
  exportedAt: z.string().datetime(),
  appVersion: z.string().min(1),
  data: z.object({
    settings: BackupSettingsSchema,
    accounts: z.array(BackupAccountSchema),
    monthlyFlows: z.array(BackupMonthlyFlowSchema),
    vehicles: z.array(BackupVehicleSchema),
    valuations: z.array(BackupValuationSchema),
    transactions: z.array(BackupTransactionSchema),
    goals: z.array(BackupGoalSchema),
  }),
});

export type BackupFileDto = z.infer<typeof BackupFileSchema>;

export const PreviewBackupImportResponseSchema = z.object({
  isValid: z.boolean(),
  schemaVersion: z.number().int().nullable(),
  exportedAt: z.string().nullable(),
  incomingCounts: DataCountsSchema.nullable(),
  currentCounts: DataCountsSchema,
  errors: z.array(z.string()),
});

export type PreviewBackupImportResponseDto = z.infer<
  typeof PreviewBackupImportResponseSchema
>;

export const ImportBackupResponseSchema = z.object({
  imported: z.literal(true),
  counts: DataCountsSchema,
});

export type ImportBackupResponseDto = z.infer<typeof ImportBackupResponseSchema>;
```

---

## 4. Plan por capas hexagonales

### Parte A1 — Sesión `S22` (Backend Utilidades: Ajustes, Exportación, Demo y Reset)

#### 4.1 `src/domain/`
- `ports/repositories.ts`: Completar en los 7 repositorios los métodos necesarios para borrado e inserción masiva por `userId` (usados dentro de `UnitOfWork`):
  - `AppSettingsRepository`: `findByUser(userId)`, `upsert(settings)`.
  - En los otros 6 repositorios (`Account`, `MonthlyFlow`, `Vehicle`, `Valuation`, `CapitalTransaction`, `AnnualGoal`): `deleteAllByUser(userId): Promise<void>` y `insertMany(items): Promise<void>` (además de `countByUser(userId)`).
- `services/DemoDataBuilder.ts`: Constructor puro del escenario determinista (recibe `userId` y `Clock`, devuelve las colecciones válidas listas para insertar sin I/O).

#### 4.2 `src/application/use-cases/settings/` (5 casos de uso en `S22`)
1. `GetSettings.ts`: Lee `app_settings` o devuelve defaults con `updatedAt: clock.nowIso()`.
2. `UpdateSettings.ts`: Valida rango `5..100`, hace `upsert` preservando `lastBackupAt` y devuelve `AppSettingsDto`.
3. `ExportBackupJson.ts`: Lee las 7 tablas del usuario, construye `BackupFileDto` (`schemaVersion: 1`), actualiza `lastBackupAt = clock.nowIso()` en `app_settings` y devuelve el payload.
4. `LoadDemoData.ts`: Genera escenario con `DemoDataBuilder` y dentro de `unitOfWork.run(async (repos) => ...)` borra las 6 tablas en orden FK e inserta el escenario completo.
5. `ResetAppData.ts`: Dentro de `unitOfWork.run(async (repos) => ...)` borra las 6 tablas en orden FK y restablece `app_settings` a valores por defecto.

#### 4.3 `src/infrastructure/` (en `S22`)
- Completar `DrizzleAppSettingsRepository.ts` (`upsert`) y añadir `deleteAllByUser` / `insertMany` en los 6 repositorios Drizzle existentes (asegurando el filtro `user_id` en todos).
- Confirmar que `DrizzleUnitOfWork` expone los 7 repositorios en `TransactionalRepositories`.
- `http/routes/settings.routes.ts`: montar:
  - `GET /api/settings` (`200`, `AppSettingsDtoSchema`)
  - `PATCH /api/settings` (`200`, `AppSettingsDtoSchema`)
  - `POST /api/settings/demo-data` (`200`, `LoadDemoDataResponseSchema`)
  - `POST /api/settings/reset` (`200`, `ResetAppDataResponseSchema`)
- `http/routes/backup.routes.ts`: montar `GET /api/backup/export` (`200`, `BackupFileSchema`).
- Registrar en `di/container.ts` y `http/server.ts`.

---

### Parte A2 — Sesión `S23` (Backend Complejo #4: `PreviewBackupImport` e `ImportBackupJson`)

#### 4.4 `src/domain/services/BackupIntegrityValidator.ts`
Servicio 100% puro (sin I/O) que recibe `BackupFileDto` y devuelve `errors: string[]` comprobando:
- Duplicados de `id` en cada colección.
- Unicidad de `(accountId, yearMonth)` en `monthlyFlows` y `(vehicleId, yearMonth)` en `valuations`.
- Existencia de todas las claves foráneas (`monthlyFlows.accountId`, `valuations.vehicleId`, `transactions.*AccountId/*VehicleId`, `goals.scopeIds`).
- Reglas de participantes en `transactions` y matriz de compatibilidad `type × scope` en `goals`.

#### 4.5 `src/application/use-cases/backup/` (2 casos de uso en `S23`)
1. `PreviewBackupImport.ts`:
   - Recibe `unknown` (JSON crudo), ejecuta `BackupFileSchema.safeParse(raw)` y si pasa, ejecuta `BackupIntegrityValidator.validate(parsed.data)`.
   - Consulta conteos actuales en BD del `userId` (`currentCounts`).
   - Devuelve `PreviewBackupImportResponseDto` **sin escribir nada en SQLite**.
2. `ImportBackupJson.ts`:
   - Revalida con `BackupFileSchema` + `BackupIntegrityValidator`. Si hay errores lanza `ValidationError` (`400`) con `details: { errors }`.
   - Dentro de `unitOfWork.run(async (repos) => ...)`:
     1. Borra las 6 colecciones del `userId` en orden estricto hijos → padres (`transactions`, `monthlyFlows`, `valuations`, `goals`, `accounts`, `vehicles`).
     2. Hace `upsert` de `settings` (con `lastBackupAt: null` o conservando la fecha de importación y `updatedAt: clock.nowIso()`) e inserta las 6 colecciones inyectando `userId` en orden padres → hijos (`accounts`, `vehicles`, `monthlyFlows`, `valuations`, `transactions`, `goals`).
   - Devuelve `ImportBackupResponseDto`.

#### 4.6 `src/infrastructure/` (en `S23`)
- Ampliar `http/routes/backup.routes.ts` con:
  - `POST /api/backup/preview` (`200`, `PreviewBackupImportResponseSchema`)
  - `POST /api/backup/import` (`200`, `ImportBackupResponseSchema`, o `400 VALIDATION_ERROR` si el backup es inválido)
  - **Límite de payload específico (`ADR-07`):** Aplicar `bodyLimit({ maxSize: 10 * 1024 * 1024 })` (`10 MB`) en `POST /api/backup/preview` y `POST /api/backup/import` (excluyéndolas del límite global de `1 MB` de `Spec 00` para permitir backups con años de historial; si se superan `10 MB`, responder `413 PAYLOAD_TOO_LARGE` con `ApiErrorSchema`).
- Registrar ambos casos de uso en `di/container.ts`.

---

### Parte B — Sesión `S24` (Frontend conectado a la API real)

#### 1. Ampliación de componente compartido (`src/ui/components/ConfirmDialog.tsx`)
- Añadir prop opcional `confirmKeyword?: string` (ej. `"BORRAR"`).
- Cuando `confirmKeyword` está definido:
  - Muestra un input de texto con etiqueta *"Escribe `{confirmKeyword}` para confirmar"* y deshabilita el botón de confirmación hasta que el valor introducido coincida exactamente (`value.trim() === confirmKeyword`).
  - Limpia el input automáticamente al cerrar el diálogo.

#### 2. Ruta y Layout
- **Ruta:** `/settings` (`src/ui/features/settings/SettingsPage.tsx`).
- **Referencia visual:** `docs/design/design.md` (secciones 2, 3, 4 y 8) + `docs/design/screens/07-settings.png`.
- **Estructura en 3 tarjetas verticales (`max-w-4xl space-y-6`):**
  1. **Preferencias y Detector de Erratas (`PreferencesCard`):**
     - Moneda fija `EUR (€)` en campo solo lectura.
     - Switch *"Activar alertas de variación brusca en Cierre Mensual"* (`anomalyAlertsEnabled`).
     - Input numérico *"Umbral de variación (%)"* (`5`–`100`, deshabilitado visualmente si las alertas están apagadas) + botón *"Guardar preferencias"*.
  2. **Copia de Seguridad Portable JSON (`BackupCard`):**
     - Indicador de último backup (`lastBackupAt` formateado o *"Aún no has realizado ninguna copia"*).
     - Botón primario **"Exportar copia JSON"** → descarga `finanzas-backup-YYYY-MM-DD.json`.
     - Selector de archivo `.json` (**"Importar copia JSON"**) → lee el archivo con `FileReader`, llama automáticamente a `POST /api/backup/preview` y renderiza el panel de previsualización:
       - Si `isValid === false`: `InlineBanner` variante `error` listando los motivos exactos de `errors[]` y botón de importar deshabilitado.
       - Si `isValid === true`: tabla compacta comparando **Datos actuales vs. Datos del backup** (`accounts`, `vehicles`, `monthlyFlows`, `valuations`, `transactions`, `goals`) + botón **"Restaurar copia"** que abre `ConfirmDialog` (`variant="destructive"`) antes de ejecutar `POST /api/backup/import`.
  3. **Datos de Demostración y Zona de Peligro (`DangerZoneCard`):**
     - Bloque **Datos demo:** descripción clara + botón secundario **"Cargar datos de demostración"** → `ConfirmDialog` avisando que reemplazará los datos actuales.
     - Bloque **Zona de peligro** (borde sutil `border-negative/30`): botón destructivo **"Borrar todos los datos"** → `ConfirmDialog` con `variant="destructive"` y **`confirmKeyword="BORRAR"`**.

#### 3. Árbol de componentes (3 niveles)
- **Nivel 2a (`src/ui/components/`):** Actualizar `ConfirmDialog.tsx` con `confirmKeyword?: string`. Reutilizar `InlineBanner`, `DataTableCard` / tablas limpias y primitivos shadcn/ui.
- **Nivel 3 (`src/ui/features/settings/`):**
  - `SettingsPage.tsx`, `PreferencesCard.tsx`, `BackupCard.tsx`, `DangerZoneCard.tsx`.
- **Capa API (`src/ui/api/settings.api.ts`):**
  - `settingsKeys = { all: ["settings"] as const }`
  - Hooks: `useSettings()`, `useUpdateSettings()`, `useExportBackup()`, `usePreviewBackupImport()`, `useImportBackup()`, `useLoadDemoData()`, `useResetAppData()`.
  - **Invalidación global obligatoria:** Tras `useImportBackup`, `useLoadDemoData` y `useResetAppData`, invocar `queryClient.invalidateQueries()` (invalida toda la caché de la app: dashboard, cuentas, flujos, cartera, transacciones, objetivos y ajustes).

#### 4. Flujos de interacción y estado
1. **Guardar preferencias:** Editar umbral o switch → validar Zod → `PATCH /api/settings` → invalida `settingsKeys.all` + toast *"Preferencias guardadas"*.
2. **Exportar backup:** Pulsar *"Exportar copia JSON"* → `GET /api/backup/export` → genera `Blob` `application/json` y dispara descarga `finanzas-backup-YYYY-MM-DD.json` → invalida `settingsKeys.all` (actualiza `lastBackupAt`) + toast.
3. **Importar backup:** Seleccionar `.json` → si no es JSON sintácticamente válido, muestra error local inmediato sin llamar al servidor; si es JSON válido, llama a `POST /api/backup/preview` → muestra tabla comparativa o lista de errores → confirmar en `ConfirmDialog` → `POST /api/backup/import` → `queryClient.invalidateQueries()` + toast *"Copia restaurada correctamente"*.
4. **Cargar demo / Borrar todo:** Confirmación explícita (con `confirmKeyword="BORRAR"` en Reset) → ejecuta mutación → `queryClient.invalidateQueries()` + toast.

#### 5. Estados obligatorios de UI
- **Loading:** Skeletons en `PreferencesCard` al cargar `useSettings`; estados de carga en botones durante export, preview, import, demo y reset.
- **Empty:** Estado neutro *"Ningún archivo seleccionado"* en el bloque de importación y *"Sin copias registradas"* cuando `lastBackupAt === null`.
- **Error de API:** `InlineBanner` variante `error` con `error.message` y botón *"Reintentar"*.
- **Validación:** Validación Zod en umbral (`5..100`), error legible al subir un archivo que no sea JSON válido y bloqueo de botón en `ConfirmDialog` hasta teclear `"BORRAR"`.

---

## 5. Plan TDD obligatorio (Red → Green → Refactor)

### Sesión `S22` (Backend Utilidades — Vitest + SQLite `:memory:` con migraciones reales)
1. **Ciclo TDD 1 — `GetSettings` y `UpdateSettings` (`settings.use-cases.test.ts`):**
   - Sin fila previa devuelve defaults (`EUR`, `25`, `true`, `lastBackupAt: null`).
   - `UpdateSettings` rechaza `anomalyThresholdPct: 4` o `101` con `ValidationError`; actualiza correctamente y conserva `lastBackupAt`.
2. **Ciclo TDD 2 — `LoadDemoData`, `ExportBackupJson` y `ResetAppData` (`settings-data.use-cases.test.ts`):**
   - `LoadDemoData`: inserta el escenario completo en SQLite `:memory:` respetando todas las FKs; ejecutarlo dos veces seguidas es idempotente (borra primero sin violar FKs).
   - `ExportBackupJson`: genera payload que pasa `BackupFileSchema` con `schemaVersion: 1` y actualiza `lastBackupAt`.
   - `ResetAppData`: deja `0` filas en las 6 tablas de datos para `userId` (sin tocar filas de otro `userId` si existieran) y restablece `app_settings` a defaults.
3. **Ciclo TDD 3 — Rutas HTTP de `S22` (`settings.routes.test.ts`):**
   - `GET /api/settings`, `PATCH /api/settings`, `GET /api/backup/export`, `POST /api/settings/demo-data`, `POST /api/settings/reset` devolviendo `200` y contratos válidos.

### Sesión `S23` (Backend Complejo #4 — Vitest + SQLite `:memory:` con migraciones reales)
4. **Ciclo TDD 4 — `BackupIntegrityValidator` puro (`src/domain/services/__tests__/BackupIntegrityValidator.test.ts`):**
   - Acepta un backup válido completo (exportado desde `DemoDataBuilder`).
   - Detecta y reporta: `monthlyFlow` con `accountId` inexistente, `valuation` con `vehicleId` inexistente, `transaction` con cuenta/vehículo inexistente o matriz inválida, `goal` con `scopeIds` huérfanos e IDs o `(accountId, yearMonth)` duplicados.
5. **Ciclo TDD 5 — `PreviewBackupImport`, `ImportBackupJson` y Rollback obligatorio (`backup-import.use-cases.test.ts`):**
   - `PreviewBackupImport` con JSON válido devuelve `isValid: true`, `incomingCounts` y `currentCounts` sin modificar SQLite.
   - `PreviewBackupImport` con `schemaVersion: 2` o FK rota devuelve `isValid: false` y `errors.length > 0`.
   - **Round-trip completo:** `LoadDemoData` → `ExportBackupJson` → `ResetAppData` → `ImportBackupJson` → verificar que el snapshot de `GetDashboardSnapshot` antes del reset y después del import es **idéntico al céntimo**.
   - **Test obligatorio de Rollback real:** Con datos previos existentes en SQLite (p. ej. 2 cuentas y 2 vehículos), ejecutar `ImportBackupJson` forzando un fallo en el último paso dentro de `UnitOfWork` (ej. un `capital_transaction` que provoque error de clave foránea o fallo de inserción en SQLite a mitad de la restauración) → comprobar que SQLite revierte la transacción completa y las **2 cuentas y 2 vehículos originales siguen intactos**.
6. **Ciclo TDD 6 — Rutas HTTP de `S23` (`backup.routes.test.ts`):**
   - `POST /api/backup/preview` → `200` (`isValid: true` / `false`).
   - `POST /api/backup/import` válido → `200`; con FK rota → `400 VALIDATION_ERROR` sin alterar datos existentes.
   - **Límite de `10 MB`:** `POST /api/backup/preview` acepta payloads > `1 MB` (bajo `10 MB`) y rechaza payloads > `10 MB` con `413 PAYLOAD_TOO_LARGE` (`ApiErrorSchema`).

### Sesión `S24` (Frontend — Vitest + Testing Library)
7. **Ciclo TDD 7 — `ConfirmDialog` con `confirmKeyword` y `BackupCard` (`src/ui/features/settings/__tests__/`):**
   - `ConfirmDialog` con `confirmKeyword="BORRAR"`: botón de confirmación deshabilitado al abrir y al escribir `"borrar"` (minúsculas); se habilita únicamente al escribir `"BORRAR"` exacto y llama a `onConfirm`.
   - `BackupCard`: cuando la previsualización devuelve `isValid: false`, muestra los errores y mantiene deshabilitado el botón *"Restaurar copia"*; cuando devuelve `isValid: true`, muestra los conteos comparativos y habilita la restauración.

---

## 6. Criterio de aceptación (DoD)

### Cierre de Sesión `S22` (Commit 1: `feat(s22-spec10): ajustes, exportacion backup json, datos demo y reset`)
- [ ] Ciclo TDD completado en `GetSettings`, `UpdateSettings`, `ExportBackupJson`, `LoadDemoData` y `ResetAppData` sobre SQLite `:memory:`.
- [ ] `schemaVersion: 1`, `lastBackupAt` y orden de borrado/inserción por FK verificados en verde.
- [ ] `src/ui/` no modificado; `pnpm verify` pasa en verde sin patrones prohibidos.

### Cierre de Sesión `S23` (Commit 2: `feat(s23-spec10): previsualizacion e importacion atomica de backup json`)
- [ ] Ciclo TDD completado en `BackupIntegrityValidator`, `PreviewBackupImport`, `ImportBackupJson`, round-trip completo, límite `10 MB` y **test obligatorio de rollback real en `UnitOfWork`**.
- [ ] `src/ui/` no modificado; `pnpm verify` pasa en verde sin patrones prohibidos.

### Cierre de Sesión `S24` (Commit 3: `feat(s24-spec10): pantalla ajustes, flujo backup y confirmacion destructiva`)
- [ ] `ConfirmDialog` ampliado con `confirmKeyword` sin romper sus usos previos en Specs `02`–`08`.
- [ ] Pantalla `/settings` conectada a la API real, respetando `docs/design/design.md` y `docs/design/screens/07-settings.png`.
- [ ] Verificados manualmente en `pnpm dev`: editar umbral ±%, cargar datos demo y comprobar el Dashboard poblado, exportar JSON, resetear escribiendo `"BORRAR"`, importar el JSON descargado y comprobar que el patrimonio vuelve exacto al céntimo.
- [ ] `pnpm verify` pasa en verde sin patrones prohibidos.