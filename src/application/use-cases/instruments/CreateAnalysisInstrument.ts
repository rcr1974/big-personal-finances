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
    let linkedVehicleYahooTicker: string | null = null;

    if (parsed.type === "index") {
      if (parsed.linkedVehicleId !== null) {
        throw new ValidationError(
          "Un índice de referencia no puede vincularse a un vehículo de Cartera.",
          { field: "linkedVehicleId" },
        );
      }
    } else {
      if (parsed.linkedVehicleId === null) {
        throw new ValidationError(
          "Los instrumentos de análisis deben vincularse a un vehículo de tu Cartera (salvo los índices de referencia).",
          { field: "linkedVehicleId" },
        );
      }

      const vehicle = await this.vehicleRepository.findById(
        userId,
        parsed.linkedVehicleId,
      );
      if (vehicle === null) {
        throw new NotFoundError("Vehículo vinculado no encontrado.", {
          linkedVehicleId: parsed.linkedVehicleId,
        });
      }

      const existingForVehicle =
        await this.instrumentRepository.findByLinkedVehicleId(
          userId,
          parsed.linkedVehicleId,
        );
      if (existingForVehicle !== null) {
        throw new ConflictError(
          "Este vehículo de Cartera ya tiene un registro de análisis vinculado.",
          {
            linkedVehicleId: parsed.linkedVehicleId,
            existingInstrumentId: existingForVehicle.id,
          },
        );
      }

      linkedVehicleName = vehicle.name;
      linkedVehicleYahooTicker = vehicle.yahooTicker;
    }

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

    await this.instrumentRepository.save(userId, instrument);

    return toAnalysisInstrumentDto(instrument, {
      linkedVehicleName,
    });
  }
}
