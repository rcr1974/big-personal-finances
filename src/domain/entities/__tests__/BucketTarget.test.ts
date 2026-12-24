import { describe, expect, it } from "vitest";
import {
  BUCKET_TOTAL_TARGET_BPS,
  DEFAULT_BUCKET_TARGETS,
  PATRIMONIAL_BUCKET_ORDER,
  createBucketTarget,
  validateBucketTargetsSet,
} from "@/domain/entities/BucketTarget";
import { ValidationError } from "@/domain/errors/DomainError";

describe("BucketTarget entity — factoría e invariantes de dominio", () => {
  const NOW = "2026-04-01T10:00:00.000Z";

  it("define los 4 cubos en orden fijo con defaults sumando 10000 bps", () => {
    expect(PATRIMONIAL_BUCKET_ORDER).toEqual([
      "safety_liquidity",
      "defensive_income",
      "liquid_growth",
      "alternatives_illiquid",
    ]);

    const defaultSum = PATRIMONIAL_BUCKET_ORDER.reduce(
      (acc, key) => acc + DEFAULT_BUCKET_TARGETS[key].targetBps,
      0,
    );
    expect(defaultSum).toBe(BUCKET_TOTAL_TARGET_BPS);
  });

  it("crea una entidad BucketTarget válida y valida el conjunto completo de 4 cubos", () => {
    const targets = PATRIMONIAL_BUCKET_ORDER.map((bucketKey, index) =>
      createBucketTarget({
        id: `target-${index}`,
        userId: "user-1",
        bucketKey,
        targetBps: DEFAULT_BUCKET_TARGETS[bucketKey].targetBps,
        toleranceBps: DEFAULT_BUCKET_TARGETS[bucketKey].toleranceBps,
        updatedAt: NOW,
      }),
    );

    expect(targets[0]).toEqual({
      id: "target-0",
      userId: "user-1",
      bucketKey: "safety_liquidity",
      targetBps: 1500,
      toleranceBps: 500,
      updatedAt: NOW,
    });

    expect(() => validateBucketTargetsSet(targets)).not.toThrow();
  });

  it("lanza ValidationError ante bps fuera de rango, decimales o cubo inválido", () => {
    expect(() =>
      createBucketTarget({
        id: "t-1",
        userId: "user-1",
        bucketKey: "safety_liquidity",
        targetBps: -1,
        toleranceBps: 500,
        updatedAt: NOW,
      }),
    ).toThrow(ValidationError);

    expect(() =>
      createBucketTarget({
        id: "t-2",
        userId: "user-1",
        bucketKey: "safety_liquidity",
        targetBps: 10001,
        toleranceBps: 500,
        updatedAt: NOW,
      }),
    ).toThrow(ValidationError);

    expect(() =>
      createBucketTarget({
        id: "t-3",
        userId: "user-1",
        bucketKey: "safety_liquidity",
        targetBps: 1500.5,
        toleranceBps: 500,
        updatedAt: NOW,
      }),
    ).toThrow(ValidationError);

    expect(() =>
      createBucketTarget({
        id: "t-4",
        userId: "user-1",
        bucketKey: "safety_liquidity",
        targetBps: 1500,
        toleranceBps: -10,
        updatedAt: NOW,
      }),
    ).toThrow(ValidationError);
  });

  it("rechaza conjuntos incompletos, duplicados o cuya suma no sea 10000 bps", () => {
    const base = PATRIMONIAL_BUCKET_ORDER.map((bucketKey, index) =>
      createBucketTarget({
        id: `t-${index}`,
        userId: "user-1",
        bucketKey,
        targetBps: DEFAULT_BUCKET_TARGETS[bucketKey].targetBps,
        toleranceBps: 500,
        updatedAt: NOW,
      }),
    );

    expect(() => validateBucketTargetsSet(base.slice(0, 3))).toThrow(
      ValidationError,
    );

    const duplicated = [
      createBucketTarget({
        id: "d-1",
        userId: "user-1",
        bucketKey: "safety_liquidity",
        targetBps: 2500,
        toleranceBps: 500,
        updatedAt: NOW,
      }),
      createBucketTarget({
        id: "d-2",
        userId: "user-1",
        bucketKey: "safety_liquidity",
        targetBps: 2500,
        toleranceBps: 500,
        updatedAt: NOW,
      }),
      createBucketTarget({
        id: "d-3",
        userId: "user-1",
        bucketKey: "liquid_growth",
        targetBps: 4000,
        toleranceBps: 500,
        updatedAt: NOW,
      }),
      createBucketTarget({
        id: "d-4",
        userId: "user-1",
        bucketKey: "alternatives_illiquid",
        targetBps: 1000,
        toleranceBps: 500,
        updatedAt: NOW,
      }),
    ];
    expect(() => validateBucketTargetsSet(duplicated)).toThrow(ValidationError);

    const wrongSum = base.map((item, idx) =>
      idx === 0 ? { ...item, targetBps: 1501 } : item,
    );
    expect(() => validateBucketTargetsSet(wrongSum)).toThrow(ValidationError);
  });
});
