import type { YearMonthString } from "@/shared/contracts/common.contract";
import type {
  TransactionType,
  VehicleType,
} from "@/shared/contracts/enums.contract";
import type {
  Account,
  AnalysisInstrument,
  AnnualGoal,
  AppSettings,
  BucketTarget,
  CapitalTransaction,
  InstrumentAnnualReturn,
  InstrumentMonthlyReturn,
  MonthlyFlow,
  Valuation,
  Vehicle,
  WatchlistAnnualReturn,
  WatchlistInstrument,
  WatchlistLink,
  WatchlistMonthlyReturn,
  WatchlistTag,
} from "@/domain/entities";

export interface AccountRepository {
  findAll(
    userId: string,
    options?: { includeArchived?: boolean },
  ): Promise<Account[]>;
  findById(userId: string, id: string): Promise<Account | null>;
  save(userId: string, account: Account): Promise<void>;
  update(userId: string, account: Account): Promise<void>;
  delete(userId: string, id: string): Promise<void>;
  hasHistory(userId: string, id: string): Promise<boolean>;
  getHistoryAccountIds(userId: string): Promise<Set<string>>;
  getCurrentBalanceCents(userId: string, id: string): Promise<number>;
  getCurrentBalancesByAccount(userId: string): Promise<Map<string, number>>;
  deleteAllByUser(userId: string): Promise<void>;
  insertMany(userId: string, items: readonly Account[]): Promise<void>;
  countByUser(userId: string): Promise<number>;
}

export interface MonthlyFlowRepository {
  findAll(userId: string): Promise<MonthlyFlow[]>;
  findUpToMonth(userId: string, yearMonth: string): Promise<MonthlyFlow[]>;
  findByMonth(userId: string, yearMonth: string): Promise<MonthlyFlow[]>;
  findByAccount(userId: string, accountId: string): Promise<MonthlyFlow[]>;
  findByAccountAndMonth(
    userId: string,
    accountId: string,
    yearMonth: string,
  ): Promise<MonthlyFlow | null>;
  findByAccountUpToMonth(
    userId: string,
    accountId: string,
    yearMonth: string,
  ): Promise<MonthlyFlow[]>;
  findLaterAdjustedMonths(
    userId: string,
    accountId: string,
    afterYearMonth: string,
  ): Promise<YearMonthString[]>;
  upsert(userId: string, flow: MonthlyFlow): Promise<void>;
  deleteByAccount(userId: string, accountId: string): Promise<void>;
  deleteAllByUser(userId: string): Promise<void>;
  insertMany(userId: string, items: readonly MonthlyFlow[]): Promise<void>;
  countByUser(userId: string): Promise<number>;
}

export interface VehicleListFilters {
  readonly search?: string | undefined;
  readonly type?: VehicleType | undefined;
  readonly institution?: string | undefined;
  readonly includeArchived?: boolean | undefined;
}

export interface VehicleRepository {
  findAll(userId: string, filters?: VehicleListFilters): Promise<Vehicle[]>;
  findDistinctInstitutions(userId: string): Promise<string[]>;
  findById(userId: string, id: string): Promise<Vehicle | null>;
  save(userId: string, vehicle: Vehicle): Promise<void>;
  update(userId: string, vehicle: Vehicle): Promise<void>;
  delete(userId: string, id: string): Promise<void>;
  hasHistory(userId: string, id: string): Promise<boolean>;
  getHistoryVehicleIds(userId: string): Promise<Set<string>>;
  getCurrentValueCents(userId: string, id: string): Promise<number>;
  getCurrentValuesMap(userId: string): Promise<Map<string, number>>;
  deleteAllByUser(userId: string): Promise<void>;
  insertMany(userId: string, items: readonly Vehicle[]): Promise<void>;
  countByUser(userId: string): Promise<number>;
}

