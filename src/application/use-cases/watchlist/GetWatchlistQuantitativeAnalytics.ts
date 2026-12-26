import {
  normalizeQuantitativeAnalyticsQuery,
  type QuantitativeAnalyticsQueryInput,
} from "@/application/use-cases/instruments/quantitative-analytics.helpers";
import { EnsureWatchlistBenchmarkUseCase } from "@/application/use-cases/watchlist/EnsureWatchlistBenchmark";
import {
  filterWatchlistInstrumentsForAnalytics,
  toWatchlistQuantitativeRef,
  type WatchlistAnalyticsFilters,
} from "@/application/use-cases/watchlist/watchlist-analytics.helpers";
import type {
  VehicleRepository,
  WatchlistInstrumentRepository,
  WatchlistMonthlyReturnRepository,
  WatchlistTagRepository,
} from "@/domain/ports/repositories";
import { QuantitativeAnalyticsFacade } from "@/domain/services/quantitative/QuantitativeAnalyticsFacade";
import type { QuantitativeComparisonAnalyticsResponseDto } from "@/shared/contracts/quantitative-analytics.contract";

export interface GetWatchlistQuantitativeAnalyticsQuery
  extends QuantitativeAnalyticsQueryInput,
    WatchlistAnalyticsFilters {}

export interface GetWatchlistQuantitativeAnalyticsDeps {
  readonly ensureWatchlistBenchmark: EnsureWatchlistBenchmarkUseCase;
  readonly instrumentRepository: WatchlistInstrumentRepository;
  readonly tagRepository: WatchlistTagRepository;
  readonly monthlyReturnRepository: WatchlistMonthlyReturnRepository;
  readonly vehicleRepository: VehicleRepository;
}

export class GetWatchlistQuantitativeAnalyticsUseCase {
  private readonly deps: GetWatchlistQuantitativeAnalyticsDeps;

  constructor(deps: GetWatchlistQuantitativeAnalyticsDeps) {
    this.deps = deps;
  }

  async execute(
    userId: string,
    query?: GetWatchlistQuantitativeAnalyticsQuery,
  ): Promise<QuantitativeComparisonAnalyticsResponseDto> {
    const normalized = normalizeQuantitativeAnalyticsQuery(query);

    await this.deps.ensureWatchlistBenchmark.execute(userId);

    const [instruments, tags, monthlyReturns, vehicles] = await Promise.all([
      this.deps.instrumentRepository.findAll(userId),
      this.deps.tagRepository.findAll(userId),
      this.deps.monthlyReturnRepository.findAll(userId),
      this.deps.vehicleRepository.findAll(userId, { includeArchived: true }),
    ]);

    const filteredInstruments = filterWatchlistInstrumentsForAnalytics({
      instruments,
      tags,
      vehicles,
      filters: {
        type: query?.type,
        tag: query?.tag,
        portfolioFilter: query?.portfolioFilter,
      },
    });
    const filteredIds = new Set(filteredInstruments.map((inst) => inst.id));
    const scopedMonthlyReturns = monthlyReturns.filter((entry) =>
      filteredIds.has(entry.instrumentId),
    );

    return QuantitativeAnalyticsFacade.buildComparisonAnalytics({
      instruments: filteredInstruments.map(toWatchlistQuantitativeRef),
      monthlyReturns: scopedMonthlyReturns,
      benchmarkId: normalized.benchmarkId,
      fromYear: normalized.fromYear,
      toYear: normalized.toYear,
      riskFreeRateBps: normalized.riskFreeRateBps,
    });
  }
}
