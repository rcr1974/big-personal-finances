import { describe, expect, it, vi } from "vitest";
import { httpLogger } from "@/infrastructure/http/logger";
import { mapRowToInstrumentDividendSnapshot } from "@/infrastructure/persistence/drizzle/mappers/instrument-dividend-snapshot.mapper";
import { mapRowToInstrumentXRaySnapshot } from "@/infrastructure/persistence/drizzle/mappers/instrument-xray-snapshot.mapper";

describe("Logging de JSON corrupto en mappers de snapshots (SEC-22)", () => {
  it("emite warning estructurado al leer JSON corrupto o inválido en instrument-xray-snapshot.mapper sin filtrar el contenido crudo", () => {
    const warnSpy = vi.spyOn(httpLogger, "warn").mockImplementation(() => {});

    try {
      const mapped = mapRowToInstrumentXRaySnapshot({
        id: "snap-xray-1",
        userId: "local-user",
        scope: "analysis",
        vehicleId: null,
        analysisInstrumentId: "inst-1",
        watchlistInstrumentId: null,
        yahooTicker: "VWCE.DE",
        coverageStatus: "full",
        stockBps: 10000,
        bondBps: 0,
        cashBps: 0,
        otherBps: 0,
        assetAllocationSource: "yahoo",
        peHundredths: null,
        pbHundredths: null,
        peCategoryHundredths: null,
        pbCategoryHundredths: null,
        topHoldingsJson: "{not-valid-json-secret-payload",
        sectorWeightsJson: JSON.stringify([{ sector: "invalid", weightBps: -1 }]),
        sectorWeightsSource: "yahoo",
        fetchedAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
      });

      expect(mapped.topHoldings).toEqual([]);
      expect(mapped.sectorWeights).toEqual([]);
      expect(warnSpy).toHaveBeenCalledWith(
        "corrupted_snapshot_json",
        expect.objectContaining({
          mapper: "instrument_xray",
          field: "topHoldingsJson",
          snapshotId: "snap-xray-1",
          reason: "json_parse_error",
        }),
      );
      expect(warnSpy).toHaveBeenCalledWith(
        "corrupted_snapshot_json",
        expect.objectContaining({
          mapper: "instrument_xray",
          field: "sectorWeightsJson",
          snapshotId: "snap-xray-1",
          reason: "schema_validation_error",
        }),
      );
      expect(JSON.stringify(warnSpy.mock.calls)).not.toContain("secret-payload");
    } finally {
      warnSpy.mockRestore();
    }
  });

  it("emite warning estructurado al leer JSON corrupto o inválido en instrument-dividend-snapshot.mapper", () => {
    const warnSpy = vi.spyOn(httpLogger, "warn").mockImplementation(() => {});

    try {
      const mapped = mapRowToInstrumentDividendSnapshot({
        id: "snap-div-1",
        userId: "local-user",
        scope: "watchlist",
        analysisInstrumentId: null,
        watchlistInstrumentId: "wl-1",
        yahooTicker: "VWCE.DE",
        currency: "EUR",
        fromDate: "2020-01-01",
        toDate: "2025-12-31",
        dividendsJson: "corrupted-json",
        splitsJson: JSON.stringify([{ bad: true }]),
        fetchedAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
      });

      expect(mapped.dividends).toEqual([]);
      expect(mapped.splits).toEqual([]);
      expect(warnSpy).toHaveBeenCalledWith(
        "corrupted_snapshot_json",
        expect.objectContaining({
          mapper: "instrument_dividend",
          field: "dividendsJson",
          snapshotId: "snap-div-1",
          reason: "json_parse_error",
        }),
      );
      expect(warnSpy).toHaveBeenCalledWith(
        "corrupted_snapshot_json",
        expect.objectContaining({
          mapper: "instrument_dividend",
          field: "splitsJson",
          snapshotId: "snap-div-1",
          reason: "schema_validation_error",
        }),
      );
    } finally {
      warnSpy.mockRestore();
    }
  });
});
