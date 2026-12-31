import fs from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createInstrumentXRaySnapshot } from "@/domain/entities/InstrumentXRaySnapshot";
import { createVehicle } from "@/domain/entities/Vehicle";
import { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import { createContainer } from "@/infrastructure/di/container";
import {
  createDatabase,
  runMigrations,
  type DatabaseConnection,
} from "@/infrastructure/persistence/drizzle/client";
import { DrizzleInstrumentXRaySnapshotRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleInstrumentXRaySnapshotRepository";
import { DrizzleVehicleRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleVehicleRepository";
import { instrumentXraySnapshots } from "@/infrastructure/persistence/drizzle/schema";
import {
  BackupFileV11Schema,
  type BackupFileV9Dto,
} from "@/shared/contracts/backup.contract";

const USER_A = "user-s76-a";
const USER_B = "user-s76-b";
const NOW_ISO = "2026-12-30T10:00:00.000Z";
const LATER_ISO = "2026-12-30T12:00:00.000Z";

async function executeDrizzleSqlFile(
  connection: DatabaseConnection,
  filePath: string,
): Promise<void> {
  const rawSql = fs.readFileSync(filePath, "utf-8");
  const statements = rawSql
    .split("--> statement-breakpoint")
    .map((chunk) => chunk.trim())
    .filter((chunk) => chunk.length > 0);
  for (const statement of statements) {
    await connection.client.execute(statement);
  }
}

describe("DrizzleInstrumentXRaySnapshotRepository, migración 0011 y Backup v10 (Spec 24 — S76)", () => {
  let connection: DatabaseConnection;
  let vehicleRepo: DrizzleVehicleRepository;
  let xrayRepo: DrizzleInstrumentXRaySnapshotRepository;

  beforeEach(async () => {
    connection = await createDatabase(":memory:");
    await runMigrations(connection.db);
    vehicleRepo = new DrizzleVehicleRepository(connection.db);
    xrayRepo = new DrizzleInstrumentXRaySnapshotRepository(connection.db);
  });

  afterEach(async () => {
    await connection.close();
  });

  it("soporta scope='vehicle' 100% manual (50 holdings, ticker/fetchedAt nulos), findByVehicleId(s), aislamiento userId, índice único y ON DELETE CASCADE", async () => {
    const vehicleA = createVehicle({
      id: "11111111-1111-4111-8111-111111111111",
      userId: USER_A,
      name: "Fondo UCITS Europa Manual",
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 1_500_000,
      startMonth: "2025-01",
      nowIso: NOW_ISO,
    });
    const vehicleB = createVehicle({
      id: "22222222-2222-4222-8222-222222222222",
      userId: USER_B,
      name: "Vehículo Ajeno",
      type: "etf",
      institution: "DEGIRO",
      initialValueCents: 500_000,
      startMonth: "2025-01",
      nowIso: NOW_ISO,
    });
    await vehicleRepo.save(USER_A, vehicleA);
    await vehicleRepo.save(USER_B, vehicleB);

    const fiftyHoldings = Array.from({ length: 50 }, (_, idx) => ({
      symbol: idx % 2 === 0 ? `T${idx + 1}` : null,
      name: `Posición ${idx + 1}`,
      weightBps: 150,
      source: idx === 0 ? ("manual_override" as const) : ("manual" as const),
      yahooWeightBps: idx === 0 ? 140 : null,
    }));

    const manualSnap = createInstrumentXRaySnapshot({
      id: "33333333-3333-4333-8333-333333333333",
      userId: USER_A,
      scope: "vehicle",
      vehicleId: vehicleA.id,
      analysisInstrumentId: null,
      watchlistInstrumentId: null,
      yahooTicker: null,
      coverageStatus: "full",
      stockBps: 9800,
      bondBps: 0,
      cashBps: 200,
      otherBps: 0,
      assetAllocationSource: "manual",
      topHoldings: fiftyHoldings,
      sectorWeights: [{ sector: "technology", weightBps: 2800 }],
      sectorWeightsSource: "manual",
      fetchedAt: null,
      updatedAt: NOW_ISO,
    });
    await xrayRepo.upsert(USER_A, manualSnap);

    // Segundo upsert sobre el mismo vehicleId actualiza en sitio sin duplicar
    const updatedSnap = createInstrumentXRaySnapshot({
      ...manualSnap,
      id: "44444444-4444-4444-8444-444444444444",
      stockBps: 9700,
      cashBps: 300,
      updatedAt: LATER_ISO,
    });
    await xrayRepo.upsert(USER_A, updatedSnap);

    const snapB = createInstrumentXRaySnapshot({
      id: "55555555-5555-4555-8555-555555555555",
      userId: USER_B,
      scope: "vehicle",
      vehicleId: vehicleB.id,
      analysisInstrumentId: null,
      watchlistInstrumentId: null,
      yahooTicker: "VWCE.DE",
      coverageStatus: "partial",
      topHoldings: [{ symbol: "AAPL", name: "Apple Inc.", weightBps: 420 }],
      sectorWeights: [],
      fetchedAt: NOW_ISO,
      updatedAt: NOW_ISO,
    });
    await xrayRepo.upsert(USER_B, snapB);

    const loadedA = await xrayRepo.findByVehicleId(USER_A, vehicleA.id);
    expect(loadedA).not.toBeNull();
    expect(loadedA?.scope).toBe("vehicle");
    expect(loadedA?.yahooTicker).toBeNull();
    expect(loadedA?.fetchedAt).toBeNull();
    expect(loadedA?.stockBps).toBe(9700);
    expect(loadedA?.assetAllocationSource).toBe("manual");
    expect(loadedA?.sectorWeightsSource).toBe("manual");
    expect(loadedA?.topHoldings).toHaveLength(50);
    expect(
      loadedA?.topHoldings.find((h) => h.source === "manual_override")
        ?.yahooWeightBps,
    ).toBe(140);

    // Aislamiento de usuario en findByVehicleIds y findByScope
    const byIds = await xrayRepo.findByVehicleIds(USER_A, [
      vehicleA.id,
      vehicleB.id,
    ]);
    expect(byIds).toHaveLength(1);
    expect(byIds[0]?.vehicleId).toBe(vehicleA.id);
    expect(await xrayRepo.findByScope(USER_A, "vehicle")).toHaveLength(1);
    expect(await xrayRepo.findByVehicleId(USER_A, vehicleB.id)).toBeNull();

    // Índice único SQLite (user_id, vehicle_id) impide duplicado
    await expect(
      connection.db.insert(instrumentXraySnapshots).values({
        id: "dup-vehicle-snap",
        userId: USER_A,
        scope: "vehicle",
        vehicleId: vehicleA.id,
        analysisInstrumentId: null,
        watchlistInstrumentId: null,
        yahooTicker: null,
        coverageStatus: "partial",
        fetchedAt: null,
        updatedAt: LATER_ISO,
      }),
    ).rejects.toThrow();

    // Compatibilidad retroactiva al leer JSON legado sin source ni yahooWeightBps
    await connection.db
      .update(instrumentXraySnapshots)
      .set({
        topHoldingsJson: JSON.stringify([
          { symbol: "MSFT", name: "Microsoft Corp.", weightBps: 380 },
        ]),
      })
      .where(eq(instrumentXraySnapshots.vehicleId, vehicleA.id));
    const legacyLoaded = await xrayRepo.findByVehicleId(USER_A, vehicleA.id);
    expect(legacyLoaded?.topHoldings).toEqual([
      {
        symbol: "MSFT",
        name: "Microsoft Corp.",
        weightBps: 380,
        source: "yahoo",
        yahooWeightBps: null,
      },
    ]);

    // ON DELETE CASCADE al borrar vehículo (sin afectar a USER_B)
    await vehicleRepo.delete(USER_A, vehicleA.id);
    expect(await xrayRepo.findByVehicleId(USER_A, vehicleA.id)).toBeNull();
    expect(await xrayRepo.countByUser(USER_A)).toBe(0);
    expect(await xrayRepo.countByUser(USER_B)).toBe(1);
  });

  it("migración incremental 0000..0010 -> 0011 promueve snapshots analysis vinculados a scope='vehicle' y preserva índices y watchlist", async () => {
    const freshConn = await createDatabase(":memory:");
    try {
      const migrationsDir = path.resolve(process.cwd(), "drizzle");
      const sqlFiles = fs
        .readdirSync(migrationsDir)
        .filter((file) => file.endsWith(".sql"))
        .sort();
      const pre0011Files = sqlFiles.filter((file) => !file.startsWith("0011_"));
      const file0011 = sqlFiles.find((file) => file.startsWith("0011_"));
      expect(file0011).toBeDefined();

      // 1. Aplicar 0000..0010
      for (const file of pre0011Files) {
        await executeDrizzleSqlFile(freshConn, path.join(migrationsDir, file));
      }

      // 2. Sembrar datos previos a 0011: vehículo, instrumento vinculado, índice y watchlist + snapshots
      const vehId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1";
      const aiLinkedId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1";
      const aiIndexId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2";
      const wlId = "cccccccc-cccc-4ccc-8ccc-ccccccccccc1";

      await freshConn.client.execute({
        sql: `INSERT INTO vehicles (id, user_id, name, type, institution, initial_value_cents, start_month, created_at, updated_at)
              VALUES (?, ?, 'VWCE Cartera', 'etf', 'DEGIRO', 1000000, '2025-01', ?, ?)`,
        args: [vehId, USER_A, NOW_ISO, NOW_ISO],
      });
      await freshConn.client.execute({
        sql: `INSERT INTO analysis_instruments (id, user_id, name, type, linked_vehicle_id, is_benchmark, created_at, updated_at)
              VALUES (?, ?, 'VWCE Análisis', 'etf', ?, 0, ?, ?)`,
        args: [aiLinkedId, USER_A, vehId, NOW_ISO, NOW_ISO],
      });
      await freshConn.client.execute({
        sql: `INSERT INTO analysis_instruments (id, user_id, name, type, linked_vehicle_id, is_benchmark, created_at, updated_at)
              VALUES (?, ?, 'MSCI World Índice', 'index', NULL, 1, ?, ?)`,
        args: [aiIndexId, USER_A, NOW_ISO, NOW_ISO],
      });
      await freshConn.client.execute({
        sql: `INSERT INTO watchlist_instruments (id, user_id, name, type, is_benchmark, created_at, updated_at)
              VALUES (?, ?, 'VUSA Watchlist', 'etf', 0, ?, ?)`,
        args: [wlId, USER_A, NOW_ISO, NOW_ISO],
      });

      const legacyHoldingsJson = JSON.stringify([
        { symbol: "AAPL", name: "Apple Inc.", weightBps: 425 },
      ]);
      await freshConn.client.execute({
        sql: `INSERT INTO instrument_xray_snapshots
              (id, user_id, scope, analysis_instrument_id, watchlist_instrument_id, yahoo_ticker, coverage_status, stock_bps, top_holdings_json, sector_weights_json, fetched_at, updated_at)
              VALUES (?, ?, 'analysis', ?, NULL, 'VWCE.DE', 'full', 9900, ?, '[]', ?, ?)`,
        args: [
          "dddddddd-dddd-4ddd-8ddd-ddddddddddd1",
          USER_A,
          aiLinkedId,
          legacyHoldingsJson,
          NOW_ISO,
          NOW_ISO,
        ],
      });
      await freshConn.client.execute({
        sql: `INSERT INTO instrument_xray_snapshots
              (id, user_id, scope, analysis_instrument_id, watchlist_instrument_id, yahoo_ticker, coverage_status, stock_bps, top_holdings_json, sector_weights_json, fetched_at, updated_at)
              VALUES (?, ?, 'analysis', ?, NULL, 'URTH', 'partial', 10000, '[]', '[]', ?, ?)`,
        args: [
          "dddddddd-dddd-4ddd-8ddd-ddddddddddd2",
          USER_A,
          aiIndexId,
          NOW_ISO,
          NOW_ISO,
        ],
      });
      await freshConn.client.execute({
        sql: `INSERT INTO instrument_xray_snapshots
              (id, user_id, scope, analysis_instrument_id, watchlist_instrument_id, yahoo_ticker, coverage_status, stock_bps, top_holdings_json, sector_weights_json, fetched_at, updated_at)
              VALUES (?, ?, 'watchlist', NULL, ?, 'VUSA.AS', 'full', 9950, ?, '[]', ?, ?)`,
        args: [
          "dddddddd-dddd-4ddd-8ddd-ddddddddddd3",
          USER_A,
          wlId,
          legacyHoldingsJson,
          NOW_ISO,
          NOW_ISO,
        ],
      });

      // 3. Aplicar 0011_*.sql
      await executeDrizzleSqlFile(
        freshConn,
        path.join(migrationsDir, file0011!),
      );

      // 4. Verificar promoción y defaults con el repositorio real
      const migratedRepo = new DrizzleInstrumentXRaySnapshotRepository(
        freshConn.db,
      );

      const promotedVehicle = await migratedRepo.findByVehicleId(USER_A, vehId);
      expect(promotedVehicle).not.toBeNull();
      expect(promotedVehicle?.scope).toBe("vehicle");
      expect(promotedVehicle?.vehicleId).toBe(vehId);
      expect(promotedVehicle?.analysisInstrumentId).toBeNull();
      expect(promotedVehicle?.assetAllocationSource).toBe("yahoo");
      expect(promotedVehicle?.sectorWeightsSource).toBe("yahoo");
      expect(promotedVehicle?.topHoldings).toEqual([
        {
          symbol: "AAPL",
          name: "Apple Inc.",
          weightBps: 425,
          source: "yahoo",
          yahooWeightBps: null,
        },
      ]);

      // El análisis vinculado ya no tiene fila en scope='analysis'
      expect(
        await migratedRepo.findByScopeAndInstrumentId(
          USER_A,
          "analysis",
          aiLinkedId,
        ),
      ).toBeNull();

      // Índice y Watchlist permanecen intactos
      const indexSnap = await migratedRepo.findByScopeAndInstrumentId(
        USER_A,
        "analysis",
        aiIndexId,
      );
      expect(indexSnap?.scope).toBe("analysis");
      expect(indexSnap?.vehicleId).toBeNull();
      expect(indexSnap?.assetAllocationSource).toBe("yahoo");

      const wlSnap = await migratedRepo.findByScopeAndInstrumentId(
        USER_A,
        "watchlist",
        wlId,
      );
      expect(wlSnap?.scope).toBe("watchlist");
      expect(wlSnap?.vehicleId).toBeNull();
      expect(wlSnap?.sectorWeightsSource).toBe("yahoo");
    } finally {
      await freshConn.close();
    }
  });

  it("round-trip Backup v10 preserva snapshots vehicle 100% manuales y la importación v9 promueve snapshots analysis vinculados a scope='vehicle'", async () => {
    const clock = new FakeClock(NOW_ISO);
    const container = await createContainer({
      databaseUrl: ":memory:",
      clock,
    });
    try {
      await container.useCases.settings.loadDemoData.execute(USER_A);

      const vehicles = await container.repositories.vehicles.findAll(USER_A, {
        includeArchived: false,
      });
      const analysisList =
        await container.repositories.analysisInstruments.findAll(USER_A);
      const linkedAnalysis = analysisList.find(
        (item) => item.linkedVehicleId !== null,
      )!;
      const targetVehicle = vehicles.find(
        (v) => v.id === linkedAnalysis.linkedVehicleId,
      )!;

      // Guardar snapshot 100% manual con 30 posiciones + manual_override en scope='vehicle'
      const manualHoldings = Array.from({ length: 30 }, (_, idx) => ({
        symbol: idx === 0 ? "AAPL" : `MAN${idx + 1}`,
        name: idx === 0 ? "Apple Inc." : `Empresa Manual ${idx + 1}`,
        weightBps: 200,
        source: idx === 0 ? ("manual_override" as const) : ("manual" as const),
        yahooWeightBps: idx === 0 ? 195 : null,
      }));
      await container.repositories.instrumentXraySnapshots.upsert(
        USER_A,
        createInstrumentXRaySnapshot({
          id: "99999999-9999-4999-8999-999999999991",
          userId: USER_A,
          scope: "vehicle",
          vehicleId: targetVehicle.id,
          analysisInstrumentId: null,
          watchlistInstrumentId: null,
          yahooTicker: null,
          coverageStatus: "full",
          stockBps: 9850,
          bondBps: 0,
          cashBps: 150,
          otherBps: 0,
          assetAllocationSource: "manual",
          topHoldings: manualHoldings,
          sectorWeights: [{ sector: "healthcare", weightBps: 3200 }],
          sectorWeightsSource: "manual",
          fetchedAt: null,
          updatedAt: NOW_ISO,
        }),
      );

      // 1. Exportar v10 -> Reset -> Preview -> Import v10
      const exported =
        await container.useCases.backup.exportJson.execute(USER_A);
      const parsedV10 = BackupFileV11Schema.parse(exported);
      expect(parsedV10.schemaVersion).toBe(11);

      const exportedVehicleSnap = parsedV10.data.instrumentXraySnapshots.find(
        (s) => s.scope === "vehicle" && s.vehicleId === targetVehicle.id,
      );
      expect(exportedVehicleSnap?.yahooTicker).toBeNull();
      expect(exportedVehicleSnap?.fetchedAt).toBeNull();
      expect(exportedVehicleSnap?.topHoldings).toHaveLength(30);

      await container.useCases.settings.resetAppData.execute(USER_A);
      const previewV10 = await container.useCases.backup.previewImport.execute(
        USER_A,
        parsedV10,
      );
      expect(previewV10.isValid).toBe(true);
      expect(previewV10.schemaVersion).toBe(11);

      await container.useCases.backup.importJson.execute(USER_A, parsedV10);
      const restoredVehicleSnap =
        await container.repositories.instrumentXraySnapshots.findByVehicleId(
          USER_A,
          targetVehicle.id,
        );
      expect(restoredVehicleSnap).not.toBeNull();
      expect(restoredVehicleSnap?.yahooTicker).toBeNull();
      expect(restoredVehicleSnap?.fetchedAt).toBeNull();
      expect(restoredVehicleSnap?.assetAllocationSource).toBe("manual");
      expect(restoredVehicleSnap?.sectorWeightsSource).toBe("manual");
      expect(restoredVehicleSnap?.topHoldings).toHaveLength(30);
      expect(
        restoredVehicleSnap?.topHoldings.find(
          (h) => h.source === "manual_override",
        )?.yahooWeightBps,
      ).toBe(195);

      // 2. Importar backup v9 con snapshot analysis vinculado -> se promueve a scope='vehicle'
      const indexInstrument = analysisList.find(
        (item) => item.linkedVehicleId === null,
      )!;
      const legacyV9: BackupFileV9Dto = {
        schemaVersion: 9,
        exportedAt: parsedV10.exportedAt,
        appVersion: parsedV10.appVersion,
        data: {
          ...parsedV10.data,
          instrumentXraySnapshots: [
            {
              id: "88888888-8888-4888-8888-888888888881",
              scope: "analysis",
              analysisInstrumentId: linkedAnalysis.id,
              watchlistInstrumentId: null,
              yahooTicker: "IWDA.AS",
              coverageStatus: "full",
              stockBps: 9900,
              bondBps: 0,
              cashBps: 100,
              otherBps: 0,
              peHundredths: 2200,
              pbHundredths: 340,
              peCategoryHundredths: null,
              pbCategoryHundredths: null,
              topHoldings: [
                { symbol: "AAPL", name: "Apple Inc.", weightBps: 450 },
              ],
              sectorWeights: [{ sector: "technology", weightBps: 2600 }],
              fetchedAt: NOW_ISO,
              updatedAt: NOW_ISO,
            },
            {
              id: "88888888-8888-4888-8888-888888888882",
              scope: "analysis",
              analysisInstrumentId: indexInstrument.id,
              watchlistInstrumentId: null,
              yahooTicker: "URTH",
              coverageStatus: "partial",
              stockBps: 10000,
              bondBps: 0,
              cashBps: 0,
              otherBps: 0,
              peHundredths: null,
              pbHundredths: null,
              peCategoryHundredths: null,
              pbCategoryHundredths: null,
              topHoldings: [],
              sectorWeights: [{ sector: "technology", weightBps: 2500 }],
              fetchedAt: NOW_ISO,
              updatedAt: NOW_ISO,
            },
          ],
        },
      };

      const previewV9 = await container.useCases.backup.previewImport.execute(
        USER_A,
        legacyV9,
      );
      expect(previewV9.isValid).toBe(true);
      expect(previewV9.schemaVersion).toBe(9);

      await container.useCases.backup.importJson.execute(USER_A, legacyV9);

      const promotedFromV9 =
        await container.repositories.instrumentXraySnapshots.findByVehicleId(
          USER_A,
          targetVehicle.id,
        );
      expect(promotedFromV9).not.toBeNull();
      expect(promotedFromV9?.scope).toBe("vehicle");
      expect(promotedFromV9?.vehicleId).toBe(targetVehicle.id);
      expect(promotedFromV9?.analysisInstrumentId).toBeNull();
      expect(promotedFromV9?.assetAllocationSource).toBe("yahoo");
      expect(promotedFromV9?.sectorWeightsSource).toBe("yahoo");
      expect(promotedFromV9?.topHoldings).toEqual([
        {
          symbol: "AAPL",
          name: "Apple Inc.",
          weightBps: 450,
          source: "yahoo",
          yahooWeightBps: null,
        },
      ]);

      // El índice sin linkedVehicleId se mantiene en scope='analysis'
      const preservedIndex =
        await container.repositories.instrumentXraySnapshots.findByScopeAndInstrumentId(
          USER_A,
          "analysis",
          indexInstrument.id,
        );
      expect(preservedIndex).not.toBeNull();
      expect(preservedIndex?.scope).toBe("analysis");
      expect(preservedIndex?.vehicleId).toBeNull();
    } finally {
      await container.close();
    }
  });
});
