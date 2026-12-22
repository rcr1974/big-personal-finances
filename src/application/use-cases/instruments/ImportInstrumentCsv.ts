import { createInstrumentAnnualReturn } from "@/domain/entities/InstrumentAnnualReturn";
import { createInstrumentMonthlyReturn } from "@/domain/entities/InstrumentMonthlyReturn";
import { NotFoundError, ValidationError } from "@/domain/errors/DomainError";
import type { Clock } from "@/domain/ports/Clock";
import type {
  AnalysisInstrumentRepository,
  InstrumentAnnualReturnRepository,
  InstrumentMonthlyReturnRepository,
} from "@/domain/ports/repositories";
import type { UnitOfWork } from "@/domain/ports/UnitOfWork";
import { InstrumentCsvParser } from "@/domain/services/InstrumentCsvParser";
import {
  CsvImportApplyInputSchema,
  type CsvImportApplyInput,
  type CsvImportApplyResponseDto,
} from "@/shared/contracts/instruments.contract";

export interface ImportInstrumentCsvRepositories {
  readonly analysisInstruments: Pick<AnalysisInstrumentRepository, "findById">;
  readonly instrumentAnnualReturns: Pick<
    InstrumentAnnualReturnRepository,
    "findByInstrument" | "upsertMany" | "deleteByInstrument"
  >;
  readonly instrumentMonthlyReturns: Pick<
    InstrumentMonthlyReturnRepository,
    "findByInstrument" | "upsertMany" | "deleteByInstrument"
  >;
}

export class ImportInstrumentCsvUseCase {
  private readonly unitOfWork: UnitOfWork<ImportInstrumentCsvRepositories>;
  private readonly clock: Clock;

  constructor(
    unitOfWork: UnitOfWork<ImportInstrumentCsvRepositories>,
    clock: Clock,
  ) {
    this.unitOfWork = unitOfWork;
    this.clock = clock;
  }

  async execute(
    userId: string,
    instrumentId: string,
    input: CsvImportApplyInput,
  ): Promise<CsvImportApplyResponseDto> {
    const parsedInput = CsvImportApplyInputSchema.parse(input);
    const parsedCsv = InstrumentCsvParser.parse(
      parsedInput.csvContent,
      parsedInput.granularity,
    );

    const errorRows = parsedCsv.rows.filter((row) => row.kind === "error");
    if (parsedCsv.errors.length > 0 || errorRows.length > 0) {
      throw new ValidationError(
        "El archivo CSV contiene errores bloqueantes y no se puede importar.",
        {
          errors: parsedCsv.errors,
          errorCount: errorRows.length,
        },
      );
    }

    const validRows = parsedCsv.rows.filter((row) => row.kind === "valid");
    const ignoredEmptyCount = parsedCsv.rows.filter(
      (row) => row.kind === "ignored_empty",
    ).length;

    if (validRows.length === 0) {
      throw new ValidationError(
        "El archivo CSV no contiene ninguna fila válida para importar.",
      );
    }

    const nowIso = this.clock.nowIso();

    return this.unitOfWork.run(async (repos) => {
      const instrument = await repos.analysisInstruments.findById(
        userId,
        instrumentId,
      );
      if (instrument === null) {
        throw new NotFoundError("Instrumento de análisis no encontrado.", {
          instrumentId,
        });
      }

      if (parsedInput.granularity === "annual") {
        let rowsToPersist = validRows;
        let skippedCount = 0;

        if (parsedInput.conflictPolicy === "replace_all") {
          await repos.instrumentAnnualReturns.deleteByInstrument(
            userId,
            instrumentId,
          );
        } else if (parsedInput.conflictPolicy === "skip_conflicts") {
          const existing =
            await repos.instrumentAnnualReturns.findByInstrument(
              userId,
              instrumentId,
            );
          const existingYears = new Set(existing.map((e) => String(e.year)));
          rowsToPersist = validRows.filter((row) => {
            if (existingYears.has(row.period)) {
              skippedCount += 1;
              return false;
            }
            return true;
          });
        }

        const entities = rowsToPersist.map((row) => {
          if (row.returnBps === null) {
            throw new ValidationError(
              `Línea ${row.lineNumber}: falta la rentabilidad anual.`,
            );
          }
          return createInstrumentAnnualReturn({
            id: crypto.randomUUID(),
            userId,
            instrumentId,
            year: Number.parseInt(row.period, 10),
            returnBps: row.returnBps,
            source: "csv",
            updatedAt: nowIso,
          });
        });

        if (entities.length > 0) {
          await repos.instrumentAnnualReturns.upsertMany(userId, entities);
        }

        return {
          importedCount: entities.length,
          skippedCount,
          ignoredEmptyCount,
          granularity: "annual",
        };
      }

      // Granularidad mensual
      let rowsToPersist = validRows;
      let skippedCount = 0;

      if (parsedInput.conflictPolicy === "replace_all") {
        await repos.instrumentMonthlyReturns.deleteByInstrument(
          userId,
          instrumentId,
        );
      } else if (parsedInput.conflictPolicy === "skip_conflicts") {
        const existing =
          await repos.instrumentMonthlyReturns.findByInstrument(
            userId,
            instrumentId,
          );
        const existingMonths = new Set(existing.map((e) => e.yearMonth));
        rowsToPersist = validRows.filter((row) => {
          if (existingMonths.has(row.period)) {
            skippedCount += 1;
            return false;
          }
          return true;
        });
      }

      const entities = rowsToPersist.map((row) =>
        createInstrumentMonthlyReturn({
          id: crypto.randomUUID(),
          userId,
          instrumentId,
          yearMonth: row.period,
          closePrice: row.closePrice,
          returnBps: row.returnBps,
          source: "csv",
          updatedAt: nowIso,
        }),
      );

      if (entities.length > 0) {
        await repos.instrumentMonthlyReturns.upsertMany(userId, entities);
      }

      return {
        importedCount: entities.length,
        skippedCount,
        ignoredEmptyCount,
        granularity: "monthly",
      };
    });
  }
}
