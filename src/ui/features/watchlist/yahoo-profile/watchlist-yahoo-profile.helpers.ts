import type {
  ProfileEnrichFieldKey,
  ProfileEnrichFieldStatus,
} from "@/shared/contracts/enums.contract";
import type { WatchlistProfileProposedPatchDto } from "@/shared/contracts/profile-enrichment.contract";
import type { UpdateWatchlistInstrumentInput } from "@/shared/contracts/watchlist.contract";
import {
  formatAumMillionsToInput,
  formatDividendYieldBpsToInput,
  formatTerBpsToInput,
  type WatchlistFormValues,
} from "@/ui/features/watchlist/watchlist-form/watchlist-form.schema";

export interface ProfileFieldStatusMeta {
  readonly label: string;
  readonly variant: "positive" | "warning" | "neutral";
}

export function getProfileFieldStatusMeta(
  status: ProfileEnrichFieldStatus,
): ProfileFieldStatusMeta {
  switch (status) {
    case "new":
      return { label: "Nuevo", variant: "positive" };
    case "conflict":
      return { label: "Conflicto", variant: "warning" };
    case "unchanged":
      return { label: "Igual", variant: "neutral" };
    case "unavailable":
      return { label: "Sin dato", variant: "neutral" };
  }
}

export function isNumericProfileField(key: ProfileEnrichFieldKey): boolean {
  return key === "terBps" || key === "aum" || key === "dividendYieldBps";
}

export function buildSelectedProfileUpdatePatch(
  selectedKeys: ReadonlySet<ProfileEnrichFieldKey>,
  proposedPatch: WatchlistProfileProposedPatchDto,
): UpdateWatchlistInstrumentInput {
  const patch: UpdateWatchlistInstrumentInput = {};

  if (selectedKeys.has("assetManager")) {
    patch.assetManager = proposedPatch.assetManager;
  }
  if (selectedKeys.has("category")) {
    patch.category = proposedPatch.category;
  }
  if (selectedKeys.has("terBps")) {
    patch.terBps = proposedPatch.terBps;
  }
  if (selectedKeys.has("aum")) {
    patch.aumMillions = proposedPatch.aumMillions;
    patch.aumCurrency = proposedPatch.aumCurrency;
  }
  if (selectedKeys.has("dividendYieldBps")) {
    patch.dividendYieldBps = proposedPatch.dividendYieldBps;
  }
  if (selectedKeys.has("description")) {
    patch.description = proposedPatch.description;
  }

  return patch;
}

export type WatchlistFormProfilePatch = Partial<
  Pick<
    WatchlistFormValues,
    | "assetManager"
    | "category"
    | "terInput"
    | "aumMillionsInput"
    | "aumCurrency"
    | "dividendYieldInput"
    | "description"
  >
>;

export function buildSelectedProfileFormPatch(
  selectedKeys: ReadonlySet<ProfileEnrichFieldKey>,
  proposedPatch: WatchlistProfileProposedPatchDto,
): WatchlistFormProfilePatch {
  const patch: WatchlistFormProfilePatch = {};

  if (selectedKeys.has("assetManager")) {
    patch.assetManager = proposedPatch.assetManager ?? "";
  }
  if (selectedKeys.has("category")) {
    patch.category = proposedPatch.category ?? "";
  }
  if (selectedKeys.has("terBps")) {
    patch.terInput = formatTerBpsToInput(proposedPatch.terBps);
  }
  if (selectedKeys.has("aum")) {
    patch.aumMillionsInput = formatAumMillionsToInput(proposedPatch.aumMillions);
    patch.aumCurrency = proposedPatch.aumCurrency ?? "";
  }
  if (selectedKeys.has("dividendYieldBps")) {
    patch.dividendYieldInput = formatDividendYieldBpsToInput(
      proposedPatch.dividendYieldBps,
    );
  }
  if (selectedKeys.has("description")) {
    patch.description = proposedPatch.description ?? "";
  }

  return patch;
}
