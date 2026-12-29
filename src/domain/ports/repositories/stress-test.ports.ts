import type {
  CustomStressCrisis,
  StressTestAssumption,
} from "@/domain/entities";

export interface StressTestAssumptionRepository {
  findAll(userId: string): Promise<StressTestAssumption[]>;
  findByVehicleId(
    userId: string,
    vehicleId: string,
  ): Promise<StressTestAssumption | null>;
  upsert(userId: string, assumption: StressTestAssumption): Promise<void>;
  deleteByVehicleId(userId: string, vehicleId: string): Promise<void>;
  deleteAllByUser(userId: string): Promise<void>;
  insertMany(
    userId: string,
    items: readonly StressTestAssumption[],
  ): Promise<void>;
  countByUser(userId: string): Promise<number>;
}

export interface CustomStressCrisisRepository {
  findAll(userId: string): Promise<CustomStressCrisis[]>;
  findById(userId: string, id: string): Promise<CustomStressCrisis | null>;
  save(userId: string, crisis: CustomStressCrisis): Promise<void>;
  update(userId: string, crisis: CustomStressCrisis): Promise<void>;
  delete(userId: string, id: string): Promise<void>;
  deleteAllByUser(userId: string): Promise<void>;
  insertMany(
    userId: string,
    items: readonly CustomStressCrisis[],
  ): Promise<void>;
  countByUser(userId: string): Promise<number>;
}
