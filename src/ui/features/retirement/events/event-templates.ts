import type {
  RetirementEventFrequency,
  RetirementEventKind,
  RetirementEventTemplateKey,
} from "@/shared/contracts/enums.contract";
import {
  type CashFlowEventDto,
  CashFlowEventSchema,
  RETIREMENT_CURRENT_AGE_MIN,
} from "@/shared/contracts/retirement.contract";
import { formatCentsToEur } from "@/shared/formatters";
import { formatTaxRatePercent } from "@/ui/features/retirement/retirement.helpers";

export interface EventTemplateAgesContext {
  readonly targetRetirementAge: number;
  readonly publicPensionStartAge: number;
  readonly horizonAge: number;
}

export interface QuickEventTemplateDefinition {
  readonly key: Exclude<RetirementEventTemplateKey, "custom">;
  readonly buttonLabel: string;
  readonly build: (ctx: EventTemplateAgesContext) => CashFlowEventDto;
}

export type CashFlowEventValidationErrors = Readonly<Record<string, string>>;

function clampAge(age: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.trunc(age)));
}

function formatUuidV4FromBytes(bytes: Uint8Array): string {
  const copy = Uint8Array.from(bytes);
  copy[6] = ((copy[6] ?? 0) & 0x0f) | 0x40;
  copy[8] = ((copy[8] ?? 0) & 0x3f) | 0x80;
  const hex = Array.from(copy, (v) => v.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

export function generateEventUuid(): string {
  const cryptoObj = globalThis.crypto;
  if (typeof cryptoObj !== "undefined") {
    if (typeof cryptoObj.randomUUID === "function") {
      return cryptoObj.randomUUID();
    }
    if (typeof cryptoObj.getRandomValues === "function") {
      const bytes = new Uint8Array(16);
      cryptoObj.getRandomValues(bytes);
      return formatUuidV4FromBytes(bytes);
    }
  }
  throw new Error(
    "Web Crypto API no disponible para generar identificadores seguros.",
  );
}

export const QUICK_EVENT_TEMPLATES: readonly QuickEventTemplateDefinition[] = [
  {
    key: "unemployment",
    buttonLabel: "+ Paro / sin ingresos",
    build: (ctx) => {
      const startAge = clampAge(
        ctx.targetRetirementAge,
        RETIREMENT_CURRENT_AGE_MIN,
        ctx.horizonAge,
      );
      const endAge = clampAge(
        Math.min(ctx.publicPensionStartAge, startAge + 2),
        startAge,
        ctx.horizonAge,
      );
      return {
        id: generateEventUuid(),
        name: "Prestación por desempleo",
        kind: "income",
        frequency: "monthly",
        templateKey: "unemployment",
        amountCents: 115_000,
        startAge,
        endAge,
        isInflationIndexed: false,
      };
    },
  },
  {
    key: "ss_special_agreement",
    buttonLabel: "+ Convenio Especial SS",
    build: (ctx) => {
      const startAge = clampAge(
        ctx.targetRetirementAge,
        RETIREMENT_CURRENT_AGE_MIN,
        ctx.horizonAge,
      );
      const endAge = clampAge(
        Math.max(startAge, ctx.publicPensionStartAge),
        startAge,
        ctx.horizonAge,
      );
      return {
        id: generateEventUuid(),
        name: "Convenio Especial Seguridad Social",
        kind: "expense",
        frequency: "monthly",
        templateKey: "ss_special_agreement",
        amountCents: 62_000,
        startAge,
        endAge,
        isInflationIndexed: true,
      };
    },
  },
  {
    key: "lump_sum",
    buttonLabel: "+ Ingreso / gasto puntual",
    build: (ctx) => ({
      id: generateEventUuid(),
      name: "Ingreso o gasto puntual",
      kind: "income",
      frequency: "one_time",
      templateKey: "lump_sum",
      amountCents: 1_500_000,
      startAge: clampAge(
        ctx.targetRetirementAge,
        RETIREMENT_CURRENT_AGE_MIN,
        ctx.horizonAge,
      ),
      endAge: null,
      isInflationIndexed: true,
    }),
  },
  {
    key: "base_expense_change",
    buttonLabel: "+ Cambio de gasto base",
    build: (ctx) => {
      const startAge = clampAge(
        Math.max(ctx.targetRetirementAge, ctx.publicPensionStartAge),
        RETIREMENT_CURRENT_AGE_MIN,
        ctx.horizonAge,
      );
      return {
        id: generateEventUuid(),
        name: "Ajuste de gasto base",
        kind: "expense",
        frequency: "monthly",
        templateKey: "base_expense_change",
        amountCents: 30_000,
        startAge,
        endAge: ctx.horizonAge,
        isInflationIndexed: true,
      };
    },
  },
];

export function formatEventTypeBadge(
  kind: RetirementEventKind,
  frequency: RetirementEventFrequency,
): string {
  const kindLabel = kind === "income" ? "Ingreso" : "Gasto";
  const freqLabel = frequency === "monthly" ? "mensual" : "puntual";
  return `${kindLabel} ${freqLabel}`;
}

export function formatEventIndexingBadge(
  isInflationIndexed: boolean,
  referenceInflationBps: number,
): string {
  if (isInflationIndexed) {
    return "Indexado IPC";
  }
  return `No indexado (erosión ${formatTaxRatePercent(referenceInflationBps)})`;
}

export function formatEventSummaryLine(event: CashFlowEventDto): string {
  const sign = event.kind === "income" ? "+" : "-";
  const amount = formatCentsToEur(event.amountCents);
  if (event.frequency === "one_time") {
    return `${sign}${amount} · A los ${event.startAge} años`;
  }
  const endAge = event.endAge ?? event.startAge;
  if (endAge <= event.startAge) {
    return `${sign}${amount}/mes · A los ${event.startAge} años (1 año)`;
  }
  const years = endAge - event.startAge;
  const unit = years === 1 ? "año" : "años";
  return `${sign}${amount}/mes · De ${event.startAge} a ${endAge} años (${years} ${unit})`;
}

export function validateCashFlowEventDraft(
  candidate: CashFlowEventDto,
  horizonAge: number,
): {
  readonly data: CashFlowEventDto | null;
  readonly errors: CashFlowEventValidationErrors;
} {
  const parsed = CashFlowEventSchema.safeParse(candidate);
  const errorsMap = new Map<string, string>();

  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const key = issue.path.length > 0 ? String(issue.path[0]) : "_form";
      if (!errorsMap.has(key)) {
        errorsMap.set(key, issue.message);
      }
    }
  }

  if (candidate.startAge > horizonAge && !errorsMap.has("startAge")) {
    errorsMap.set(
      "startAge",
      `La edad de inicio no puede superar el horizonte (${horizonAge} años).`,
    );
  }

  if (errorsMap.size > 0 || !parsed.success) {
    return { data: null, errors: Object.fromEntries(errorsMap) };
  }

  return { data: parsed.data, errors: {} };
}
