import { NotFoundError, ValidationError } from "@/domain/errors/DomainError";
import type {
  WatchlistAnnualReturnRepository,
  WatchlistInstrumentRepository,
} from "@/domain/ports/repositories";

const MIN_ANALYSIS_YEAR = 1900;
const MAX_ANALYSIS_YEAR = 2100;

export class DeleteWatchlistAnnualReturnUseCase {
  private readonly instrumentRepository: WatchlistInstrumentRepository;
  private readonly annualReturnRepository: WatchlistAnnualReturnRepository;

  constructor(
    instrumentRepository: WatchlistInstrumentRepository,
    annualReturnRepository: WatchlistAnnualReturnRepository,
  ) {
    this.instrumentRepository = instrumentRepository;
    this.annualReturnRepository = annualReturnRepository;
  }

  async execute(
    userId: string,
    instrumentId: string,
    year: number,
  ): Promise<void> {
    if (
      !Number.isSafeInteger(year) ||
      year < MIN_ANALYSIS_YEAR ||
      year > MAX_ANALYSIS_YEAR
    ) {
      throw new ValidationError(
        `El año debe ser un entero entre ${MIN_ANALYSIS_YEAR} y ${MAX_ANALYSIS_YEAR}.`,
        { field: "year", value: year },
      );
    }

    const instrument = await this.instrumentRepository.findById(
      userId,
      instrumentId,
    );
    if (instrument === null) {
      throw new NotFoundError("Instrumento de Watchlist no encontrado.", {
        instrumentId,
      });
    }

    const existing = await this.annualReturnRepository.findByInstrumentAndYear(
      userId,
      instrumentId,
      year,
    );
    if (existing === null) {
      throw new NotFoundError(
        "No existe una rentabilidad anual registrada para ese año.",
        { instrumentId, year },
      );
    }

    await this.annualReturnRepository.deleteByInstrumentAndYear(
      userId,
      instrumentId,
      year,
    );
  }
}
