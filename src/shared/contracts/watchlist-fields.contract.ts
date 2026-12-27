import { z } from "zod";
import { WatchlistLinkProviderSchema } from "./enums.contract";

export const MAX_AUM_MILLIONS = 1_000_000_000;
export const MAX_DIVIDEND_YIELD_BPS = 100_000;

export const TerBpsSchema = z
  .number()
  .int("El TER en puntos básicos debe ser entero")
  .min(0, "El TER no puede ser negativo")
  .max(10000, "El TER no puede superar el 100,00%");

export const AumMillionsSchema = z
  .number()
  .int("El patrimonio en millones debe ser entero")
  .min(0, "El patrimonio no puede ser negativo")
  .max(MAX_AUM_MILLIONS, "El patrimonio supera el máximo permitido");

export const DividendYieldBpsSchema = z
  .number()
  .int("La rentabilidad por dividendo en puntos básicos debe ser entera")
  .min(0, "La rentabilidad por dividendo no puede ser negativa")
  .max(MAX_DIVIDEND_YIELD_BPS, "La rentabilidad por dividendo no puede superar el 1.000,00%");

function hasWhitespaceOrControlChar(value: string): boolean {
  if (/\s/.test(value)) {
    return true;
  }
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) {
      return true;
    }
  }
  return false;
}

export function isSafeHttpsUrl(raw: string): boolean {
  if (
    raw.length === 0 ||
    raw.length > 500 ||
    !/^https:\/\//i.test(raw) ||
    raw.includes("\\") ||
    hasWhitespaceOrControlChar(raw)
  ) {
    return false;
  }
  try {
    const parsed = new URL(raw);
    return (
      parsed.protocol === "https:" &&
      parsed.hostname.length > 0 &&
      parsed.username === "" &&
      parsed.password === "" &&
      parsed.href.length <= 500
    );
  } catch {
    return false;
  }
}

export const SafeHttpsUrlSchema = z
  .string()
  .trim()
  .min(1, "La URL es obligatoria")
  .max(500, "Máximo 500 caracteres")
  .refine(
    (raw) => isSafeHttpsUrl(raw),
    "Debe ser una URL válida que empiece por https://",
  )
  .transform((raw) => new URL(raw).href);

export const WatchlistLinkInputSchema = z.object({
  provider: WatchlistLinkProviderSchema,
  label: z
    .string()
    .trim()
    .min(1, "La etiqueta es obligatoria")
    .max(60, "Máximo 60 caracteres"),
  url: SafeHttpsUrlSchema,
});

export type WatchlistLinkInput = z.input<typeof WatchlistLinkInputSchema>;
export type ParsedWatchlistLinkInput = z.output<
  typeof WatchlistLinkInputSchema
>;

export const WatchlistLinkDtoSchema = WatchlistLinkInputSchema.extend({
  id: z.string().uuid(),
  sortOrder: z.number().int().min(0),
});

export type WatchlistLinkDto = z.infer<typeof WatchlistLinkDtoSchema>;

export const WatchlistTagInputSchema = z
  .string()
  .trim()
  .min(1, "La etiqueta no puede estar vacía")
  .max(40, "Máximo 40 caracteres por etiqueta")
  .transform((value) => value.replace(/\s+/g, " "));

export function createOptionalTextField(maxLength: number, uppercase = false) {
  return z
    .string()
    .trim()
    .max(maxLength, `Máximo ${maxLength} caracteres`)
    .nullable()
    .optional()
    .transform((v) => {
      if (v === undefined || v === null || v === "") {
        return null;
      }
      return uppercase ? v.toUpperCase() : v;
    });
}

export function updateOptionalTextField(maxLength: number, uppercase = false) {
  return z
    .string()
    .trim()
    .max(maxLength, `Máximo ${maxLength} caracteres`)
    .nullable()
    .optional()
    .transform((v) => {
      if (v === undefined) {
        return undefined;
      }
      if (v === null || v === "") {
        return null;
      }
      return uppercase ? v.toUpperCase() : v;
    });
}
