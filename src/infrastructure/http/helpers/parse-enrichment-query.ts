import type { Context } from "hono";
import type { AppEnv } from "@/infrastructure/http/types";
import {
  XRayOverlapQuerySchema,
  type XRayOverlapQuery,
} from "@/shared/contracts/xray.contract";
import { nonEmptyQueryParam } from "./parse-quantitative-query";

export function parseXRayOverlapQuery(c: Context<AppEnv>): XRayOverlapQuery {
  const repeatedIds = c.req.queries("instrumentIds");
  const rawInstrumentIds =
    repeatedIds !== undefined && repeatedIds.length > 1
      ? repeatedIds
      : nonEmptyQueryParam(c.req.query("instrumentIds"));

  return XRayOverlapQuerySchema.parse({
    mode: nonEmptyQueryParam(c.req.query("mode")),
    instrumentIds: rawInstrumentIds,
  });
}
