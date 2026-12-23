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
import { MSCI_WORLD_BENCHMARK_KEY } from "@/domain/services/DefaultBenchmarkSeed";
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

    let linkedVehicleName: string | null = null;

    if (effectiveType === "index") {
      if (effectiveLinkedVehicleId !== null) {
        throw new ValidationError(
          "Un índice de referencia no puede vincularse a un vehículo de Cartera.",
          { field: "linkedVehicleId" },
        );
      }
    } else {
      if (effectiveLinkedVehicleId === null) {
        throw new ValidationError(
          "Los instrumentos de análisis deben vincularse a un vehículo de tu Cartera (salvo los índices de referencia).",
          { field: "linkedVehicleId" },
        );
      }

      const vehicle = await this.vehicleRepository.findById(
        userId,
        effectiveLinkedVehicleId,
      );
      if (vehicle === null) {
        throw new NotFoundError("Vehículo vinculado no encontrado.", {
          linkedVehicleId: effectiveLinkedVehicleId,
        });
      }

      const existingForVehicle =
        await this.instrumentRepository.findByLinkedVehicleId(
          userId,
          effectiveLinkedVehicleId,
        );
      if (
        existingForVehicle !== null &&
        existingForVehicle.id !== existing.id
      ) {
        throw new ConflictError(
          "Este vehículo de Cartera ya tiene un registro de análisis vinculado.",
          {
            linkedVehicleId: effectiveLinkedVehicleId,
            existingInstrumentId: existingForVehicle.id,
          },
        );
      }

      linkedVehicleName = vehicle.name;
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
