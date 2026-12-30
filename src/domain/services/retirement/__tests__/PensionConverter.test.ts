import { describe, expect, it } from "vitest";
import { ValidationError } from "@/domain/errors/DomainError";
import { MAX_SAFE_CENTS } from "@/shared/contracts/common.contract";
import { ConvertRetirementPensionResponseSchema } from "@/shared/contracts/retirement.contract";
import { PensionConverter } from "../PensionConverter";

describe("PensionConverter", () => {
  it("convierte 1.950,00 € en 14 pagas brutas con 14 % IRPF a exactamente 1.956,50 € en 12 pagas netas", () => {
    const result = PensionConverter.convert({
      grossMonthly14PaymentsCents: 195_000,
      estimatedIrpfBps: 1400,
    });

    expect(result).toEqual({
      grossAnnualCents: 2_730_000,
      netAnnualCents: 2_347_800,
      netMonthly12PaymentsCents: 195_650,
    });
  });

  it("maneja correctamente los extremos de IRPF (0 % y 50 %) y redondeo exacto al céntimo", () => {
    expect(
      PensionConverter.convert({
        grossMonthly14PaymentsCents: 100_000,
        estimatedIrpfBps: 0,
      }),
    ).toEqual({
      grossAnnualCents: 1_400_000,
      netAnnualCents: 1_400_000,
      // 1_400_000 / 12 = 116_666,666... -> 116_667
      netMonthly12PaymentsCents: 116_667,
    });

    expect(
      PensionConverter.convert({
        grossMonthly14PaymentsCents: 200_000,
        estimatedIrpfBps: 5000,
      }),
    ).toEqual({
      grossAnnualCents: 2_800_000,
      netAnnualCents: 1_400_000,
      netMonthly12PaymentsCents: 116_667,
    });
  });

  it("lanza ValidationError ante importes o porcentajes fuera de rango", () => {
    expect(() =>
      PensionConverter.convert({
        grossMonthly14PaymentsCents: 0,
        estimatedIrpfBps: 1400,
      }),
    ).toThrow(ValidationError);

    expect(() =>
      PensionConverter.convert({
        grossMonthly14PaymentsCents: 150_000,
        estimatedIrpfBps: -1,
      }),
    ).toThrow(ValidationError);

    expect(() =>
      PensionConverter.convert({
        grossMonthly14PaymentsCents: 150_000,
        estimatedIrpfBps: 5001,
      }),
    ).toThrow(ValidationError);
  });

  it("rechaza importes mensuales que al multiplicar por 14 excederían MAX_SAFE_CENTS y acepta el límite exacto", () => {
    const maxMonthly = Math.floor(MAX_SAFE_CENTS / 14);
    const valid = PensionConverter.convert({
      grossMonthly14PaymentsCents: maxMonthly,
      estimatedIrpfBps: 0,
    });
    expect(() => ConvertRetirementPensionResponseSchema.parse(valid)).not.toThrow();
    expect(valid.grossAnnualCents).toBeLessThanOrEqual(MAX_SAFE_CENTS);

    expect(() =>
      PensionConverter.convert({
        grossMonthly14PaymentsCents: maxMonthly + 1,
        estimatedIrpfBps: 0,
      }),
    ).toThrow(ValidationError);

    expect(() =>
      PensionConverter.convert({
        grossMonthly14PaymentsCents: MAX_SAFE_CENTS,
        estimatedIrpfBps: 1400,
      }),
    ).toThrow(ValidationError);
  });
});
