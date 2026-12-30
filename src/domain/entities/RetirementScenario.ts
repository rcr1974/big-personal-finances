import { ValidationError } from "@/domain/errors/DomainError";
import { MAX_SAFE_CENTS } from "@/shared/contracts/common.contract";
import type {
  RetirementEventFrequency,
  RetirementEventKind,
  RetirementEventTemplateKey,
  RetirementMarketProfile,
} from "@/shared/contracts/enums.contract";
import {
  MAX_RETIREMENT_EVENTS_PER_SCENARIO,
  RETIREMENT_CURRENT_AGE_MAX,
  RETIREMENT_CURRENT_AGE_MIN,
  RETIREMENT_CUSTOM_RETURN_MAX_BPS,
  RETIREMENT_CUSTOM_RETURN_MIN_BPS,
  RETIREMENT_EVENT_NAME_MAX_LENGTH,
  RETIREMENT_EVENT_NAME_MIN_LENGTH,
  RETIREMENT_HORIZON_AGE_MAX,
  RETIREMENT_INFLATION_MAX_BPS,
  RETIREMENT_INFLATION_MIN_BPS,
  RETIREMENT_PENSION_START_AGE_MAX,
  RETIREMENT_PENSION_START_AGE_MIN,
  RETIREMENT_SCENARIO_NAME_MAX_LENGTH,
  RETIREMENT_SCENARIO_NAME_MIN_LENGTH,
  RETIREMENT_TARGET_AGE_MAX,
  RETIREMENT_TAX_RATE_MAX_BPS,
  RETIREMENT_TAX_RATE_MIN_BPS,
} from "@/shared/contracts/retirement.constants";
import { normalizeOptionalZero, normalizeZero } from "@/shared/formatters";

export interface CashFlowEvent {
  readonly id: string;
  readonly name: string;
  readonly kind: RetirementEventKind;
  readonly frequency: RetirementEventFrequency;
  readonly templateKey: RetirementEventTemplateKey;
  readonly amountCents: number;
  readonly startAge: number;
  readonly endAge: number | null;
  readonly isInflationIndexed: boolean;
}

