import { ValidationError } from "@/domain/errors/DomainError";
import {
  WatchlistLinkProviderSchema,
  type WatchlistLinkProvider,
} from "@/shared/contracts/enums.contract";
import { isSafeHttpsUrl } from "@/shared/contracts/watchlist.contract";

export const MAX_WATCHLIST_LINKS = 10;
const MAX_LINK_LABEL_LENGTH = 60;

export interface WatchlistLink {
  readonly id: string;
  readonly userId: string;
  readonly instrumentId: string;
  readonly provider: WatchlistLinkProvider;
  readonly label: string;
  readonly url: string;
  readonly sortOrder: number;
  readonly createdAt: string;
}

export interface CreateWatchlistLinkParams {
  readonly id: string;
  readonly userId: string;
  readonly instrumentId: string;
  readonly provider: WatchlistLinkProvider;
  readonly label: string;
  readonly url: string;
  readonly sortOrder: number;
  readonly createdAt: string;
}

export interface WatchlistLinkDraft {
  readonly provider: WatchlistLinkProvider;
  readonly label: string;
  readonly url: string;
}

export interface BuildWatchlistLinksParams {
  readonly userId: string;
  readonly instrumentId: string;
  readonly links: readonly WatchlistLinkDraft[];
  readonly createdAt: string;
  readonly generateId: () => string;
}

export function validateSafeHttpsUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!isSafeHttpsUrl(trimmed)) {
    throw new ValidationError(
      "La URL debe ser válida y empezar por https:// sin credenciales ni caracteres no permitidos.",
      { field: "url" },
    );
  }
  return trimmed;
}

export function createWatchlistLink(
  params: CreateWatchlistLinkParams,
): WatchlistLink {
  const instrumentId = params.instrumentId.trim();
  if (instrumentId.length === 0) {
    throw new ValidationError("El identificador de instrumento es obligatorio.", {
      field: "instrumentId",
    });
  }

  const parsedProvider = WatchlistLinkProviderSchema.safeParse(params.provider);
  if (!parsedProvider.success) {
    throw new ValidationError("Proveedor de enlace no válido.", {
      field: "provider",
      value: params.provider,
    });
  }

  const label = params.label.trim();
  if (label.length === 0) {
    throw new ValidationError("La etiqueta del enlace es obligatoria.", {
      field: "label",
    });
  }
  if (label.length > MAX_LINK_LABEL_LENGTH) {
    throw new ValidationError(`Máximo ${MAX_LINK_LABEL_LENGTH} caracteres.`, {
      field: "label",
      maxLength: MAX_LINK_LABEL_LENGTH,
    });
  }

  const url = validateSafeHttpsUrl(params.url);

  if (!Number.isSafeInteger(params.sortOrder) || params.sortOrder < 0) {
    throw new ValidationError(
      "El orden del enlace debe ser un entero mayor o igual que 0.",
      { field: "sortOrder", value: params.sortOrder },
    );
  }

  return {
    id: params.id,
    userId: params.userId,
    instrumentId,
    provider: parsedProvider.data,
    label,
    url,
    sortOrder: params.sortOrder,
    createdAt: params.createdAt,
  };
}

export function buildWatchlistLinks(
  params: BuildWatchlistLinksParams,
): WatchlistLink[] {
  if (params.links.length > MAX_WATCHLIST_LINKS) {
    throw new ValidationError(
      `Un instrumento puede tener como máximo ${MAX_WATCHLIST_LINKS} enlaces.`,
      { field: "links", maxCount: MAX_WATCHLIST_LINKS },
    );
  }

  return params.links.map((draft, index) =>
    createWatchlistLink({
      id: params.generateId(),
      userId: params.userId,
      instrumentId: params.instrumentId,
      provider: draft.provider,
      label: draft.label,
      url: draft.url,
      sortOrder: index,
      createdAt: params.createdAt,
    }),
  );
}
