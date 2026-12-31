import { z } from "zod";

export const AppSettingsDtoSchema = z.object({
  currency: z.literal("EUR"),
  anomalyThresholdPct: z.number().int().min(5).max(100),
  anomalyAlertsEnabled: z.boolean(),
  lastBackupAt: z.string().datetime().nullable(),
  updatedAt: z.string().datetime(),
});

export type AppSettingsDto = z.infer<typeof AppSettingsDtoSchema>;

export const UpdateSettingsInputSchema = z
  .object({
    anomalyThresholdPct: z
      .number()
      .int("Debe ser un porcentaje entero")
      .min(5, "Mínimo 5%")
      .max(100, "Máximo 100%")
      .optional(),
    anomalyAlertsEnabled: z.boolean().optional(),
  })
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    message: "Debe proporcionar al menos un ajuste para actualizar",
  });

export type UpdateSettingsInput = z.infer<typeof UpdateSettingsInputSchema>;

export const DataCountsSchema = z.object({
  accounts: z.number().int().min(0),
  monthlyFlows: z.number().int().min(0),
  vehicles: z.number().int().min(0),
  valuations: z.number().int().min(0),
  transactions: z.number().int().min(0),
  goals: z.number().int().min(0),
  analysisInstruments: z.number().int().min(0),
  instrumentAnnualReturns: z.number().int().min(0),
  instrumentMonthlyReturns: z.number().int().min(0),
  watchlistInstruments: z.number().int().min(0),
  watchlistLinks: z.number().int().min(0),
  watchlistTags: z.number().int().min(0),
  watchlistAnnualReturns: z.number().int().min(0),
  watchlistMonthlyReturns: z.number().int().min(0),
  bucketTargets: z.number().int().min(0),
  instrumentXraySnapshots: z.number().int().min(0),
  instrumentDividendSnapshots: z.number().int().min(0),
  stressTestAssumptions: z.number().int().min(0),
  stressTestCustomCrises: z.number().int().min(0),
  catalogOptions: z.number().int().min(0),
  retirementScenarios: z.number().int().min(0),
  marketFundSheets: z.number().int().min(0),
  marketFundMonthlyQuotes: z.number().int().min(0),
});

export type DataCountsDto = z.infer<typeof DataCountsSchema>;

export const LoadDemoDataInputSchema = z.object({
  confirmOverwrite: z.literal(true, {
    message:
      "Debes confirmar la sobrescritura de datos enviando confirmOverwrite: true.",
  }),
});

export type LoadDemoDataInput = z.infer<typeof LoadDemoDataInputSchema>;

export const LoadDemoDataResponseSchema = z.object({
  loaded: z.literal(true),
  counts: DataCountsSchema,
});

export type LoadDemoDataResponseDto = z.infer<typeof LoadDemoDataResponseSchema>;

export const ResetAppDataInputSchema = z.object({
  confirmation: z.literal("BORRAR", {
    message: 'Debes confirmar el borrado enviando confirmation: "BORRAR".',
  }),
});

export type ResetAppDataInput = z.infer<typeof ResetAppDataInputSchema>;

export const ResetAppDataResponseSchema = z.object({
  reset: z.literal(true),
});

export type ResetAppDataResponseDto = z.infer<typeof ResetAppDataResponseSchema>;
