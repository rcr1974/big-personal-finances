import { ValidationError } from "@/domain/errors/DomainError";
import { YahooTickerSchema } from "@/shared/contracts/common.contract";
import {
  XRayBlockSourceSchema,
  XRayCoverageStatusSchema,
  XRayHoldingSourceSchema,
  XRaySectorSchema,
  XRaySnapshotScopeSchema,
  type XRayBlockSource,
  type XRayCompositionOrigin,
  type XRayCoverageStatus,
  type XRaySector,
  type XRaySnapshotScope,
} from "@/shared/contracts/enums.contract";
import {
  MAX_XRAY_HOLDINGS,
  type XRayHolding,
  type XRayHoldingInput,
  type XRaySectorWeight,
} from "@/shared/contracts/xray.contract";

const MAX_HOLDING_NAME_LENGTH = 120;
const MAX_HOLDING_SYMBOL_LENGTH = 24;

export interface InstrumentXRaySnapshot {
  readonly id: string;
  readonly userId: string;
  readonly scope: XRaySnapshotScope;
  readonly vehicleId: string | null;
  readonly analysisInstrumentId: string | null;
  readonly watchlistInstrumentId: string | null;
  readonly yahooTicker: string | null;
  readonly coverageStatus: XRayCoverageStatus;
  readonly stockBps: number | null;
  readonly bondBps: number | null;
  readonly cashBps: number | null;
  readonly otherBps: number | null;
  readonly assetAllocationSource: XRayBlockSource;
  readonly peHundredths: number | null;
  readonly pbHundredths: number | null;
  readonly peCategoryHundredths: number | null;
  readonly pbCategoryHundredths: number | null;
  readonly topHoldings: readonly XRayHolding[];
  readonly sectorWeights: readonly XRaySectorWeight[];
  readonly sectorWeightsSource: XRayBlockSource;
  readonly fetchedAt: string | null;
  readonly updatedAt: string;
}

export interface CreateInstrumentXRaySnapshotParams {
  readonly id: string;
  readonly userId: string;
  readonly scope: XRaySnapshotScope;
  readonly vehicleId?: string | null | undefined;
  readonly analysisInstrumentId: string | null;
  readonly watchlistInstrumentId: string | null;
  readonly yahooTicker: string | null;
  readonly coverageStatus: XRayCoverageStatus;
  readonly stockBps?: number | null | undefined;
  readonly bondBps?: number | null | undefined;
  readonly cashBps?: number | null | undefined;
  readonly otherBps?: number | null | undefined;
  readonly assetAllocationSource?: XRayBlockSource | undefined;
  readonly peHundredths?: number | null | undefined;
  readonly pbHundredths?: number | null | undefined;
  readonly peCategoryHundredths?: number | null | undefined;
  readonly pbCategoryHundredths?: number | null | undefined;
  readonly topHoldings: readonly XRayHoldingInput[];
  readonly sectorWeights: readonly XRaySectorWeight[];
  readonly sectorWeightsSource?: XRayBlockSource | undefined;
  readonly fetchedAt: string | null;
  readonly updatedAt: string;
}

function isNonBlankString(value: string | null): value is string {
  return value !== null && value.trim().length > 0;
}

function validateScopeForeignKeys(params: {
  readonly scope: XRaySnapshotScope;
  readonly vehicleId: string | null;
  readonly analysisInstrumentId: string | null;
  readonly watchlistInstrumentId: string | null;
}): void {
  const { scope, vehicleId, analysisInstrumentId, watchlistInstrumentId } = params;

  if (scope === "vehicle") {
    if (
      !isNonBlankString(vehicleId) ||
      analysisInstrumentId !== null ||
      watchlistInstrumentId !== null
    ) {
      throw new ValidationError(
        "Un snapshot X-Ray de vehículo requiere vehicleId y claves de análisis/Watchlist nulas.",
        params,
      );
    }
    return;
  }

  if (scope === "analysis") {
    if (
      !isNonBlankString(analysisInstrumentId) ||
      vehicleId !== null ||
      watchlistInstrumentId !== null
    ) {
      throw new ValidationError(
        "Un snapshot X-Ray de análisis requiere analysisInstrumentId y claves de vehículo/Watchlist nulas.",
        params,
      );
    }
    return;
  }

  if (
    !isNonBlankString(watchlistInstrumentId) ||
    vehicleId !== null ||
    analysisInstrumentId !== null
  ) {
    throw new ValidationError(
      "Un snapshot X-Ray de Watchlist requiere watchlistInstrumentId y claves de vehículo/análisis nulas.",
      params,
    );
  }
}

function validateNullableYahooTicker(value: string | null): string | null {
  if (value === null) {
    return null;
  }
  const parsedTicker = YahooTickerSchema.safeParse(value);
  if (!parsedTicker.success) {
    throw new ValidationError("Ticker de Yahoo Finance no válido.", {
      field: "yahooTicker",
    });
  }
  return parsedTicker.data;
}

function validateNullableIsoTimestamp(
  value: string | null,
  field: string,
): string | null {
  if (value === null) {
    return null;
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    throw new ValidationError(`${field} no puede estar vacío.`, { field });
  }
  return trimmed;
}

