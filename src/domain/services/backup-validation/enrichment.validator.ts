import type {
  BackupFileV10Dto,
  BackupFileV6Dto,
  BackupInstrumentDividendSnapshotDto,
  BackupInstrumentXRaySnapshotDto,
  BackupInstrumentXRaySnapshotV10Dto,
} from "@/shared/contracts/backup.contract";
import { IsoDateSchema } from "@/shared/contracts/common.contract";
import {
  DividendEventSchema,
  SplitEventSchema,
} from "@/shared/contracts/dividends.contract";
import type { XRaySnapshotScope } from "@/shared/contracts/enums.contract";
import { ClosePriceTextSchema } from "@/shared/contracts/instruments.contract";
import {
  MAX_AUM_MILLIONS,
  MAX_DIVIDEND_YIELD_BPS,
} from "@/shared/contracts/watchlist-fields.contract";
import { MAX_XRAY_HOLDINGS } from "@/shared/contracts/xray.contract";
import { validateYahooTickerField } from "./field-validators";

type BackupXRaySnapshotInput =
  | BackupInstrumentXRaySnapshotDto
  | BackupInstrumentXRaySnapshotV10Dto;

type EnrichmentBackupData = {
  readonly watchlistInstruments:
    | BackupFileV6Dto["data"]["watchlistInstruments"]
    | BackupFileV10Dto["data"]["watchlistInstruments"];
  readonly instrumentXraySnapshots: readonly BackupXRaySnapshotInput[];
  readonly instrumentDividendSnapshots: readonly BackupInstrumentDividendSnapshotDto[];
};

interface SnapshotReferenceContext {
  readonly vehicleIds?: ReadonlySet<string> | undefined;
  readonly analysisInstrumentIds: ReadonlySet<string>;
  readonly watchlistInstrumentIds: ReadonlySet<string>;
}

function validateXRayScopeFk(params: {
  readonly errors: string[];
  readonly snapshotId: string;
  readonly scope: XRaySnapshotScope;
  readonly vehicleId: string | null;
  readonly analysisInstrumentId: string | null;
  readonly watchlistInstrumentId: string | null;
  readonly refs: SnapshotReferenceContext;
  readonly seenTargets: Set<string>;
}): void {
  const {
    errors,
    snapshotId,
    scope,
    vehicleId,
    analysisInstrumentId,
    watchlistInstrumentId,
    refs,
    seenTargets,
  } = params;
  const label = "Snapshot X-Ray";

  if (scope === "vehicle") {
    if (
      vehicleId === null ||
      analysisInstrumentId !== null ||
      watchlistInstrumentId !== null
    ) {
      errors.push(
        `${label} "${snapshotId}": scope="vehicle" requiere vehicleId y analysisInstrumentId/watchlistInstrumentId nulos.`,
      );
      return;
    }
    if (!refs.vehicleIds?.has(vehicleId)) {
      errors.push(
        `${label} "${snapshotId}" referencia un vehículo inexistente ("${vehicleId}").`,
      );
      return;
    }
    const targetKey = `vehicle::${vehicleId}`;
    if (seenTargets.has(targetKey)) {
      errors.push(`${label} duplicado para el vehículo "${vehicleId}".`);
    } else {
      seenTargets.add(targetKey);
    }
    return;
  }

  if (scope === "analysis") {
    if (
      analysisInstrumentId === null ||
      vehicleId !== null ||
      watchlistInstrumentId !== null
    ) {
      errors.push(
        `${label} "${snapshotId}": scope="analysis" requiere analysisInstrumentId y vehicleId/watchlistInstrumentId nulos.`,
      );
      return;
    }
    if (!refs.analysisInstrumentIds.has(analysisInstrumentId)) {
      errors.push(
        `${label} "${snapshotId}" referencia un instrumento de análisis inexistente ("${analysisInstrumentId}").`,
      );
      return;
    }
    const targetKey = `analysis::${analysisInstrumentId}`;
    if (seenTargets.has(targetKey)) {
      errors.push(
        `${label} duplicado para el instrumento de análisis "${analysisInstrumentId}".`,
      );
    } else {
      seenTargets.add(targetKey);
    }
    return;
  }

  if (
    watchlistInstrumentId === null ||
    vehicleId !== null ||
    analysisInstrumentId !== null
  ) {
    errors.push(
      `${label} "${snapshotId}": scope="watchlist" requiere watchlistInstrumentId y vehicleId/analysisInstrumentId nulos.`,
    );
    return;
  }
  if (!refs.watchlistInstrumentIds.has(watchlistInstrumentId)) {
    errors.push(
      `${label} "${snapshotId}" referencia un instrumento de Watchlist inexistente ("${watchlistInstrumentId}").`,
    );
    return;
  }
  const targetKey = `watchlist::${watchlistInstrumentId}`;
  if (seenTargets.has(targetKey)) {
    errors.push(
      `${label} duplicado para el instrumento de Watchlist "${watchlistInstrumentId}".`,
    );
  } else {
    seenTargets.add(targetKey);
  }
}

