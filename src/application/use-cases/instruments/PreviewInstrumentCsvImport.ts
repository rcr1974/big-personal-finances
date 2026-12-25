import { buildCsvImportPreviewResponse } from "@/application/use-cases/shared/csv-import-helpers";
import { NotFoundError } from "@/domain/errors/DomainError";
import type {
  AnalysisInstrumentRepository,
  InstrumentAnnualReturnRepository,
  InstrumentMonthlyReturnRepository,
} from "@/domain/ports/repositories";
import { InstrumentCsvParser } from "@/domain/services/InstrumentCsvParser";
import type { ReturnSource } from "@/shared/contracts/enums.contract";
import {
  CsvImportPreviewInputSchema,
  type CsvImportPreviewInput,
  type CsvImportPreviewResponseDto,
} from "@/shared/contracts/instruments.contract";

export class PreviewInstrumentCsvImportUseCase {
  private readonly instrumentRepository: AnalysisInstrumentRepository;
  private readonly annualReturnRepository: InstrumentAnnualReturnRepository;
  private readonly monthlyReturnRepository: InstrumentMonthlyReturnRepository;

  constructor(
    instrumentRepository: AnalysisInstrumentRepository,
    annualReturnRepository: InstrumentAnnualReturnRepository,
    monthlyReturnRepository: InstrumentMonthlyReturnRepository,
  ) {
    this.instrumentRepository = instrumentRepository;
    this.annualReturnRepository = annualReturnRepository;
    this.monthlyReturnRepository = monthlyReturnRepository;
  }

  async execute(
    userId: string,
    instrumentId: string,
    input: CsvImportPreviewInput,
  ): Promise<CsvImportPreviewResponseDto> {
    const parsedInput = CsvImportPreviewInputSchema.parse(input);

    const instrument = await this.instrumentRepository.findById(
      userId,
      instrumentId,
    );
    if (instrument === null) {
      throw new NotFoundError("Instrumento de análisis no encontrado.", {
        instrumentId,
      });
    }

    const parsedCsv = InstrumentCsvParser.parse(
      parsedInput.csvContent,
      parsedInput.granularity,
    );

    const existingSourceByPeriod = new Map<string, ReturnSource>();
    if (parsedCsv.detectedGranularity === "annual") {
      const existingAnnuals =
        await this.annualReturnRepository.findByInstrument(
          userId,
          instrumentId,
        );
      for (const entry of existingAnnuals) {
        existingSourceByPeriod.set(String(entry.year), entry.source);
      }
    } else if (parsedCsv.detectedGranularity === "monthly") {
      const existingMonthlies =
        await this.monthlyReturnRepository.findByInstrument(
          userId,
          instrumentId,
        );
      for (const entry of existingMonthlies) {
        existingSourceByPeriod.set(entry.yearMonth, entry.source);
      }
    }

    return buildCsvImportPreviewResponse(
      parsedCsv,
      existingSourceByPeriod,
      parsedInput.conflictPolicy,
    );
  }
}
