import { ValidationError } from "@/domain/errors/DomainError";
import { Money } from "@/domain/value-objects/Money";
import { YearMonth } from "@/domain/value-objects/YearMonth";

const INFO_UNITS_REGEX = /^\d+(\.\d{1,8})?$/;

export interface Valuation {
  readonly id: string;
  readonly userId: string;
  readonly vehicleId: string;
  readonly yearMonth: string;
  readonly totalValueCents: number;
  readonly infoUnits: string | null;
  readonly infoUnitPriceCents: number | null;
  readonly updatedAt: string;
}

export interface CreateValuationParams {
  readonly id: string;
  readonly userId: string;
  readonly vehicleId: string;
  readonly yearMonth: string;
  readonly totalValueCents: number;
  readonly infoUnits?: string | null | undefined;
  readonly infoUnitPriceCents?: number | null | undefined;
  readonly nowIso: string;
}

function normalizeInfoUnits(raw: string | null | undefined): string | null {
  if (raw === undefined || raw === null) {
    return null;
  }
  const trimmed = raw.trim();
  if (!INFO_UNITS_REGEX.test(trimmed)) {
    throw new ValidationError("Formato decimal inválido (ej. 12.3456).", {
      field: "infoUnits",
    });
  }
  return trimmed;
}

export function createValuation(params: CreateValuationParams): Valuation {
  const yearMonth = YearMonth.parse(params.yearMonth).toString();
  const totalValue = Money.fromCents(params.totalValueCents);
  if (totalValue.isNegative()) {
    throw new ValidationError("El valor de la valoración no puede ser negativo.", {
      field: "totalValueCents",
      cents: params.totalValueCents,
    });
  }

  const infoUnits = normalizeInfoUnits(params.infoUnits);

  let infoUnitPriceCents: number | null = null;
  if (
    params.infoUnitPriceCents !== undefined &&
    params.infoUnitPriceCents !== null
  ) {
    const unitPrice = Money.fromCents(params.infoUnitPriceCents);
    if (unitPrice.isNegative()) {
      throw new ValidationError(
        "El precio unitario informativo no puede ser negativo.",
        {
          field: "infoUnitPriceCents",
          cents: params.infoUnitPriceCents,
        },
      );
    }
    infoUnitPriceCents = unitPrice.cents;
  }

  return {
    id: params.id,
    userId: params.userId,
    vehicleId: params.vehicleId,
    yearMonth,
    totalValueCents: totalValue.cents,
    infoUnits,
    infoUnitPriceCents,
    updatedAt: params.nowIso,
  };
}
