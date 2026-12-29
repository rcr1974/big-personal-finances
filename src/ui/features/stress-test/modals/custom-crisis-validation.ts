import type { z } from "zod";
import { YearMonthSchema } from "@/shared/contracts/common.contract";
import {
  type CreateCustomStressCrisisInput,
  CreateCustomStressCrisisInputSchema,
  CustomStressCrisisFieldsShape,
  STRESS_CASH_DRAWDOWN_MAX_BPS,
  STRESS_CASH_DRAWDOWN_MIN_BPS,
  STRESS_CRISIS_DRAWDOWN_MAX_BPS,
  STRESS_CRISIS_DRAWDOWN_MIN_BPS,
  STRESS_GOLD_DRAWDOWN_MAX_BPS,
  STRESS_MSCI_WORLD_DRAWDOWN_MAX_BPS,
  STRESS_NOTES_MAX_LENGTH,
  STRESS_RECOVERY_MONTHS_MAX,
  STRESS_RECOVERY_MONTHS_MIN,
  type StressTestEpisodeDto,
} from "@/shared/contracts/stress-test.contract";
import {
  formatBpsForModalInput,
  parseStressPercentToBps,
} from "@/ui/features/stress-test/modals/stress-test-modals.helpers";

export const TOTAL_REQUIRED_CRISIS_FIELDS = 10;

export type CustomCrisisRequiredField =
  | "name"
  | "peakMonth"
  | "troughMonth"
  | "recoveryMonths"
  | "msciWorldDrawdown"
  | "balanced6040Drawdown"
  | "bondEurDrawdown"
  | "cashEurDrawdown"
  | "goldEurDrawdown"
  | "alternativesDrawdown";

export type CustomCrisisField = CustomCrisisRequiredField | "description";

export type CustomCrisisDraft = Readonly<Record<CustomCrisisField, string>>;
export type CustomCrisisTouched = Readonly<
  Partial<Record<CustomCrisisField, boolean>>
>;
export type CustomCrisisFieldErrors = Readonly<
  Partial<Record<CustomCrisisField, string>>
>;
export type CustomCrisisValidMap = Readonly<
  Record<CustomCrisisRequiredField, boolean>
>;

export interface CustomCrisisValidationResult {
  readonly completedCount: number;
  readonly validFields: CustomCrisisValidMap;
  readonly errors: CustomCrisisFieldErrors;
  readonly payload: CreateCustomStressCrisisInput | null;
}

const EMPTY_DRAFT: CustomCrisisDraft = {
  name: "",
  peakMonth: "",
  troughMonth: "",
  recoveryMonths: "",
  msciWorldDrawdown: "",
  balanced6040Drawdown: "",
  bondEurDrawdown: "",
  cashEurDrawdown: "",
  goldEurDrawdown: "",
  alternativesDrawdown: "",
  description: "",
};

export function buildInitialCustomCrisisDraft(
  episode: StressTestEpisodeDto | null,
): CustomCrisisDraft {
  if (episode === null) {
    return EMPTY_DRAFT;
  }
  return {
    name: episode.name,
    peakMonth: episode.peakMonth,
    troughMonth: episode.troughMonth,
    recoveryMonths: String(episode.recoveryMonths),
    msciWorldDrawdown: formatBpsForModalInput(episode.msciWorldDrawdownBps, {
      decimals: 1,
    }),
    balanced6040Drawdown: formatBpsForModalInput(
      episode.balanced6040DrawdownBps,
      { decimals: 1 },
    ),
    bondEurDrawdown: formatBpsForModalInput(
      episode.proxyDrawdownsBps.bond_eur_aggregate,
      { decimals: 1, showSign: true },
    ),
    cashEurDrawdown: formatBpsForModalInput(
      episode.proxyDrawdownsBps.cash_money_market_eur,
      { decimals: 1, showSign: true },
    ),
    goldEurDrawdown: formatBpsForModalInput(
      episode.proxyDrawdownsBps.gold_eur,
      { decimals: 1, showSign: true },
    ),
    alternativesDrawdown: formatBpsForModalInput(
      episode.proxyDrawdownsBps.alternatives_illiquid,
      { decimals: 1, showSign: true },
    ),
    description: episode.description ?? "",
  };
}

