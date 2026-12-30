import {
  ensureCatalogOptionsSeeded,
  toCatalogOptionDto,
} from "@/application/use-cases/settings/catalog-options.helpers";
import {
  normalizeCatalogLabel,
  updateCatalogOption,
} from "@/domain/entities/CatalogOption";
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from "@/domain/errors/DomainError";
import type { Clock } from "@/domain/ports/Clock";
import type { CatalogOptionRepository } from "@/domain/ports/repositories";
import type { UnitOfWork } from "@/domain/ports/UnitOfWork";
import {
  UpdateCatalogOptionInputSchema,
  type CatalogOptionDto,
  type UpdateCatalogOptionInput,
} from "@/shared/contracts/catalog-options.contract";

export interface UpdateCatalogOptionRepositories {
  readonly catalogOptions: Pick<
    CatalogOptionRepository,
    "findAll" | "insertMany" | "update" | "countUsagesByKey"
  >;
}

export class UpdateCatalogOptionUseCase {
  private readonly unitOfWork: UnitOfWork<UpdateCatalogOptionRepositories>;
  private readonly clock: Clock;

  constructor(
    unitOfWork: UnitOfWork<UpdateCatalogOptionRepositories>,
    clock: Clock,
  ) {
    this.unitOfWork = unitOfWork;
    this.clock = clock;
  }

  async execute(
    userId: string,
    optionId: string,
    input: UpdateCatalogOptionInput,
  ): Promise<CatalogOptionDto> {
    const parsed = UpdateCatalogOptionInputSchema.parse(input);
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

      const siblings = allOptions.filter(
        (item) =>
          item.catalogType === existing.catalogType && item.id !== existing.id,
      );

      if (parsed.label !== undefined) {
        const normalizedIncoming = normalizeCatalogLabel(parsed.label);
        const hasDuplicate = siblings.some(
          (item) => item.normalizedLabel === normalizedIncoming,
        );
        if (hasDuplicate) {
          throw new ConflictError(
            "Ya existe otra opción con ese nombre en este catálogo.",
            { field: "label", label: parsed.label },
          );
        }
      }

      if (parsed.isActive === false && existing.isActive) {
        const remainingActiveCount = siblings.filter(
          (item) => item.isActive,
        ).length;
        if (remainingActiveCount === 0) {
          throw new ValidationError(
            "Debe quedar al menos una opción activa en este catálogo.",
            { field: "isActive" },
          );
        }
      }

      const updated = updateCatalogOption(existing, parsed, nowIso);
      await repos.catalogOptions.update(userId, updated);

      const usages = await repos.catalogOptions.countUsagesByKey(
        userId,
        updated.catalogType,
      );

      return toCatalogOptionDto(updated, usages.get(updated.key) ?? 0);
    });
  }
}
