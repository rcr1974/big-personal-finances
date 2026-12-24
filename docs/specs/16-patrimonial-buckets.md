# Spec 16 — Cubos Patrimoniales, Rebalanceo, Rentabilidad Anual y Nivel KID (`S38`–`S40`)

> **Sesiones asignadas:**
> - `S38` (Parte A1 — Backend Esquema, `bucketKey` + `kidRiskLevel` en Cuentas/Vehículos, `bucket_targets` y Asignación Masiva): `feat(s38-spec16): esquema cubos patrimoniales, kid y objetivos de asignacion`
> - `S39` (Parte A2 — Backend Motor `BucketsCalculator`, API `/api/buckets`, Backup `schemaVersion: 4`, Reset y Demo): `feat(s39-spec16): motor cubos patrimoniales, rendimiento anual y backup v4`
> - `S40` (Parte B — Frontend `KidRiskSelector`, `/buckets`, Formularios Cuentas/Vehículos y E2E Playwright): `feat(s40-spec16): vista cubos patrimoniales, selector kid y e2e`
> **Referencias visuales (`S40`):** `docs/design/design.md` (secciones 2, 3, 4, 5, 6, 7 y 8) + `docs/design/screens/14-patrimonial-buckets.png`, `docs/design/screens/15-bucket-targets-drawer.png`, `docs/design/screens/16-bucket-assign-and-kid-drawer.png`.
>
> **Notas de alcance visual:**
> - `14-patrimonial-buckets.png` define la composición de `/buckets`: 4 KPIs superiores, tabla principal de los 4 cubos con filas expandibles (sub-tabla de cuentas y vehículos con badges de tipo y `KID`), **Gráfica 8** (`BarChart` agrupado Real vs. Objetivo con toggle `Porcentaje (%) | Importe (€)`) y tabla inferior de rentabilidad anual (`YTD` + histórico).
> - `15-bucket-targets-drawer.png` y `16-bucket-assign-and-kid-drawer.png` se implementan ambos con `<DrawerShell>` a altura completa de viewport (mismo patrón lateral que `13-watchlist-form-drawer.png`), cabecera y pie *sticky*.
> - El selector compacto de riesgo **`KidRiskSelector`** (botones segmentados `[0][1][2][3][4][5][6][7]` en estética calma: inactivos `#F8FAFC`/`#E2E8F0`, activo `#1E3A8A` texto blanco) se crea en **Nivel 2a (`src/ui/components/KidRiskSelector.tsx`)** para reutilizarlo de forma idéntica en `/accounts`, `/portfolio` y el drawer de asignación rápida de `/buckets`.

---

## 1. Objetivo y dependencias

- **Depende de:** `Spec 00` (seguridad OWASP, `AppShell`, componentes UI base), `Spec 01` (`Money`, `YearMonth`, `DomainError`, `Clock`, `UnitOfWork`), `Spec 02` (`accounts`), `Spec 03` (`vehicles`), `Spec 05` (`BalanceCalculator`), `Spec 06` (`PortfolioCalculator`), `Spec 09` (`DistributionCalculator`), `Spec 10` (`BackupIntegrityValidator`, `DemoDataBuilder`, `ResetAppData`), `Spec 11` (runtime único + Playwright E2E) y `Spec 15` (`Backup v3`).
- **Objetivo:** Entregar el módulo completo de **Cubos Patrimoniales y Nivel de Riesgo KID (`0–7`)** sobre las cuentas bancarias y vehículos de inversión reales del usuario:
  1. **Clasificación 1:1 en 4 cubos patrimoniales y nivel KID (`0–7`):**
     - Cada cuenta bancaria (`accounts`) y cada vehículo de inversión (`vehicles`) puede asociarse a uno de los **4 cubos fijos** y registrar su nivel de riesgo **KID (`0–7`)**, donde `0` representa liquidez/efectivo sin riesgo de mercado y `1–7` sigue la escala PRIIPs estándar.
     - En BD ambos campos son `NULL` por defecto para garantizar una migración sin fricción de datos existentes; en UI son opcionales en alta/edición y los activos pendientes aparecen claramente señalizados en `/buckets` con flujo de asignación rápida.
  2. **Objetivos y bandas de tolerancia absolutas configurables por cubo (`bucket_targets`):**
     - Cada cubo define su `% objetivo` (`target_bps`, suma exacta obligatoria `100,00%` = `10000 bps`) y su banda absoluta de tolerancia en puntos porcentuales (`tolerance_bps`, defecto `±5,00%` = `500 bps`).
     - La actualización de los 4 cubos es estrictamente atómica (`UnitOfWork`).
  3. **Panel de estado, rebalanceo y gráfica comparativa (`/buckets`):**
     - Tabla de estado de los 4 cubos (más fila informativa `Sin asignar` cuando existan activos activos con saldo positivo sin cubo): `Valor real`, `% real`, `Objetivo`, `Tolerancia`, `Desviación`, `Ajuste sugerido (€)`, `KID medio` y `Estado` (`En rango` / `Rebalancear`), con filas desplegables mostrando las cuentas y vehículos asignados.
     - **Gráfica 8 (Recharts):** barras agrupadas **Real vs. Objetivo** con conmutador `Porcentaje (%) | Importe (€)`.
  4. **Tabla de Beneficio / Pérdida del año en curso (`YTD`) e histórico anual:**
     - Desglosada por cubo + columna `Total patrimonio`, calculada en `BucketsCalculator` mediante **Modified Dietz mensual en aritmética entera (`BigInt`)** sobre las valoraciones, saldos y movimientos de capital reales en SQLite.
  5. **Backup JSON `schemaVersion: 4`, Demo, Reset y E2E:**
     - Evolución de exportación a `schemaVersion: 4` (16 tablas) con importación retrocompatible para `v1`, `v2`, `v3` y `v4`, datos demo enriquecidos con cubos/KID/objetivos, reset limpio y suite E2E `e2e/buckets.spec.ts`.
