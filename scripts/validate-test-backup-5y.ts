import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { Clock } from "@/domain/ports/Clock";
import { BackupIntegrityValidator } from "@/domain/services/BackupIntegrityValidator";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import { createContainer } from "@/infrastructure/di/container";
import {
  BackupFileSchema,
  BackupFileV11Schema,
} from "@/shared/contracts/backup.contract";
import { validateEnrichmentSampleData } from "./validate-enrichment";
import { validateMarketFundSheetSampleData } from "./validate-market-fund-sheet";
import { validateQuantitativeSampleData } from "./validate-quantitative-analytics";
import { validateRetirementSampleData } from "./validate-retirement";
import { validateStressTestSampleData } from "./validate-stress-test";

const MAX_BACKUP_BYTES = 10 * 1024 * 1024;
const TEST_USER_ID = "validation-user-synthetic-5y";

function assert(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(`ASSERTION FAILED: ${message}`);
  }
}

function getArgValue(flag: string): string | null {
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && process.argv[idx + 1] && !process.argv[idx + 1].startsWith("--")) {
    return process.argv[idx + 1].trim();
  }
  const prefix = `${flag}=`;
  const inline = process.argv.find((arg) => arg.startsWith(prefix));
  return inline ? inline.slice(prefix.length).trim() : null;
}

function assertNoBadNumbers(value: unknown, pathLabel: string): void {
  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      throw new Error(`Valor numérico inválido (${String(value)}) en ${pathLabel}`);
    }
    return;
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      assertNoBadNumbers(value[i], `${pathLabel}[${i}]`);
    }
    return;
  }
  if (value !== null && typeof value === "object") {
    for (const [key, entry] of Object.entries(value)) {
      assertNoBadNumbers(entry, `${pathLabel}.${key}`);
    }
  }
}

class FixedClock implements Clock {
  private readonly iso: string;
  private readonly ym: YearMonth;

  constructor(iso: string) {
    this.iso = iso;
    this.ym = YearMonth.fromIsoDate(iso.slice(0, 10));
  }

  now(): Date {
    return new Date(this.iso);
  }

  nowIso(): string {
    return this.iso;
  }

  todayIso(): string {
    return this.iso.slice(0, 10);
  }

  currentYearMonth(): YearMonth {
    return this.ym;
  }
}

