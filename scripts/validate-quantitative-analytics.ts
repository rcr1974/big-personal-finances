import type { AppContainer } from "@/infrastructure/di/container";
import type { QuantitativeComparisonAnalyticsResponseDto } from "@/shared/contracts/quantitative-analytics.contract";

function assert(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(`ASSERTION FAILED: ${message}`);
  }
}

function assertQuantitativeBaseline(
  label: string,
  analytics: QuantitativeComparisonAnalyticsResponseDto,
): void {
  assert(
    analytics.benchmarkHasMonthlyData,
    `${label}: MSCI World debe disponer de serie mensual (>= 12 meses)`,
  );
  assert(
    analytics.crisisEpisodes.some(
      (ep) => ep.benchmarkDrawdownBps <= -1500 && ep.isRecovered,
    ),
    `${label}: debe existir al menos un episodio de crisis <= -15% con recuperación posterior`,
  );

  const regimes = new Set(analytics.regimeBands.map((band) => band.regime));
  for (const required of ["growth", "crisis", "recovery"] as const) {
    assert(regimes.has(required), `${label}: falta régimen "${required}"`);
  }

  assert(
    analytics.rows.some(
      (row) =>
        row.risk.monthsCount >= 60 &&
        row.rolling3y.windowsCount >= 20 &&
        row.rolling5y.windowsCount >= 1,
    ),
    `${label}: debe incluir series de >= 60 meses con ventanas rolling 3A y 5A`,
  );

  assert(
    analytics.rows.some((row) => !row.risk.hasSufficientMonthlyData),
    `${label}: debe incluir al menos un instrumento degradado (solo anual / < 12 meses)`,
  );

  const offDiagonalCorrs = analytics.correlationMatrix.cells
    .filter(
      (cell) =>
        cell.rowInstrumentId !== cell.colInstrumentId &&
        cell.correlation !== null,
    )
    .map((cell) => cell.correlation as number);

  assert(
    offDiagonalCorrs.some((corr) => corr >= 0.85),
    `${label}: debe existir al menos un par con alta correlación (>= 0,85)`,
  );
  assert(
    offDiagonalCorrs.some((corr) => corr <= 0.4),
    `${label}: debe existir al menos un par descorrelacionado (<= 0,40)`,
  );
}

export async function validateQuantitativeSampleData(params: {
  readonly container: AppContainer;
  readonly userId: string;
  readonly assertNoBadNumbers: (value: unknown, pathLabel: string) => void;
}): Promise<void> {
  const { container, userId, assertNoBadNumbers } = params;

  const aiQuant =
    await container.useCases.instruments.getQuantitativeAnalytics.execute(
      userId,
    );
  assertNoBadNumbers(aiQuant, "instruments.quantitative");
  assertQuantitativeBaseline("Análisis", aiQuant);

  for (const row of aiQuant.rows) {
    const detail =
      await container.useCases.instruments.getDetailAnalytics.execute(
        userId,
        row.instrument.id,
      );
    assertNoBadNumbers(
      detail,
      `instruments.quantitative.detail.${row.instrument.name}`,
    );
  }

  const wlQuant =
    await container.useCases.watchlist.getQuantitativeAnalytics.execute(userId);
  assertNoBadNumbers(wlQuant, "watchlist.quantitative");
  assertQuantitativeBaseline("Watchlist", wlQuant);

  const wlInQuant =
    await container.useCases.watchlist.getQuantitativeAnalytics.execute(
      userId,
      { portfolioFilter: "in_portfolio" },
    );
  assertNoBadNumbers(wlInQuant, "watchlist.quantitative.in_portfolio");
  assert(
    wlInQuant.benchmarkHasMonthlyData,
    "Watchlist filtrado in_portfolio debe preservar MSCI World con serie mensual",
  );

  const sp500 = wlQuant.rows.find((row) =>
    row.instrument.name.includes("S&P 500 (EUR"),
  );
  const fidelity = wlQuant.rows.find((row) =>
    row.instrument.name.includes("Fidelity S&P 500"),
  );
  assert(
    sp500 !== undefined && fidelity !== undefined,
    "Watchlist debe contener S&P 500 y Fidelity S&P 500",
  );

  const fidelityDetail =
    await container.useCases.watchlist.getDetailAnalytics.execute(
      userId,
      fidelity!.instrument.id,
    );
  assertNoBadNumbers(fidelityDetail, "watchlist.quantitative.detail.fidelity");
  assert(
    fidelityDetail.benchmarkInstrumentId === sp500!.instrument.id,
    "Fidelity S&P 500 debe priorizar su benchmarkInstrumentId (S&P 500) en detalle cuantitativo",
  );

  console.log(
    `[OK] Analítica cuantitativa (Spec 18): Análisis (${aiQuant.crisisEpisodes.length} crisis, ${aiQuant.rows.length} inst.) y Watchlist (${wlQuant.crisisEpisodes.length} crisis, ${wlQuant.rows.length} inst.) verificados`,
  );
}