- **Fuera de alcance:** añadir nuevos tipos `deposit` a `AccountType`/`VehicleType`, rebalanceo automático o generación de órdenes de compraventa, multi-divisa (moneda única `EUR`), descarga automática del KID desde proveedores externos o mezcla con series históricas puras de `/analysis` y `/watchlist`.

---

## 2. Reglas de negocio e invariantes

1. **Catálogo cerrado de los 4 Cubos Patrimoniales (`PatrimonialBucket`) y defaults:**
   - Orden fijo e inmutable (`1` a `4`):
     1. `safety_liquidity` — **Cubo 1: Seguridad y liquidez** (*default: `1500 bps` / `15,00%`, tolerancia `500 bps` / `±5,00%`*)
     2. `defensive_income` — **Cubo 2: Renta defensiva y generación de renta** (*default: `3500 bps` / `35,00%`, tolerancia `500 bps` / `±5,00%`*)
     3. `liquid_growth` — **Cubo 3: Crecimiento líquido** (*default: `4000 bps` / `40,00%`, tolerancia `500 bps` / `±5,00%`*)
     4. `alternatives_illiquid` — **Cubo 4: Alternativos e ilíquidos** (*default: `1000 bps` / `10,00%`, tolerancia `500 bps` / `±5,00%`*)
   - Si el usuario aún no tiene filas en `bucket_targets`, `GetBucketsOverview` aplica estos 4 valores por defecto de forma determinista sin necesidad de escritura en un `GET`.
   - En `UpdateBucketTargets`: deben llegar exactamente los 4 `bucketKey` distintos; cada `targetBps` y `toleranceBps` debe ser entero en `0..10000`, y `Σ targetBps === 10000` (`ValidationError` `400` en caso contrario). Se persisten atómicamente en `unitOfWork.run(...)`.

2. **Nivel de riesgo KID (`0–7`) y asignación en `accounts` / `vehicles`:**
   - `bucketKey`: `PatrimonialBucket | null`.
   - `kidRiskLevel`: entero en `0..7` o `null` (`ValidationError` `400` si no es entero o sale de `0..7`).
   - Cambiar `bucketKey` o `kidRiskLevel` en una cuenta o vehículo es metadata de clasificación: **no altera saldos históricos, flujos ni valoraciones** y no dispara *Zero-Balance Gate*.
   - `BulkAssignBuckets` (`PATCH /api/buckets/assignments`) actualiza en una sola transacción `UnitOfWork` un lote de cuentas y/o vehículos pertenecientes al `userId` autenticado (`NotFoundError` `404` si algún ID no existe o no pertenece al `userId`, provocando rollback completo).