function validateBlockSource(
  value: XRayBlockSource | undefined,
  field: string,
): XRayBlockSource {
  const parsed = XRayBlockSourceSchema.safeParse(value ?? "yahoo");
  if (!parsed.success) {
    throw new ValidationError(`Origen de bloque X-Ray no válido (${field}).`, {
      field,
    });
  }
  return parsed.data;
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

function normalizeSingleHolding(item: XRayHoldingInput): XRayHolding {
  const name = item.name.trim();
  if (name.length === 0 || name.length > MAX_HOLDING_NAME_LENGTH) {
    throw new ValidationError("Nombre de posición X-Ray no válido.", {
      field: "topHoldings",
    });
  }

  const rawSymbol =
    item.symbol !== null ? item.symbol.trim().toUpperCase() : null;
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

  const parsedSource = XRayHoldingSourceSchema.safeParse(
    item.source ?? "yahoo",
  );
  if (!parsedSource.success) {
    throw new ValidationError("Origen de posición X-Ray no válido.", {
      field: "topHoldings",
    });
  }

  const rawYahooWeight = item.yahooWeightBps ?? null;
  if (
    rawYahooWeight !== null &&
    (!Number.isSafeInteger(rawYahooWeight) ||
      rawYahooWeight < 1 ||
      rawYahooWeight > 10000)
  ) {
    throw new ValidationError(
      "Peso Yahoo de referencia fuera de rango (1..10000).",
      { field: "topHoldings" },
    );
  }

  return {
    symbol: rawSymbol,
    name,
    weightBps: item.weightBps,
    source: parsedSource.data,
    yahooWeightBps:
      parsedSource.data === "manual_override" ? rawYahooWeight : null,
  };
}

function normalizeHoldings(raw: readonly XRayHoldingInput[]): XRayHolding[] {
  if (raw.length > MAX_XRAY_HOLDINGS) {
    throw new ValidationError(
      `Máximo ${MAX_XRAY_HOLDINGS} posiciones X-Ray permitidas.`,
      { field: "topHoldings" },
    );
  }

  return raw
    .map(normalizeSingleHolding)
    .sort(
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

export function computeXRayHoldingsTotalWeightBps(
  topHoldings: readonly XRayHolding[],
): number {
  return topHoldings.reduce((acc, item) => acc + item.weightBps, 0);
}

export function computeXRayCompositionOrigin(
  snapshot: Pick<
    InstrumentXRaySnapshot,
    | "stockBps"
    | "bondBps"
    | "cashBps"
    | "otherBps"
    | "assetAllocationSource"
    | "topHoldings"
    | "sectorWeights"
    | "sectorWeightsSource"
  >,
): XRayCompositionOrigin {
  const hasAllocation =
    snapshot.stockBps !== null ||
    snapshot.bondBps !== null ||
    snapshot.cashBps !== null ||
    snapshot.otherBps !== null;
  const hasHoldings = snapshot.topHoldings.length > 0;
  const hasSectors = snapshot.sectorWeights.length > 0;

  if (!hasAllocation && !hasHoldings && !hasSectors) {
    return "empty";
  }

  const hasManualHoldings = snapshot.topHoldings.some(
    (h) => h.source === "manual" || h.source === "manual_override",
  );
  const hasYahooHoldings = snapshot.topHoldings.some(
    (h) => h.source === "yahoo",
  );
  const hasManualBlocks =
    (hasAllocation && snapshot.assetAllocationSource === "manual") ||
    (hasSectors && snapshot.sectorWeightsSource === "manual");
  const hasYahooBlocks =
    (hasAllocation && snapshot.assetAllocationSource === "yahoo") ||
    (hasSectors && snapshot.sectorWeightsSource === "yahoo");

  const hasManual = hasManualHoldings || hasManualBlocks;
  const hasYahoo = hasYahooHoldings || hasYahooBlocks;

  if (hasManual && hasYahoo) {
    return "hybrid";
  }
  if (hasManual) {
    return "manual";
  }
  return "yahoo";
}

export function createInstrumentXRaySnapshot(
  params: CreateInstrumentXRaySnapshotParams,
): InstrumentXRaySnapshot {
  const parsedScope = XRaySnapshotScopeSchema.safeParse(params.scope);
  if (!parsedScope.success) {
    throw new ValidationError("Ámbito de snapshot X-Ray no válido.", {
      field: "scope",
    });
  }

  const vehicleId = params.vehicleId ?? null;
  validateScopeForeignKeys({
    scope: parsedScope.data,
    vehicleId,
    analysisInstrumentId: params.analysisInstrumentId,
    watchlistInstrumentId: params.watchlistInstrumentId,
  });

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
    vehicleId,
    analysisInstrumentId: params.analysisInstrumentId,
    watchlistInstrumentId: params.watchlistInstrumentId,
    yahooTicker: validateNullableYahooTicker(params.yahooTicker),
    coverageStatus: parsedCoverage.data,
    stockBps: validateNullableBps(params.stockBps, "stockBps"),
    bondBps: validateNullableBps(params.bondBps, "bondBps"),
    cashBps: validateNullableBps(params.cashBps, "cashBps"),
    otherBps: validateNullableBps(params.otherBps, "otherBps"),
    assetAllocationSource: validateBlockSource(
      params.assetAllocationSource,
      "assetAllocationSource",
    ),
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
    sectorWeightsSource: validateBlockSource(
      params.sectorWeightsSource,
      "sectorWeightsSource",
    ),
    fetchedAt: validateNullableIsoTimestamp(params.fetchedAt, "fetchedAt"),
    updatedAt: params.updatedAt,
  };
}
