import { NotFoundError, ValidationError } from "@/domain/errors/DomainError";
import type {
  AnalysisInstrumentRepository,
  InstrumentMonthlyReturnRepository,
} from "@/domain/ports/repositories";
import { YearMonth } from "@/domain/value-objects/YearMonth";

const MIN_ANALYSIS_YEAR = 1900;
const MAX_ANALYSIS_YEAR = 2100;

export class DeleteMonthlyReturnUseCase {
  private readonly instrumentRepository: AnalysisInstrumentRepository;
  private readonly monthlyReturnRepository: InstrumentMonthlyReturnRepository;

  constructor(
    instrumentRepository: AnalysisInstrumentRepository,
    monthlyReturnRepository: InstrumentMonthlyReturnRepository,
  ) {
    this.instrumentRepository = instrumentRepository;
    this.monthlyReturnRepository = monthlyReturnRepository;
  }

  async execute(
    userId: string,
    instrumentId: string,
    yearMonth: string,
  ): Promise<void> {
    const ym = YearMonth.parse(yearMonth);
    if (ym.year < MIN_ANALYSIS_YEAR || ym.year > MAX_ANALYSIS_YEAR) {
      throw new ValidationError(
        `El año del periodo mensual debe estar entre ${MIN_ANALYSIS_YEAR} y ${MAX_ANALYSIS_YEAR}.`,
        { field: "yearMonth", value: yearMonth },
      );
    }

    const instrument = await this.instrumentRepository.findById(
      userId,
      instrumentId,
    );
    if (instrument === null) {
      throw new NotFoundError("Instrumento de análisis no encontrado.", {
        instrumentId,
      });
    }

    const existing =
      await this.monthlyReturnRepository.findByInstrumentAndYearMonth(
        userId,
        instrumentId,
        ym.toString(),
      );
    if (existing === null) {
      throw new NotFoundError(
        "No existe un registro mensual para ese periodo.",
        { instrumentId, yearMonth: ym.toString() },
      );
    }

    await this.monthlyReturnRepository.deleteByInstrumentAndYearMonth(
      userId,
      instrumentId,
      ym.toString(),
    );
  }
}
