import { z } from "zod";
import { OptionalYahooTickerInputSchema } from "@/shared/contracts/common.contract";
import {
  InstrumentTypeSchema,
  type WatchlistLinkProvider,
  WatchlistLinkProviderSchema,
} from "@/shared/contracts/enums.contract";
import {
  AumMillionsSchema,
  type CreateWatchlistInstrumentInput,
  CreateWatchlistInstrumentInputSchema,
  DividendYieldBpsSchema,
  SafeHttpsUrlSchema,
  TerBpsSchema,
  type WatchlistInstrumentDto,
  WatchlistTagInputSchema,
} from "@/shared/contracts/watchlist.contract";
import type { WatchlistProfileCurrentValues } from "@/shared/contracts/profile-enrichment.contract";
import { formatBpsToPercent, parsePercentInputToBps } from "@/shared/formatters";

export const WATCHLIST_FORM_ID = "watchlist-instrument-form";
export const NO_SELECTION = "__none__";
export const MAX_TAGS = 15;
export const MAX_LINKS = 10;

export const WATCHLIST_LINK_PROVIDER_OPTIONS: readonly {
  readonly value: WatchlistLinkProvider;
  readonly label: string;
}[] = [
  { value: "morningstar", label: "Morningstar" },
  { value: "finect", label: "Finect" },
  { value: "justetf", label: "JustETF" },
  { value: "prospectus", label: "Folleto / KID" },
  { value: "other", label: "Otro" },
];

export function parseTerInputToBps(raw: string): number | null {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return null;
  }
  const bps = parsePercentInputToBps(trimmed);
  if (bps === null) {
    return Number.NaN;
  }
  const validated = TerBpsSchema.safeParse(bps);
  return validated.success ? validated.data : Number.NaN;
}

export function formatTerBpsToInput(terBps: number | null): string {
  if (terBps === null) {
    return "";
  }
  return formatBpsToPercent(terBps, { showSign: false, decimals: 2 }).replace(
    /%$/,
    "",
  );
}

export function parseAumMillionsInput(raw: string): number | null {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return null;
  }
  if (!/^\d+$/.test(trimmed) && !/^\d{1,3}(?:\.\d{3})+$/.test(trimmed)) {
    return Number.NaN;
  }
  const digits = trimmed.replaceAll(".", "");
  const parsed = Number.parseInt(digits, 10);
  const validated = AumMillionsSchema.safeParse(parsed);
  return validated.success ? validated.data : Number.NaN;
}

export function formatAumMillionsToInput(aumMillions: number | null): string {
  if (aumMillions === null) {
    return "";
  }
  return String(aumMillions);
}

export function parseDividendYieldInputToBps(raw: string): number | null {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return null;
  }
  const bps = parsePercentInputToBps(trimmed);
  if (bps === null) {
    return Number.NaN;
  }
  const validated = DividendYieldBpsSchema.safeParse(bps);
  return validated.success ? validated.data : Number.NaN;
}

export function formatDividendYieldBpsToInput(
  dividendYieldBps: number | null,
): string {
  if (dividendYieldBps === null) {
    return "";
  }
  return formatBpsToPercent(dividendYieldBps, {
    showSign: false,
    decimals: 2,
  }).replace(/%$/, "");
}

export const WatchlistFormSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "El nombre es obligatorio")
      .max(120, "Máximo 120 caracteres"),
    type: InstrumentTypeSchema,
    assetManager: z.string().trim().max(100, "Máximo 100 caracteres"),
    category: z.string().trim().max(100, "Máximo 100 caracteres"),
    aumMillionsInput: z.string(),
    aumCurrency: z.string().trim().max(12, "Máximo 12 caracteres"),
    dividendYieldInput: z.string(),
    isin: z.string().trim().max(20, "Máximo 20 caracteres"),
    ticker: z.string().trim().max(24, "Máximo 24 caracteres"),
    yahooTicker: z.string().superRefine((raw, ctx) => {
      const parsed = OptionalYahooTickerInputSchema.safeParse(raw);
      if (!parsed.success) {
        ctx.addIssue({
          code: "custom",
          message:
            parsed.error.issues[0]?.message ??
            "Formato de ticker Yahoo no válido (ej. VWCE.DE o 0P00000RQC.F)",
        });
      }
    }),
    morningstarId: z.string().trim().max(32, "Máximo 32 caracteres"),
    terInput: z.string(),
    linkedVehicleId: z.string(),
    benchmarkInstrumentId: z.string(),
    benchmarkLabel: z.string().trim().max(120, "Máximo 120 caracteres"),
    description: z.string().trim().max(2000, "Máximo 2000 caracteres"),
    notes: z.string().trim().max(2000, "Máximo 2000 caracteres"),
    tags: z.array(WatchlistTagInputSchema).max(MAX_TAGS, "Máximo 15 etiquetas"),
    links: z
      .array(
        z.object({
          provider: WatchlistLinkProviderSchema,
          label: z
            .string()
            .trim()
            .min(1, "La etiqueta es obligatoria")
            .max(60, "Máximo 60 caracteres"),
          url: SafeHttpsUrlSchema,
        }),
      )
      .max(MAX_LINKS, "Máximo 10 enlaces"),
  })
  .superRefine((data, ctx) => {
    const parsedTer = parseTerInputToBps(data.terInput);
    if (parsedTer !== null && Number.isNaN(parsedTer)) {
      ctx.addIssue({
        code: "custom",
        path: ["terInput"],
        message: "Introduce un TER válido entre 0,00% y 100,00%",
      });
    }
    const parsedAum = parseAumMillionsInput(data.aumMillionsInput);
    if (parsedAum !== null && Number.isNaN(parsedAum)) {
      ctx.addIssue({
        code: "custom",
        path: ["aumMillionsInput"],
        message: "Introduce un patrimonio entero en millones (≥ 0)",
      });
    }
    const parsedYield = parseDividendYieldInputToBps(data.dividendYieldInput);
    if (parsedYield !== null && Number.isNaN(parsedYield)) {
      ctx.addIssue({
        code: "custom",
        path: ["dividendYieldInput"],
        message:
          "Introduce una rentabilidad por dividendo válida entre 0,00% y 1.000,00%",
      });
    }
  });

