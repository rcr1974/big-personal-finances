import { describe, expect, it } from "vitest";
import {
  BulkAssignBucketsInputSchema,
  BulkAssignBucketsResponseSchema,
  KidRiskLevelSchema,
  UpdateBucketTargetsInputSchema,
  UpdateBucketTargetsResponseSchema,
} from "@/shared/contracts/buckets.contract";
import {
  BucketRebalanceStatusSchema,
  PatrimonialBucketSchema,
} from "@/shared/contracts/enums.contract";

const VALID_TARGETS = [
  { bucketKey: "safety_liquidity", targetBps: 1500, toleranceBps: 500 },
  { bucketKey: "defensive_income", targetBps: 3500, toleranceBps: 500 },
  { bucketKey: "liquid_growth", targetBps: 4000, toleranceBps: 500 },
  { bucketKey: "alternatives_illiquid", targetBps: 1000, toleranceBps: 500 },
] as const;

describe("buckets.contract — esquemas Zod", () => {
  describe("Enums patrimoniales", () => {
    it("acepta los 4 cubos patrimoniales y los 2 estados de rebalanceo", () => {
      expect(PatrimonialBucketSchema.parse("safety_liquidity")).toBe(
        "safety_liquidity",
      );
      expect(PatrimonialBucketSchema.parse("defensive_income")).toBe(
        "defensive_income",
      );
      expect(PatrimonialBucketSchema.parse("liquid_growth")).toBe(
        "liquid_growth",
      );
      expect(PatrimonialBucketSchema.parse("alternatives_illiquid")).toBe(
        "alternatives_illiquid",
      );
      expect(PatrimonialBucketSchema.safeParse("crypto_speculation").success).toBe(
        false,
      );

      expect(BucketRebalanceStatusSchema.parse("on_target")).toBe("on_target");
      expect(BucketRebalanceStatusSchema.parse("rebalance_required")).toBe(
        "rebalance_required",
      );
      expect(BucketRebalanceStatusSchema.safeParse("warning").success).toBe(
        false,
      );
    });
  });

  describe("KidRiskLevelSchema", () => {
    it("acepta enteros entre 0 y 7", () => {
      for (let level = 0; level <= 7; level += 1) {
        expect(KidRiskLevelSchema.parse(level)).toBe(level);
      }
    });

    it("rechaza negativos, mayores que 7 y decimales", () => {
      expect(KidRiskLevelSchema.safeParse(-1).success).toBe(false);
      expect(KidRiskLevelSchema.safeParse(8).success).toBe(false);
      expect(KidRiskLevelSchema.safeParse(3.5).success).toBe(false);
      expect(KidRiskLevelSchema.safeParse("4").success).toBe(false);
    });
  });

  describe("UpdateBucketTargetsInputSchema", () => {
    it("acepta exactamente 4 cubos distintos cuya suma es 10000 bps", () => {
      const parsed = UpdateBucketTargetsInputSchema.parse({
        targets: [...VALID_TARGETS],
      });
      expect(parsed.targets).toHaveLength(4);

      const boundary = UpdateBucketTargetsInputSchema.parse({
        targets: [
          { bucketKey: "safety_liquidity", targetBps: 10000, toleranceBps: 0 },
          { bucketKey: "defensive_income", targetBps: 0, toleranceBps: 10000 },
          { bucketKey: "liquid_growth", targetBps: 0, toleranceBps: 500 },
          { bucketKey: "alternatives_illiquid", targetBps: 0, toleranceBps: 500 },
        ],
      });
      expect(boundary.targets[0]?.targetBps).toBe(10000);
    });

    it("rechaza menos de 4 cubos, duplicados, suma distinta de 10000 y valores fuera de rango", () => {
      expect(
        UpdateBucketTargetsInputSchema.safeParse({
          targets: VALID_TARGETS.slice(0, 3),
        }).success,
      ).toBe(false);

      expect(
        UpdateBucketTargetsInputSchema.safeParse({
          targets: [
            { bucketKey: "safety_liquidity", targetBps: 2500, toleranceBps: 500 },
            { bucketKey: "safety_liquidity", targetBps: 2500, toleranceBps: 500 },
            { bucketKey: "liquid_growth", targetBps: 4000, toleranceBps: 500 },
            { bucketKey: "alternatives_illiquid", targetBps: 1000, toleranceBps: 500 },
          ],
        }).success,
      ).toBe(false);

      expect(
        UpdateBucketTargetsInputSchema.safeParse({
          targets: [
            { bucketKey: "safety_liquidity", targetBps: 1500, toleranceBps: 500 },
            { bucketKey: "defensive_income", targetBps: 3500, toleranceBps: 500 },
            { bucketKey: "liquid_growth", targetBps: 4000, toleranceBps: 500 },
            { bucketKey: "alternatives_illiquid", targetBps: 999, toleranceBps: 500 },
          ],
        }).success,
      ).toBe(false);

      expect(
        UpdateBucketTargetsInputSchema.safeParse({
          targets: [
            { bucketKey: "safety_liquidity", targetBps: -100, toleranceBps: 500 },
            { bucketKey: "defensive_income", targetBps: 3600, toleranceBps: 500 },
            { bucketKey: "liquid_growth", targetBps: 5500, toleranceBps: 500 },
            { bucketKey: "alternatives_illiquid", targetBps: 1000, toleranceBps: 500 },
          ],
        }).success,
      ).toBe(false);

      expect(
        UpdateBucketTargetsInputSchema.safeParse({
          targets: [
            { bucketKey: "safety_liquidity", targetBps: 1500, toleranceBps: 10001 },
            { bucketKey: "defensive_income", targetBps: 3500, toleranceBps: 500 },
            { bucketKey: "liquid_growth", targetBps: 4000, toleranceBps: 500 },
            { bucketKey: "alternatives_illiquid", targetBps: 1000, toleranceBps: 500 },
          ],
        }).success,
      ).toBe(false);
    });

    it("valida UpdateBucketTargetsResponseSchema", () => {
      const response = UpdateBucketTargetsResponseSchema.parse({
        targets: VALID_TARGETS.map((item) => ({
          ...item,
          updatedAt: "2026-04-01T10:00:00.000Z",
        })),
      });
      expect(response.targets).toHaveLength(4);
    });
  });

  describe("BulkAssignBucketsInputSchema", () => {
    const ACC_ID = "11111111-1111-4111-8111-111111111111";
    const VEH_ID = "22222222-2222-4222-8222-222222222222";

    it("acepta lotes válidos con cubo, KID, ambos o limpieza a null", () => {
      const parsed = BulkAssignBucketsInputSchema.parse({
        assignments: [
          {
            assetKind: "account",
            id: ACC_ID,
            bucketKey: "safety_liquidity",
            kidRiskLevel: 0,
          },
          {
            assetKind: "vehicle",
            id: VEH_ID,
            bucketKey: null,
          },
          {
            assetKind: "vehicle",
            id: VEH_ID,
            kidRiskLevel: null,
          },
        ],
      });
      expect(parsed.assignments).toHaveLength(3);

      const response = BulkAssignBucketsResponseSchema.parse({
        updatedAccountsCount: 1,
        updatedVehiclesCount: 1,
      });
      expect(response.updatedAccountsCount).toBe(1);
    });

    it("rechaza lote vacío, elemento sin cubo ni KID, UUID inválido, KID inválido o >200 elementos", () => {
      expect(
        BulkAssignBucketsInputSchema.safeParse({ assignments: [] }).success,
      ).toBe(false);

      expect(
        BulkAssignBucketsInputSchema.safeParse({
          assignments: [{ assetKind: "account", id: ACC_ID }],
        }).success,
      ).toBe(false);

      expect(
        BulkAssignBucketsInputSchema.safeParse({
          assignments: [
            { assetKind: "account", id: "not-a-uuid", kidRiskLevel: 1 },
          ],
        }).success,
      ).toBe(false);

      expect(
        BulkAssignBucketsInputSchema.safeParse({
          assignments: [{ assetKind: "vehicle", id: VEH_ID, kidRiskLevel: 8 }],
        }).success,
      ).toBe(false);

      const tooMany = Array.from({ length: 201 }, () => ({
        assetKind: "account" as const,
        id: ACC_ID,
        kidRiskLevel: 0,
      }));
      expect(
        BulkAssignBucketsInputSchema.safeParse({ assignments: tooMany })
          .success,
      ).toBe(false);
    });
  });
});
