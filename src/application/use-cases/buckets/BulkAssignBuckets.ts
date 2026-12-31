import { parseOutputDto } from "@/application/helpers/parse-output-dto";
import { updateAccount } from "@/domain/entities/Account";
import { updateVehicle } from "@/domain/entities/Vehicle";
import { NotFoundError } from "@/domain/errors/DomainError";
import type { Clock } from "@/domain/ports/Clock";
import type {
  AccountRepository,
  VehicleRepository,
} from "@/domain/ports/repositories";
import type { UnitOfWork } from "@/domain/ports/UnitOfWork";
import {
  BulkAssignBucketsInputSchema,
  BulkAssignBucketsResponseSchema,
  type BulkAssignBucketsInput,
  type BulkAssignBucketsResponseDto,
} from "@/shared/contracts/buckets.contract";

export interface BulkAssignBucketsRepositories {
  readonly accounts: Pick<AccountRepository, "findById" | "update">;
  readonly vehicles: Pick<VehicleRepository, "findById" | "update">;
}

export class BulkAssignBucketsUseCase {
  private readonly unitOfWork: UnitOfWork<BulkAssignBucketsRepositories>;
  private readonly clock: Clock;

  constructor(
    unitOfWork: UnitOfWork<BulkAssignBucketsRepositories>,
    clock: Clock,
  ) {
    this.unitOfWork = unitOfWork;
    this.clock = clock;
  }

  async execute(
    userId: string,
    input: BulkAssignBucketsInput,
  ): Promise<BulkAssignBucketsResponseDto> {
    const parsed = BulkAssignBucketsInputSchema.parse(input);
    const nowIso = this.clock.nowIso();

    const result = await this.unitOfWork.run(async (repos) => {
      const updatedAccountIds = new Set<string>();
      const updatedVehicleIds = new Set<string>();

      for (const item of parsed.assignments) {
        if (item.assetKind === "account") {
          const existing = await repos.accounts.findById(userId, item.id);
          if (existing === null) {
            throw new NotFoundError("Cuenta no encontrada.", {
              accountId: item.id,
            });
          }

          const updated = updateAccount(
            existing,
            {
              bucketKey: item.bucketKey,
              kidRiskLevel: item.kidRiskLevel,
            },
            nowIso,
          );
          await repos.accounts.update(userId, updated);
          updatedAccountIds.add(existing.id);
        } else {
          const existing = await repos.vehicles.findById(userId, item.id);
          if (existing === null) {
            throw new NotFoundError("Vehículo no encontrado.", {
              vehicleId: item.id,
            });
          }

          const updated = updateVehicle(
            existing,
            {
              bucketKey: item.bucketKey,
              kidRiskLevel: item.kidRiskLevel,
            },
            nowIso,
          );
          await repos.vehicles.update(userId, updated);
          updatedVehicleIds.add(existing.id);
        }
      }

      return {
        updatedAccountsCount: updatedAccountIds.size,
        updatedVehiclesCount: updatedVehicleIds.size,
      };
    });

    return parseOutputDto(BulkAssignBucketsResponseSchema, result);
  }
}
