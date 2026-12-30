import { Hono } from "hono";
import type { VehiclesUseCases } from "@/infrastructure/di/container";
import { parseJsonBody } from "@/infrastructure/http/helpers/parse-json";
import type { AppEnv } from "@/infrastructure/http/types";
import { UuidParamSchema } from "@/shared/contracts/common.contract";
import {
  CreateVehicleInputSchema,
  ListVehiclesQuerySchema,
  ListVehiclesResponseSchema,
  UpdateVehicleInputSchema,
  VehicleDtoSchema,
} from "@/shared/contracts/vehicles.contract";
import {
  GetInstrumentXRayResponseSchema,
  SaveManualXRayCompositionInputSchema,
} from "@/shared/contracts/xray.contract";

function nonEmptyQueryParam(value: string | undefined): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export function createVehiclesRoutes(
  useCases: VehiclesUseCases,
): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  router.get("/", async (c) => {
    const userId = c.get("userId");
    const query = ListVehiclesQuerySchema.parse({
      search: nonEmptyQueryParam(c.req.query("search")),
      type: nonEmptyQueryParam(c.req.query("type")),
      institution: nonEmptyQueryParam(c.req.query("institution")),
      includeArchived: nonEmptyQueryParam(c.req.query("includeArchived")),
    });

    const result = await useCases.list.execute(userId, {
      search: query.search,
      type: query.type,
      institution: query.institution,
      includeArchived: query.includeArchived,
    });

    return c.json(ListVehiclesResponseSchema.parse(result), 200);
  });

  router.post("/", async (c) => {
    const userId = c.get("userId");
    const input = await parseJsonBody(c, CreateVehicleInputSchema);

    const created = await useCases.create.execute(userId, input);

    return c.json(VehicleDtoSchema.parse(created), 201);
  });

  router.get("/:id/xray", async (c) => {
    const userId = c.get("userId");
    const vehicleId = UuidParamSchema.parse(c.req.param("id"));

    const result = await useCases.getXRay.execute(userId, "vehicle", vehicleId);

    return c.json(GetInstrumentXRayResponseSchema.parse(result), 200);
  });

  router.put("/:id/xray", async (c) => {
    const userId = c.get("userId");
    const vehicleId = UuidParamSchema.parse(c.req.param("id"));
    const input = await parseJsonBody(c, SaveManualXRayCompositionInputSchema);

    const saved = await useCases.saveXRay.execute(
      userId,
      "vehicle",
      vehicleId,
      input,
    );

    return c.json(GetInstrumentXRayResponseSchema.parse(saved), 200);
  });

  router.patch("/:id", async (c) => {
    const userId = c.get("userId");
    const vehicleId = UuidParamSchema.parse(c.req.param("id"));
    const input = await parseJsonBody(c, UpdateVehicleInputSchema);

    const updated = await useCases.update.execute(userId, vehicleId, input);

    return c.json(VehicleDtoSchema.parse(updated), 200);
  });

  router.post("/:id/archive", async (c) => {
    const userId = c.get("userId");
    const vehicleId = UuidParamSchema.parse(c.req.param("id"));

    const archived = await useCases.archive.execute(userId, vehicleId);

    return c.json(VehicleDtoSchema.parse(archived), 200);
  });

  router.post("/:id/unarchive", async (c) => {
    const userId = c.get("userId");
    const vehicleId = UuidParamSchema.parse(c.req.param("id"));

    const unarchived = await useCases.unarchive.execute(userId, vehicleId);

    return c.json(VehicleDtoSchema.parse(unarchived), 200);
  });

  router.delete("/:id", async (c) => {
    const userId = c.get("userId");
    const vehicleId = UuidParamSchema.parse(c.req.param("id"));

    await useCases.remove.execute(userId, vehicleId);

    return c.body(null, 204);
  });

  return router;
}
