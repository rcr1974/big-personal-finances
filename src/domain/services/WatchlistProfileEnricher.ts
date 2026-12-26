import type { MarketInstrumentProfileData } from "@/domain/ports/MarketDataProvider";
import type {
  ProfileEnrichFieldKey,
  ProfileEnrichFieldStatus,
} from "@/shared/contracts/enums.contract";
import type {
  PreviewWatchlistYahooProfileResponseDto,
  WatchlistProfileFieldDiffDto,
  WatchlistProfileProposedPatchDto,
} from "@/shared/contracts/profile-enrichment.contract";
import {
  formatAumMillions,
  formatBpsToPercent,
} from "@/shared/formatters";

export interface WatchlistProfileSnapshot {
  readonly assetManager: string | null;
  readonly category: string | null;
  readonly terBps: number | null;
  readonly aumMillions: number | null;
  readonly aumCurrency: string | null;
  readonly dividendYieldBps: number | null;
  readonly description: string | null;
}

export interface BuildWatchlistProfilePreviewParams {
  readonly yahooTicker: string;
  readonly yahooProfile: MarketInstrumentProfileData;
  readonly current: WatchlistProfileSnapshot;
}

export const EMPTY_WATCHLIST_PROFILE_SNAPSHOT: WatchlistProfileSnapshot = {
  assetManager: null,
  category: null,
  terBps: null,
  aumMillions: null,
  aumCurrency: null,
  dividendYieldBps: null,
  description: null,
};

const TOTAL_ENRICHABLE_FIELDS = 6 as const;