function validateMonthField(
  raw: string,
  maxYearMonth: string,
): { readonly value: string | null; readonly error?: string } {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return { value: null, error: "Obligatorio (formato AAAA-MM)." };
  }
  const parsed = YearMonthSchema.safeParse(trimmed);
  if (!parsed.success) {
    return {
      value: null,
      error: parsed.error.issues[0]?.message ?? "Formato esperado AAAA-MM.",
    };
  }
  if (parsed.data > maxYearMonth) {
    return {
      value: null,
      error: `No puede ser posterior a ${maxYearMonth}.`,
    };
  }
  return { value: parsed.data };
}

function validateRecoveryMonths(raw: string): {
  readonly value: number | null;
  readonly error?: string;
} {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return { value: null, error: "Obligatorio (1 a 240 meses)." };
  }
  if (!/^\d+$/.test(trimmed)) {
    return { value: null, error: "Introduce un número entero de meses." };
  }
  const parsedInt = Number.parseInt(trimmed, 10);
  const validated =
    CustomStressCrisisFieldsShape.recoveryMonths.safeParse(parsedInt);
  if (!validated.success) {
    return {
      value: null,
      error: `Debe estar entre ${STRESS_RECOVERY_MONTHS_MIN} y ${STRESS_RECOVERY_MONTHS_MAX} meses.`,
    };
  }
  return { value: validated.data };
}

function validatePercentField(params: {
  readonly raw: string;
  readonly schema: z.ZodType<number>;
  readonly minBps: number;
  readonly maxBps: number;
  readonly rangeError: string;
}): { readonly value: number | null; readonly error?: string } {
  const trimmed = params.raw.trim();
  if (trimmed.length === 0) {
    return { value: null, error: "Obligatorio: introduce el % en EUR." };
  }
  const parsedBps = parseStressPercentToBps(trimmed, {
    min: params.minBps,
    max: params.maxBps,
  });
  if (parsedBps === null) {
    return { value: null, error: params.rangeError };
  }
  const validated = params.schema.safeParse(parsedBps);
  if (!validated.success) {
    return {
      value: null,
      error: validated.error.issues[0]?.message ?? params.rangeError,
    };
  }
  return { value: validated.data };
}

function evaluateCoreFields(draft: CustomCrisisDraft, maxYearMonth: string) {
  const nameParsed = CustomStressCrisisFieldsShape.name.safeParse(draft.name);
  const peak = validateMonthField(draft.peakMonth, maxYearMonth);
  const troughBase = validateMonthField(draft.troughMonth, maxYearMonth);
  const troughBeforePeak =
    peak.value !== null &&
    troughBase.value !== null &&
    troughBase.value < peak.value;

  const trough = troughBeforePeak
    ? {
        value: null,
        error: "El mes valle debe ser igual o posterior al mes pico.",
      }
    : troughBase;

  const recovery = validateRecoveryMonths(draft.recoveryMonths);
  return { nameParsed, peak, trough, recovery };
}

function evaluateProxyPercentFields(draft: CustomCrisisDraft) {
  return {
    msci: validatePercentField({
      raw: draft.msciWorldDrawdown,
      schema: CustomStressCrisisFieldsShape.msciWorldDrawdownBps,
      minBps: STRESS_CRISIS_DRAWDOWN_MIN_BPS,
      maxBps: STRESS_MSCI_WORLD_DRAWDOWN_MAX_BPS,
      rangeError: "Debe ser estrictamente negativa (-99,0% a -0,01%).",
    }),
    balanced: validatePercentField({
      raw: draft.balanced6040Drawdown,
      schema: CustomStressCrisisFieldsShape.balanced6040DrawdownBps,
      minBps: STRESS_CRISIS_DRAWDOWN_MIN_BPS,
      maxBps: STRESS_CRISIS_DRAWDOWN_MAX_BPS,
      rangeError: "Debe estar entre -99,0% y +50,0%.",
    }),
    bond: validatePercentField({
      raw: draft.bondEurDrawdown,
      schema: CustomStressCrisisFieldsShape.bondEurDrawdownBps,
      minBps: STRESS_CRISIS_DRAWDOWN_MIN_BPS,
      maxBps: STRESS_CRISIS_DRAWDOWN_MAX_BPS,
      rangeError: "Debe estar entre -99,0% y +50,0%.",
    }),
    cash: validatePercentField({
      raw: draft.cashEurDrawdown,
      schema: CustomStressCrisisFieldsShape.cashEurDrawdownBps,
      minBps: STRESS_CASH_DRAWDOWN_MIN_BPS,
      maxBps: STRESS_CASH_DRAWDOWN_MAX_BPS,
      rangeError: "Debe estar entre -20,0% y +20,0%.",
    }),
    gold: validatePercentField({
      raw: draft.goldEurDrawdown,
      schema: CustomStressCrisisFieldsShape.goldEurDrawdownBps,
      minBps: STRESS_CRISIS_DRAWDOWN_MIN_BPS,
      maxBps: STRESS_GOLD_DRAWDOWN_MAX_BPS,
      rangeError: "Debe estar entre -99,0% y +150,0%.",
    }),
    alternatives: validatePercentField({
      raw: draft.alternativesDrawdown,
      schema: CustomStressCrisisFieldsShape.alternativesDrawdownBps,
      minBps: STRESS_CRISIS_DRAWDOWN_MIN_BPS,
      maxBps: STRESS_CRISIS_DRAWDOWN_MAX_BPS,
      rangeError: "Debe estar entre -99,0% y +50,0%.",
    }),
  };
}

