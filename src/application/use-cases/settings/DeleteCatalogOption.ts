import { ensureCatalogOptionsSeeded } from "@/application/use-cases/settings/catalog-options.helpers";
import {
  HistoryExistsError,
  NotFoundError,
  ValidationError,
} from "@/domain/errors/DomainError";
import type { Clock } from "@/domain/ports/Clock";
import type { CatalogOptionRepository } from "@/domain/ports/repositories";
import type { UnitOfWork } from "@/domain/ports/UnitOfWork";
import type { DeleteCatalogOptionResponseDto } from "@/shared/contracts/catalog-options.contract";

export interface DeleteCatalogOptionRepositories {
  readonly catalogOptions: Pick<
    CatalogOptionRepository,
    "findAll" | "insertMany" | "delete" | "countUsagesByKey"
  >;
}

export class DeleteCatalogOptionUseCase {
  private readonly unitOfWork: UnitOfWork<DeleteCatalogOptionRepositories>;
  private readonly clock: Clock;

  constructor(
    unitOfWork: UnitOfWork<DeleteCatalogOptionRepositories>,
    clock: Clock,
  ) {
    this.unitOfWork = unitOfWork;
    this.clock = clock;
  }

  async execute(
    userId: string,
    optionId: string,
  ): Promise<DeleteCatalogOptionResponseDto> {
    const nowIso = this.clock.nowIso();

    return this.unitOfWork.run(async (repos) => {
      const allOptions = await ensureCatalogOptionsSeeded(
        repos.catalogOptions,
        userId,
        nowIso,
      );

      const existing = allOptions.find((item) => item.id === optionId);
      if (existing === undefined) {
        throw new NotFoundError("Opción de catálogo no encontrada.", {
          optionId,
        });
      }

      if (existing.isSystem) {
        throw new ValidationError(
          "Las opciones base del sistema no se pueden eliminar; puedes renombrarlas u ocultarlas.",
          { optionId, key: existing.key },
        );
      }

      const usages = await repos.catalogOptions.countUsagesByKey(
        userId,
        existing.catalogType,
      );
      const usageCount = usages.get(existing.key) ?? 0;
      if (usageCount > 0) {
        throw new HistoryExistsError(
          `No se puede eliminar esta opción porque está en uso en ${usageCount} registro(s). Puedes ocultarla en su lugar.`,
          { optionId, key: existing.key, usageCount },
        );
      }

      if (existing.isActive) {
        const remainingActive = allOptions.filter(
          (item) =>
            item.catalogType === existing.catalogType &&
            item.id !== existing.id &&
            item.isActive,
        ).length;
        if (remainingActive === 0) {
          throw new ValidationError(
            "Debe quedar al menos una opción activa en este catálogo.",
            { optionId },
          );
        }
      }

      await repos.catalogOptions.delete(userId, existing.id);
      return { deleted: true };
    });
  }
}
