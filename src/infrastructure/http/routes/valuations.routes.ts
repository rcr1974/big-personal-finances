import { Hono } from "hono";
import { z } from "zod";
import type { ValuationsUseCases } from "@/infrastructure/di/container";
import { parseJsonBody } from "@/infrastructure/http/helpers/parse-json";
import { sendValidatedJson } from "@/infrastructure/http/helpers/send-json";
import type { AppEnv } from "@/infrastructure/http/types";
import { YearMonthSchema } from "@/shared/contracts/common.contract";
import {
  UpsertValuationInputSchema,
  ValuationDtoSchema,
} from "@/shared/contracts/portfolio.contract";

const VehicleIdParamSchema = z.string().uuid("ID de vehículo no válido");

export function createValuationsRoutes(
  useCases: ValuationsUseCases,
): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  router.put("/:vehicleId/:yearMonth", async (c) => {
    const userId = c.get("userId");
    const vehicleId = VehicleIdParamSchema.parse(c.req.param("vehicleId"));
    const yearMonth = YearMonthSchema.parse(c.req.param("yearMonth"));
    const input = await parseJsonBody(c, UpsertValuationInputSchema);

    const result = await useCases.upsert.execute(
      userId,
      vehicleId,
      yearMonth,
      input,
    );

    return sendValidatedJson(c, ValuationDtoSchema, result, 200);
  });

  router.delete("/:vehicleId/:yearMonth", async (c) => {
    const userId = c.get("userId");
    const vehicleId = VehicleIdParamSchema.parse(c.req.param("vehicleId"));
    const yearMonth = YearMonthSchema.parse(c.req.param("yearMonth"));

    await useCases.remove.execute(userId, vehicleId, yearMonth);

    return c.body(null, 204);
  });

  return router;
}
