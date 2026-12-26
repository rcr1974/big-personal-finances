import { MAX_WATCHLIST_LINKS } from "@/domain/entities/WatchlistLink";
import {
  MAX_WATCHLIST_TAGS,
  normalizeWatchlistTag,
} from "@/domain/entities/WatchlistTag";
import { ValidationError } from "@/domain/errors/DomainError";
import type { BackupFileV3Dto } from "@/shared/contracts/backup.contract";
import { isSafeHttpsUrl } from "@/shared/contracts/watchlist.contract";
import {
  MAX_LINK_LABEL_LENGTH,
  MAX_TER_BPS,
  MIN_TER_BPS,
  validateAnnualReturnsCollection,
  validateBenchmarkKeyConsistency,
  validateMonthlyReturnsCollection,
  validateNonBlankText,
} from "./field-validators";

type WatchlistBackupData = Pick<
  BackupFileV3Dto["data"],
  | "watchlistInstruments"
  | "watchlistLinks"
  | "watchlistTags"
  | "watchlistAnnualReturns"
  | "watchlistMonthlyReturns"
>;

type BackupWatchlistInstrument =
  WatchlistBackupData["watchlistInstruments"][number];
type BackupWatchlistLink = WatchlistBackupData["watchlistLinks"][number];
type BackupWatchlistTag = WatchlistBackupData["watchlistTags"][number];

const WATCHLIST_BENCHMARK_LABELS = {
  entityLabel: "Watchlist",
  duplicateKeyPrefix: "Clave de benchmark Watchlist duplicada",
} as const;

interface WatchlistInstrumentState {
  readonly watchlistById: Map<string, BackupWatchlistInstrument>;
  readonly benchmarkKeys: Set<string>;
  readonly vehicleIds: ReadonlySet<string>;
}

function validateWatchlistInstrumentEntry(
  errors: string[],
  instrument: BackupWatchlistInstrument,
  state: WatchlistInstrumentState,
): void {
  if (state.watchlistById.has(instrument.id)) {
    errors.push(
      `Instrumento de Watchlist duplicado con id "${instrument.id}".`,
    );
  } else {
    state.watchlistById.set(instrument.id, instrument);
  }

  validateNonBlankText(
    errors,
    `Watchlist "${instrument.id}" (name)`,
    instrument.name,
  );

  if (
    instrument.terBps !== null &&
    (!Number.isSafeInteger(instrument.terBps) ||
      instrument.terBps < MIN_TER_BPS ||
      instrument.terBps > MAX_TER_BPS)
  ) {
    errors.push(
      `Watchlist "${instrument.id}" (terBps): el TER (${String(instrument.terBps)}) debe ser un entero entre ${MIN_TER_BPS} y ${MAX_TER_BPS}.`,
    );
  }

  if (instrument.linkedVehicleId !== null) {
    if (instrument.type === "index") {
      errors.push(
        `Watchlist "${instrument.id}": un índice de referencia no puede tener linkedVehicleId.`,
      );
    }
    if (!state.vehicleIds.has(instrument.linkedVehicleId)) {
      errors.push(
        `Watchlist "${instrument.id}" referencia un vehículo vinculado inexistente ("${instrument.linkedVehicleId}").`,
      );
    }
  }

  validateBenchmarkKeyConsistency(
    errors,
    instrument,
    state.benchmarkKeys,
    WATCHLIST_BENCHMARK_LABELS,
  );
}

function detectBenchmarkCycle(
  errors: string[],
  instrumentId: string,
  targetId: string,
  watchlistById: ReadonlyMap<string, BackupWatchlistInstrument>,
): void {
  const visited = new Set<string>([instrumentId]);
  let cursor: string | null = targetId;

  while (cursor !== null) {
    if (visited.has(cursor)) {
      errors.push(
        `Watchlist "${instrumentId}": existe un ciclo de referencias en benchmarkInstrumentId.`,
      );
      return;
    }
    visited.add(cursor);
    cursor = watchlistById.get(cursor)?.benchmarkInstrumentId ?? null;
  }
}

