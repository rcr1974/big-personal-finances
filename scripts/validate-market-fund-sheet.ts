import type { AppContainer } from "@/infrastructure/di/container";
import type { BackupFileV11Dto } from "@/shared/contracts/backup.contract";

function assert(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(`ASSERTION FAILED: ${message}`);
  }
}

export async function validateMarketFundSheetSampleData(params: {
  readonly container: AppContainer;
  readonly userId: string;
  readonly backup: BackupFileV11Dto;
  readonly assertNoBadNumbers: (value: unknown, pathLabel: string) => void;
}): Promise<void> {
  const { container, userId, backup, assertNoBadNumbers } = params;
  const { marketFundSheets, marketFundMonthlyQuotes } = backup.data;

  assert(
    marketFundSheets.length >= 3,
    `Se esperaban >= 3 fichas de mercado en v11, recibidas ${marketFundSheets.length}`,
  );
  assert(
    marketFundSheets.some(
      (s) => s.equityMetrics !== null && s.morningstarOverallRating !== null,
    ),
    "Debe existir al menos una ficha de Renta Variable completa con equityMetrics y Morningstar",
  );
  assert(
    marketFundSheets.some(
      (s) => s.bondMetrics !== null && s.equityMetrics === null,
    ),
    "Debe existir al menos una ficha de Renta Fija con bondMetrics y equityMetrics=null",
  );
  assert(
    marketFundSheets.some(
      (s) =>
        s.equityMetrics === null &&
        s.bondMetrics === null &&
        s.riskStats.length === 0,
    ),
    "Debe existir al menos una ficha UCITS parcial",
  );
  assert(
    marketFundMonthlyQuotes.some((q) => q.isPartialMonth),
    "Debe existir al menos una cotización mensual marcada isPartialMonth=true",
  );

  for (const sheet of marketFundSheets) {
    const res = await container.useCases.marketData.getMarketFundSheet.execute(
      userId,
      sheet.yahooTicker,
    );
    assertNoBadNumbers(res, `marketFundSheet.${sheet.yahooTicker}`);
    assert(
      res.exists && res.sheet !== null,
      `GetMarketFundSheet debe devolver exists=true para ${sheet.yahooTicker}`,
    );
    assert(
      res.monthlyQuotes.length > 0 && res.yearRows.length > 0,
      `GetMarketFundSheet debe devolver serie mensual y yearRows para ${sheet.yahooTicker}`,
    );
    const totalLinked =
      res.linkedEntities.vehicles.length +
      res.linkedEntities.analysisInstruments.length +
      res.linkedEntities.watchlistInstruments.length;
    assert(
      totalLinked >= 1,
      `La ficha sintética ${sheet.yahooTicker} debe enlazar al menos una entidad del usuario`,
    );
  }

  console.log(
    `[OK] Ficha Unificada de Mercado Spec 25 (v11): ${marketFundSheets.length} fichas (RV + RF + UCITS parcial), ${marketFundMonthlyQuotes.length} cotizaciones mensuales y GetMarketFundSheet offline OK`,
  );
}
