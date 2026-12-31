import { describe, expect, it } from "vitest";
import type { SuggestedMonthlyCloseValuationDto } from "@/shared/contracts/monthly-close.contract";
import { mergeYahooSuggestionsIntoOverrides } from "@/ui/features/monthly-close/useMonthlyCloseWizard";

function makeSuggestion(
  vehicleId: string,
  suggestedTotalValueCents: number,
): SuggestedMonthlyCloseValuationDto {
  return {
    vehicleId,
    vehicleName: `Vehículo ${vehicleId}`,
    institution: "MyInvestor",
    yahooTicker: "VWCE.DE",
    currency: "EUR",
    lastTradingDate: "2026-11-30",
    infoUnits: "10.0000",
    closePrice: "120.50",
    suggestedUnitPriceCents: 12050,
    suggestedTotalValueCents,
    previousValueCents: 115000,
    deltaVsPreviousBps: 478,
  };
}

describe("mergeYahooSuggestionsIntoOverrides (CQL-02 seguridad de propiedades)", () => {
  it("combina sugerencias preservando overrides previos sin mutar Object.prototype", () => {
    const prev = {
      "veh-1": {
        totalValueCents: 100_000,
        infoUnits: null,
        infoUnitPriceCents: null,
      },
    };

    const merged = mergeYahooSuggestionsIntoOverrides(prev, [
      makeSuggestion("veh-2", 120_500),
      makeSuggestion("__proto__", 99_900),
    ]);

    expect(Object.getPrototypeOf(merged)).toBe(Object.prototype);
    expect(Object.prototype.hasOwnProperty.call(merged, "__proto__")).toBe(
      true,
    );
    expect(merged["veh-1"]?.totalValueCents).toBe(100_000);
    expect(merged["veh-2"]?.totalValueCents).toBe(120_500);
    expect(merged["veh-2"]?.yahooSuggestionMeta?.yahooTicker).toBe("VWCE.DE");
  });
});
