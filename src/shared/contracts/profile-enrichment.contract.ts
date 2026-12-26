import { z } from "zod";
import { YahooTickerSchema } from "./common.contract";
import {
  ProfileEnrichFieldKeySchema,
  ProfileEnrichFieldStatusSchema,
} from "./enums.contract";
import {
  AumMillionsSchema,
  createOptionalTextField,
  DividendYieldBpsSchema,
  TerBpsSchema,
} from "./watchlist-fields.contract";

export const WatchlistProfileCurrentValuesSchema = z.object({
  assetManager: createOptionalTextField(100),
  category: createOptionalTextField(100),
  terBps: TerBpsSchema.nullable()
    .optional()
    .transform((v) => v ?? null),
  aumMillions: AumMillionsSchema.nullable()
    .optional()
    .transform((v) => v ?? null),
  aumCurrency: createOptionalTextField(12, true),
  dividendYieldBps: DividendYieldBpsSchema.nullable()
    .optional()
    .transform((v) => v ?? null),
  description: createOptionalTextField(2000),
});

export type WatchlistProfileCurrentValues = z.output<
  typeof WatchlistProfileCurrentValuesSchema
>;

export const PreviewWatchlistYahooProfileInputSchema = z.object({
  yahooTicker: YahooTickerSchema,
  instrumentId: z
    .string()
    .uuid("Identificador de instrumento no válido")
    .optional(),
  currentValues: WatchlistProfileCurrentValuesSchema.optional(),
});

export type PreviewWatchlistYahooProfileInput = z.input<
  typeof PreviewWatchlistYahooProfileInputSchema
>;
export type ParsedPreviewWatchlistYahooProfileInput = z.output<
  typeof PreviewWatchlistYahooProfileInputSchema
>;

export const WatchlistProfileFieldDiffSchema = z.object({
  key: ProfileEnrichFieldKeySchema,
  label: z.string().min(1),
  currentDisplay: z.string().nullable(),
  yahooDisplay: z.string().nullable(),
  status: ProfileEnrichFieldStatusSchema,
  selectable: z.boolean(),
  defaultSelected: z.boolean(),
});

export type WatchlistProfileFieldDiffDto = z.infer<
  typeof WatchlistProfileFieldDiffSchema
>;

export const WatchlistProfileProposedPatchSchema = z.object({
  assetManager: z.string().max(100).nullable(),
  category: z.string().max(100).nullable(),
  terBps: TerBpsSchema.nullable(),
  aumMillions: AumMillionsSchema.nullable(),
  aumCurrency: z.string().max(12).nullable(),
  dividendYieldBps: DividendYieldBpsSchema.nullable(),
  description: z.string().max(2000).nullable(),
});

export type WatchlistProfileProposedPatchDto = z.infer<
  typeof WatchlistProfileProposedPatchSchema
>;

export const PreviewWatchlistYahooProfileResponseSchema = z.object({
  yahooTicker: z.string().min(1).max(24),
  shortName: z.string().max(120).nullable(),
  currency: z.string().max(12).nullable(),
  availableCount: z.number().int().min(0).max(6),
  totalCount: z.literal(6),
  fields: z.array(WatchlistProfileFieldDiffSchema),
  proposedPatch: WatchlistProfileProposedPatchSchema,
});

export type PreviewWatchlistYahooProfileResponseDto = z.infer<
  typeof PreviewWatchlistYahooProfileResponseSchema
>;