export interface RetirementScenario {
  readonly id: string;
  readonly userId: string;
  readonly name: string;
  readonly isDefault: boolean;
  readonly currentAge: number;
  readonly targetRetirementAge: number;
  readonly horizonAge: number;
  readonly initialLiquidCapitalCents: number | null;
  readonly includeIlliquidAssets: boolean;
  readonly monthlyContributionCents: number;
  readonly monthlyRetirementExpenseCents: number;
  readonly publicPensionMonthlyNetCents: number;
  readonly publicPensionStartAge: number;
  readonly marketProfile: RetirementMarketProfile;
  readonly customRealReturnBps: number | null;
  readonly withdrawalTaxRateBps: number;
  readonly referenceInflationBps: number;
  readonly events: readonly CashFlowEvent[];
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface CreateRetirementScenarioParams {
  readonly id: string;
  readonly userId: string;
  readonly name: string;
  readonly isDefault: boolean;
  readonly currentAge: number;
  readonly targetRetirementAge: number;
  readonly horizonAge: number;
  readonly initialLiquidCapitalCents: number | null;
  readonly includeIlliquidAssets: boolean;
  readonly monthlyContributionCents: number;
  readonly monthlyRetirementExpenseCents: number;
  readonly publicPensionMonthlyNetCents: number;
  readonly publicPensionStartAge: number;
  readonly marketProfile: RetirementMarketProfile;
  readonly customRealReturnBps: number | null;
  readonly withdrawalTaxRateBps: number;
  readonly referenceInflationBps: number;
  readonly events: readonly CashFlowEvent[];
  readonly createdAt?: string | undefined;
  readonly updatedAt?: string | undefined;
  readonly nowIso?: string | undefined;
}

function validateTrimmedLength(params: {
  readonly raw: string;
  readonly field: string;
  readonly min: number;
  readonly max: number;
  readonly label: string;
}): string {
  const trimmed = params.raw.trim();
  if (trimmed.length < params.min || trimmed.length > params.max) {
    throw new ValidationError(
      `${params.label} debe tener entre ${params.min} y ${params.max} caracteres.`,
      { field: params.field, min: params.min, max: params.max },
    );
  }
  return trimmed;
}

function validateIntInRange(params: {
  readonly value: number;
  readonly field: string;
  readonly min: number;
  readonly max: number;
  readonly message?: string;
}): number {
  if (
    !Number.isSafeInteger(params.value) ||
    params.value < params.min ||
    params.value > params.max
  ) {
    throw new ValidationError(
      params.message ??
        `El campo ${params.field} debe ser un entero entre ${params.min} y ${params.max}.`,
      {
        field: params.field,
        min: params.min,
        max: params.max,
        value: params.value,
      },
    );
  }
  return normalizeZero(params.value);
}

function validateAges(params: {
  readonly currentAge: number;
  readonly targetRetirementAge: number;
  readonly horizonAge: number;
  readonly publicPensionStartAge: number;
}) {
  const currentAge = validateIntInRange({
    value: params.currentAge,
    field: "currentAge",
    min: RETIREMENT_CURRENT_AGE_MIN,
    max: RETIREMENT_CURRENT_AGE_MAX,
  });
  const targetRetirementAge = validateIntInRange({
    value: params.targetRetirementAge,
    field: "targetRetirementAge",
    min: currentAge,
    max: RETIREMENT_TARGET_AGE_MAX,
    message: `La edad de retiro debe estar entre ${currentAge} y ${RETIREMENT_TARGET_AGE_MAX}.`,
  });
  const horizonAge = validateIntInRange({
    value: params.horizonAge,
    field: "horizonAge",
    min: targetRetirementAge + 1,
    max: RETIREMENT_HORIZON_AGE_MAX,
    message: `La edad horizonte debe ser estrictamente mayor que ${targetRetirementAge} y como máximo ${RETIREMENT_HORIZON_AGE_MAX}.`,
  });
  const publicPensionStartAge = validateIntInRange({
    value: params.publicPensionStartAge,
    field: "publicPensionStartAge",
    min: RETIREMENT_PENSION_START_AGE_MIN,
    max: RETIREMENT_PENSION_START_AGE_MAX,
  });

  return {
    currentAge,
    targetRetirementAge,
    horizonAge,
    publicPensionStartAge,
  };
}

function validateCustomRealReturnBps(
  marketProfile: RetirementMarketProfile,
  customRealReturnBps: number | null,
): number | null {
  if (marketProfile === "custom") {
    if (customRealReturnBps === null) {
      throw new ValidationError(
        "La rentabilidad real manual es obligatoria cuando el perfil de mercado es custom.",
        { field: "customRealReturnBps" },
      );
    }
    return validateIntInRange({
      value: customRealReturnBps,
      field: "customRealReturnBps",
      min: RETIREMENT_CUSTOM_RETURN_MIN_BPS,
      max: RETIREMENT_CUSTOM_RETURN_MAX_BPS,
    });
  }

  if (customRealReturnBps !== null) {
    throw new ValidationError(
      "La rentabilidad real manual solo puede informarse cuando el perfil de mercado es custom.",
      { field: "customRealReturnBps", marketProfile },
    );
  }

  return null;
}

function validateCashFlowEvent(
  event: CashFlowEvent,
  horizonAge: number,
  index: number,
): CashFlowEvent {
  const name = validateTrimmedLength({
    raw: event.name,
    field: `events[${index}].name`,
    min: RETIREMENT_EVENT_NAME_MIN_LENGTH,
    max: RETIREMENT_EVENT_NAME_MAX_LENGTH,
    label: "El nombre del evento",
  });
  const amountCents = validateIntInRange({
    value: event.amountCents,
    field: `events[${index}].amountCents`,
    min: 1,
    max: MAX_SAFE_CENTS,
    message: "El importe del evento debe ser un entero positivo en céntimos.",
  });
  const startAge = validateIntInRange({
    value: event.startAge,
    field: `events[${index}].startAge`,
    min: RETIREMENT_CURRENT_AGE_MIN,
    max: horizonAge,
    message: `La edad de inicio del evento debe estar entre ${RETIREMENT_CURRENT_AGE_MIN} y ${horizonAge}.`,
  });

  if (event.frequency === "one_time") {
    if (event.endAge !== null) {
      throw new ValidationError(
        "Un evento puntual no puede definir edad de fin.",
        { field: `events[${index}].endAge` },
      );
    }
    return { ...event, name, amountCents, startAge, endAge: null };
  }

  if (event.endAge === null) {
    throw new ValidationError("Un evento mensual requiere edad de fin.", {
      field: `events[${index}].endAge`,
    });
  }
  const endAge = validateIntInRange({
    value: event.endAge,
    field: `events[${index}].endAge`,
    min: startAge,
    max: RETIREMENT_HORIZON_AGE_MAX,
    message: `La edad de fin del evento mensual debe estar entre ${startAge} y ${RETIREMENT_HORIZON_AGE_MAX}.`,
  });

  return { ...event, name, amountCents, startAge, endAge };
}

function validateEvents(
  events: readonly CashFlowEvent[],
  horizonAge: number,
): readonly CashFlowEvent[] {
  if (events.length > MAX_RETIREMENT_EVENTS_PER_SCENARIO) {
    throw new ValidationError(
      `Un escenario no puede superar ${MAX_RETIREMENT_EVENTS_PER_SCENARIO} eventos puente.`,
      {
        field: "events",
        max: MAX_RETIREMENT_EVENTS_PER_SCENARIO,
        received: events.length,
      },
    );
  }

  const seenIds = new Set<string>();
  return events.map((event, index) => {
    if (seenIds.has(event.id)) {
      throw new ValidationError(
        `Evento puente duplicado con id "${event.id}".`,
        { field: `events[${index}].id`, id: event.id },
      );
    }
    seenIds.add(event.id);
    return validateCashFlowEvent(event, horizonAge, index);
  });
}

export function createRetirementScenario(
  params: CreateRetirementScenarioParams,
): RetirementScenario {
  const name = validateTrimmedLength({
    raw: params.name,
    field: "name",
    min: RETIREMENT_SCENARIO_NAME_MIN_LENGTH,
    max: RETIREMENT_SCENARIO_NAME_MAX_LENGTH,
    label: "El nombre del escenario",
  });
  const ages = validateAges(params);
  const initialLiquidCapitalCents =
    params.initialLiquidCapitalCents === null
      ? null
      : validateIntInRange({
          value: params.initialLiquidCapitalCents,
          field: "initialLiquidCapitalCents",
          min: 0,
          max: MAX_SAFE_CENTS,
        });
  const monthlyContributionCents = validateIntInRange({
    value: params.monthlyContributionCents,
    field: "monthlyContributionCents",
    min: 0,
    max: MAX_SAFE_CENTS,
  });
  const monthlyRetirementExpenseCents = validateIntInRange({
    value: params.monthlyRetirementExpenseCents,
    field: "monthlyRetirementExpenseCents",
    min: 1,
    max: MAX_SAFE_CENTS,
    message: "El gasto mensual en retiro debe ser un entero positivo en céntimos.",
  });
  const publicPensionMonthlyNetCents = validateIntInRange({
    value: params.publicPensionMonthlyNetCents,
    field: "publicPensionMonthlyNetCents",
    min: 0,
    max: MAX_SAFE_CENTS,
  });
  const customRealReturnBps = validateCustomRealReturnBps(
    params.marketProfile,
    params.customRealReturnBps,
  );
  const withdrawalTaxRateBps = validateIntInRange({
    value: params.withdrawalTaxRateBps,
    field: "withdrawalTaxRateBps",
    min: RETIREMENT_TAX_RATE_MIN_BPS,
    max: RETIREMENT_TAX_RATE_MAX_BPS,
  });
  const referenceInflationBps = validateIntInRange({
    value: params.referenceInflationBps,
    field: "referenceInflationBps",
    min: RETIREMENT_INFLATION_MIN_BPS,
    max: RETIREMENT_INFLATION_MAX_BPS,
  });
  const events = validateEvents(params.events, ages.horizonAge);

  const timestamp = params.nowIso ?? params.updatedAt ?? params.createdAt ?? "";
  const createdAt = params.createdAt ?? timestamp;
  const updatedAt = params.updatedAt ?? timestamp;

  return {
    id: params.id,
    userId: params.userId,
    name,
    isDefault: params.isDefault,
    ...ages,
    initialLiquidCapitalCents: normalizeOptionalZero(initialLiquidCapitalCents),
    includeIlliquidAssets: params.includeIlliquidAssets,
    monthlyContributionCents,
    monthlyRetirementExpenseCents,
    publicPensionMonthlyNetCents,
    marketProfile: params.marketProfile,
    customRealReturnBps: normalizeOptionalZero(customRealReturnBps),
    withdrawalTaxRateBps,
    referenceInflationBps,
    events,
    createdAt,
    updatedAt,
  };
}
