import { ValidationError } from "@/domain/errors/DomainError";

export const MAX_WATCHLIST_TAGS = 15;
const MAX_TAG_LENGTH = 40;

export interface WatchlistTag {
  readonly id: string;
  readonly userId: string;
  readonly instrumentId: string;
  readonly tag: string;
  readonly normalizedTag: string;
  readonly createdAt: string;
}

export interface CreateWatchlistTagParams {
  readonly id: string;
  readonly userId: string;
  readonly instrumentId: string;
  readonly tag: string;
  readonly createdAt: string;
}

export interface DeduplicateWatchlistTagsParams {
  readonly userId: string;
  readonly instrumentId: string;
  readonly tags: readonly string[];
  readonly createdAt: string;
  readonly generateId: () => string;
}

export function normalizeWatchlistTag(raw: string): {
  readonly tag: string;
  readonly normalizedTag: string;
} {
  const collapsed = raw.trim().replace(/\s+/g, " ");
  if (collapsed.length === 0) {
    throw new ValidationError("La etiqueta no puede estar vacía.", {
      field: "tags",
    });
  }
  if (collapsed.length > MAX_TAG_LENGTH) {
    throw new ValidationError(
      `Máximo ${MAX_TAG_LENGTH} caracteres por etiqueta.`,
      { field: "tags", maxLength: MAX_TAG_LENGTH },
    );
  }
  return {
    tag: collapsed,
    normalizedTag: collapsed.toLocaleLowerCase("es-ES"),
  };
}

export function createWatchlistTag(
  params: CreateWatchlistTagParams,
): WatchlistTag {
  const instrumentId = params.instrumentId.trim();
  if (instrumentId.length === 0) {
    throw new ValidationError("El identificador de instrumento es obligatorio.", {
      field: "instrumentId",
    });
  }

  const normalized = normalizeWatchlistTag(params.tag);

  return {
    id: params.id,
    userId: params.userId,
    instrumentId,
    tag: normalized.tag,
    normalizedTag: normalized.normalizedTag,
    createdAt: params.createdAt,
  };
}

export function deduplicateWatchlistTags(
  params: DeduplicateWatchlistTagsParams,
): WatchlistTag[] {
  if (params.tags.length > MAX_WATCHLIST_TAGS) {
    throw new ValidationError(
      `Un instrumento puede tener como máximo ${MAX_WATCHLIST_TAGS} etiquetas.`,
      { field: "tags", maxCount: MAX_WATCHLIST_TAGS },
    );
  }

  const seen = new Set<string>();
  const result: WatchlistTag[] = [];

  for (const rawTag of params.tags) {
    const normalized = normalizeWatchlistTag(rawTag);
    if (seen.has(normalized.normalizedTag)) {
      continue;
    }
    seen.add(normalized.normalizedTag);
    result.push({
      id: params.generateId(),
      userId: params.userId,
      instrumentId: params.instrumentId.trim(),
      tag: normalized.tag,
      normalizedTag: normalized.normalizedTag,
      createdAt: params.createdAt,
    });
  }

  if (result.length > MAX_WATCHLIST_TAGS) {
    throw new ValidationError(
      `Un instrumento puede tener como máximo ${MAX_WATCHLIST_TAGS} etiquetas.`,
      { field: "tags", maxCount: MAX_WATCHLIST_TAGS },
    );
  }

  return result;
}
