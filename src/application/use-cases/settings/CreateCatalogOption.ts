import {
  ensureCatalogOptionsSeeded,
  toCatalogOptionDto,
} from "@/application/use-cases/settings/catalog-options.helpers";
import {
  createCatalogOption,
  generateCatalogKeySlug,
  normalizeCatalogLabel,
} from "@/domain/entities/CatalogOption";
import { ConflictError, ValidationError } from "@/domain/errors/DomainError";
import type { Clock } from "@/domain/ports/Clock";
import type { CatalogOptionRepository } from "@/domain/ports/repositories";
import type { UnitOfWork } from "@/domain/ports/UnitOfWork";
import {
  CreateCatalogOptionInputSchema,
  MAX_CATALOG_OPTIONS_PER_TYPE,
  type CatalogOptionDto,
  type CreateCatalogOptionInput,
} from "@/shared/contracts/catalog-options.contract";

export interface CreateCatalogOptionRepositories {
  readonly catalogOptions: Pick<
    CatalogOptionRepository,
    "findAll" | "insertMany" | "save"
  >;
}

export class CreateCatalogOptionUseCase {
  private readonly unitOfWork: UnitOfWork<CreateCatalogOptionRepositories>;
  private readonly clock: Clock;

  constructor(
    unitOfWork: UnitOfWork<CreateCatalogOptionRepositories>,
    clock: Clock,
  ) {
    this.unitOfWork = unitOfWork;
    this.clock = clock;
  }

  async execute(
    userId: string,
    input: CreateCatalogOptionInput,
  ): Promise<CatalogOptionDto> {
    const parsed = CreateCatalogOptionInputSchema.parse(input);
    const nowIso = this.clock.nowIso();

    return this.unitOfWork.run(async (repos) => {
      const allOptions = await ensureCatalogOptionsSeeded(
        repos.catalogOptions,
        userId,
        nowIso,
      );

      const siblings = allOptions.filter(
        (item) => item.catalogType === parsed.catalogType,
      );

      if (siblings.length >= MAX_CATALOG_OPTIONS_PER_TYPE) {
        throw new ValidationError(
          `Se ha alcanzado el límite máximo de ${MAX_CATALOG_OPTIONS_PER_TYPE} opciones para este catálogo.`,
          {
            field: "catalogType",
            maxItems: MAX_CATALOG_OPTIONS_PER_TYPE,
          },
        );
      }

      const normalizedIncoming = normalizeCatalogLabel(parsed.label);
      const hasDuplicateLabel = siblings.some(
        (item) => item.normalizedLabel === normalizedIncoming,
      );
      if (hasDuplicateLabel) {
        throw new ConflictError(
          "Ya existe una opción con ese nombre en este catálogo.",
          { field: "label", label: parsed.label },
        );
      }

      const existingKeys = new Set(siblings.map((item) => item.key));
      const key = generateCatalogKeySlug(parsed.label, existingKeys);
      const nextSortOrder =
        siblings.length === 0
          ? 0
          : Math.max(...siblings.map((item) => item.sortOrder)) + 1;

      const created = createCatalogOption({
        id: crypto.randomUUID(),
        userId,
        catalogType: parsed.catalogType,
        key,
        label: parsed.label,
        shortLabel: parsed.shortLabel,
        sortOrder: nextSortOrder,
        isSystem: false,
        isActive: true,
        nowIso,
      });

      await repos.catalogOptions.save(userId, created);
      return toCatalogOptionDto(created, 0);
    });
  }
}
