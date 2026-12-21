import { createAnalysisInstrument } from "@/domain/entities/AnalysisInstrument";
import { NotFoundError } from "@/domain/errors/DomainError";
import type { Clock } from "@/domain/ports/Clock";
import type {
  AnalysisInstrumentRepository,
  VehicleRepository,
} from "@/domain/ports/repositories";
import {
  CreateAnalysisInstrumentInputSchema,
  type AnalysisInstrumentDto,
  type CreateAnalysisInstrumentInput,
} from "@/shared/contracts/instruments.contract";
import { toAnalysisInstrumentDto } from "@/application/use-cases/instruments/instrument-dto.mapper";

export class CreateAnalysisInstrumentUseCase {
  private readonly instrumentRepository: AnalysisInstrumentRepository;
  private readonly vehicleRepository: VehicleRepository;
  private readonly clock: Clock;

  constructor(
    instrumentRepository: AnalysisInstrumentRepository,
    vehicleRepository: VehicleRepository,
    clock: Clock,
  ) {
    this.instrumentRepository = instrumentRepository;
    this.vehicleRepository = vehicleRepository;
    this.clock = clock;
  }

  async execute(
    userId: string,
    input: CreateAnalysisInstrumentInput,
  ): Promise<AnalysisInstrumentDto> {
    const parsed = CreateAnalysisInstrumentInputSchema.parse(input);
    let linkedVehicleName: string | null = null;

    if (parsed.linkedVehicleId !== null) {
      const vehicle = await this.vehicleRepository.findById(
        userId,
        parsed.linkedVehicleId,
      );
      if (vehicle === null) {
        throw new NotFoundError("Vehículo vinculado no encontrado.", {
          linkedVehicleId: parsed.linkedVehicleId,
        });
      }
      linkedVehicleName = vehicle.name;
    }

    const instrument = createAnalysisInstrument({
      id: crypto.randomUUID(),
      userId,
      name: parsed.name,
      isinOrTicker: parsed.isinOrTicker,
      type: parsed.type,
      linkedVehicleId: parsed.linkedVehicleId,
      benchmarkKey: null,
      isBenchmark: false,
      notes: parsed.notes,
      nowIso: this.clock.nowIso(),
    });

    await this.instrumentRepository.save(userId, instrument);

    return toAnalysisInstrumentDto(instrument, {
      linkedVehicleName,
    });
  }
}
