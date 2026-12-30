import { z } from "zod";
import { YahooTickerSchema } from "./common.contract";
import {
  XRayBlockSourceSchema,
  XRayCoverageStatusSchema,
  XRaySnapshotScopeSchema,
} from "./enums.contract";
import {
  MAX_XRAY_HOLDINGS,
  XRayHoldingSchema,
  XRaySectorWeightSchema,
} from "./xray.contract";

const NullableAllocationBpsSchema = z
  .number()
  .int()
  .min(0)
  .max(10000)
  .nullable();

const NullableValuationHundredthsSchema = z
  .number()
  .int()
  .min(0)
  .nullable();

export const BackupInstrumentXRaySnapshotV10Schema = z.object({
  id: z.string().uuid(),
  scope: XRaySnapshotScopeSchema,
  vehicleId: z.string().uuid().nullable(),
  analysisInstrumentId: z.string().uuid().nullable(),
  watchlistInstrumentId: z.string().uuid().nullable(),
  yahooTicker: YahooTickerSchema.nullable(),
  coverageStatus: XRayCoverageStatusSchema,
  stockBps: NullableAllocationBpsSchema,
  bondBps: NullableAllocationBpsSchema,
  cashBps: NullableAllocationBpsSchema,
  otherBps: NullableAllocationBpsSchema,
  assetAllocationSource: XRayBlockSourceSchema,
  peHundredths: NullableValuationHundredthsSchema,
  pbHundredths: NullableValuationHundredthsSchema,
  peCategoryHundredths: NullableValuationHundredthsSchema,
  pbCategoryHundredths: NullableValuationHundredthsSchema,
  topHoldings: z.array(XRayHoldingSchema).max(MAX_XRAY_HOLDINGS),
  sectorWeights: z.array(XRaySectorWeightSchema).max(11),
  sectorWeightsSource: XRayBlockSourceSchema,
  fetchedAt: z.string().datetime().nullable(),
  updatedAt: z.string().datetime(),
});

export type BackupInstrumentXRaySnapshotV10Dto = z.infer<
  typeof BackupInstrumentXRaySnapshotV10Schema
>;
