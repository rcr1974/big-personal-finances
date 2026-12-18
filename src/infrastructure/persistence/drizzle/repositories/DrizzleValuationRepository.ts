import type { Valuation } from "@/domain/entities/Valuation";
import type { ValuationRepository } from "@/domain/ports/repositories";
import type { DbExecutor } from "@/infrastructure/persistence/drizzle/client";
import { mapValuationToRow } from "@/infrastructure/persistence/drizzle/mappers/valuation.mapper";
import { valuations } from "@/infrastructure/persistence/drizzle/schema";

export class DrizzleValuationRepository
  implements Pick<ValuationRepository, "upsert">
{
  private readonly db: DbExecutor;

  constructor(db: DbExecutor) {
    this.db = db;
  }

  async upsert(userId: string, valuation: Valuation): Promise<void> {
    await this.db
      .insert(valuations)
      .values(mapValuationToRow(userId, valuation))
      .onConflictDoUpdate({
        target: [valuations.userId, valuations.vehicleId, valuations.yearMonth],
        set: {
          totalValueCents: valuation.totalValueCents,
          infoUnits: valuation.infoUnits,
          infoUnitPriceCents: valuation.infoUnitPriceCents,
          updatedAt: valuation.updatedAt,
        },
      });
  }
}
