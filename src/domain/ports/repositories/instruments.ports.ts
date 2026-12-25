import type {
  AnalysisInstrument,
  InstrumentAnnualReturn,
  InstrumentMonthlyReturn,
} from "@/domain/entities";

export interface AnalysisInstrumentRepository {
  findAll(userId: string): Promise<AnalysisInstrument[]>;
  findById(userId: string, id: string): Promise<AnalysisInstrument | null>;
  findByIds(
    userId: string,
    ids: readonly string[],
  ): Promise<AnalysisInstrument[]>;
  findByBenchmarkKey(
    userId: string,
    benchmarkKey: string,
  ): Promise<AnalysisInstrument | null>;
  findByLinkedVehicleId(
    userId: string,
    linkedVehicleId: string,
  ): Promise<AnalysisInstrument | null>;
  save(userId: string, instrument: AnalysisInstrument): Promise<void>;
  update(userId: string, instrument: AnalysisInstrument): Promise<void>;
  delete(userId: string, id: string): Promise<void>;
  deleteAllByUser(userId: string): Promise<void>;
  insertMany(
    userId: string,
    items: readonly AnalysisInstrument[],
  ): Promise<void>;
  countByUser(userId: string): Promise<number>;
}

export interface InstrumentAnnualReturnStats {
  readonly instrumentId: string;
  readonly count: number;
  readonly firstYear: number | null;
  readonly lastYear: number | null;
}

export interface InstrumentAnnualReturnRepository {
  findAll(userId: string): Promise<InstrumentAnnualReturn[]>;
  findByInstrument(
    userId: string,
    instrumentId: string,
  ): Promise<InstrumentAnnualReturn[]>;
  findByInstrumentAndYear(
    userId: string,
    instrumentId: string,
    year: number,
  ): Promise<InstrumentAnnualReturn | null>;
  getStatsByInstrument(
    userId: string,
  ): Promise<Map<string, InstrumentAnnualReturnStats>>;
  upsert(userId: string, entry: InstrumentAnnualReturn): Promise<void>;
  upsertMany(
    userId: string,
    entries: readonly InstrumentAnnualReturn[],
  ): Promise<void>;
  deleteByInstrumentAndYear(
    userId: string,
    instrumentId: string,
    year: number,
  ): Promise<void>;
  deleteByInstrumentAndYears(
    userId: string,
    instrumentId: string,
    years: readonly number[],
  ): Promise<void>;
  deleteByInstrument(userId: string, instrumentId: string): Promise<void>;
  deleteAllByUser(userId: string): Promise<void>;
  insertMany(
    userId: string,
    items: readonly InstrumentAnnualReturn[],
  ): Promise<void>;
  countByUser(userId: string): Promise<number>;
}

export interface InstrumentMonthlyReturnStats {
  readonly instrumentId: string;
  readonly count: number;
  readonly firstYear: number | null;
  readonly lastYear: number | null;
}

export interface InstrumentMonthlyReturnRepository {
  findAll(userId: string): Promise<InstrumentMonthlyReturn[]>;
  findByInstrument(
    userId: string,
    instrumentId: string,
  ): Promise<InstrumentMonthlyReturn[]>;
  findByInstrumentAndYearMonth(
    userId: string,
    instrumentId: string,
    yearMonth: string,
  ): Promise<InstrumentMonthlyReturn | null>;
  getStatsByInstrument(
    userId: string,
  ): Promise<Map<string, InstrumentMonthlyReturnStats>>;
  upsert(userId: string, entry: InstrumentMonthlyReturn): Promise<void>;
  upsertMany(
    userId: string,
    entries: readonly InstrumentMonthlyReturn[],
  ): Promise<void>;
  deleteByInstrumentAndYearMonth(
    userId: string,
    instrumentId: string,
    yearMonth: string,
  ): Promise<void>;
  deleteByInstrumentAndYearMonths(
    userId: string,
    instrumentId: string,
    yearMonths: readonly string[],
  ): Promise<void>;
  deleteByInstrument(userId: string, instrumentId: string): Promise<void>;
  deleteAllByUser(userId: string): Promise<void>;
  insertMany(
    userId: string,
    items: readonly InstrumentMonthlyReturn[],
  ): Promise<void>;
  countByUser(userId: string): Promise<number>;
}