3. **Cálculo de estado actual de los cubos, desviación, ajuste sugerido y KID medio (`BucketsCalculator`):**
   - Mes de referencia: `asOfMonth = clock.currentYearMonth()` (coherente con `GetDashboardSnapshot`).
   - **Activos computables (misma regla que `DistributionCalculator`):**
     - Cuentas activas (`archivedAt === null`) con `closingBalanceCents > 0` (saldos negativos o `0 €` excluidos del denominador y del reparto de cubos).
     - Vehículos activos (`archivedAt === null`) con `currentValueCents > 0` (archivados y valor `0 €` excluidos).
   - **Denominador único:** `totalPositiveAssetsCents` = suma de los 4 cubos + `unassigned.valueCents`. Así, la suma de `% real` (4 cubos + `Sin asignar`) siempre cuadra al 100 % con el patrimonio positivo del Dashboard.
   - Para cada cubo `b`:
     - `actualBps`: si `totalPositiveAssetsCents > 0`, redondeo exacto *half-away-from-zero* en `BigInt`: `round(actualValueCents * 10000 / totalPositiveAssetsCents)`; si no, `0`.
     - `deviationBps = actualBps - targetBps` (en puntos básicos: `+1039` = `+10,39%`, `-1640` = `-16,40%`).
     - `targetValueCents = round(totalPositiveAssetsCents * targetBps / 10000)` en `BigInt`.
     - `suggestedAdjustmentCents = targetValueCents - actualValueCents` *(negativo = excedente a reducir; positivo = déficit a aportar)*.
     - `status`: si `totalPositiveAssetsCents > 0 && Math.abs(deviationBps) > toleranceBps` → `"rebalance_required"`; en otro caso → `"on_target"`.
     - `weightedKidHundredths`: sobre los activos positivos del cubo con `kidRiskLevel !== null`,
       `round(Σ(valueCents * kidRiskLevel * 100) / Σ(valueCents))` en `BigInt` (`null` si ningún activo del cubo tiene KID informado; ej. `382` se formatea como `3,82 / 7`).
     - `kidCoverageBps`: sobre los activos positivos del cubo, `round(coveredValueCents * 10000 / actualValueCents)` en `BigInt` (`0` si `actualValueCents === 0`).
   - **KPIs globales:**
     - `totalPositiveAssetsCents`, `activeAccountsCount`, `activeVehiclesCount`, `rebalanceRequiredCount` (`0..4`), `maxAbsDeviationBucketKey` + `maxAbsDeviationBps`, `weightedKidHundredths` + `kidCoverageBps` globales, `unassignedAssetsCount` + `unassignedValueCents`, `missingKidAssetsCount`, y `ytdReturnBps` + `ytdGainLossCents` (de la fila YTD del año en curso).

4. **Fórmula exacta de la tabla de Beneficio / Pérdida anual (`YTD` + histórico):**
   - Años cubiertos: desde `firstStartMonth.year` (el menor `startMonth` entre cuentas y vehículos) hasta `asOfMonth.year`, ordenados en **orden descendente** (primero el año en curso con `isYtd: true`, luego históricos completos).
   - Para un año `Y`: mes final `mEnd = isYtd ? asOfMonth : YearMonth(Y, 12)`, número de meses del periodo `M = mEnd.month` (`1..12`), y mes de referencia previo `mPrev = YearMonth(Y - 1, 12)`.
   - Para cada grupo `G` (cada uno de los 4 cubos, `unassigned` y `total`):
     - **Ganancia neta (`gainLossCents`):**
       - Para cada vehículo `v ∈ G`:
         $$\text{Gain}_v(Y) = V_{\text{end}, v} - V_{\text{start}, v} - F_{\text{net}, v}(Y)$$
         donde $V_{\text{start}, v}$ es su valor en `mPrev` (`0` si `v.startMonth` es posterior a `mPrev`), $V_{\text{end}, v}$ es su valor resuelto en `mEnd` (`PortfolioCalculator.resolveVehicleValueAtMonth`), y $F_{\text{net}, v}(Y)$ suma su `initialValueCents` (si `v.startMonth` pertenece al año `Y`) + compras/traspasos entrantes (`buy`/`switch` hacia `v`) − ventas/traspasos salientes (`sell`/`switch` desde `v`) en `Y-01..mEnd`.
       - Para cada cuenta `a ∈ G`: en el modelo de Cierre las variaciones de cuenta proceden exclusivamente de ingresos, gastos, traspasos y ajustes (flujos de efectivo, no plusvalías de mercado), por lo que su `Gain` es `0 €`, mientras que su saldo y flujos **sí computan en el capital base del cubo** (evitando distorsiones por nóminas o gastos domésticos).
     - **Capital base ponderado (Modified Dietz mensual en `BigInt`, escala `2 * M`):**
       - Saldo/valor inicial en `mPrev` (de cuentas y vehículos de `G` activos en `mPrev`, sumando saldos positivos): peso `2 * M`.
       - Capital inicial (`initialBalanceCents` / `initialValueCents`) de activos de `G` nacidos en el mes $m_{\text{start}} \in [1..M]$ del año `Y`: peso `2 * (M - m_start + 1)`.
       - Flujo neto de capital de cada mes $m \in [1..M]$ del año `Y` en los activos de `G` (transacciones de capital en vehículos y cuentas + ahorro/ajustes netos en cuentas de `G`): peso `2 * (M - m) + 1` (mitad de mes).
       - Si `weightedCapitalBaseScaled <= 0` → `returnBps = null` (`N/D`).
       - Si `weightedCapitalBaseScaled > 0` →
         $$\text{returnBps} = \text{roundHalfAwayFromZero}\left(\frac{\text{gainLossCents} \times 10000 \times 2M}{\text{weightedCapitalBaseScaled}}\right)$$
       - Cada celda expone `{ gainLossCents, returnBps, endingValueCents, hasEstimatedValues }`.

