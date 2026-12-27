import { ValidationError } from "@/domain/errors/DomainError";
import { YahooTickerSchema } from "@/shared/contracts/common.contract";
import {
  MarketDataScopeSchema,
  XRayCoverageStatusSchema,
  XRaySectorSchema,
  type MarketDataScope,
  type XRayCoverageStatus,
  type XRaySector,
} from "@/shared/contracts/enums.contract";
import type {
  XRayHolding,
  XRaySectorWeight,
} from "@/shared/contracts/xray.contract";

const MAX_HOLDINGS = 10;
const MAX_HOLDING_NAME_LENGTH = 120;
const MAX_HOLDING_SYMBOL_LENGTH = 24;

export interface InstrumentXRaySnapshot {
  readonly id: string;
  readonly userId: string;
  readonly scope: MarketDataScope;
  readonly analysisInstrumentId: string | null;
  readonly watchlistInstrumentId: string | null;
  readonly yahooTicker: string;
  readonly coverageStatus: XRayCoverageStatus;
  readonly stockBps: number | null;
  readonly bondBps: number | null;
  readonly cashBps: number | null;
  readonly otherBps: number | null;
  readonly peHundredths: number | null;
  readonly pbHundredths: number | null;
  readonly peCategoryHundredths: number | null;
  readonly pbCategoryHundredths: number | null;
  readonly topHoldings: readonly XRayHolding[];
  readonly sectorWeights: readonly XRaySectorWeight[];
  readonly fetchedAt: string;
  readonly updatedAt: string;
}

export interface CreateInstrumentXRaySnapshotParams {
  readonly id: string;
  readonly userId: string;
  readonly scope: MarketDataScope;
  readonly analysisInstrumentId: string | null;
  readonly watchlistInstrumentId: string | null;
  readonly yahooTicker: string;
  readonly coverageStatus: XRayCoverageStatus;
  readonly stockBps?: number | null | undefined;
  readonly bondBps?: number | null | undefined;
  readonly cashBps?: number | null | undefined;
  readonly otherBps?: number | null | undefined;
  readonly peHundredths?: number | null | undefined;
  readonly pbHundredths?: number | null | undefined;
  readonly peCategoryHundredths?: number | null | undefined;
  readonly pbCategoryHundredths?: number | null | undefined;
  readonly topHoldings: readonly XRayHolding[];
  readonly sectorWeights: readonly XRaySectorWeight[];
  readonly fetchedAt: string;
  readonly updatedAt: string;
}

function validateScopeForeignKeys(
  scope: MarketDataScope,
  analysisInstrumentId: string | null,
  watchlistInstrumentId: string | null,
): void {
  if (scope === "analysis") {
    if (
      analysisInstrumentId === null ||
      analysisInstrumentId.trim().length === 0 ||
      watchlistInstrumentId !== null
    ) {
      throw new ValidationError(
        "Un snapshot X-Ray de análisis requiere analysisInstrumentId y watchlistInstrumentId nulo.",
        { scope, analysisInstrumentId, watchlistInstrumentId },
      );
    }
    return;
  }

  if (
    watchlistInstrumentId === null ||
    watchlistInstrumentId.trim().length === 0 ||
    analysisInstrumentId !== null
  ) {
    throw new ValidationError(
      "Un snapshot X-Ray de Watchlist requiere watchlistInstrumentId y analysisInstrumentId nulo.",
      { scope, analysisInstrumentId, watchlistInstrumentId },
    );
  }
}

function validateNullableBps(
  value: number | null | undefined,
  field: string,
): number | null {
  if (value === undefined || value === null) {
    return null;
  }
  if (!Number.isSafeInteger(value) || value < 0 || value > 10000) {
    throw new ValidationError(
      `${field} debe ser un entero entre 0 y 10000 bps.`,
      { field, value },
    );
  }
  return value;
}

function validateNullableHundredths(
  value: number | null | undefined,
  field: string,
): number | null {
  if (value === undefined || value === null) {
    return null;
  }
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new ValidationError(`${field} debe ser un entero mayor o igual que 0.`, {
      field,
      value,
    });
  }
  return value;
}

