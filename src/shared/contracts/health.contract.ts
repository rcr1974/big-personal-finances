import { z } from "zod";

export const APP_IDENTITY = "cierre-personal-finances" as const;

export const HealthResponseSchema = z.object({
  app: z.literal(APP_IDENTITY),
  status: z.literal("ok"),
  version: z.string().min(1),
  timestamp: z.string().datetime(),
});

export type HealthResponseDto = z.infer<typeof HealthResponseSchema>;