5. **Precisión numérica, `userId`, OWASP y cumplimiento de `scripts/check-guardrails.mjs`:**
   - **Cero columnas `REAL`, cero `parseFloat(` en `src/domain/`, cero `Date.now()` / `new Date()` en `domain/` y `application/`** (usar puerto `Clock`).
   - Todas las consultas filtran explícitamente por `user_id = userId` obtenido de `c.get("userId")` (`sessionAuthMiddleware`), bajo `secureHeaders`, validación de `Host`, `Origin` + `X-Cierre-Client: web` y `bodyLimit` (`1 MB`; `10 MB` en backup).
   - CSP `connect-src 'self'` intacta; cero peticiones externas.

6. **Backup JSON `schemaVersion: 4`, Demo y Reset (Spec 10):**
   - `ExportBackupJson` emite `schemaVersion: 4` incluyendo `bucketTargets` (16 tablas) más `bucketKey` y `kidRiskLevel` en `accounts` y `vehicles`.
   - `PreviewBackupImport` e `ImportBackupJson` soportan unión discriminada **`v1 | v2 | v3 | v4`**:
     - `v1`, `v2` y `v3`: importan cuentas y vehículos asignando `bucketKey = null` y `kidRiskLevel = null`, y dejan `bucket_targets` vacío (aplicándose defaults en lectura).
     - `v4`: valida `BackupBucketTargetSchema` (unicidad de `bucketKey`, 0 o 4 filas; si vienen filas, deben ser las 4 y sumar `targetBps === 10000`), `bucketKey` y `kidRiskLevel` (`0..7 | null`) en `BackupIntegrityValidator` y reemplaza las 16 tablas atómicamente en `UnitOfWork`.
   - `DataCountsSchema` incorpora `bucketTargets`.
   - `ResetAppData` borra también `bucket_targets` atómicamente (además de las 15 tablas existentes) y re-siembra `MSCI World` en Análisis y Watchlist.
   - `DemoDataBuilder` asigna `bucketKey` y `kidRiskLevel` realistas a todas las cuentas y vehículos demo y precarga las 4 filas de `bucket_targets` (`15% / 35% / 40% / 10%`, `±5,00%`) de modo que el escenario demo muestre cubos en rango y cubos con aviso de rebalanceo desde el primer instante.

---

## 3. Esquema SQLite y Contratos Compartidos

### 3.1 Cambios en `src/infrastructure/persistence/drizzle/schema.ts` (+ migración Drizzle `0005_*`)

1. **`accounts`:** añadir `bucketKey: text("bucket_key").$type<PatrimonialBucket>()` y `kidRiskLevel: integer("kid_risk_level")`.
2. **`vehicles`:** añadir `bucketKey: text("bucket_key").$type<PatrimonialBucket>()` y `kidRiskLevel: integer("kid_risk_level")`.
3. **Nueva tabla `bucket_targets`:**
   - `id: text("id").primaryKey()`
   - `userId: text("user_id").notNull().default("local-user")`
   - `bucketKey: text("bucket_key").$type<PatrimonialBucket>().notNull()`
   - `targetBps: integer("target_bps").notNull()`
   - `toleranceBps: integer("tolerance_bps").notNull()`
   - `updatedAt: text("updated_at").notNull()`
   - Índice único: `uniqueIndex("bucket_targets_user_bucket_idx").on(table.userId, table.bucketKey)`.

