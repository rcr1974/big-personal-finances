import { describe, expect, it } from "vitest";
import { createInstrumentMonthlyReturn } from "@/domain/entities/InstrumentMonthlyReturn";
import { ValidationError } from "@/domain/errors/DomainError";

const NOW_ISO = "2026-03-01T10:00:00.000Z";
const USER_ID = "user-entity-test";
const INST_ID = "11111111-1111-4111-8111-111111111111";

describe("InstrumentMonthlyReturn (entidad pura)", () => {
  it("crea registros válidos con closePrice, returnBps o ambos", () => {
    const both = createInstrumentMonthlyReturn({
      id: "m1",
      userId: USER_ID,
      instrumentId: INST_ID,
      yearMonth: "2026-12",
      closePrice: "217.572",
      returnBps: -298,
      source: "csv",
      updatedAt: NOW_ISO,
    });
    expect(both).toEqual({
      id: "m1",
      userId: USER_ID,
      instrumentId: INST_ID,
      yearMonth: "2026-12",
      closePrice: "217.572",
      returnBps: -298,
      source: "csv",
      updatedAt: NOW_ISO,
    });

    const priceOnly = createInstrumentMonthlyReturn({
      id: "m2",
      userId: USER_ID,
      instrumentId: INST_ID,
      yearMonth: "2026-11",
      closePrice: "224.255",
      returnBps: null,
      source: "manual",
      updatedAt: NOW_ISO,
    });
    expect(priceOnly.closePrice).toBe("224.255");
    expect(priceOnly.returnBps).toBeNull();

    const returnOnly = createInstrumentMonthlyReturn({
      id: "m3",
      userId: USER_ID,
      instrumentId: INST_ID,
      yearMonth: "2026-10",
      closePrice: null,
      returnBps: 0,
      source: "manual",
      updatedAt: NOW_ISO,
    });
    expect(returnOnly.closePrice).toBeNull();
    expect(returnOnly.returnBps).toBe(0);
  });

  it("exige el invariante de al menos closePrice o returnBps no nulo y valida yearMonth, precio y rango bps", () => {
    expect(() =>
      createInstrumentMonthlyReturn({
        id: "bad-both-null",
        userId: USER_ID,
        instrumentId: INST_ID,
        yearMonth: "2026-12",
        closePrice: null,
        returnBps: null,
        source: "manual",
        updatedAt: NOW_ISO,
      }),
    ).toThrow(ValidationError);

    expect(() =>
      createInstrumentMonthlyReturn({
        id: "bad-ym",
        userId: USER_ID,
        instrumentId: INST_ID,
        yearMonth: "2026-13",
        closePrice: "100",
        returnBps: null,
        source: "manual",
        updatedAt: NOW_ISO,
      }),
    ).toThrow(ValidationError);

    expect(() =>
      createInstrumentMonthlyReturn({
        id: "bad-year-range",
        userId: USER_ID,
        instrumentId: INST_ID,
        yearMonth: "1899-12",
        closePrice: "100",
        returnBps: null,
        source: "manual",
        updatedAt: NOW_ISO,
      }),
    ).toThrow(ValidationError);

    expect(() =>
      createInstrumentMonthlyReturn({
        id: "bad-price",
        userId: USER_ID,
        instrumentId: INST_ID,
        yearMonth: "2026-12",
        closePrice: "0",
        returnBps: null,
        source: "manual",
        updatedAt: NOW_ISO,
      }),
    ).toThrow(ValidationError);

    expect(() =>
      createInstrumentMonthlyReturn({
        id: "bad-bps",
        userId: USER_ID,
        instrumentId: INST_ID,
        yearMonth: "2026-12",
        closePrice: null,
        returnBps: -10001,
        source: "manual",
        updatedAt: NOW_ISO,
      }),
    ).toThrow(ValidationError);
  });
});