function validateWatchlistBenchmarkRefs(
  errors: string[],
  instruments: readonly BackupWatchlistInstrument[],
  watchlistById: ReadonlyMap<string, BackupWatchlistInstrument>,
): void {
  for (const instrument of instruments) {
    if (instrument.benchmarkInstrumentId === null) {
      continue;
    }
    if (instrument.benchmarkInstrumentId === instrument.id) {
      errors.push(
        `Watchlist "${instrument.id}": un instrumento no puede referenciarse a sí mismo como benchmarkInstrumentId.`,
      );
      continue;
    }
    const target = watchlistById.get(instrument.benchmarkInstrumentId);
    if (target === undefined) {
      errors.push(
        `Watchlist "${instrument.id}" referencia un benchmarkInstrumentId inexistente ("${instrument.benchmarkInstrumentId}").`,
      );
      continue;
    }
    if (target.type !== "index") {
      errors.push(
        `Watchlist "${instrument.id}": benchmarkInstrumentId ("${instrument.benchmarkInstrumentId}") debe apuntar a un instrumento de tipo índice.`,
      );
      continue;
    }
    detectBenchmarkCycle(errors, instrument.id, target.id, watchlistById);
  }
}

function validateWatchlistLinkFields(
  errors: string[],
  link: BackupWatchlistLink,
): void {
  validateNonBlankText(
    errors,
    `Enlace de Watchlist "${link.id}" (label)`,
    link.label,
  );
  if (link.label.trim().length > MAX_LINK_LABEL_LENGTH) {
    errors.push(
      `Enlace de Watchlist "${link.id}" (label): supera el máximo de ${MAX_LINK_LABEL_LENGTH} caracteres.`,
    );
  }
  if (!isSafeHttpsUrl(link.url.trim())) {
    errors.push(
      `Enlace de Watchlist "${link.id}" (url): debe ser una URL https:// válida sin credenciales ni caracteres de control.`,
    );
  }
  if (!Number.isSafeInteger(link.sortOrder) || link.sortOrder < 0) {
    errors.push(
      `Enlace de Watchlist "${link.id}" (sortOrder): debe ser un entero mayor o igual que 0.`,
    );
  }
}

function validateWatchlistLinks(
  errors: string[],
  links: readonly BackupWatchlistLink[],
  watchlistIds: ReadonlySet<string>,
): void {
  const linkIds = new Set<string>();
  const linkCountByInstrument = new Map<string, number>();
  const linkLimitReported = new Set<string>();

  for (const link of links) {
    if (linkIds.has(link.id)) {
      errors.push(`Enlace de Watchlist duplicado con id "${link.id}".`);
    } else {
      linkIds.add(link.id);
    }

    if (!watchlistIds.has(link.instrumentId)) {
      errors.push(
        `Enlace de Watchlist "${link.id}" referencia un instrumento inexistente ("${link.instrumentId}").`,
      );
    } else {
      const nextCount = (linkCountByInstrument.get(link.instrumentId) ?? 0) + 1;
      linkCountByInstrument.set(link.instrumentId, nextCount);
      if (
        nextCount > MAX_WATCHLIST_LINKS &&
        !linkLimitReported.has(link.instrumentId)
      ) {
        linkLimitReported.add(link.instrumentId);
        errors.push(
          `Watchlist "${link.instrumentId}": supera el máximo permitido de ${MAX_WATCHLIST_LINKS} enlaces por instrumento.`,
        );
      }
    }

    validateWatchlistLinkFields(errors, link);
  }
}