### 3.2 Ampliación de `src/shared/contracts/enums.contract.ts`

```ts
export const PatrimonialBucketSchema = z.enum([
  "safety_liquidity",
  "defensive_income",
  "liquid_growth",
  "alternatives_illiquid",
]);
export type PatrimonialBucket = z.infer<typeof PatrimonialBucketSchema>;

export const BucketRebalanceStatusSchema = z.enum([
  "on_target",
  "rebalance_required",
]);
export type BucketRebalanceStatus = z.infer<typeof BucketRebalanceStatusSchema>;
```

### 3.3 Nuevo contrato `src/shared/contracts/buckets.contract.ts`

```ts
import { z } from "zod";
import { CentsSchema, YearMonthSchema } from "./common.contract";
import {
  AccountTypeSchema,
  BucketRebalanceStatusSchema,
  PatrimonialBucketSchema,
  VehicleTypeSchema,
} from "./enums.contract";

export const KidRiskLevelSchema = z
  .number()
  .int("El nivel KID debe ser un número entero entre 0 y 7")
  .min(0, "El nivel KID mínimo es 0")
  .max(7, "El nivel KID máximo es 7");

export const BucketBpsSchema = z
  .number()
  .int("Debe expresarse en puntos básicos enteros")
  .min(0, "Mínimo 0,00%")
  .max(10000, "Máximo 100,00%");

export const SignedBpsSchema = z.number().int().min(-1000000).max(1000000);

export const WeightedKidHundredthsSchema = z.number().int().min(0).max(700);

export const BucketAssetItemSchema = z.object({
  assetKind: z.enum(["account", "vehicle"]),
  id: z.string().uuid(),
  name: z.string().min(1),
  institution: z.string().min(1),
  assetType: z.union([AccountTypeSchema, VehicleTypeSchema]),
  bucketKey: PatrimonialBucketSchema.nullable(),
  kidRiskLevel: KidRiskLevelSchema.nullable(),
  valueCents: CentsSchema,
  shareBps: BucketBpsSchema,
  isEstimated: z.boolean(),
});

export const BucketRowDtoSchema = z.object({
  bucketKey: PatrimonialBucketSchema,
  order: z.number().int().min(1).max(4),
  label: z.string().min(1),
  shortLabel: z.string().min(1),
  description: z.string().min(1),
  actualValueCents: CentsSchema,
  actualBps: BucketBpsSchema,
  targetBps: BucketBpsSchema,
  toleranceBps: BucketBpsSchema,
  deviationBps: SignedBpsSchema,
  targetValueCents: CentsSchema,
  suggestedAdjustmentCents: CentsSchema,
  status: BucketRebalanceStatusSchema,
  weightedKidHundredths: WeightedKidHundredthsSchema.nullable(),
  kidCoverageBps: BucketBpsSchema,
  assetsCount: z.number().int().min(0),
  assets: z.array(BucketAssetItemSchema),
});

export const UnassignedBucketSummarySchema = z.object({
  valueCents: CentsSchema,
  shareBps: BucketBpsSchema,
  assetsCount: z.number().int().min(0),
  assets: z.array(BucketAssetItemSchema),
});

export const BucketAnnualPerformanceCellSchema = z.object({
  gainLossCents: CentsSchema,
  returnBps: SignedBpsSchema.nullable(),
  endingValueCents: CentsSchema,
  hasEstimatedValues: z.boolean(),
});

export const BucketAnnualPerformanceRowSchema = z.object({
  year: z.number().int().min(2000).max(2100),
  isYtd: z.boolean(),
  asOfMonth: YearMonthSchema,
  byBucket: z.object({
    safety_liquidity: BucketAnnualPerformanceCellSchema,
    defensive_income: BucketAnnualPerformanceCellSchema,
    liquid_growth: BucketAnnualPerformanceCellSchema,
    alternatives_illiquid: BucketAnnualPerformanceCellSchema,
    unassigned: BucketAnnualPerformanceCellSchema,
  }),
  total: BucketAnnualPerformanceCellSchema,
});

export const BucketsOverviewResponseSchema = z.object({
  asOfMonth: YearMonthSchema,
  hasData: z.boolean(),
  hasCustomTargets: z.boolean(),
  kpis: z.object({
    totalPositiveAssetsCents: CentsSchema,
    activeAccountsCount: z.number().int().min(0),
    activeVehiclesCount: z.number().int().min(0),
    rebalanceRequiredCount: z.number().int().min(0).max(4),
    maxAbsDeviationBucketKey: PatrimonialBucketSchema.nullable(),
    maxAbsDeviationBps: SignedBpsSchema.nullable(),
    weightedKidHundredths: WeightedKidHundredthsSchema.nullable(),
    kidCoverageBps: BucketBpsSchema,
    unassignedAssetsCount: z.number().int().min(0),
    unassignedValueCents: CentsSchema,
    missingKidAssetsCount: z.number().int().min(0),
    ytdYear: z.number().int().min(2000).max(2100),
    ytdReturnBps: SignedBpsSchema.nullable(),
    ytdGainLossCents: CentsSchema,
  }),
  buckets: z.array(BucketRowDtoSchema).length(4),
  unassigned: UnassignedBucketSummarySchema,
  allAssignableAssets: z.array(BucketAssetItemSchema),
  annualPerformance: z.array(BucketAnnualPerformanceRowSchema),
});

export const BucketTargetInputItemSchema = z.object({
  bucketKey: PatrimonialBucketSchema,
  targetBps: BucketBpsSchema,
  toleranceBps: BucketBpsSchema,
});

export const UpdateBucketTargetsInputSchema = z
  .object({
    targets: z.array(BucketTargetInputItemSchema).length(4),
  })
  .superRefine((data, ctx) => {
    const keys = new Set(data.targets.map((item) => item.bucketKey));
    if (keys.size !== 4) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Deben especificarse exactamente los 4 cubos sin duplicados",
        path: ["targets"],
      });
    }
    const sum = data.targets.reduce((acc, item) => acc + item.targetBps, 0);
    if (sum !== 10000) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "La suma de los porcentajes objetivo debe ser exactamente 100,00%",
        path: ["targets"],
      });
    }
  });

export const UpdateBucketTargetsResponseSchema = z.object({
  targets: z.array(
    BucketTargetInputItemSchema.extend({
      updatedAt: z.string().datetime(),
    }),
  ),
});

export const BulkAssignBucketItemSchema = z
  .object({
    assetKind: z.enum(["account", "vehicle"]),
    id: z.string().uuid(),
    bucketKey: PatrimonialBucketSchema.nullable().optional(),
    kidRiskLevel: KidRiskLevelSchema.nullable().optional(),
  })
  .refine(
    (item) => item.bucketKey !== undefined || item.kidRiskLevel !== undefined,
    { message: "Debe indicar cubo o nivel KID para actualizar el activo" },
  );

export const BulkAssignBucketsInputSchema = z.object({
  assignments: z
    .array(BulkAssignBucketItemSchema)
    .min(1, "Debe incluir al menos un activo")
    .max(200, "Máximo 200 activos por operación"),
});

export const BulkAssignBucketsResponseSchema = z.object({
  updatedAccountsCount: z.number().int().min(0),
  updatedVehiclesCount: z.number().int().min(0),
});
```