function validateDividendScopeFk(params: {
  readonly errors: string[];
  readonly snapshotId: string;
  readonly scope: "analysis" | "watchlist";
  readonly analysisInstrumentId: string | null;
  readonly watchlistInstrumentId: string | null;
  readonly refs: SnapshotReferenceContext;
  readonly seenTargets: Set<string>;
}): void {
  const {
    errors,
    snapshotId,
    scope,
    analysisInstrumentId,
    watchlistInstrumentId,
    refs,
    seenTargets,
  } = params;
  const label = "Snapshot de dividendos";

  if (scope === "analysis") {
    if (analysisInstrumentId === null || watchlistInstrumentId !== null) {
      errors.push(
        `${label} "${snapshotId}": scope="analysis" requiere analysisInstrumentId y watchlistInstrumentId nulo.`,
      );
      return;
    }
    if (!refs.analysisInstrumentIds.has(analysisInstrumentId)) {
      errors.push(
        `${label} "${snapshotId}" referencia un instrumento de análisis inexistente ("${analysisInstrumentId}").`,
      );
      return;
    }
    const targetKey = `analysis::${analysisInstrumentId}`;
    if (seenTargets.has(targetKey)) {
      errors.push(
        `${label} duplicado para el instrumento de análisis "${analysisInstrumentId}".`,
      );
    } else {
      seenTargets.add(targetKey);
    }
    return;
  }

  if (watchlistInstrumentId === null || analysisInstrumentId !== null) {
    errors.push(
      `${label} "${snapshotId}": scope="watchlist" requiere watchlistInstrumentId y analysisInstrumentId nulo.`,
    );
    return;
  }
  if (!refs.watchlistInstrumentIds.has(watchlistInstrumentId)) {
    errors.push(
      `${label} "${snapshotId}" referencia un instrumento de Watchlist inexistente ("${watchlistInstrumentId}").`,
    );
    return;
  }
  const targetKey = `watchlist::${watchlistInstrumentId}`;
  if (seenTargets.has(targetKey)) {
    errors.push(
      `${label} duplicado para el instrumento de Watchlist "${watchlistInstrumentId}".`,
    );
  } else {
    seenTargets.add(targetKey);
  }
}

function validateWatchlistV6Fields(
  errors: string[],
  instruments: EnrichmentBackupData["watchlistInstruments"],
): void {
  for (const instrument of instruments) {
    if (
      instrument.aumMillions !== null &&
      (!Number.isSafeInteger(instrument.aumMillions) ||
        instrument.aumMillions < 0 ||
        instrument.aumMillions > MAX_AUM_MILLIONS)
    ) {
      errors.push(
        `Watchlist "${instrument.id}" (aumMillions): debe ser un entero entre 0 y ${MAX_AUM_MILLIONS}.`,
      );
    }
    if (
      instrument.dividendYieldBps !== null &&
      (!Number.isSafeInteger(instrument.dividendYieldBps) ||
        instrument.dividendYieldBps < 0 ||
        instrument.dividendYieldBps > MAX_DIVIDEND_YIELD_BPS)
    ) {
      errors.push(
        `Watchlist "${instrument.id}" (dividendYieldBps): debe ser un entero entre 0 y ${MAX_DIVIDEND_YIELD_BPS}.`,
      );
    }
  }
}

