import { EnsureDefaultBenchmarkUseCase } from "@/application/use-cases/instruments/EnsureDefaultBenchmark";
import {
  isScopedAnalysisInstrument,
  normalizeQuantitativeAnalyticsQuery,
  toAnalysisQuantitativeRef,
  type QuantitativeAnalyticsQueryInput,
} from "@/application/use-cases/instruments/quantitative-analytics.helpers";
import type {
  AnalysisInstrumentRepository,
  InstrumentMonthlyReturnRepository,
} from "@/domain/ports/repositories";
import { QuantitativeAnalyticsFacade } from "@/domain/services/quantitative/QuantitativeAnalyticsFacade";
import type { QuantitativeComparisonAnalyticsResponseDto } from "@/shared/contracts/quantitative-analytics.contract";

export interface GetInstrumentQuantitativeAnalyticsDeps {
  readonly ensureDefaultBenchmark: EnsureDefaultBenchmarkUseCase;
  readonly instrumentRepository: AnalysisInstrumentRepository;
  readonly monthlyReturnRepository: InstrumentMonthlyReturnRepository;
}

export class GetInstrumentQuantitativeAnalyticsUseCase {
  private readonly deps: GetInstrumentQuantitativeAnalyticsDeps;

  constructor(deps: GetInstrumentQuantitativeAnalyticsDeps) {
    this.deps = deps;
  }

  async execute(
    userId: string,
    query?: QuantitativeAnalyticsQueryInput,
  ): Promise<QuantitativeComparisonAnalyticsResponseDto> {
    const normalized = normalizeQuantitativeAnalyticsQuery(query);

    await this.deps.ensureDefaultBenchmark.execute(userId);

    const [instruments, monthlyReturns] = await Promise.all([
      this.deps.instrumentRepository.findAll(userId),
      this.deps.monthlyReturnRepository.findAll(userId),
    ]);

    const scopedInstruments = instruments.filter(isScopedAnalysisInstrument);
    const scopedIds = new Set(scopedInstruments.map((inst) => inst.id));
    const scopedMonthlyReturns = monthlyReturns.filter((entry) =>
      scopedIds.has(entry.instrumentId),
    );

    return QuantitativeAnalyticsFacade.buildComparisonAnalytics({
      instruments: scopedInstruments.map(toAnalysisQuantitativeRef),
      monthlyReturns: scopedMonthlyReturns,
      benchmarkId: normalized.benchmarkId,
      fromYear: normalized.fromYear,
      toYear: normalized.toYear,
      riskFreeRateBps: normalized.riskFreeRateBps,
    });
  }
}