function normalizeHoldings(raw: readonly XRayHolding[]): XRayHolding[] {
  if (raw.length > MAX_HOLDINGS) {
    throw new ValidationError(`Máximo ${MAX_HOLDINGS} posiciones en Top 10.`, {
      field: "topHoldings",
    });
  }

  const normalized: XRayHolding[] = raw.map((item) => {
    const name = item.name.trim();
    if (name.length === 0 || name.length > MAX_HOLDING_NAME_LENGTH) {
      throw new ValidationError("Nombre de posición X-Ray no válido.", {
        field: "topHoldings",
      });
    }
    const rawSymbol = item.symbol !== null ? item.symbol.trim().toUpperCase() : null;
    if (
      rawSymbol !== null &&
      (rawSymbol.length === 0 || rawSymbol.length > MAX_HOLDING_SYMBOL_LENGTH)
    ) {
      throw new ValidationError("Símbolo de posición X-Ray no válido.", {
        field: "topHoldings",
      });
    }
    if (
      !Number.isSafeInteger(item.weightBps) ||
      item.weightBps < 1 ||
      item.weightBps > 10000
    ) {
      throw new ValidationError("Peso de posición X-Ray fuera de rango (1..10000).", {
        field: "topHoldings",
      });
    }
    return {
      symbol: rawSymbol,
      name,
      weightBps: item.weightBps,
    };
  });

  return normalized.sort(
    (a, b) => b.weightBps - a.weightBps || a.name.localeCompare(b.name, "es-ES"),
  );
}

function normalizeSectorWeights(
  raw: readonly XRaySectorWeight[],
): XRaySectorWeight[] {
  const seen = new Set<XRaySector>();
  const normalized: XRaySectorWeight[] = [];

  for (const item of raw) {
    const parsedSector = XRaySectorSchema.safeParse(item.sector);
    if (!parsedSector.success) {
      throw new ValidationError("Sector X-Ray no válido.", {
        field: "sectorWeights",
        sector: item.sector,
      });
    }
    if (seen.has(parsedSector.data)) {
      throw new ValidationError(
        `Sector X-Ray duplicado (${parsedSector.data}).`,
        { field: "sectorWeights", sector: parsedSector.data },
      );
    }
    seen.add(parsedSector.data);
    if (
      !Number.isSafeInteger(item.weightBps) ||
      item.weightBps < 1 ||
      item.weightBps > 10000
    ) {
      throw new ValidationError("Peso sectorial X-Ray fuera de rango (1..10000).", {
        field: "sectorWeights",
      });
    }
    normalized.push({
      sector: parsedSector.data,
      weightBps: item.weightBps,
    });
  }

  return normalized.sort(
    (a, b) => b.weightBps - a.weightBps || a.sector.localeCompare(b.sector),
  );
}

export function createInstrumentXRaySnapshot(
  params: CreateInstrumentXRaySnapshotParams,
): InstrumentXRaySnapshot {
  const parsedScope = MarketDataScopeSchema.safeParse(params.scope);
  if (!parsedScope.success) {
    throw new ValidationError("Ámbito de snapshot X-Ray no válido.", {
      field: "scope",
    });
  }
  validateScopeForeignKeys(
    parsedScope.data,
    params.analysisInstrumentId,
    params.watchlistInstrumentId,
  );

  const parsedTicker = YahooTickerSchema.safeParse(params.yahooTicker);
  if (!parsedTicker.success) {
    throw new ValidationError("Ticker de Yahoo Finance no válido.", {
      field: "yahooTicker",
    });
  }

  const parsedCoverage = XRayCoverageStatusSchema.safeParse(
    params.coverageStatus,
  );
  if (!parsedCoverage.success) {
    throw new ValidationError("Estado de cobertura X-Ray no válido.", {
      field: "coverageStatus",
    });
  }

  return {
    id: params.id,
    userId: params.userId,
    scope: parsedScope.data,
    analysisInstrumentId: params.analysisInstrumentId,
    watchlistInstrumentId: params.watchlistInstrumentId,
    yahooTicker: parsedTicker.data,
    coverageStatus: parsedCoverage.data,
    stockBps: validateNullableBps(params.stockBps, "stockBps"),
    bondBps: validateNullableBps(params.bondBps, "bondBps"),
    cashBps: validateNullableBps(params.cashBps, "cashBps"),
    otherBps: validateNullableBps(params.otherBps, "otherBps"),
    peHundredths: validateNullableHundredths(
      params.peHundredths,
      "peHundredths",
    ),
    pbHundredths: validateNullableHundredths(
      params.pbHundredths,
      "pbHundredths",
    ),
    peCategoryHundredths: validateNullableHundredths(
      params.peCategoryHundredths,
      "peCategoryHundredths",
    ),
    pbCategoryHundredths: validateNullableHundredths(
      params.pbCategoryHundredths,
      "pbCategoryHundredths",
    ),
    topHoldings: normalizeHoldings(params.topHoldings),
    sectorWeights: normalizeSectorWeights(params.sectorWeights),
    fetchedAt: params.fetchedAt,
    updatedAt: params.updatedAt,
  };
}