### 3.4 Ampliación de contratos existentes

- **`accounts.contract.ts`:** añadir `bucketKey: PatrimonialBucketSchema.nullable()` y `kidRiskLevel: KidRiskLevelSchema.nullable()` en `AccountDtoSchema`, opcionales/nullable en `CreateAccountInputSchema` (default `null`) y `UpdateAccountInputSchema`.
- **`vehicles.contract.ts`:** añadir `bucketKey: PatrimonialBucketSchema.nullable()` y `kidRiskLevel: KidRiskLevelSchema.nullable()` en `VehicleDtoSchema`, opcionales/nullable en `CreateVehicleInputSchema` (default `null`) y `UpdateVehicleInputSchema`.
- **`backup.contract.ts` y `settings.contract.ts`:** añadir `BackupBucketTargetSchema`, `BackupAccountV4Schema`/`BackupVehicleV4Schema` (con `bucketKey` y `kidRiskLevel`), `BackupFileV4Schema` (`schemaVersion: z.literal(4)`), actualizar `BackupFileSchema` a `v1 | v2 | v3 | v4`, y añadir `bucketTargets: z.number().int().min(0)` en `DataCountsSchema`.

---

## 4. Plan por sesiones (`S38`–`S40`)

### Sesión `S38` — Backend A1: Esquema SQLite, Catálogos con Cubo/KID, `bucket_targets` y Asignación Masiva
- **Shared:** `enums.contract.ts` (`PatrimonialBucket`, `BucketRebalanceStatus`), `buckets.contract.ts` (`KidRiskLevelSchema`, DTOs e inputs), ampliación de `accounts.contract.ts` y `vehicles.contract.ts`.
- **Domain:** actualizar entidades `Account` y `Vehicle` con `bucketKey` y `kidRiskLevel`, crear entidad `BucketTarget`, añadir puerto `BucketTargetRepository` en `repositories.ts` y `TransactionalRepositories` (`UnitOfWork.ts`).
- **Infrastructure:** añadir `bucket_key` + `kid_risk_level` en `accounts` y `vehicles` y tabla `bucket_targets` en `schema.ts`, generar migración Drizzle `0005_*`, implementar `DrizzleBucketTargetRepository` y actualizar mappers/repositorios de `accounts` y `vehicles`.
- **Application + HTTP:** propagar `bucketKey` y `kidRiskLevel` en `CreateAccount`, `UpdateAccount`, `ListAccounts`, `CreateVehicle`, `UpdateVehicle`, `ListVehicles` (y `PortfolioCalculator.buildVehicleDto`); implementar `UpdateBucketTargets` y `BulkAssignBuckets` (`UnitOfWork`), registrar en `container.ts` y montar `PUT /api/buckets/targets` y `PATCH /api/buckets/assignments` en `buckets.routes.ts` + `server.ts`.

