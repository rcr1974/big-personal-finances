import { createAnalysisInstrument } from "@/domain/entities/AnalysisInstrument";
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from "@/domain/errors/DomainError";
import type { Clock } from "@/domain/ports/Clock";
import type {
  AnalysisInstrumentRepository,
  VehicleRepository,
} from "@/domain/ports/repositories";
import type { UnitOfWork } from "@/domain/ports/UnitOfWork";
import {
  CreateAnalysisInstrumentInputSchema,
  type AnalysisInstrumentDto,
  type CreateAnalysisInstrumentInput,
} from "@/shared/contracts/instruments.contract";
import { toAnalysisInstrumentDto } from "@/application/use-cases/instruments/instrument-dto.mapper";
import {
  assertCatalogKeyAllowed,
  type CatalogOptionSeedRepo,
} from "@/application/use-cases/settings/catalog-options.helpers";

export interface CreateAnalysisInstrumentRepositories {
  readonly analysisInstruments: Pick<
    AnalysisInstrumentRepository,
    "findByLinkedVehicleId" | "save"
  >;
  readonly vehicles: Pick<VehicleRepository, "findById">;
  readonly catalogOptions?: CatalogOptionSeedRepo | undefined;
}

async function resolveLinkedVehicleForCreate(
  repos: CreateAnalysisInstrumentRepositories,
  userId: string,
  type: string,
  linkedVehicleId: string | null,
): Promise<{
  readonly linkedVehicleName: string | null;
  readonly linkedVehicleYahooTicker: string | null;
}> {
  if (type === "index") {
    if (linkedVehicleId !== null) {
      throw new ValidationError(
        "Un índice de referencia no puede vincularse a un vehículo de Cartera.",
        { field: "linkedVehicleId" },
      );
    }
    return { linkedVehicleName: null, linkedVehicleYahooTicker: null };
  }

  if (linkedVehicleId === null) {
    throw new ValidationError(
      "Los instrumentos de análisis deben vincularse a un vehículo de tu Cartera (salvo los índices de referencia).",
      { field: "linkedVehicleId" },
    );
  }

  const vehicle = await repos.vehicles.findById(userId, linkedVehicleId);
  if (vehicle === null) {
    throw new NotFoundError("Vehículo vinculado no encontrado.", {
      linkedVehicleId,
    });
  }

  const existingForVehicle =
    await repos.analysisInstruments.findByLinkedVehicleId(
      userId,
      linkedVehicleId,
    );
  if (existingForVehicle !== null) {
    throw new ConflictError(
      "Este vehículo de Cartera ya tiene un registro de análisis vinculado.",
      {
        linkedVehicleId,
        existingInstrumentId: existingForVehicle.id,
      },
    );
  }

  return {
    linkedVehicleName: vehicle.name,
    linkedVehicleYahooTicker: vehicle.yahooTicker,
  };
}

export class CreateAnalysisInstrumentUseCase {
  private readonly unitOfWork: UnitOfWork<CreateAnalysisInstrumentRepositories>;
  private readonly clock: Clock;

  constructor(
    unitOfWork: UnitOfWork<CreateAnalysisInstrumentRepositories>,
    clock: Clock,
  ) {
    this.unitOfWork = unitOfWork;
    this.clock = clock;
  }

  async execute(
    userId: string,
    input: CreateAnalysisInstrumentInput,
  ): Promise<AnalysisInstrumentDto> {
    const parsed = CreateAnalysisInstrumentInputSchema.parse(input);

    const nowIso = this.clock.nowIso();

    return this.unitOfWork.run(async (repos) => {
      if (parsed.type !== "index") {
        await assertCatalogKeyAllowed({
          repo: repos.catalogOptions,
          userId,
          catalogType: "vehicle_type",
          key: parsed.type,
          nowIso,
        });
      }

      const { linkedVehicleName, linkedVehicleYahooTicker } =
        await resolveLinkedVehicleForCreate(
          repos,
          userId,
          parsed.type,
          parsed.linkedVehicleId,
        );

      const effectiveYahooTicker =
        parsed.yahooTicker !== undefined
          ? parsed.yahooTicker
          : linkedVehicleYahooTicker;

      const instrument = createAnalysisInstrument({
        id: crypto.randomUUID(),
        userId,
        name: parsed.name,
        isinOrTicker: parsed.isinOrTicker,
        yahooTicker: effectiveYahooTicker,
        type: parsed.type,
        linkedVehicleId: parsed.linkedVehicleId,
        benchmarkKey: null,
        isBenchmark: false,
        notes: parsed.notes,
        nowIso: this.clock.nowIso(),
      });

      await repos.analysisInstruments.save(userId, instrument);

      return toAnalysisInstrumentDto(instrument, {
        linkedVehicleName,
      });
    });
  }
}
