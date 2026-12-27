import { z } from "zod";
import { YahooTickerSchema } from "./common.contract";
import { YahooSearchQuoteTypeSchema } from "./enums.contract";

export const YAHOO_SEARCH_FORBIDDEN_REGEX = /[<>{}\\?#@]|https?:\/\//i;
export const YAHOO_SEARCH_ALLOWED_REGEX = /^[\p{L}\p{N} .,&'()/+\-^=_]+$/u;

function hasControlCharacters(value: string): boolean {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code <= 0x1f || code === 0x7f) {
      return true;
    }
  }
  return false;
}

export const YahooSearchQuerySchema = z.object({
  q: z
    .string()
    .trim()
    .min(2, "Introduce al menos 2 caracteres para buscar")
    .max(80, "Máximo 80 caracteres")
    .refine(
      (value) =>
        !hasControlCharacters(value) &&
        !YAHOO_SEARCH_FORBIDDEN_REGEX.test(value) &&
        YAHOO_SEARCH_ALLOWED_REGEX.test(value),
      "Consulta de búsqueda no válida",
    ),
});

export type YahooSearchQueryInput = z.input<typeof YahooSearchQuerySchema>;
export type ParsedYahooSearchQuery = z.output<typeof YahooSearchQuerySchema>;

export const YahooSymbolCandidateSchema = z.object({
  symbol: YahooTickerSchema,
  name: z.string().min(1).max(160),
  exchange: z.string().max(40).nullable(),
  exchangeDisplay: z.string().max(80).nullable(),
  quoteType: YahooSearchQuoteTypeSchema,
  currency: z.string().max(12).nullable(),
  isEur: z.boolean(),
  isEuropeanExchange: z.boolean(),
});

export type YahooSymbolCandidateDto = z.infer<
  typeof YahooSymbolCandidateSchema
>;

export const SearchYahooSymbolsResponseSchema = z.object({
  query: z.string().min(2),
  currencyEnriched: z.boolean(),
  candidates: z.array(YahooSymbolCandidateSchema).max(10),
});

export type SearchYahooSymbolsResponseDto = z.infer<
  typeof SearchYahooSymbolsResponseSchema
>;