### Sesión `S39` — Backend A2: Motor `BucketsCalculator`, `GET /api/buckets`, Backup `schemaVersion: 4`, Demo y Reset
- **Domain:** implementar `BucketsCalculator` puro (`calculateOverview`: estado de los 4 cubos, `unassigned`, `deviationBps`, `suggestedAdjustmentCents`, `status`, `weightedKidHundredths`, `kidCoverageBps`, KPIs y tabla anual YTD + histórico Modified Dietz en `BigInt` sin `parseFloat`).
- **Application + HTTP:** implementar `GetBucketsOverview` y exponer `GET /api/buckets` en `buckets.routes.ts`.
- **Backup `v4`, Demo y Reset:** ampliar `backup.contract.ts`, `settings.contract.ts`, `BackupIntegrityValidator`, `DemoDataBuilder`, `ExportBackupJson`, `PreviewBackupImport`, `ImportBackupJson`, `LoadDemoData` y `ResetAppData` (soportando `v1`/`v2`/`v3`/`v4` y 16 tablas).
- **UI menor:** actualizar resumen de contadores en `SettingsPage` para incluir `Objetivos de cubos` (`bucketTargets`).

### Sesión `S40` — Frontend B + E2E: `KidRiskSelector`, `/buckets`, Formularios Cuentas/Vehículos y Playwright
- **Nivel 2a (`src/ui/components/`):** crear `KidRiskSelector.tsx` (selector segmentado accesible `0..7` con soporte opcional para limpiar selección, `aria-pressed` y estilo neutro/índigo `#1E3A8A`) y helper de formato `formatKidHundredths` en `src/shared/formatters/`.
- **Navegación y API:** añadir enlace **Cubos** (`/buckets`, icono `Layers`) en `AppShell.tsx` entre **Objetivos** y **Análisis**, registrar ruta `/buckets` en `App.tsx`, y crear `src/ui/api/buckets.api.ts` con invalidación cruzada (`buckets`, `accounts`, `vehicles`, `portfolio`).
- **Formularios existentes:** incorporar selector de **Cubo patrimonial** y `KidRiskSelector` en los drawers de alta/edición de `/accounts` y `/portfolio` (y badge discreto `KID` en sus listados).
- **Feature `src/ui/features/buckets/`:**
  - `BucketsPage.tsx` (`14-patrimonial-buckets.png`): cabecera (`Asignar activos` + `Editar objetivos`), banner `warning` cuando existan activos sin cubo o sin KID informado, 4 `KpiCard`s (`Patrimonio total`, `Estado de rebalanceo`, `Riesgo medio (KID)`, `Rentabilidad YTD`), y los 4 estados obligatorios (*Loading*, *Empty*, *Error* + Reintentar, *Validación Zod*).
  - `BucketsStatusTable.tsx`: tabla de los 4 cubos (+ fila `Sin asignar` cuando aplique), filas expandibles mostrando sub-tabla de cuentas y vehículos con badges de tipo y `KID`, columna `Ajuste sugerido`, `KID medio`, `Estado` (`En rango` / `Rebalancear`) y fila pie `Total patrimonio`.
  - `BucketsComparisonChart.tsx` (**Gráfica 8**): `BarChart` agrupado Recharts (`Real` vs `Objetivo`) con toggle segmentado `Porcentaje (%) | Importe (€)`, `<ChartCard>` y `<ChartTooltip>` con desviación y banda.
  - `BucketsAnnualPerformanceTable.tsx`: tabla **YTD** (pill azul) + años históricos por cubo y `Total patrimonio`, con `%` en verde/rojo/`N/D` y sublínea discreta de ganancia en `€`.
  - `BucketTargetsDrawer.tsx` (`15-bucket-targets-drawer.png`): `<DrawerShell>` con barra de suma en vivo (`100,00%`), barra segmentada de 4 colores, inputs `Objetivo (%)` y `Tolerancia (± pp)`, helper *«Rango sin alerta»* y botón `Restaurar sugeridos`.
  - `BulkAssignBucketsDrawer.tsx` (`16-bucket-assign-and-kid-drawer.png`): `<DrawerShell>` con filtros (`Todos | Sin asignar | Cuentas | Vehículos`), buscador, lista de activos con selector de cubo + `KidRiskSelector` y contador de cambios pendientes.
