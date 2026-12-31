import type {
  TransactionType,
  VehicleType,
} from "@/shared/contracts/enums.contract";
import type {
  CapitalTransaction,
  Valuation,
  Vehicle,
} from "@/domain/entities";

export interface VehicleListFilters {
  readonly search?: string | undefined;
  readonly type?: VehicleType | undefined;
  readonly institution?: string | undefined;
  readonly includeArchived?: boolean | undefined;
}

export interface VehicleIdentifierLookup {
  readonly isinOrTicker?: string | null | undefined;
  readonly yahooTicker?: string | null | undefined;
  readonly excludeVehicleId?: string | undefined;
}

export interface VehicleRepository {
  findAll(userId: string, filters?: VehicleListFilters): Promise<Vehicle[]>;
  findDistinctInstitutions(userId: string): Promise<string[]>;
  findById(userId: string, id: string): Promise<Vehicle | null>;
  findByIdentifiers(
    userId: string,
    lookup: VehicleIdentifierLookup,
  ): Promise<Vehicle[]>;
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
