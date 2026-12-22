import { updateAnalysisInstrument } from "@/domain/entities/AnalysisInstrument";
import { NotFoundError } from "@/domain/errors/DomainError";
import type { Clock } from "@/domain/ports/Clock";
import type {
  AnalysisInstrumentRepository,
  InstrumentAnnualReturnRepository,
  InstrumentMonthlyReturnRepository,
  VehicleRepository,
} from "@/domain/ports/repositories";
import {
  UpdateAnalysisInstrumentInputSchema,
  type AnalysisInstrumentDto,
  type UpdateAnalysisInstrumentInput,
} from "@/shared/contracts/instruments.contract";
import { toAnalysisInstrumentDto } from "@/application/use-cases/instruments/instrument-dto.mapper";

export class UpdateAnalysisInstrumentUseCase {
  private readonly instrumentRepository: AnalysisInstrumentRepository;
  private readonly annualReturnRepository: InstrumentAnnualReturnRepository;
  private readonly monthlyReturnRepository: InstrumentMonthlyReturnRepository;
  private readonly vehicleRepository: VehicleRepository;
  private readonly clock: Clock;

  constructor(
    instrumentRepository: AnalysisInstrumentRepository,
    annualReturnRepository: InstrumentAnnualReturnRepository,
    monthlyReturnRepository: InstrumentMonthlyReturnRepository,
    vehicleRepository: VehicleRepository,
    clock: Clock,
  ) {
    this.instrumentRepository = instrumentRepository;
    this.annualReturnRepository = annualReturnRepository;
    this.monthlyReturnRepository = monthlyReturnRepository;
    this.vehicleRepository = vehicleRepository;
    this.clock = clock;
  }

  async execute(
    userId: string,
    instrumentId: string,
    input: UpdateAnalysisInstrumentInput,
  ): Promise<AnalysisInstrumentDto> {
    const parsed = UpdateAnalysisInstrumentInputSchema.parse(input);
    const existing = await this.instrumentRepository.findById(
      userId,
      instrumentId,
    );

    if (existing === null) {
      throw new NotFoundError("Instrumento de análisis no encontrado.", {
        instrumentId,
      });
    }

    let linkedVehicleName: string | null = null;
    const effectiveLinkedVehicleId =
      parsed.linkedVehicleId !== undefined
        ? parsed.linkedVehicleId
        : existing.linkedVehicleId;

    if (parsed.linkedVehicleId !== undefined && parsed.linkedVehicleId !== null) {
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
    } else if (effectiveLinkedVehicleId !== null) {
      const vehicle = await this.vehicleRepository.findById(
        userId,
        effectiveLinkedVehicleId,
      );
      linkedVehicleName = vehicle?.name ?? null;
    }

    const updated = updateAnalysisInstrument(
      existing,
      parsed,
      this.clock.nowIso(),
    );
    await this.instrumentRepository.update(userId, updated);

    const [statsByInstrument, monthlyStatsByInstrument] = await Promise.all([
      this.annualReturnRepository.getStatsByInstrument(userId),
      this.monthlyReturnRepository.getStatsByInstrument(userId),
    ]);

    return toAnalysisInstrumentDto(updated, {
      linkedVehicleName,
      stats: statsByInstrument.get(updated.id),
      monthlyStats: monthlyStatsByInstrument.get(updated.id),
    });
  }
}
