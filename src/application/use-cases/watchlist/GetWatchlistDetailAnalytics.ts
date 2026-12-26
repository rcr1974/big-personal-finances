import {
  normalizeQuantitativeAnalyticsQuery,
  type QuantitativeAnalyticsQueryInput,
} from "@/application/use-cases/instruments/quantitative-analytics.helpers";
import { EnsureWatchlistBenchmarkUseCase } from "@/application/use-cases/watchlist/EnsureWatchlistBenchmark";
import { toWatchlistQuantitativeRef } from "@/application/use-cases/watchlist/watchlist-analytics.helpers";
import { NotFoundError } from "@/domain/errors/DomainError";
import type {
  WatchlistInstrumentRepository,
  WatchlistMonthlyReturnRepository,
} from "@/domain/ports/repositories";
import { QuantitativeAnalyticsFacade } from "@/domain/services/quantitative/QuantitativeAnalyticsFacade";
import type { QuantitativeDetailAnalyticsResponseDto } from "@/shared/contracts/quantitative-analytics.contract";

export interface GetWatchlistDetailAnalyticsDeps {
  readonly ensureWatchlistBenchmark: EnsureWatchlistBenchmarkUseCase;
  readonly instrumentRepository: WatchlistInstrumentRepository;
  readonly monthlyReturnRepository: WatchlistMonthlyReturnRepository;
}

export class GetWatchlistDetailAnalyticsUseCase {
  private readonly deps: GetWatchlistDetailAnalyticsDeps;

  constructor(deps: GetWatchlistDetailAnalyticsDeps) {
    this.deps = deps;
  }

  async execute(
    userId: string,
    instrumentId: string,
    query?: QuantitativeAnalyticsQueryInput,
  ): Promise<QuantitativeDetailAnalyticsResponseDto> {
    const normalized = normalizeQuantitativeAnalyticsQuery(query);

    await this.deps.ensureWatchlistBenchmark.execute(userId);

    const [instruments, monthlyReturns] = await Promise.all([
      this.deps.instrumentRepository.findAll(userId),
      this.deps.monthlyReturnRepository.findAll(userId),
    ]);

    const target = instruments.find((inst) => inst.id === instrumentId);
    if (target === undefined) {
      throw new NotFoundError("Instrumento de Watchlist no encontrado.", {
        instrumentId,
      });
    }

    return QuantitativeAnalyticsFacade.buildDetailAnalytics({
      instrument: toWatchlistQuantitativeRef(target),
      benchmarkOptions: instruments.map(toWatchlistQuantitativeRef),
      monthlyReturns,
      benchmarkId: normalized.benchmarkId,
      preferredBenchmarkId: target.benchmarkInstrumentId,
      fromYear: normalized.fromYear,
      toYear: normalized.toYear,
      riskFreeRateBps: normalized.riskFreeRateBps,
    });
  }
}