export function evaluateCustomCrisisDraft(
  draft: CustomCrisisDraft,
  maxYearMonth: string,
): CustomCrisisValidationResult {
  const { nameParsed, peak, trough, recovery } = evaluateCoreFields(
    draft,
    maxYearMonth,
  );
  const { msci, balanced, bond, cash, gold, alternatives } =
    evaluateProxyPercentFields(draft);

  const descriptionTrimmed = draft.description.trim();
  const descriptionError =
    descriptionTrimmed.length > STRESS_NOTES_MAX_LENGTH
      ? `La nota no puede superar ${STRESS_NOTES_MAX_LENGTH} caracteres.`
      : undefined;

  const validFields: CustomCrisisValidMap = {
    name: nameParsed.success,
    peakMonth: peak.value !== null,
    troughMonth: trough.value !== null,
    recoveryMonths: recovery.value !== null,
    msciWorldDrawdown: msci.value !== null,
    balanced6040Drawdown: balanced.value !== null,
    bondEurDrawdown: bond.value !== null,
    cashEurDrawdown: cash.value !== null,
    goldEurDrawdown: gold.value !== null,
    alternativesDrawdown: alternatives.value !== null,
  };

  const errors: Partial<Record<CustomCrisisField, string>> = {};
  if (!nameParsed.success) {
    errors.name =
      nameParsed.error.issues[0]?.message ?? "El nombre es obligatorio.";
  }
  if (peak.error !== undefined) errors.peakMonth = peak.error;
  if (trough.error !== undefined) errors.troughMonth = trough.error;
  if (recovery.error !== undefined) errors.recoveryMonths = recovery.error;
  if (msci.error !== undefined) errors.msciWorldDrawdown = msci.error;
  if (balanced.error !== undefined) errors.balanced6040Drawdown = balanced.error;
  if (bond.error !== undefined) errors.bondEurDrawdown = bond.error;
  if (cash.error !== undefined) errors.cashEurDrawdown = cash.error;
  if (gold.error !== undefined) errors.goldEurDrawdown = gold.error;
  if (alternatives.error !== undefined) {
    errors.alternativesDrawdown = alternatives.error;
  }
  if (descriptionError !== undefined) errors.description = descriptionError;

  const completedCount = Object.values(validFields).filter(Boolean).length;
  if (
    completedCount !== TOTAL_REQUIRED_CRISIS_FIELDS ||
    descriptionError !== undefined
  ) {
    return { completedCount, validFields, errors, payload: null };
  }

  const finalParsed = CreateCustomStressCrisisInputSchema.safeParse({
    name: nameParsed.data,
    peakMonth: peak.value,
    troughMonth: trough.value,
    recoveryMonths: recovery.value,
    msciWorldDrawdownBps: msci.value,
    balanced6040DrawdownBps: balanced.value,
    bondEurDrawdownBps: bond.value,
    cashEurDrawdownBps: cash.value,
    goldEurDrawdownBps: gold.value,
    alternativesDrawdownBps: alternatives.value,
    description: descriptionTrimmed.length > 0 ? descriptionTrimmed : null,
  });

  return {
    completedCount,
    validFields,
    errors,
    payload: finalParsed.success ? finalParsed.data : null,
  };
}
