import type {
  WatchlistAnnualReturn,
  WatchlistInstrument,
  WatchlistLink,
  WatchlistMonthlyReturn,
  WatchlistTag,
} from "@/domain/entities";
import type {
  InstrumentAnnualReturnStats,
  InstrumentMonthlyReturnStats,
} from "./instruments.ports";

export interface WatchlistInstrumentRepository {
  findAll(userId: string): Promise<WatchlistInstrument[]>;
  findById(userId: string, id: string): Promise<WatchlistInstrument | null>;
  findByIds(
    userId: string,
    ids: readonly string[],
  ): Promise<WatchlistInstrument[]>;
  findByBenchmarkKey(
    userId: string,
    benchmarkKey: string,
  ): Promise<WatchlistInstrument | null>;
  save(userId: string, instrument: WatchlistInstrument): Promise<void>;
  update(userId: string, instrument: WatchlistInstrument): Promise<void>;
  clearBenchmarkReferences(
    userId: string,
    benchmarkInstrumentId: string,
  ): Promise<void>;
  delete(userId: string, id: string): Promise<void>;
  deleteAllByUser(userId: string): Promise<void>;
  insertMany(
    userId: string,
    items: readonly WatchlistInstrument[],
  ): Promise<void>;
  countByUser(userId: string): Promise<number>;
}

export interface WatchlistLinkRepository {
  findAll(userId: string): Promise<WatchlistLink[]>;
  findByInstrument(
    userId: string,
    instrumentId: string,
  ): Promise<WatchlistLink[]>;
  replaceForInstrument(
    userId: string,
    instrumentId: string,
    links: readonly WatchlistLink[],
  ): Promise<void>;
  deleteByInstrument(userId: string, instrumentId: string): Promise<void>;
  deleteAllByUser(userId: string): Promise<void>;
  insertMany(userId: string, items: readonly WatchlistLink[]): Promise<void>;
  countByUser(userId: string): Promise<number>;
}

export interface WatchlistTagRepository {
  findAll(userId: string): Promise<WatchlistTag[]>;
  findByInstrument(
    userId: string,
    instrumentId: string,
  ): Promise<WatchlistTag[]>;
  replaceForInstrument(
    userId: string,
    instrumentId: string,
    tags: readonly WatchlistTag[],
  ): Promise<void>;
  deleteByInstrument(userId: string, instrumentId: string): Promise<void>;
  deleteAllByUser(userId: string): Promise<void>;
  insertMany(userId: string, items: readonly WatchlistTag[]): Promise<void>;
  countByUser(userId: string): Promise<number>;
}

export interface WatchlistAnnualReturnRepository {
  findAll(userId: string): Promise<WatchlistAnnualReturn[]>;
  findByInstrument(
    userId: string,
    instrumentId: string,
  ): Promise<WatchlistAnnualReturn[]>;
  findByInstrumentAndYear(
    userId: string,
    instrumentId: string,
    year: number,
  ): Promise<WatchlistAnnualReturn | null>;
  getStatsByInstrument(
    userId: string,
  ): Promise<Map<string, InstrumentAnnualReturnStats>>;
  upsert(userId: string, entry: WatchlistAnnualReturn): Promise<void>;
  upsertMany(
    userId: string,
    entries: readonly WatchlistAnnualReturn[],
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
    items: readonly WatchlistAnnualReturn[],
  ): Promise<void>;
  countByUser(userId: string): Promise<number>;
}

export interface WatchlistMonthlyReturnRepository {
  findAll(userId: string): Promise<WatchlistMonthlyReturn[]>;
  findByInstrument(
    userId: string,
    instrumentId: string,
  ): Promise<WatchlistMonthlyReturn[]>;
  findByInstrumentAndYearMonth(
    userId: string,
    instrumentId: string,
    yearMonth: string,
  ): Promise<WatchlistMonthlyReturn | null>;
  getStatsByInstrument(
    userId: string,
  ): Promise<Map<string, InstrumentMonthlyReturnStats>>;
  upsert(userId: string, entry: WatchlistMonthlyReturn): Promise<void>;
  upsertMany(
    userId: string,
    entries: readonly WatchlistMonthlyReturn[],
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
    items: readonly WatchlistMonthlyReturn[],
  ): Promise<void>;
  countByUser(userId: string): Promise<number>;
}
