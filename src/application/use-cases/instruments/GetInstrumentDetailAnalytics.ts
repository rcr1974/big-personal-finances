import { EnsureDefaultBenchmarkUseCase } from "@/application/use-cases/instruments/EnsureDefaultBenchmark";
import {
  isScopedAnalysisInstrument,
  normalizeQuantitativeAnalyticsQuery,
  toAnalysisQuantitativeRef,
  type QuantitativeAnalyticsQueryInput,
} from "@/application/use-cases/instruments/quantitative-analytics.helpers";
import { NotFoundError } from "@/domain/errors/DomainError";
import type {
  AnalysisInstrumentRepository,
  InstrumentMonthlyReturnRepository,
} from "@/domain/ports/repositories";
import { QuantitativeAnalyticsFacade } from "@/domain/services/quantitative/QuantitativeAnalyticsFacade";
import type { QuantitativeDetailAnalyticsResponseDto } from "@/shared/contracts/quantitative-analytics.contract";

export interface GetInstrumentDetailAnalyticsDeps {
  readonly ensureDefaultBenchmark: EnsureDefaultBenchmarkUseCase;
  readonly instrumentRepository: AnalysisInstrumentRepository;
  readonly monthlyReturnRepository: InstrumentMonthlyReturnRepository;
}

export class GetInstrumentDetailAnalyticsUseCase {
  private readonly deps: GetInstrumentDetailAnalyticsDeps;

  constructor(deps: GetInstrumentDetailAnalyticsDeps) {
    this.deps = deps;
  }

  async execute(
    userId: string,
    instrumentId: string,
    query?: QuantitativeAnalyticsQueryInput,
  ): Promise<QuantitativeDetailAnalyticsResponseDto> {
    const normalized = normalizeQuantitativeAnalyticsQuery(query);

    await this.deps.ensureDefaultBenchmark.execute(userId);

    const [instruments, monthlyReturns] = await Promise.all([
      this.deps.instrumentRepository.findAll(userId),
      this.deps.monthlyReturnRepository.findAll(userId),
    ]);

    const scopedInstruments = instruments.filter(isScopedAnalysisInstrument);
    const target = scopedInstruments.find((inst) => inst.id === instrumentId);
    if (target === undefined) {
      throw new NotFoundError("Instrumento de análisis no encontrado.", {
        instrumentId,
      });
    }

    const scopedIds = new Set(scopedInstruments.map((inst) => inst.id));
    const scopedMonthlyReturns = monthlyReturns.filter((entry) =>
      scopedIds.has(entry.instrumentId),
    );

    return QuantitativeAnalyticsFacade.buildDetailAnalytics({
      instrument: toAnalysisQuantitativeRef(target),
      benchmarkOptions: scopedInstruments.map(toAnalysisQuantitativeRef),
      monthlyReturns: scopedMonthlyReturns,
      benchmarkId: normalized.benchmarkId,
      fromYear: normalized.fromYear,
      toYear: normalized.toYear,
      riskFreeRateBps: normalized.riskFreeRateBps,
    });
  }
}