- **E2E (`e2e/buckets.spec.ts`):** flujo completo sobre build real: alta de cuenta y vehículo con Cubo y KID, comprobación de `/buckets` (cuadre con Dashboard, fila desplegable, Gráfica 8, tabla YTD/histórica), edición de objetivos (rechazo si suma ≠ 100%, guardado válido y cambio de estado `Rebalancear`/`En rango`), asignación rápida desde el drawer, persistencia tras recarga y roundtrip Backup JSON `schemaVersion: 4`.

---

## 5. Plan TDD

- **Unitarios (`shared/` + `domain/`):**
  - `UpdateBucketTargetsInputSchema`: acepta 4 cubos sumando `10000 bps`; rechaza duplicados, <4 cubos, suma ≠ `10000` y valores negativos o > `10000`.
  - `KidRiskLevelSchema`: acepta enteros `0..7`; rechaza `-1`, `8`, `3.5`.
  - `BucketsCalculator`:
    - Estado de los 4 cubos con las cifras de referencia (`127.626,92 €`, `93.482,91 €`, `262.259,84 €`, `19.265,10 €`), verificación exacta al céntimo y al `bps` de `% real`, `deviationBps`, `suggestedAdjustmentCents`, `status` y `weightedKidHundredths`.
    - Activos `Sin asignar` incluidos en denominador, saldos negativos y archivados excluidos, y `hasData: false` sin patrimonio positivo.
    - Rendimiento anual Modified Dietz en `BigInt`: vehículo con compra/venta a mitad de año, traspaso `switch` entre dos cubos distintos (neutro en Total, salida/entrada en cada cubo), cubo con solo cuentas bancarias (`0,00 €` / `0,00%` sin contar nómina como rentabilidad), año YTD parcial y años sin capital base (`N/D`).
  - `BackupIntegrityValidator`: retrocompatibilidad `v1`/`v2`/`v3`, validación estricta `v4` (`bucketTargets` suma `10000`, `kidRiskLevel` `0..7`).
- **Integración SQLite `:memory:` (con migraciones reales Drizzle):**
  - Alta y edición de cuentas y vehículos con `bucketKey` y `kidRiskLevel` (incluyendo limpieza a `null`).
  - `UpdateBucketTargets` (persistencia idempotente y rechazo `400` sin alterar estado previo).
  - `BulkAssignBuckets` (actualización combinada de cuentas y vehículos + rollback real ante ID inexistente `404`).
  - `GetBucketsOverview` extremo a extremo con `BalanceCalculator` + `PortfolioCalculator` verificando cuadre exacto contra `GetDashboardSnapshot`.
  - Backup `v1`/`v2`/`v3`/`v4` roundtrip, `LoadDemoData` y `ResetAppData`.
- **UI (Testing Library) + E2E (Playwright):**
  - `KidRiskSelector` (selección, deselección, accesibilidad teclado/ARIA).
  - `BucketsPage`, `BucketsStatusTable` (expansión de filas + fila `Sin asignar`), `BucketsComparisonChart` (toggle `%` / `€`), `BucketTargetsDrawer` (validación suma `100,00%` y `Restaurar sugeridos`), `BulkAssignBucketsDrawer` (filtros y guardado) y `e2e/buckets.spec.ts`.
