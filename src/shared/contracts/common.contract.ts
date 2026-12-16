import { z } from "zod";

export const ApiErrorSchema = z.object({
  code: z.string().min(1),
  message: z.string().min(1),
  details: z.record(z.string(), z.unknown()).optional(),
});

export type ApiErrorDto = z.infer<typeof ApiErrorSchema>;

export const YearMonthSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Formato esperado YYYY-MM");

export type YearMonthString = z.infer<typeof YearMonthSchema>;

export const IsoDateSchema = z
  .string()
  .regex(
    /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/,
    "Formato esperado YYYY-MM-DD",
  );

export const CentsSchema = z
  .number()
  .int("El importe debe ser un entero en céntimos");
