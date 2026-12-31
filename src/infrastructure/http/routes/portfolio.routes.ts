import { Hono } from "hono";
import { z } from "zod";
import type { PortfolioUseCases } from "@/infrastructure/di/container";
import { sendValidatedJson } from "@/infrastructure/http/helpers/send-json";
import type { AppEnv } from "@/infrastructure/http/types";
import {
  GetPortfolioOverviewResponseSchema,
  GetVehicleDetailResponseSchema,
  PortfolioQuerySchema,
  VehicleDetailQuerySchema,
} from "@/shared/contracts/portfolio.contract";

const VehicleIdParamSchema = z.string().uuid("ID de vehículo no válido");

function nonEmptyQueryParam(value: string | undefined): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export function createPortfolioRoutes(
  useCases: PortfolioUseCases,
): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  router.get("/", async (c) => {
    const userId = c.get("userId");
    const query = PortfolioQuerySchema.parse({
      asOfMonth: nonEmptyQueryParam(c.req.query("asOfMonth")),
      range: nonEmptyQueryParam(c.req.query("range")),
      includeArchived: nonEmptyQueryParam(c.req.query("includeArchived")),
    });

    const result = await useCases.getOverview.execute(userId, {
      asOfMonth: query.asOfMonth,
      range: query.range,
      includeArchived: query.includeArchived,
    });

    return sendValidatedJson(c, GetPortfolioOverviewResponseSchema, result, 200);
  });

  router.get("/:id", async (c) => {
    const userId = c.get("userId");
    const vehicleId = VehicleIdParamSchema.parse(c.req.param("id"));
    const query = VehicleDetailQuerySchema.parse({
      asOfMonth: nonEmptyQueryParam(c.req.query("asOfMonth")),
      range: nonEmptyQueryParam(c.req.query("range")),
    });

    const result = await useCases.getVehicleDetail.execute(userId, vehicleId, {
      asOfMonth: query.asOfMonth,
      range: query.range,
    });

    return sendValidatedJson(c, GetVehicleDetailResponseSchema, result, 200);
  });

  return router;
}
