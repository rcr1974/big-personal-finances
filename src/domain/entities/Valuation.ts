export interface Valuation {
  readonly id: string;
  readonly userId: string;
  readonly vehicleId: string;
  readonly yearMonth: string;
  readonly totalValueCents: number;
  readonly infoUnits: string | null;
  readonly infoUnitPriceCents: number | null;
  readonly updatedAt: string;
}
