import { z } from "zod";

export const ShutdownResponseSchema = z.object({
  shuttingDown: z.literal(true),
});

export type ShutdownResponseDto = z.infer<typeof ShutdownResponseSchema>;