function normalizeText(raw: string | null | undefined): string | null {
  if (raw === undefined || raw === null) {
    return null;
  }
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function normalizeCurrency(raw: string | null | undefined): string | null {
  const normalized = normalizeText(raw);
  return normalized !== null ? normalized.toUpperCase() : null;
}

function classifyDiffStatus(params: {
  readonly hasCurrent: boolean;
  readonly hasYahoo: boolean;
  readonly isEqual: boolean;
}): {
  readonly status: ProfileEnrichFieldStatus;
  readonly selectable: boolean;
  readonly defaultSelected: boolean;
} {
  if (!params.hasYahoo) {
    return { status: "unavailable", selectable: false, defaultSelected: false };
  }
  if (!params.hasCurrent) {
    return { status: "new", selectable: true, defaultSelected: true };
  }
  if (params.isEqual) {
    return { status: "unchanged", selectable: false, defaultSelected: false };
  }
  return { status: "conflict", selectable: true, defaultSelected: false };
}

function buildTextFieldDiff(params: {
  readonly key: ProfileEnrichFieldKey;
  readonly label: string;
  readonly currentValue: string | null;
  readonly yahooValue: string | null;
}): WatchlistProfileFieldDiffDto {
  const current = normalizeText(params.currentValue);
  const yahoo = normalizeText(params.yahooValue);
  const classification = classifyDiffStatus({
    hasCurrent: current !== null,
    hasYahoo: yahoo !== null,
    isEqual: current !== null && yahoo !== null && current === yahoo,
  });

  return {
    key: params.key,
    label: params.label,
    currentDisplay: current,
    yahooDisplay: yahoo,
    ...classification,
  };
}

function buildBpsFieldDiff(params: {
  readonly key: ProfileEnrichFieldKey;
  readonly label: string;
  readonly currentValue: number | null;
  readonly yahooValue: number | null;
}): WatchlistProfileFieldDiffDto {
  const current = params.currentValue;
  const yahoo = params.yahooValue;
  const classification = classifyDiffStatus({
    hasCurrent: current !== null,
    hasYahoo: yahoo !== null,
    isEqual: current !== null && yahoo !== null && current === yahoo,
  });

  return {
    key: params.key,
    label: params.label,
    currentDisplay:
      current !== null ? formatBpsToPercent(current, { decimals: 2 }) : null,
    yahooDisplay:
      yahoo !== null ? formatBpsToPercent(yahoo, { decimals: 2 }) : null,
    ...classification,
  };
}

function buildAumFieldDiff(params: {
  readonly currentMillions: number | null;
  readonly currentCurrency: string | null;
  readonly yahooMillions: number | null;
  readonly yahooCurrency: string | null;
}): WatchlistProfileFieldDiffDto {
  const currentCurrency = normalizeCurrency(params.currentCurrency);
  const yahooCurrency = normalizeCurrency(params.yahooCurrency);
  const hasCurrent = params.currentMillions !== null;
  const hasYahoo = params.yahooMillions !== null;
  const isEqual =
    hasCurrent &&
    hasYahoo &&
    params.currentMillions === params.yahooMillions &&
    currentCurrency === yahooCurrency;

  const classification = classifyDiffStatus({
    hasCurrent,
    hasYahoo,
    isEqual,
  });

  return {
    key: "aum",
    label: "Patrimonio (AUM)",
    currentDisplay: hasCurrent
      ? formatAumMillions(params.currentMillions, currentCurrency)
      : null,
    yahooDisplay: hasYahoo
      ? formatAumMillions(params.yahooMillions, yahooCurrency)
      : null,
    ...classification,
  };
}

function buildProposedPatch(
  yahooProfile: MarketInstrumentProfileData,
  effectiveAumCurrency: string | null,
): WatchlistProfileProposedPatchDto {
  return {
    assetManager: normalizeText(yahooProfile.assetManager),
    category: normalizeText(yahooProfile.category),
    terBps: yahooProfile.terBps,
    aumMillions: yahooProfile.aumMillions,
    aumCurrency:
      yahooProfile.aumMillions !== null ? effectiveAumCurrency : null,
    dividendYieldBps: yahooProfile.dividendYieldBps,
    description: normalizeText(yahooProfile.description),
  };
}

export const WatchlistProfileEnricher = {
  buildPreview(
    params: BuildWatchlistProfilePreviewParams,
  ): PreviewWatchlistYahooProfileResponseDto {
    const normalizedTicker = params.yahooTicker.trim().toUpperCase();
    const profileCurrency = normalizeCurrency(params.yahooProfile.currency);
    const yahooAumCurrency =
      params.yahooProfile.aumMillions !== null
        ? (normalizeCurrency(params.yahooProfile.aumCurrency) ??
          profileCurrency)
        : null;

    const proposedPatch = buildProposedPatch(
      params.yahooProfile,
      yahooAumCurrency,
    );

    const fields: WatchlistProfileFieldDiffDto[] = [
      buildTextFieldDiff({
        key: "assetManager",
        label: "Gestora",
        currentValue: params.current.assetManager,
        yahooValue: proposedPatch.assetManager,
      }),
      buildTextFieldDiff({
        key: "category",
        label: "Categoría",
        currentValue: params.current.category,
        yahooValue: proposedPatch.category,
      }),
      buildBpsFieldDiff({
        key: "terBps",
        label: "TER anual",
        currentValue: params.current.terBps,
        yahooValue: proposedPatch.terBps,
      }),
      buildAumFieldDiff({
        currentMillions: params.current.aumMillions,
        currentCurrency: params.current.aumCurrency,
        yahooMillions: proposedPatch.aumMillions,
        yahooCurrency: proposedPatch.aumCurrency,
      }),
      buildBpsFieldDiff({
        key: "dividendYieldBps",
        label: "Rentabilidad por dividendo",
        currentValue: params.current.dividendYieldBps,
        yahooValue: proposedPatch.dividendYieldBps,
      }),
      buildTextFieldDiff({
        key: "description",
        label: "Descripción",
        currentValue: params.current.description,
        yahooValue: proposedPatch.description,
      }),
    ];

    const availableCount = fields.filter(
      (field) => field.status !== "unavailable",
    ).length;

    return {
      yahooTicker: normalizedTicker,
      shortName: normalizeText(params.yahooProfile.shortName),
      currency: profileCurrency,
      availableCount,
      totalCount: TOTAL_ENRICHABLE_FIELDS,
      fields,
      proposedPatch,
    };
  },
};
