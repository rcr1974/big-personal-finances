import type { Valuation } from "@/domain/entities/Valuation";
import type { valuations } from "@/infrastructure/persistence/drizzle/schema";

export type ValuationRow = typeof valuations.$inferSelect;
export type NewValuationRow = typeof valuations.$inferInsert;

export function mapRowToValuation(row: ValuationRow): Valuation {
  return {
    id: row.id,
    userId: row.userId,
    vehicleId: row.vehicleId,
    yearMonth: row.yearMonth,
    totalValueCents: row.totalValueCents,
    infoUnits: row.infoUnits,
    infoUnitPriceCents: row.infoUnitPriceCents,
    updatedAt: row.updatedAt,
  };
}

export function mapValuationToRow(
  userId: string,
  valuation: Valuation,
): NewValuationRow {
  return {
    id: valuation.id,
    userId,
    vehicleId: valuation.vehicleId,
    yearMonth: valuation.yearMonth,
    totalValueCents: valuation.totalValueCents,
    infoUnits: valuation.infoUnits,
    infoUnitPriceCents: valuation.infoUnitPriceCents,
    updatedAt: valuation.updatedAt,
  };
}
