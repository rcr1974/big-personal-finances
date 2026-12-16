import { describe, expect, it } from "vitest";
import { formatRatioToPercent } from "@/shared/formatters/percent";

describe("formatRatioToPercent", () => {
  it("formatea ratios a porcentajes en es-ES", () => {
    expect(formatRatioToPercent(0.187)).toBe("18,7%");
    expect(formatRatioToPercent(0.187, { showSign: true })).toBe("+18,7%");
    expect(formatRatioToPercent(-0.032, { showSign: true })).toBe("-3,2%");
    expect(formatRatioToPercent(0.0174, { showSign: true, decimals: 2 })).toBe(
      "+1,74%",
    );
    expect(formatRatioToPercent(0)).toBe("0,0%");
    expect(formatRatioToPercent(0, { showSign: true })).toBe("0,0%");
    expect(formatRatioToPercent(-0.0001)).toBe("0,0%");
  });
});
