import type {
  VehicleListFilters,
  VehicleRepository,
} from "@/domain/ports/repositories";
import { Money } from "@/domain/value-objects/Money";
import type { ListVehiclesResponseDto } from "@/shared/contracts/vehicles.contract";
import { toVehicleDto } from "@/application/use-cases/vehicles/vehicle-dto.mapper";

export class ListVehiclesUseCase {
  private readonly vehicleRepository: VehicleRepository;

  constructor(vehicleRepository: VehicleRepository) {
    this.vehicleRepository = vehicleRepository;
  }

  async execute(
    userId: string,
    filters: VehicleListFilters = {},
  ): Promise<ListVehiclesResponseDto> {
    const normalizedFilters: VehicleListFilters = {
      search: filters.search,
      type: filters.type,
      institution: filters.institution,
      includeArchived: filters.includeArchived ?? false,
    };

    const [vehicles, valuesMap, historyVehicleIds, availableInstitutions] =
      await Promise.all([
        this.vehicleRepository.findAll(userId, normalizedFilters),
        this.vehicleRepository.getCurrentValuesMap(userId),
        this.vehicleRepository.getHistoryVehicleIds(userId),
        this.vehicleRepository.findDistinctInstitutions(userId),
      ]);

    let totalActiveValue = Money.zero();

    const vehicleDtos = vehicles.map((vehicle) => {
      const currentValueCents =
        valuesMap.get(vehicle.id) ?? vehicle.initialValueCents;
      const value = Money.fromCents(currentValueCents);

      if (vehicle.archivedAt === null) {
        totalActiveValue = totalActiveValue.add(value);
      }

      return toVehicleDto(
        vehicle,
        value.cents,
        historyVehicleIds.has(vehicle.id),
      );
    });

    return {
      vehicles: vehicleDtos,
      totalActiveValueCents: totalActiveValue.cents,
      availableInstitutions,
    };
  }
}
