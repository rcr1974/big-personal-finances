import { describe, expect, it } from "vitest";
import {
  formatBpsToPercent,
  formatRatioToPercent,
} from "@/shared/formatters/percent";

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

describe("formatBpsToPercent", () => {
  it("devuelve N/D cuando bps es null", () => {
    expect(formatBpsToPercent(null)).toBe("N/D");
    expect(formatBpsToPercent(null, { showSign: true, decimals: 1 })).toBe(
      "N/D",
    );
  });

  it("formatea puntos básicos enteros en es-ES con 2 decimales por defecto", () => {
    expect(formatBpsToPercent(677)).toBe("6,77%");
    expect(formatBpsToPercent(677, { showSign: true })).toBe("+6,77%");
    expect(formatBpsToPercent(-1278)).toBe("-12,78%");
    expect(formatBpsToPercent(-1278, { showSign: true })).toBe("-12,78%");
    expect(formatBpsToPercent(0)).toBe("0,00%");
    expect(formatBpsToPercent(0, { showSign: true })).toBe("0,00%");
    expect(formatBpsToPercent(-10000)).toBe("-100,00%");
    expect(formatBpsToPercent(1000000, { showSign: true })).toBe("+10.000,00%");
  });

  it("soporta decimales configurables y evita -0,0%", () => {
    expect(formatBpsToPercent(2050, { showSign: true, decimals: 1 })).toBe(
      "+20,5%",
    );
    expect(formatBpsToPercent(-1278, { decimals: 1 })).toBe("-12,8%");
    expect(formatBpsToPercent(-2, { decimals: 1 })).toBe("0,0%");
    expect(formatBpsToPercent(1250, { showSign: true, decimals: 0 })).toBe(
      "+13%",
    );
    expect(formatBpsToPercent(-40, { decimals: 0 })).toBe("0%");
    expect(formatBpsToPercent(677, { decimals: 3 })).toBe("6,770%");
  });
});
