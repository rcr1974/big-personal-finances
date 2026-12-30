import { updateAnalysisInstrument } from "@/domain/entities/AnalysisInstrument";
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from "@/domain/errors/DomainError";
import type { Clock } from "@/domain/ports/Clock";
import type {
  AnalysisInstrumentRepository,
  InstrumentAnnualReturnRepository,
  InstrumentMonthlyReturnRepository,
  VehicleRepository,
} from "@/domain/ports/repositories";
import type { UnitOfWork } from "@/domain/ports/UnitOfWork";
import { MSCI_WORLD_BENCHMARK_KEY } from "@/domain/services/DefaultBenchmarkSeed";
import {
  UpdateAnalysisInstrumentInputSchema,
  type AnalysisInstrumentDto,
  type UpdateAnalysisInstrumentInput,
} from "@/shared/contracts/instruments.contract";
import { toAnalysisInstrumentDto } from "@/application/use-cases/instruments/instrument-dto.mapper";
import {
  assertCatalogKeyAllowed,
  type CatalogOptionSeedRepo,
} from "@/application/use-cases/settings/catalog-options.helpers";

export interface UpdateAnalysisInstrumentRepositories {
  readonly analysisInstruments: Pick<
    AnalysisInstrumentRepository,
    "findById" | "findByLinkedVehicleId" | "update"
  >;
  readonly instrumentAnnualReturns: Pick<
    InstrumentAnnualReturnRepository,
    "getStatsByInstrument"
  >;
  readonly instrumentMonthlyReturns: Pick<
    InstrumentMonthlyReturnRepository,
    "getStatsByInstrument"
  >;
  readonly vehicles: Pick<VehicleRepository, "findById">;
  readonly catalogOptions?: CatalogOptionSeedRepo | undefined;
}

async function resolveLinkedVehicleNameForUpdate(params: {
  repos: UpdateAnalysisInstrumentRepositories;
  userId: string;
  instrumentId: string;
  effectiveType: string;
  effectiveLinkedVehicleId: string | null;
}): Promise<string | null> {
  const {
    repos,
    userId,
    instrumentId,
    effectiveType,
    effectiveLinkedVehicleId,
  } = params;

  if (effectiveType === "index") {
    if (effectiveLinkedVehicleId !== null) {
      throw new ValidationError(
        "Un índice de referencia no puede vincularse a un vehículo de Cartera.",
        { field: "linkedVehicleId" },
      );
    }
    return null;
  }

  if (effectiveLinkedVehicleId === null) {
    throw new ValidationError(
      "Los instrumentos de análisis deben vincularse a un vehículo de tu Cartera (salvo los índices de referencia).",
      { field: "linkedVehicleId" },
    );
  }

  const vehicle = await repos.vehicles.findById(
    userId,
    effectiveLinkedVehicleId,
  );
  if (vehicle === null) {
    throw new NotFoundError("Vehículo vinculado no encontrado.", {
      linkedVehicleId: effectiveLinkedVehicleId,
    });
  }

  const existingForVehicle =
    await repos.analysisInstruments.findByLinkedVehicleId(
      userId,
      effectiveLinkedVehicleId,
    );
  if (existingForVehicle !== null && existingForVehicle.id !== instrumentId) {
    throw new ConflictError(
      "Este vehículo de Cartera ya tiene un registro de análisis vinculado.",
      {
        linkedVehicleId: effectiveLinkedVehicleId,
        existingInstrumentId: existingForVehicle.id,
      },
    );
  }

  return vehicle.name;
}

export class UpdateAnalysisInstrumentUseCase {
  private readonly unitOfWork: UnitOfWork<UpdateAnalysisInstrumentRepositories>;
  private readonly clock: Clock;

  constructor(
    unitOfWork: UnitOfWork<UpdateAnalysisInstrumentRepositories>,
    clock: Clock,
  ) {
    this.unitOfWork = unitOfWork;
    this.clock = clock;
  }

  async execute(
    userId: string,
    instrumentId: string,
    input: UpdateAnalysisInstrumentInput,
  ): Promise<AnalysisInstrumentDto> {
    const parsed = UpdateAnalysisInstrumentInputSchema.parse(input);

    return this.unitOfWork.run(async (repos) => {
      const existing = await repos.analysisInstruments.findById(
        userId,
        instrumentId,
      );

      if (existing === null) {
        throw new NotFoundError("Instrumento de análisis no encontrado.", {
          instrumentId,
        });
      }

      const effectiveType = parsed.type ?? existing.type;
      const effectiveLinkedVehicleId =
        parsed.linkedVehicleId !== undefined
          ? parsed.linkedVehicleId
          : existing.linkedVehicleId;

      const isSystemBenchmark =
        existing.isBenchmark ||
        existing.benchmarkKey === MSCI_WORLD_BENCHMARK_KEY;
      if (isSystemBenchmark && effectiveType !== "index") {
        throw new ValidationError(
          "No se puede cambiar el tipo del índice de referencia del sistema.",
          { field: "type" },
        );
      }

      const nowIso = this.clock.nowIso();
      if (parsed.type !== undefined && parsed.type !== "index") {
        await assertCatalogKeyAllowed({
          repo: repos.catalogOptions,
          userId,
          catalogType: "vehicle_type",
          key: parsed.type,
          nowIso,
          allowedInactiveKeys: new Set([existing.type]),
        });
      }

      const linkedVehicleName = await resolveLinkedVehicleNameForUpdate({
        repos,
        userId,
        instrumentId: existing.id,
        effectiveType,
        effectiveLinkedVehicleId,
      });

      const updated = updateAnalysisInstrument(existing, parsed, nowIso);
      await repos.analysisInstruments.update(userId, updated);

      const [statsByInstrument, monthlyStatsByInstrument] = await Promise.all([
        repos.instrumentAnnualReturns.getStatsByInstrument(userId),
        repos.instrumentMonthlyReturns.getStatsByInstrument(userId),
      ]);

      return toAnalysisInstrumentDto(updated, {
        linkedVehicleName,
        stats: statsByInstrument.get(updated.id),
        monthlyStats: monthlyStatsByInstrument.get(updated.id),
      });
    });
  }
}
