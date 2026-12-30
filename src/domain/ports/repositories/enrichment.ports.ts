import type {
  InstrumentDividendSnapshot,
  InstrumentXRaySnapshot,
} from "@/domain/entities";
import type {
  MarketDataScope,
  XRaySnapshotScope,
} from "@/shared/contracts/enums.contract";

export interface InstrumentXRaySnapshotRepository {
  findAll(userId: string): Promise<InstrumentXRaySnapshot[]>;
  findByScope(
    userId: string,
    scope: XRaySnapshotScope,
  ): Promise<InstrumentXRaySnapshot[]>;
  findByScopeAndInstrumentId(
    userId: string,
    scope: XRaySnapshotScope,
    targetId: string,
  ): Promise<InstrumentXRaySnapshot | null>;
  findByScopeAndInstrumentIds(
    userId: string,
    scope: XRaySnapshotScope,
    targetIds: readonly string[],
  ): Promise<InstrumentXRaySnapshot[]>;
  findByVehicleId(
    userId: string,
    vehicleId: string,
  ): Promise<InstrumentXRaySnapshot | null>;
  findByVehicleIds(
    userId: string,
    vehicleIds: readonly string[],
  ): Promise<InstrumentXRaySnapshot[]>;
  upsert(userId: string, snapshot: InstrumentXRaySnapshot): Promise<void>;
  deleteByScopeAndInstrumentId(
    userId: string,
    scope: XRaySnapshotScope,
    targetId: string,
  ): Promise<void>;
  deleteAllByUser(userId: string): Promise<void>;
  insertMany(
    userId: string,
    items: readonly InstrumentXRaySnapshot[],
  ): Promise<void>;
  countByUser(userId: string): Promise<number>;
}

export interface InstrumentDividendSnapshotRepository {
  findAll(userId: string): Promise<InstrumentDividendSnapshot[]>;
  findByScope(
    userId: string,
    scope: MarketDataScope,
  ): Promise<InstrumentDividendSnapshot[]>;
  findByScopeAndInstrumentId(
    userId: string,
    scope: MarketDataScope,
    instrumentId: string,
  ): Promise<InstrumentDividendSnapshot | null>;
  upsert(userId: string, snapshot: InstrumentDividendSnapshot): Promise<void>;
  deleteByScopeAndInstrumentId(
    userId: string,
    scope: MarketDataScope,
    instrumentId: string,
  ): Promise<void>;
  deleteAllByUser(userId: string): Promise<void>;
  insertMany(
    userId: string,
    items: readonly InstrumentDividendSnapshot[],
  ): Promise<void>;
  countByUser(userId: string): Promise<number>;
}