export type WatchlistFormValues = z.infer<typeof WatchlistFormSchema>;

export function getWatchlistFormDefaults(
  instrument: WatchlistInstrumentDto | null | undefined,
  defaultBenchmarkId: string | null,
  defaultInstrumentType = "fund",
): WatchlistFormValues {
  if (instrument !== null && instrument !== undefined) {
    return {
      name: instrument.name,
      type: instrument.type,
      assetManager: instrument.assetManager ?? "",
      category: instrument.category ?? "",
      aumMillionsInput: formatAumMillionsToInput(instrument.aumMillions),
      aumCurrency: instrument.aumCurrency ?? "",
      dividendYieldInput: formatDividendYieldBpsToInput(
        instrument.dividendYieldBps,
      ),
      isin: instrument.isin ?? "",
      ticker: instrument.ticker ?? "",
      yahooTicker: instrument.yahooTicker ?? "",
      morningstarId: instrument.morningstarId ?? "",
      terInput: formatTerBpsToInput(instrument.terBps),
      linkedVehicleId:
        instrument.type === "index"
          ? NO_SELECTION
          : (instrument.linkedVehicleId ?? NO_SELECTION),
      benchmarkInstrumentId: instrument.benchmarkInstrumentId ?? NO_SELECTION,
      benchmarkLabel: instrument.benchmarkLabel ?? "",
      description: instrument.description ?? "",
      notes: instrument.notes ?? "",
      tags: [...instrument.tags],
      links: instrument.links.map((link) => ({
        provider: link.provider,
        label: link.label,
        url: link.url,
      })),
    };
  }

  return {
    name: "",
    type: defaultInstrumentType,
    assetManager: "",
    category: "",
    aumMillionsInput: "",
    aumCurrency: "",
    dividendYieldInput: "",
    isin: "",
    ticker: "",
    yahooTicker: "",
    morningstarId: "",
    terInput: "",
    linkedVehicleId: NO_SELECTION,
    benchmarkInstrumentId: defaultBenchmarkId ?? NO_SELECTION,
    benchmarkLabel: "",
    description: "",
    notes: "",
    tags: [],
    links: [],
  };
}

export function buildWatchlistInstrumentPayload(
  values: WatchlistFormValues,
): CreateWatchlistInstrumentInput | null {
  const parsedTer = parseTerInputToBps(values.terInput);
  const parsedAum = parseAumMillionsInput(values.aumMillionsInput);
  const parsedYield = parseDividendYieldInputToBps(values.dividendYieldInput);
  if (
    (parsedTer !== null && Number.isNaN(parsedTer)) ||
    (parsedAum !== null && Number.isNaN(parsedAum)) ||
    (parsedYield !== null && Number.isNaN(parsedYield))
  ) {
    return null;
  }

  return CreateWatchlistInstrumentInputSchema.parse({
    name: values.name,
    isin: values.isin.length > 0 ? values.isin : null,
    ticker: values.ticker.length > 0 ? values.ticker : null,
    yahooTicker: values.yahooTicker,
    morningstarId:
      values.morningstarId.length > 0 ? values.morningstarId : null,
    type: values.type,
    assetManager: values.assetManager.length > 0 ? values.assetManager : null,
    category: values.category.length > 0 ? values.category : null,
    aumMillions: parsedAum,
    aumCurrency: values.aumCurrency.length > 0 ? values.aumCurrency : null,
    dividendYieldBps: parsedYield,
    terBps: parsedTer,
    benchmarkInstrumentId:
      values.benchmarkInstrumentId === NO_SELECTION
        ? null
        : values.benchmarkInstrumentId,
    benchmarkLabel:
      values.benchmarkLabel.length > 0 ? values.benchmarkLabel : null,
    linkedVehicleId:
      values.type === "index" || values.linkedVehicleId === NO_SELECTION
        ? null
        : values.linkedVehicleId,
    description: values.description.length > 0 ? values.description : null,
    notes: values.notes.length > 0 ? values.notes : null,
    links: values.links,
    tags: values.tags,
  });
}

export function extractCurrentProfileValuesFromForm(
  values: WatchlistFormValues,
): WatchlistProfileCurrentValues {
  const parsedTer = parseTerInputToBps(values.terInput);
  const parsedAum = parseAumMillionsInput(values.aumMillionsInput);
  const parsedYield = parseDividendYieldInputToBps(values.dividendYieldInput);
  const trimmedAumCurrency = values.aumCurrency.trim().toUpperCase();

  return {
    assetManager: values.assetManager.trim() || null,
    category: values.category.trim() || null,
    terBps: parsedTer !== null && !Number.isNaN(parsedTer) ? parsedTer : null,
    aumMillions:
      parsedAum !== null && !Number.isNaN(parsedAum) ? parsedAum : null,
    aumCurrency: trimmedAumCurrency.length > 0 ? trimmedAumCurrency : null,
    dividendYieldBps:
      parsedYield !== null && !Number.isNaN(parsedYield) ? parsedYield : null,
    description: values.description.trim() || null,
  };
}