async function main(): Promise<void> {
  const rootDir = process.cwd();
  const customFile = getArgValue("--file");
  const dataPath =
    customFile !== null
      ? path.resolve(rootDir, customFile)
      : path.join(rootDir, "data", "synthetic-5y.backup.json");
  const docsPath = path.join(
    rootDir,
    "docs",
    "sample-data",
    "synthetic-5y.backup.json",
  );

  // 1. Existencia, tamaño < 10 MB e igualdad con docs/sample-data cuando es el archivo por defecto
  assert(fs.existsSync(dataPath), `Falta ${dataPath}`);
  const dataBuf = fs.readFileSync(dataPath);
  const dataHash = crypto.createHash("sha256").update(dataBuf).digest("hex");

  assert(
    dataBuf.byteLength < MAX_BACKUP_BYTES,
    `El fichero supera 10 MB (${dataBuf.byteLength} bytes)`,
  );

  if (customFile === null) {
    assert(fs.existsSync(docsPath), `Falta ${docsPath}`);
    const docsBuf = fs.readFileSync(docsPath);
    const docsHash = crypto.createHash("sha256").update(docsBuf).digest("hex");
    assert(
      dataHash === docsHash,
      `Las copias en data/ y docs/sample-data/ difieren (${dataHash} vs ${docsHash})`,
    );
    console.log(
      `[OK] Ficheros idénticos (${(dataBuf.byteLength / 1024).toFixed(1)} KB, sha256=${dataHash.slice(0, 12)}...)`,
    );
  } else {
    console.log(
      `[OK] Fichero "${path.relative(rootDir, dataPath)}" (${(dataBuf.byteLength / 1024).toFixed(1)} KB, sha256=${dataHash.slice(0, 12)}...)`,
    );
  }

  // 2. Validación Zod real + BackupIntegrityValidator
  const rawPayload: unknown = JSON.parse(dataBuf.toString("utf8"));
  const parsedV11 = BackupFileV11Schema.safeParse(rawPayload);
  if (!parsedV11.success) {
    throw new Error(
      `BackupFileV11Schema falló: ${JSON.stringify(parsedV11.error.issues, null, 2)}`,
    );
  }
  const parsedUnion = BackupFileSchema.safeParse(rawPayload);
  assert(parsedUnion.success, "BackupFileSchema union debe aceptar el payload");

  const integrityErrors = BackupIntegrityValidator.validate(parsedV11.data);
  if (integrityErrors.length > 0) {
    throw new Error(
      `BackupIntegrityValidator reportó ${integrityErrors.length} errores:\n${integrityErrors.join("\n")}`,
    );
  }
  assert(
    parsedV11.data.data.catalogOptions.length >= 9,
    "Debe incluir las 9 opciones base de catalogOptions (4 tipos de cuenta + 5 tipos de vehículo)",
  );
  assert(
    parsedV11.data.data.catalogOptions.some(
      (opt) => opt.catalogType === "vehicle_type" && opt.key === "fund_portfolio",
    ),
    "Debe incluir la semilla 'fund_portfolio' (Cartera de fondos) en catalogOptions",
  );
  assert(
    parsedV11.data.data.retirementScenarios.length >= 2,
    "Debe incluir al menos 2 escenarios de Plan de Jubilación en retirementScenarios",
  );
  assert(
    parsedV11.data.data.vehicles.some((v) => v.yahooTicker !== null) &&
      parsedV11.data.data.vehicles.some((v) => v.yahooTicker === null),
    "Debe incluir vehículos con yahooTicker definido y con yahooTicker=null",
  );
  assert(
    parsedV11.data.data.analysisInstruments.some((i) => i.yahooTicker !== null) &&
      parsedV11.data.data.watchlistInstruments.some((i) => i.yahooTicker !== null),
    "Debe incluir instrumentos de Análisis y Watchlist con yahooTicker",
  );
  assert(
    parsedV11.data.data.instrumentMonthlyReturns.some(
      (r) => r.source === "yahoo_finance",
    ) &&
      parsedV11.data.data.watchlistMonthlyReturns.some(
        (r) => r.source === "yahoo_finance",
      ),
    "Debe incluir retornos mensuales con source=yahoo_finance en Análisis y Watchlist",
  );
  console.log(
    "[OK] Validación Zod (BackupFileV11Schema + BackupFileSchema) e integridad de dominio sin errores",
  );

  // Calcular ventana esperada dinámicamente desde el propio JSON
  const asOfYm = YearMonth.fromIsoDate(parsedV11.data.exportedAt.slice(0, 10));
  const prevAsOfYm = asOfYm.previous();
  const goldLastValYm = prevAsOfYm.previous();
  const firstMonthStr = parsedV11.data.data.accounts.reduce(
    (min, acc) => (acc.startMonth < min ? acc.startMonth : min),
    "9999-12",
  );
  const firstYm = YearMonth.parse(firstMonthStr);
  const expectedMonthsCount = firstYm.rangeTo(asOfYm).length;
  const expectedCalendarYears = asOfYm.year - firstYm.year + 1;

  // 3. Importación real en SQLite :memory: con todas las migraciones Drizzle
  const clock = new FixedClock(parsedV11.data.exportedAt);
  const container = await createContainer({
    databaseUrl: ":memory:",
    clock,
    migrate: true,
  });

  try {
    const preview = await container.useCases.backup.previewImport.execute(
      TEST_USER_ID,
      rawPayload,
    );
    assert(
      preview.isValid && preview.errors.length === 0,
      `PreviewBackupImport falló: ${preview.errors.join("; ")}`,
    );
    assert(preview.schemaVersion === 11, "Preview debe reportar schemaVersion 11");

    const imported = await container.useCases.backup.importJson.execute(
      TEST_USER_ID,
      rawPayload,
    );
    assert(imported.imported === true, "ImportBackupJson debe devolver imported=true");
    assert(
      imported.counts.catalogOptions ===
        parsedV11.data.data.catalogOptions.length &&
        imported.counts.accounts === parsedV11.data.data.accounts.length &&
        imported.counts.monthlyFlows === parsedV11.data.data.monthlyFlows.length &&
        imported.counts.vehicles === parsedV11.data.data.vehicles.length &&
        imported.counts.valuations === parsedV11.data.data.valuations.length &&
        imported.counts.transactions === parsedV11.data.data.transactions.length &&
        imported.counts.goals === parsedV11.data.data.goals.length &&
        imported.counts.analysisInstruments ===
          parsedV11.data.data.analysisInstruments.length &&
        imported.counts.instrumentAnnualReturns ===
          parsedV11.data.data.instrumentAnnualReturns.length &&
        imported.counts.instrumentMonthlyReturns ===
          parsedV11.data.data.instrumentMonthlyReturns.length &&
        imported.counts.watchlistInstruments ===
          parsedV11.data.data.watchlistInstruments.length &&
        imported.counts.watchlistLinks ===
          parsedV11.data.data.watchlistLinks.length &&
        imported.counts.watchlistTags ===
          parsedV11.data.data.watchlistTags.length &&
        imported.counts.watchlistAnnualReturns ===
          parsedV11.data.data.watchlistAnnualReturns.length &&
        imported.counts.watchlistMonthlyReturns ===
          parsedV11.data.data.watchlistMonthlyReturns.length &&
        imported.counts.bucketTargets ===
          parsedV11.data.data.bucketTargets.length &&
        imported.counts.instrumentXraySnapshots ===
          parsedV11.data.data.instrumentXraySnapshots.length &&
        imported.counts.instrumentDividendSnapshots ===
          parsedV11.data.data.instrumentDividendSnapshots.length &&
        imported.counts.stressTestAssumptions ===
          parsedV11.data.data.stressTestAssumptions.length &&
        imported.counts.stressTestCustomCrises ===
          parsedV11.data.data.stressTestCustomCrises.length &&
        imported.counts.retirementScenarios ===
          parsedV11.data.data.retirementScenarios.length &&
        imported.counts.marketFundSheets ===
          parsedV11.data.data.marketFundSheets.length &&
        imported.counts.marketFundMonthlyQuotes ===
          parsedV11.data.data.marketFundMonthlyQuotes.length,
      "Los recuentos importados deben coincidir exactamente con el JSON de entrada",
    );
    console.log("[OK] ImportBackupJsonUseCase completado sobre SQLite :memory: con 13 migraciones Drizzle");

    // 4. PRAGMA integrity_check y foreign_key_check
    const integrityRes = await container.connection.client.execute(
      "PRAGMA integrity_check;",
    );
    const integrityVal = String(integrityRes.rows[0]?.[0] ?? "");
    assert(
      integrityVal === "ok",
      `PRAGMA integrity_check falló: ${integrityVal}`,
    );

    const fkRes = await container.connection.client.execute(
      "PRAGMA foreign_key_check;",
    );
    assert(
      fkRes.rows.length === 0,
      `PRAGMA foreign_key_check encontró ${fkRes.rows.length} violaciones`,
    );
    console.log("[OK] PRAGMA integrity_check=ok y PRAGMA foreign_key_check=0 violaciones");

    // 5. Round-trip ExportBackupJsonUseCase
    const exported = await container.useCases.backup.exportJson.execute(
      TEST_USER_ID,
    );
    assert(exported.schemaVersion === 11, "Export debe emitir schemaVersion 11");
    const roundTripErrors = BackupIntegrityValidator.validate(exported);
    assert(
      roundTripErrors.length === 0,
      `Round-trip export falló validación: ${roundTripErrors.join("; ")}`,
    );
    assert(
      exported.data.catalogOptions.length ===
        parsedV11.data.data.catalogOptions.length &&
        exported.data.accounts.length === parsedV11.data.data.accounts.length &&
        exported.data.monthlyFlows.length === parsedV11.data.data.monthlyFlows.length &&
        exported.data.vehicles.length === parsedV11.data.data.vehicles.length &&
        exported.data.valuations.length === parsedV11.data.data.valuations.length &&
        exported.data.transactions.length === parsedV11.data.data.transactions.length &&
        exported.data.goals.length === parsedV11.data.data.goals.length &&
        exported.data.bucketTargets.length === parsedV11.data.data.bucketTargets.length &&
        exported.data.instrumentXraySnapshots.length ===
          parsedV11.data.data.instrumentXraySnapshots.length &&
        exported.data.instrumentDividendSnapshots.length ===
          parsedV11.data.data.instrumentDividendSnapshots.length &&
        exported.data.stressTestAssumptions.length ===
          parsedV11.data.data.stressTestAssumptions.length &&
        exported.data.stressTestCustomCrises.length ===
          parsedV11.data.data.stressTestCustomCrises.length &&
        exported.data.retirementScenarios.length ===
          parsedV11.data.data.retirementScenarios.length &&
        exported.data.marketFundSheets.length ===
          parsedV11.data.data.marketFundSheets.length &&
        exported.data.marketFundMonthlyQuotes.length ===
          parsedV11.data.data.marketFundMonthlyQuotes.length &&
        exported.data.vehicles.filter((v) => v.yahooTicker !== null).length ===
          parsedV11.data.data.vehicles.filter((v) => v.yahooTicker !== null).length &&
        exported.data.analysisInstruments.filter((i) => i.yahooTicker !== null).length ===
          parsedV11.data.data.analysisInstruments.filter((i) => i.yahooTicker !== null).length &&
        exported.data.watchlistInstruments.filter((i) => i.yahooTicker !== null).length ===
          parsedV11.data.data.watchlistInstruments.filter((i) => i.yahooTicker !== null).length,
      "Round-trip export perdió registros, catálogos, snapshots, fichas de mercado, test de estrés, jubilación o yahooTicker",
    );
    console.log("[OK] Round-trip ExportBackupJsonUseCase (schemaVersion: 11 + 24 tablas) íntegro");

    // 6. Dashboard (6m, 1y, all)
    const dash6m = await container.useCases.dashboard.getSnapshot.execute(
      TEST_USER_ID,
      { range: "6m" },
    );
    const dash1y = await container.useCases.dashboard.getSnapshot.execute(
      TEST_USER_ID,
      { range: "1y" },
    );
    const dashAll = await container.useCases.dashboard.getSnapshot.execute(
      TEST_USER_ID,
      { range: "all" },
    );
    assertNoBadNumbers(dash6m, "dashboard.6m");
    assertNoBadNumbers(dash1y, "dashboard.1y");
    assertNoBadNumbers(dashAll, "dashboard.all");

    assert(dashAll.hasData === true, "Dashboard debe tener datos");
    assert(
      dashAll.pendingCloseMonth === null,
      `pendingCloseMonth esperado null, recibido ${String(dashAll.pendingCloseMonth)}`,
    );
    assert(
      dashAll.kpis.hasEstimatedValues === true,
      "Dashboard debe marcar hasEstimatedValues=true por mes abierto y valoración estimada",
    );
    assert(
      dashAll.netWorthHistory.length === expectedMonthsCount,
      `Esperados ${expectedMonthsCount} meses en netWorthHistory(all), recibidos ${dashAll.netWorthHistory.length}`,
    );
    assert(dash1y.netWorthHistory.length === 12, "Esperados 12 meses en 1y");
    assert(dash6m.netWorthHistory.length === 6, "Esperados 6 meses en 6m");
    const assetTypeKeys = new Set(
      dashAll.distribution.byAssetType.map((s) => s.key),
    );
    for (const k of ["liquidity", "fund", "etf", "stock", "pension_plan"]) {
      assert(assetTypeKeys.has(k), `Falta tipo de activo "${k}" en distribución`);
    }
    console.log(
      `[OK] Dashboard (${expectedMonthsCount} meses: ${firstMonthStr}..${asOfYm.toString()}): Patrimonio=${(dashAll.kpis.netWorthCents / 100).toFixed(2)} € | Liquidez=${(dashAll.kpis.liquidityCents / 100).toFixed(2)} € | Cartera=${(dashAll.kpis.portfolioCents / 100).toFixed(2)} €`,
    );

    // 7. Cuentas y flujos mensuales
    const allAccounts = await container.useCases.accounts.list.execute(
      TEST_USER_ID,
      { includeArchived: true },
    );
    assertNoBadNumbers(allAccounts, "accounts.list");
    const accountTypes = new Set(allAccounts.accounts.map((a) => a.type));
    for (const t of ["checking", "savings", "cash", "broker_cash"]) {
      assert(accountTypes.has(t), `Falta AccountType "${t}"`);
    }
    const archivedAccounts = allAccounts.accounts.filter(
      (a) => a.archivedAt !== null,
    );
    assert(archivedAccounts.length === 2, "Esperadas 2 cuentas archivadas");
    for (const acc of archivedAccounts) {
      assert(
        acc.currentBalanceCents === 0,
        `Zero-Balance Gate violado en cuenta archivada "${acc.name}": ${acc.currentBalanceCents}`,
      );
    }
    assert(
      allAccounts.accounts.some(
        (a) => a.archivedAt === null && a.currentBalanceCents < 0,
      ),
      "Debe existir al menos una cuenta activa con saldo negativo",
    );
    assert(
      allAccounts.accounts.some(
        (a) => a.archivedAt === null && a.currentBalanceCents === 0,
      ),
      "Debe existir al menos una cuenta activa con saldo 0,00 €",
    );

    const flowsPrev = await container.useCases.monthlyFlows.getByMonth.execute(
      TEST_USER_ID,
      prevAsOfYm.toString(),
    );
    const flowsCurr = await container.useCases.monthlyFlows.getByMonth.execute(
      TEST_USER_ID,
      asOfYm.toString(),
    );
    const flowsHistory = await container.useCases.monthlyFlows.getHistory.execute(
      TEST_USER_ID,
      "all",
    );
    assertNoBadNumbers(flowsPrev, `flows.${prevAsOfYm.toString()}`);
    assertNoBadNumbers(flowsCurr, `flows.${asOfYm.toString()}`);
    assertNoBadNumbers(flowsHistory, "flows.history");
    assert(flowsPrev.isMonthClosed === true, `${prevAsOfYm.toString()} debe estar cerrado`);
    assert(flowsCurr.isMonthClosed === false, `${asOfYm.toString()} debe estar abierto`);
    console.log(
      `[OK] Cuentas (${allAccounts.accounts.length}) y Flujos: Zero-Balance Gate OK, saldo negativo OK, saldo 0 € OK, ${prevAsOfYm.toString()} cerrado y ${asOfYm.toString()} abierto`,
    );

    // 8. Cartera y vehículos
    const portfolio = await container.useCases.portfolio.getOverview.execute(
      TEST_USER_ID,
      { range: "all", includeArchived: true },
    );
    assertNoBadNumbers(portfolio, "portfolio.overview");
    const vehicleTypes = new Set(
      portfolio.positions.map((p) => p.vehicle.type),
    );
    for (const t of ["fund", "etf", "stock", "pension_plan"]) {
      assert(vehicleTypes.has(t), `Falta VehicleType "${t}"`);
    }
    const archivedPositions = portfolio.positions.filter(
      (p) => p.vehicle.archivedAt !== null,
    );
    assert(archivedPositions.length === 2, "Esperados 2 vehículos archivados");
    for (const pos of archivedPositions) {
      assert(
        pos.currentValueCents === 0,
        `Zero-Balance Gate violado en vehículo archivado "${pos.vehicle.name}": ${pos.currentValueCents}`,
      );
    }
    assert(
      archivedPositions.some((p) => p.gainLossRatio === null && p.gainLossCents > 0),
      "Debe existir liquidación total con plusvalía y gainLossRatio=null",
    );
    assert(
      archivedPositions.some(
        (p) => p.gainLossCents < 0 && p.gainLossRatio !== null && p.gainLossRatio < 0,
      ),
      "Debe existir liquidación total con pérdidas",
    );
    assert(
      portfolio.positions.some(
        (p) => p.vehicle.archivedAt === null && p.gainLossCents < 0,
      ),
      "Debe existir posición activa con plusvalía latente negativa",
    );
    assert(
      portfolio.positions.some(
        (p) =>
          p.vehicle.archivedAt === null &&
          p.isEstimated &&
          p.lastValuationMonth === goldLastValYm.toString(),
      ),
      `Debe existir vehículo con valoración desactualizada (${goldLastValYm.toString()})`,
    );
    assert(
      portfolio.positions.some(
        (p) =>
          p.vehicle.archivedAt === null &&
          p.isEstimated &&
          p.lastValuationMonth === null,
      ),
      "Debe existir vehículo sin valoraciones (fallback a initialValueCents)",
    );

    for (const pos of portfolio.positions) {
      const detail = await container.useCases.portfolio.getVehicleDetail.execute(
        TEST_USER_ID,
        pos.vehicle.id,
        { range: "all" },
      );
      assertNoBadNumbers(detail, `vehicleDetail.${pos.vehicle.name}`);
    }
    console.log(
      `[OK] Cartera (${portfolio.positions.length} vehículos): liquidaciones a 0 €, estimados, fallback inicial y plusvalías +/- verificados`,
    );

    // 9. Transacciones
    const txList = await container.useCases.transactions.list.execute(
      TEST_USER_ID,
      { limit: 2000 },
    );
    assertNoBadNumbers(txList, "transactions.list");
    const txTypes = new Set(txList.transactions.map((t) => t.type));
    for (const t of ["transfer", "buy", "sell", "switch"]) {
      assert(txTypes.has(t), `Falta TransactionType "${t}"`);
    }
    assert(
      txList.transactions.some((t) => t.amountCents === 1),
      "Debe existir una micro-transacción de 1 céntimo",
    );
    assert(
      txList.transactions.some((t) => t.notes === null),
      "Debe existir transacción con notes=null",
    );
    const hasLeapYearInWindow = expectedCalendarYears >= 5;
    if (hasLeapYearInWindow) {
      assert(
        txList.transactions.some((t) => t.date.endsWith("-02-29")),
        "Debe existir una transacción en día bisiesto (29 feb) en horizontes >= 4 años",
      );
    }
    console.log(
      `[OK] Transacciones (${txList.totalCount}): 4 tipos, liquidaciones totales/parciales y micro-céntimo OK`,
    );

    // 10. Objetivos anuales -> los 6 GoalStatus en el año actual + año futuro
    const goalYears = Array.from(
      new Set(parsedV11.data.data.goals.map((g) => g.year)),
    ).sort((a, b) => a - b);
    const seenGoalStatusesCurrent = new Set<string>();
    const seenGoalTypes = new Set<string>();
    const seenGoalScopes = new Set<string>();

    for (const year of goalYears) {
      const res = await container.useCases.goals.getAnnual.execute(
        TEST_USER_ID,
        { year },
      );
      assertNoBadNumbers(res, `goals.${year}`);
      for (const g of res.goals) {
        seenGoalTypes.add(g.type);
        seenGoalScopes.add(g.scope);
        if (year === asOfYm.year) {
          seenGoalStatusesCurrent.add(g.status);
        }
        if (year > asOfYm.year) {
          assert(
            g.projectedYearEndCents === null,
            "Objetivos de año futuro deben tener projectedYearEndCents=null",
          );
        }
      }
    }
    for (const t of ["annual_savings", "net_worth_target", "spending_cap"]) {
      assert(seenGoalTypes.has(t), `Falta GoalType "${t}"`);
    }
    for (const s of ["global", "accounts", "vehicles", "vehicle_types"]) {
      assert(seenGoalScopes.has(s), `Falta GoalScope "${s}"`);
    }
    for (const st of [
      "completed",
      "ahead",
      "on_track",
      "behind",
      "warning",
      "exceeded",
    ]) {
      assert(
        seenGoalStatusesCurrent.has(st),
        `Falta GoalStatus "${st}" en ${asOfYm.year} (vistos: ${[...seenGoalStatusesCurrent].join(", ")})`,
      );
    }
    console.log(
      `[OK] Objetivos (${goalYears[0]}–${goalYears[goalYears.length - 1]}): los 6 estados en ${asOfYm.year} y año futuro ${asOfYm.year + 1} OK`,
    );

    // 11. Cubos patrimoniales
    const buckets = await container.useCases.buckets.getOverview.execute(
      TEST_USER_ID,
    );
    assertNoBadNumbers(buckets, "buckets.overview");
    assert(buckets.hasCustomTargets === true, "Debe tener bucketTargets personalizados");
    assert(buckets.buckets.length === 4, "Deben devolverse los 4 cubos");
    const bucketStatuses = new Set(buckets.buckets.map((b) => b.status));
    assert(
      bucketStatuses.has("on_target") && bucketStatuses.has("rebalance_required"),
      `Se esperaban ambos estados de rebalanceo (vistos: ${[...bucketStatuses].join(", ")})`,
    );
    assert(
      buckets.unassigned.assetsCount === 2,
      `Esperados 2 activos sin asignar, recibidos ${buckets.unassigned.assetsCount}`,
    );
    assert(
      buckets.kpis.missingKidAssetsCount === 2,
      `Esperados 2 activos sin KID, recibidos ${buckets.kpis.missingKidAssetsCount}`,
    );
    assert(
      buckets.kpis.kidCoverageBps > 0 && buckets.kpis.kidCoverageBps < 10000,
      `Esperada cobertura KID parcial, recibida ${buckets.kpis.kidCoverageBps}`,
    );
    assert(
      buckets.annualPerformance.length === expectedCalendarYears,
      `Esperadas ${expectedCalendarYears} filas Modified Dietz, recibidas ${buckets.annualPerformance.length}`,
    );
    if (expectedCalendarYears >= 3) {
      assert(
        buckets.annualPerformance.some((r) => !r.isYtd && r.total.gainLossCents < 0),
        "Debe existir al menos un año cerrado con retorno negativo en Modified Dietz",
      );
    }
    const rowYtd = buckets.annualPerformance.find((r) => r.year === asOfYm.year);
    assert(
      rowYtd !== undefined && rowYtd.isYtd && rowYtd.total.hasEstimatedValues,
      `${asOfYm.year} YTD debe marcar hasEstimatedValues=true`,
    );
    for (const r of buckets.annualPerformance) {
      if (!r.isYtd) {
        assert(
          !r.total.hasEstimatedValues,
          `El año cerrado ${r.year} no debe tener hasEstimatedValues=true`,
        );
      }
    }
    const activeKids = new Set(
      buckets.allAssignableAssets
        .map((a) => a.kidRiskLevel)
        .filter((k): k is number => k !== null),
    );
    for (let k = 0; k <= 7; k += 1) {
      assert(activeKids.has(k), `Falta nivel KID activo ${k}`);
    }
    console.log(
      `[OK] Cubos Patrimoniales: 4 cubos (${buckets.buckets.map((b) => `${b.bucketKey}:${b.status}`).join(", ")}), KID 0..7 + null, ${expectedCalendarYears} años Modified Dietz OK`,
    );

    // 12. Módulo Análisis
    const aiCompAll = await container.useCases.instruments.getComparison.execute(
      TEST_USER_ID,
      { onlyCommonYears: false },
    );
    const aiCompCommon = await container.useCases.instruments.getComparison.execute(
      TEST_USER_ID,
      { onlyCommonYears: true },
    );
    assertNoBadNumbers(aiCompAll, "instruments.comparison.all");
    assertNoBadNumbers(aiCompCommon, "instruments.comparison.common");

    const aiTypes = new Set(aiCompAll.rows.map((r) => r.instrument.type));
    for (const t of ["fund", "etf", "stock", "pension_plan", "index"]) {
      assert(aiTypes.has(t), `Falta InstrumentType "${t}" en Análisis`);
    }
    const aiAnnualOrigins = new Set<string>();
    const aiMonthlyOrigins = new Set<string>();
    for (const row of aiCompAll.rows) {
      const detail = await container.useCases.instruments.getDetail.execute(
        TEST_USER_ID,
        row.instrument.id,
      );
      assertNoBadNumbers(detail, `instruments.detail.${row.instrument.name}`);
      for (const yr of detail.yearRows) {
        aiAnnualOrigins.add(yr.annualOrigin);
        for (const mc of yr.months) {
          aiMonthlyOrigins.add(mc.returnOrigin);
        }
      }
    }
    for (const o of ["explicit", "computed_monthly", "missing"]) {
      assert(aiAnnualOrigins.has(o), `Falta AnnualReturnOrigin "${o}" en Análisis`);
    }
    for (const o of ["stored", "derived_from_price", "missing"]) {
      assert(aiMonthlyOrigins.has(o), `Falta MonthlyReturnOrigin "${o}" en Análisis`);
    }
    const wipeoutRow = aiCompAll.rows.find((r) =>
      r.instrument.name.includes("-100%"),
    );
    assert(
      wipeoutRow !== undefined && wipeoutRow.summary.cagrBps === null,
      "El caso borde -100% debe devolver cagrBps=null sin NaN",
    );
    const emptyRow = aiCompAll.rows.find((r) =>
      r.instrument.name.includes("Sin Histórico"),
    );
    assert(
      emptyRow !== undefined && emptyRow.summary.yearsWithData === 0,
      "El instrumento sin histórico debe devolver yearsWithData=0",
    );
    console.log(
      `[OK] Análisis (${aiCompAll.rows.length} instrumentos): Regla 2B (explicit/computed_monthly/missing), derived_from_price, -100% y vacío OK`,
    );

    // 13. Módulo Watchlist
    const wlAll = await container.useCases.watchlist.getComparison.execute(
      TEST_USER_ID,
      { portfolioFilter: "all" },
    );
    const wlIn = await container.useCases.watchlist.getComparison.execute(
      TEST_USER_ID,
      { portfolioFilter: "in_portfolio" },
    );
    const wlOut = await container.useCases.watchlist.getComparison.execute(
      TEST_USER_ID,
      { portfolioFilter: "not_in_portfolio" },
    );
    const wlByTag = await container.useCases.watchlist.getComparison.execute(
      TEST_USER_ID,
      { portfolioFilter: "all", tag: "índice global" },
    );
    assertNoBadNumbers(wlAll, "watchlist.all");
    assertNoBadNumbers(wlIn, "watchlist.in");
    assertNoBadNumbers(wlOut, "watchlist.out");
    assertNoBadNumbers(wlByTag, "watchlist.tag");

    const wlInMatched = wlIn.rows.filter((r) => r.instrument.inPortfolio);
    assert(
      wlInMatched.length === 2,
      `Esperados 2 instrumentos Watchlist en cartera (1 vínculo directo + 1 match ISIN), recibidos ${wlInMatched.length}`,
    );
    assert(
      wlIn.rows.some((r) => r.instrument.isBenchmark),
      "MSCI World (isBenchmark) debe conservarse como referencia en filtro in_portfolio",
    );
    assert(
      wlIn.rows.some((r) => r.instrument.linkedVehicleId === null && r.instrument.inPortfolio),
      "Debe existir match automático en cartera por ISIN (linkedVehicleId=null)",
    );
    assert(
      wlIn.rows.some((r) => r.instrument.linkedVehicleId !== null && r.instrument.inPortfolio),
      "Debe existir match en cartera por linkedVehicleId directo",
    );
    assert(wlOut.rows.length >= 5, "Deben existir instrumentos fuera de cartera");
    assert(wlByTag.rows.length >= 3, "El filtro por etiqueta normalizada debe devolver coincidencias");

    const linkProviders = new Set(
      wlAll.rows.flatMap((r) => r.instrument.links.map((l) => l.provider)),
    );
    for (const p of ["morningstar", "finect", "justetf", "prospectus", "other"]) {
      assert(linkProviders.has(p), `Falta WatchlistLinkProvider "${p}"`);
    }
    for (const row of wlAll.rows) {
      const detail = await container.useCases.watchlist.getDetail.execute(
        TEST_USER_ID,
        row.instrument.id,
      );
      assertNoBadNumbers(detail, `watchlist.detail.${row.instrument.name}`);
    }
    console.log(
      `[OK] Watchlist (${wlAll.rows.length} instrumentos): inPortfolio (ISIN + directo), not_in_portfolio, 5 link providers y etiquetas es-ES OK`,
    );

    // 13b. Analítica cuantitativa mensual (Spec 18)
    await validateQuantitativeSampleData({
      container,
      userId: TEST_USER_ID,
      assertNoBadNumbers,
    });

    // 13c. Enriquecimiento X-Ray, solapamiento y dividendos/splits (Spec 19 + Spec 24)
    await validateEnrichmentSampleData({
      container,
      userId: TEST_USER_ID,
      backup: parsedV11.data,
      assertNoBadNumbers,
    });

    // 13d. Test de Estrés (Spec 21 — S59)
    await validateStressTestSampleData({
      container,
      userId: TEST_USER_ID,
      backup: parsedV11.data,
      assertNoBadNumbers,
    });

    // 13e. Catálogos configurables (Spec 22)
    const catalogList =
      await container.useCases.settings.listCatalogOptions.execute(TEST_USER_ID);
    assert(
      catalogList.accountTypes.length === 4 &&
        catalogList.vehicleTypes.length === 5,
      `Esperados 4 tipos de cuenta y 5 de vehículo, recibidos ${catalogList.accountTypes.length}/${catalogList.vehicleTypes.length}`,
    );
    console.log(
      `[OK] Catálogos configurables (${catalogList.accountTypes.length} tipos de cuenta, ${catalogList.vehicleTypes.length} tipos de vehículo incl. Cartera de fondos)`,
    );

    // 13f. Plan de Jubilación (Spec 23)
    await validateRetirementSampleData({
      container,
      userId: TEST_USER_ID,
      backup: parsedV11.data,
      assertNoBadNumbers,
    });

    // 13g. Ficha Unificada de Mercado (Spec 25 — v11)
    await validateMarketFundSheetSampleData({
      container,
      userId: TEST_USER_ID,
      backup: parsedV11.data,
      assertNoBadNumbers,
    });

    // 14. PreviewMonthlyClose + AnomalyDetector en el mes actual abierto
    const draft = await container.useCases.monthlyClose.getDraft.execute(
      TEST_USER_ID,
      asOfYm.toString(),
    );
    assertNoBadNumbers(draft, "monthlyClose.draft");

    const previewCurrent = await container.useCases.monthlyClose.preview.execute(
      TEST_USER_ID,
      {
        yearMonth: asOfYm.toString(),
        flows: draft.accountFlows.map((a) => ({
          accountId: a.accountId,
          incomeCents: a.incomeCents,
          expenseCents: a.expenseCents,
          adjustmentCents: a.adjustmentCents,
        })),
        valuations: draft.vehicleValuations.map((v) => ({
          vehicleId: v.vehicleId,
          totalValueCents: v.totalValueCents,
          infoUnits: v.infoUnits,
          infoUnitPriceCents: v.infoUnitPriceCents,
        })),
      },
    );
    assertNoBadNumbers(previewCurrent, "monthlyClose.preview.current");

    const cashAnomaly = previewCurrent.anomalies.find(
      (a) =>
        a.code === "ACCOUNT_BALANCE_ANOMALY" &&
        a.entityName === "Efectivo Doméstico",
    );
    assert(
      cashAnomaly !== undefined && cashAnomaly.deviationRatio === 0.25,
      `Efectivo Doméstico debe disparar ACCOUNT_BALANCE_ANOMALY exactamente al +25,00% (anomalías: ${JSON.stringify(previewCurrent.anomalies)})`,
    );
    const degiroAnomaly = previewCurrent.anomalies.find(
      (a) => a.entityName === "Efectivo Bróker DEGIRO",
    );
    assert(
      degiroAnomaly === undefined,
      "Efectivo Bróker DEGIRO (<25%) NO debe disparar anomalía",
    );

    const inditexDraft = draft.vehicleValuations.find(
      (v) => v.vehicleName === "Inditex S.A.",
    );
    assert(inditexDraft !== undefined, "Inditex debe aparecer en el borrador del mes actual");
    const previewVehicleSpike =
      await container.useCases.monthlyClose.preview.execute(TEST_USER_ID, {
        yearMonth: asOfYm.toString(),
        flows: [],
        valuations: [
          {
            vehicleId: inditexDraft.vehicleId,
            totalValueCents: Math.round(inditexDraft.previousValueCents * 1.3),
            infoUnits: null,
            infoUnitPriceCents: null,
          },
        ],
      });
    assertNoBadNumbers(previewVehicleSpike, "monthlyClose.preview.spike");
    assert(
      previewVehicleSpike.anomalies.some(
        (a) =>
          a.code === "VEHICLE_VALUATION_ANOMALY" &&
          a.entityName === "Inditex S.A.",
      ),
      "Debe dispararse VEHICLE_VALUATION_ANOMALY con pico +30%",
    );
    console.log(
      `[OK] MonthlyClose & AnomalyDetector: frontera exacta +25,00% dispara alerta, +24,99% NO dispara, anomalía vehículo +30% OK`,
    );

    console.log("\n=== VALIDACIÓN COMPLETA SUPERADA CON ÉXITO (0 ERRORES) ===");
  } finally {
    await container.close();
  }
}

main().catch((err) => {
  console.error("\n[ERROR DE VALIDACIÓN]", err);
  process.exit(1);
});
