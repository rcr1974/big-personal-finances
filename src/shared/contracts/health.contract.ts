import { z } from "zod";

export const HealthResponseSchema = z.object({
  status: z.literal("ok"),
  version: z.string().min(1),
  timestamp: z.string().datetime(),
});

export type HealthResponseDto = z.infer<typeof HealthResponseSchema>;