function validateXRaySnapshotPayload(
  errors: string[],
  snapshot: BackupXRaySnapshotInput,
  maxHoldings: number,
): void {
  const ctx = `Snapshot X-Ray "${snapshot.id}"`;
  if (snapshot.yahooTicker !== null) {
    validateYahooTickerField(
      errors,
      `${ctx} (yahooTicker)`,
      snapshot.yahooTicker,
    );
  }

  const allocFields: Array<[string, number | null]> = [
    ["stockBps", snapshot.stockBps],
    ["bondBps", snapshot.bondBps],
    ["cashBps", snapshot.cashBps],
    ["otherBps", snapshot.otherBps],
  ];
  for (const [field, value] of allocFields) {
    if (
      value !== null &&
      (!Number.isSafeInteger(value) || value < 0 || value > 10000)
    ) {
      errors.push(`${ctx} (${field}): debe ser un entero entre 0 y 10000.`);
    }
  }

  if (snapshot.topHoldings.length > maxHoldings) {
    errors.push(
      `${ctx} (topHoldings): máximo ${maxHoldings} posiciones permitidas.`,
    );
  }

  for (const holding of snapshot.topHoldings) {
    if (
      !Number.isSafeInteger(holding.weightBps) ||
      holding.weightBps < 1 ||
      holding.weightBps > 10000
    ) {
      errors.push(
        `${ctx} (topHoldings): peso "${holding.name}" fuera de rango (1..10000).`,
      );
    }
    if (
      "yahooWeightBps" in holding &&
      holding.yahooWeightBps !== null &&
      (!Number.isSafeInteger(holding.yahooWeightBps) ||
        holding.yahooWeightBps < 1 ||
        holding.yahooWeightBps > 10000)
    ) {
      errors.push(
        `${ctx} (topHoldings): yahooWeightBps de "${holding.name}" fuera de rango (1..10000).`,
      );
    }
  }

  const seenSectors = new Set<string>();
  for (const sw of snapshot.sectorWeights) {
    if (seenSectors.has(sw.sector)) {
      errors.push(`${ctx} (sectorWeights): sector duplicado "${sw.sector}".`);
    } else {
      seenSectors.add(sw.sector);
    }
  }
}

function validateDividendSnapshotPayload(
  errors: string[],
  snapshot: BackupInstrumentDividendSnapshotDto,
): void {
  const ctx = `Snapshot dividendos "${snapshot.id}"`;
  validateYahooTickerField(errors, `${ctx} (yahooTicker)`, snapshot.yahooTicker);

  const fromValid = IsoDateSchema.safeParse(snapshot.fromDate).success;
  const toValid = IsoDateSchema.safeParse(snapshot.toDate).success;
  if (!fromValid || !toValid || snapshot.fromDate > snapshot.toDate) {
    errors.push(
      `${ctx} (fromDate/toDate): rango de fechas inválido ("${snapshot.fromDate}".. "${snapshot.toDate}").`,
    );
  }

  for (const div of snapshot.dividends) {
    if (
      !DividendEventSchema.safeParse(div).success ||
      !ClosePriceTextSchema.safeParse(div.amount).success
    ) {
      errors.push(`${ctx} (dividends): evento de dividendo inválido.`);
      break;
    }
  }

  for (const split of snapshot.splits) {
    if (!SplitEventSchema.safeParse(split).success) {
      errors.push(`${ctx} (splits): evento de split inválido.`);
      break;
    }
  }
}

export function validateEnrichmentSection(
  errors: string[],
  data: EnrichmentBackupData,
  refs: SnapshotReferenceContext,
  maxXrayHoldings: number = MAX_XRAY_HOLDINGS,
): void {
  validateWatchlistV6Fields(errors, data.watchlistInstruments);

  const seenXrayIds = new Set<string>();
  const seenXrayTargets = new Set<string>();
  for (const snapshot of data.instrumentXraySnapshots) {
    if (seenXrayIds.has(snapshot.id)) {
      errors.push(`Snapshot X-Ray duplicado con id "${snapshot.id}".`);
    } else {
      seenXrayIds.add(snapshot.id);
    }

    const vehicleId = "vehicleId" in snapshot ? snapshot.vehicleId : null;
    validateXRayScopeFk({
      errors,
      snapshotId: snapshot.id,
      scope: snapshot.scope,
      vehicleId,
      analysisInstrumentId: snapshot.analysisInstrumentId,
      watchlistInstrumentId: snapshot.watchlistInstrumentId,
      refs,
      seenTargets: seenXrayTargets,
    });
    validateXRaySnapshotPayload(errors, snapshot, maxXrayHoldings);
  }

  const seenDivIds = new Set<string>();
  const seenDivTargets = new Set<string>();
  for (const snapshot of data.instrumentDividendSnapshots) {
    if (seenDivIds.has(snapshot.id)) {
      errors.push(`Snapshot de dividendos duplicado con id "${snapshot.id}".`);
    } else {
      seenDivIds.add(snapshot.id);
    }

    validateDividendScopeFk({
      errors,
      snapshotId: snapshot.id,
      scope: snapshot.scope,
      analysisInstrumentId: snapshot.analysisInstrumentId,
      watchlistInstrumentId: snapshot.watchlistInstrumentId,
      refs,
      seenTargets: seenDivTargets,
    });
    validateDividendSnapshotPayload(errors, snapshot);
  }
}
