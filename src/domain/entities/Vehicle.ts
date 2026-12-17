import type { VehicleType } from "@/shared/contracts/enums.contract";

export interface Vehicle {
  readonly id: string;
  readonly userId: string;
  readonly name: string;
  readonly isinOrTicker: string | null;
  readonly type: VehicleType;
  readonly institution: string;
  readonly initialValueCents: number;
  readonly startMonth: string;
  readonly infoUnits: string | null;
  readonly infoUnitPriceCents: number | null;
  readonly infoUpdatedAt: string | null;
  readonly archivedAt: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}