function resolveNormalizedTag(
  errors: string[],
  tagEntry: BackupWatchlistTag,
): string {
  let expectedNormalizedTag: string | null = null;
  try {
    expectedNormalizedTag = normalizeWatchlistTag(tagEntry.tag).normalizedTag;
  } catch (err) {
    if (err instanceof ValidationError) {
      errors.push(`Etiqueta de Watchlist "${tagEntry.id}" (tag): ${err.message}`);
    } else {
      throw err;
    }
  }

  validateNonBlankText(
    errors,
    `Etiqueta de Watchlist "${tagEntry.id}" (normalizedTag)`,
    tagEntry.normalizedTag,
  );

  const declaredNormalized = tagEntry.normalizedTag.trim();
  if (
    expectedNormalizedTag !== null &&
    declaredNormalized !== expectedNormalizedTag
  ) {
    errors.push(
      `Etiqueta de Watchlist "${tagEntry.id}" (normalizedTag): "${tagEntry.normalizedTag}" no coincide con la forma normalizada esperada "${expectedNormalizedTag}".`,
    );
  }

  return expectedNormalizedTag ?? declaredNormalized.toLocaleLowerCase("es-ES");
}

function validateWatchlistTags(
  errors: string[],
  tags: readonly BackupWatchlistTag[],
  watchlistIds: ReadonlySet<string>,
): void {
  const tagIds = new Set<string>();
  const tagCompositeKeys = new Set<string>();
  const tagCountByInstrument = new Map<string, number>();
  const tagLimitReported = new Set<string>();

  for (const tagEntry of tags) {
    if (tagIds.has(tagEntry.id)) {
      errors.push(`Etiqueta de Watchlist duplicada con id "${tagEntry.id}".`);
    } else {
      tagIds.add(tagEntry.id);
    }

    if (!watchlistIds.has(tagEntry.instrumentId)) {
      errors.push(
        `Etiqueta de Watchlist "${tagEntry.id}" referencia un instrumento inexistente ("${tagEntry.instrumentId}").`,
      );
    } else {
      const nextCount =
        (tagCountByInstrument.get(tagEntry.instrumentId) ?? 0) + 1;
      tagCountByInstrument.set(tagEntry.instrumentId, nextCount);
      if (
        nextCount > MAX_WATCHLIST_TAGS &&
        !tagLimitReported.has(tagEntry.instrumentId)
      ) {
        tagLimitReported.add(tagEntry.instrumentId);
        errors.push(
          `Watchlist "${tagEntry.instrumentId}": supera el máximo permitido de ${MAX_WATCHLIST_TAGS} etiquetas por instrumento.`,
        );
      }
    }

    const effectiveNormalized = resolveNormalizedTag(errors, tagEntry);
    const compositeKey = `${tagEntry.instrumentId}::${effectiveNormalized}`;
    if (tagCompositeKeys.has(compositeKey)) {
      errors.push(
        `Etiqueta de Watchlist duplicada "${effectiveNormalized}" para el instrumento "${tagEntry.instrumentId}".`,
      );
    } else {
      tagCompositeKeys.add(compositeKey);
    }
  }
}

export function validateWatchlistSection(
  errors: string[],
  data: WatchlistBackupData,
  vehicleIds: ReadonlySet<string>,
): Set<string> {
  const state: WatchlistInstrumentState = {
    watchlistById: new Map<string, BackupWatchlistInstrument>(),
    benchmarkKeys: new Set<string>(),
    vehicleIds,
  };

  for (const instrument of data.watchlistInstruments) {
    validateWatchlistInstrumentEntry(errors, instrument, state);
  }

  validateWatchlistBenchmarkRefs(
    errors,
    data.watchlistInstruments,
    state.watchlistById,
  );

  const watchlistIds = new Set(state.watchlistById.keys());
  validateWatchlistLinks(errors, data.watchlistLinks, watchlistIds);
  validateWatchlistTags(errors, data.watchlistTags, watchlistIds);
  validateAnnualReturnsCollection(
    errors,
    data.watchlistAnnualReturns,
    watchlistIds,
    "Rentabilidad anual Watchlist",
  );
  validateMonthlyReturnsCollection(
    errors,
    data.watchlistMonthlyReturns,
    watchlistIds,
    "Rentabilidad mensual Watchlist",
  );

  return watchlistIds;
}
