import { parseOutputDto } from "@/application/helpers/parse-output-dto";
import { createStressTestAssumption } from "@/domain/entities/StressTestAssumption";
import { NotFoundError } from "@/domain/errors/DomainError";
import type { Clock } from "@/domain/ports/Clock";
import type {
  StressTestAssumptionRepository,
  VehicleRepository,
} from "@/domain/ports/repositories";
import { UuidParamSchema } from "@/shared/contracts/common.contract";
import {
  StressTestAssumptionDtoSchema,
  UpsertStressTestAssumptionInputSchema,
  type StressTestAssumptionDto,
  type UpsertStressTestAssumptionInput,
} from "@/shared/contracts/stress-test.contract";
import { toStressTestAssumptionDto } from "./stress-test-dto.mappers";

export interface UpsertStressTestAssumptionDeps {
  readonly vehicleRepository: Pick<VehicleRepository, "findById">;
  readonly assumptionRepository: Pick<
    StressTestAssumptionRepository,
    "findByVehicleId" | "upsert"
  >;
  readonly clock: Clock;
}

export class UpsertStressTestAssumptionUseCase {
  private readonly deps: UpsertStressTestAssumptionDeps;

  constructor(deps: UpsertStressTestAssumptionDeps) {
    this.deps = deps;
  }

  async execute(
    userId: string,
    vehicleId: string,
    input: UpsertStressTestAssumptionInput,
  ): Promise<StressTestAssumptionDto> {
    const validVehicleId = UuidParamSchema.parse(vehicleId);
    const parsed = UpsertStressTestAssumptionInputSchema.parse(input);

    const vehicle = await this.deps.vehicleRepository.findById(
      userId,
      validVehicleId,
    );
    if (vehicle === null) {
      throw new NotFoundError("Vehículo no encontrado.", {
        vehicleId: validVehicleId,
      });
    }

    const existing = await this.deps.assumptionRepository.findByVehicleId(
      userId,
      validVehicleId,
    );

    const assumption = createStressTestAssumption({
      id: existing?.id ?? crypto.randomUUID(),
      userId,
      vehicleId: validVehicleId,
      mode: parsed.mode,
      proxyKey: parsed.proxyKey ?? null,
      manualSensitivityBps: parsed.manualSensitivityBps ?? null,
      manualCrisisShockBps: parsed.manualCrisisShockBps ?? null,
      notes: parsed.notes ?? null,
      updatedAt: this.deps.clock.nowIso(),
    });

    await this.deps.assumptionRepository.upsert(userId, assumption);

    return parseOutputDto(
      StressTestAssumptionDtoSchema,
      toStressTestAssumptionDto(assumption),
    );
  }
}