export interface ValuationRepository {
  findAll(userId: string): Promise<Valuation[]>;
  findByVehicle(userId: string, vehicleId: string): Promise<Valuation[]>;
  findByVehicleAndMonth(
    userId: string,
    vehicleId: string,
    yearMonth: string,
  ): Promise<Valuation | null>;
  findLatestByVehicle(
    userId: string,
    vehicleId: string,
  ): Promise<Valuation | null>;
  upsert(userId: string, valuation: Valuation): Promise<void>;
  deleteByVehicleAndMonth(
    userId: string,
    vehicleId: string,
    yearMonth: string,
  ): Promise<void>;
  deleteAllByUser(userId: string): Promise<void>;
  insertMany(userId: string, items: readonly Valuation[]): Promise<void>;
  countByUser(userId: string): Promise<number>;
}

export interface CapitalTransactionListFilters {
  readonly fromDate?: string | undefined;
  readonly toDate?: string | undefined;
  readonly type?: TransactionType | undefined;
  readonly accountId?: string | undefined;
  readonly vehicleId?: string | undefined;
}

export interface CapitalTransactionWithNames {
  readonly transaction: CapitalTransaction;
  readonly sourceAccountName: string | null;
  readonly targetAccountName: string | null;
  readonly sourceVehicleName: string | null;
  readonly targetVehicleName: string | null;
}

export interface CapitalTransactionRepository {
  findAll(userId: string): Promise<CapitalTransaction[]>;
  findUpToMonth(
    userId: string,
    yearMonth: string,
  ): Promise<CapitalTransaction[]>;
  findAllWithNames(
    userId: string,
    filters?: CapitalTransactionListFilters,
  ): Promise<CapitalTransactionWithNames[]>;
  findById(userId: string, id: string): Promise<CapitalTransaction | null>;
  findByAccount(
    userId: string,
    accountId: string,
  ): Promise<CapitalTransaction[]>;
  findByAccountUpToMonth(
    userId: string,
    accountId: string,
    yearMonth: string,
  ): Promise<CapitalTransaction[]>;
  findByVehicle(
    userId: string,
    vehicleId: string,
  ): Promise<CapitalTransaction[]>;
  save(userId: string, transaction: CapitalTransaction): Promise<void>;
  update(userId: string, transaction: CapitalTransaction): Promise<void>;
  delete(userId: string, id: string): Promise<void>;
  deleteAllByUser(userId: string): Promise<void>;
  insertMany(
    userId: string,
    items: readonly CapitalTransaction[],
  ): Promise<void>;
  countByUser(userId: string): Promise<number>;
}

export interface AnnualGoalRepository {
  findAll(userId: string): Promise<AnnualGoal[]>;
  findByYear(userId: string, year: number): Promise<AnnualGoal[]>;
  findById(userId: string, id: string): Promise<AnnualGoal | null>;
  save(userId: string, goal: AnnualGoal): Promise<void>;
  update(userId: string, goal: AnnualGoal): Promise<void>;
  delete(userId: string, id: string): Promise<void>;
  deleteAllByUser(userId: string): Promise<void>;
  insertMany(userId: string, items: readonly AnnualGoal[]): Promise<void>;
  countByUser(userId: string): Promise<number>;
}

export interface AppSettingsRepository {
  findByUserId(userId: string): Promise<AppSettings | null>;
  upsert(userId: string, settings: AppSettings): Promise<void>;
  deleteAllByUser(userId: string): Promise<void>;
  insertMany(userId: string, items: readonly AppSettings[]): Promise<void>;
  countByUser(userId: string): Promise<number>;
}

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

export interface BucketTargetRepository {
  findAll(userId: string): Promise<BucketTarget[]>;
  upsertMany(userId: string, targets: readonly BucketTarget[]): Promise<void>;
  deleteAllByUser(userId: string): Promise<void>;
  insertMany(userId: string, items: readonly BucketTarget[]): Promise<void>;
  countByUser(userId: string): Promise<number>;
}
