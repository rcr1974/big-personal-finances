import {
  ensureCatalogOptionsSeeded,
  toCatalogOptionDto,
} from "@/application/use-cases/settings/catalog-options.helpers";
import type { Clock } from "@/domain/ports/Clock";
import type { CatalogOptionRepository } from "@/domain/ports/repositories";
import type { UnitOfWork } from "@/domain/ports/UnitOfWork";
import type { ListCatalogOptionsResponseDto } from "@/shared/contracts/catalog-options.contract";

export interface ListCatalogOptionsRepositories {
  readonly catalogOptions: Pick<
    CatalogOptionRepository,
    "findAll" | "insertMany" | "countUsagesByKey"
  >;
}

export class ListCatalogOptionsUseCase {
  private readonly unitOfWork: UnitOfWork<ListCatalogOptionsRepositories>;
  private readonly clock: Clock;

  constructor(
    unitOfWork: UnitOfWork<ListCatalogOptionsRepositories>,
    clock: Clock,
  ) {
    this.unitOfWork = unitOfWork;
    this.clock = clock;
  }

  async execute(userId: string): Promise<ListCatalogOptionsResponseDto> {
    const nowIso = this.clock.nowIso();

    return this.unitOfWork.run(async (repos) => {
      const allOptions = await ensureCatalogOptionsSeeded(
        repos.catalogOptions,
        userId,
        nowIso,
      );

      const [accountUsages, vehicleUsages] = await Promise.all([
        repos.catalogOptions.countUsagesByKey(userId, "account_type"),
        repos.catalogOptions.countUsagesByKey(userId, "vehicle_type"),
      ]);

      const accountTypes = allOptions
        .filter((item) => item.catalogType === "account_type")
        .map((item) =>
          toCatalogOptionDto(item, accountUsages.get(item.key) ?? 0),
        );

      const vehicleTypes = allOptions
        .filter((item) => item.catalogType === "vehicle_type")
        .map((item) =>
          toCatalogOptionDto(item, vehicleUsages.get(item.key) ?? 0),
        );

      return { accountTypes, vehicleTypes };
    });
  }
}
