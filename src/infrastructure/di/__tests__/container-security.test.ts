import { describe, expect, it, vi } from "vitest";
import { resolveDefaultMarketDataProvider } from "@/infrastructure/di/container";
import { httpLogger } from "@/infrastructure/http/logger";
import { FakeMarketDataProvider } from "@/infrastructure/market-data/FakeMarketDataProvider";
import { YahooFinanceMarketDataProvider } from "@/infrastructure/market-data/YahooFinanceMarketDataProvider";

describe("Guarda de CIERRE_FAKE_MARKET_DATA en producción (SEC-21)", () => {
  it("bloquea CIERRE_FAKE_MARKET_DATA=true en NODE_ENV=production salvo CIERRE_ALLOW_FAKE_IN_PROD=true", () => {
    const errorSpy = vi.spyOn(httpLogger, "error").mockImplementation(() => {});
    const warnSpy = vi.spyOn(httpLogger, "warn").mockImplementation(() => {});

    try {
      expect(() =>
        resolveDefaultMarketDataProvider({
          NODE_ENV: "production",
          CIERRE_FAKE_MARKET_DATA: "true",
        }),
      ).toThrow(/CIERRE_FAKE_MARKET_DATA/i);

      expect(errorSpy).toHaveBeenCalledWith(
        "fake_market_data_blocked_in_production",
        expect.objectContaining({ nodeEnv: "production" }),
      );

      const allowed = resolveDefaultMarketDataProvider({
        NODE_ENV: "production",
        CIERRE_FAKE_MARKET_DATA: "true",
        CIERRE_ALLOW_FAKE_IN_PROD: "true",
      });
      expect(allowed).toBeInstanceOf(FakeMarketDataProvider);
      expect(warnSpy).toHaveBeenCalledWith(
        "fake_market_data_enabled",
        expect.objectContaining({ nodeEnv: "production" }),
      );
    } finally {
      errorSpy.mockRestore();
      warnSpy.mockRestore();
    }
  });

  it("permite FakeMarketDataProvider fuera de producción con warning y usa YahooFinanceMarketDataProvider por defecto", () => {
    const warnSpy = vi.spyOn(httpLogger, "warn").mockImplementation(() => {});

    try {
      const fake = resolveDefaultMarketDataProvider({
        NODE_ENV: "development",
        CIERRE_FAKE_MARKET_DATA: "true",
      });
      expect(fake).toBeInstanceOf(FakeMarketDataProvider);
      expect(warnSpy).toHaveBeenCalledWith(
        "fake_market_data_enabled",
        expect.objectContaining({ nodeEnv: "development" }),
      );

      const real = resolveDefaultMarketDataProvider({
        NODE_ENV: "production",
      });
      expect(real).toBeInstanceOf(YahooFinanceMarketDataProvider);
    } finally {
      warnSpy.mockRestore();
    }
  });
});
