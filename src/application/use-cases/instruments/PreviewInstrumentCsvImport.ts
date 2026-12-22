import { NotFoundError } from "@/domain/errors/DomainError";
import type {
  AnalysisInstrumentRepository,
  InstrumentAnnualReturnRepository,
  InstrumentMonthlyReturnRepository,
} from "@/domain/ports/repositories";
import { InstrumentCsvParser } from "@/domain/services/InstrumentCsvParser";
import type {
  CsvPreviewRowStatus,
  ReturnSource,
} from "@/shared/contracts/enums.contract";
import {
  CsvImportPreviewInputSchema,
  type CsvImportPreviewInput,
  type CsvImportPreviewResponseDto,
  type CsvPreviewRowDto,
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

    let newCount = 0;
    let overwriteCount = 0;
    let skippedCount = 0;
    let ignoredEmptyCount = 0;
    let errorCount = 0;

    const previewRows: CsvPreviewRowDto[] = parsedCsv.rows.map((row) => {
      const existingSource = existingSourceByPeriod.get(row.period) ?? null;

      if (row.kind === "error") {
        errorCount += 1;
        return {
          lineNumber: row.lineNumber,
          period: row.period,
          closePrice: row.closePrice,
          returnBps: row.returnBps,
          status: "error",
          existingSource,
          errorMessage: row.errorMessage,
        };
      }

      if (row.kind === "ignored_empty") {
        ignoredEmptyCount += 1;
        return {
          lineNumber: row.lineNumber,
          period: row.period,
          closePrice: null,
          returnBps: null,
          status: "ignored_empty",
          existingSource,
          errorMessage: null,
        };
      }

      let status: CsvPreviewRowStatus;
      if (existingSource === null) {
        status = "new";
        newCount += 1;
      } else if (parsedInput.conflictPolicy === "skip_conflicts") {
        status = "skipped";
        skippedCount += 1;
      } else {
        status = "overwrite";
        overwriteCount += 1;
      }

      return {
        lineNumber: row.lineNumber,
        period: row.period,
        closePrice: row.closePrice,
        returnBps: row.returnBps,
        status,
        existingSource,
        errorMessage: null,
      };
    });

    const validCount = newCount + overwriteCount + skippedCount;
    const errors = [...parsedCsv.errors];
    if (
      errors.length === 0 &&
      errorCount === 0 &&
      parsedCsv.detectedGranularity !== null &&
      validCount === 0
    ) {
      errors.push("El archivo CSV no contiene ninguna fila válida para importar.");
    }

    const isValid =
      errors.length === 0 &&
      errorCount === 0 &&
      parsedCsv.detectedGranularity !== null &&
      validCount > 0;

    return {
      isValid,
      detectedFormat: parsedCsv.detectedFormat,
      detectedGranularity: parsedCsv.detectedGranularity,
      totalDataRows: parsedCsv.totalDataRows,
      validCount,
      newCount,
      overwriteCount,
      skippedCount,
      ignoredEmptyCount,
      errorCount,
      rows: previewRows,
      errors,
    };
  }
}
