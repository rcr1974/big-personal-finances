import { useEffect, useId, useRef, useState } from "react";
import {
  type ConvertRetirementPensionInput,
  ConvertRetirementPensionInputSchema,
  type ConvertRetirementPensionResponseDto,
  RETIREMENT_IRPF_MAX_BPS,
  RETIREMENT_IRPF_MIN_BPS,
} from "@/shared/contracts/retirement.contract";
import {
  formatBpsToInput,
  formatCentsToEur,
  parsePercentInputToBps,
} from "@/shared/formatters";
import { useConvertRetirementPension } from "@/ui/api/retirement.api";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { MoneyInput } from "@/ui/components/MoneyInput";
import { Button } from "@/ui/components/ui/button";
import { Input } from "@/ui/components/ui/input";
import { Skeleton } from "@/ui/components/ui/skeleton";
import { getRetirementErrorMessage } from "@/ui/features/retirement/retirement.helpers";

export interface PensionConverterCardProps {
  readonly onApplyPensionNetCents: (netMonthly12PaymentsCents: number) => void;
}

const DEFAULT_GROSS_14_CENTS = 195_000;
const DEFAULT_IRPF_BPS = 1400;
const CONVERT_DEBOUNCE_MS = 200;

function validateConverterFields(
  grossCents: number | null,
  irpfBps: number | null,
): {
  readonly payload: ConvertRetirementPensionInput | null;
  readonly grossError: string | undefined;
  readonly irpfError: string | undefined;
} {
  let grossError: string | undefined;
  let irpfError: string | undefined;

  if (grossCents === null || grossCents < 1) {
    grossError = "La pensión bruta mensual en 14 pagas debe ser mayor que 0.";
  }
  if (
    irpfBps === null ||
    irpfBps < RETIREMENT_IRPF_MIN_BPS ||
    irpfBps > RETIREMENT_IRPF_MAX_BPS
  ) {
    irpfError = "El IRPF debe estar entre 0% y 50%.";
  }

  if (grossError !== undefined || irpfError !== undefined) {
    return { payload: null, grossError, irpfError };
  }

  const parsed = ConvertRetirementPensionInputSchema.safeParse({
    grossMonthly14PaymentsCents: grossCents,
    estimatedIrpfBps: irpfBps,
  });
  if (!parsed.success) {
    return {
      payload: null,
      grossError: parsed.error.issues[0]?.message,
      irpfError: undefined,
    };
  }
  return { payload: parsed.data, grossError: undefined, irpfError: undefined };
}

function ConversionResultBox({
  result,
  isPending,
  canApply,
  onApply,
}: {
  readonly result: ConvertRetirementPensionResponseDto | null;
  readonly isPending: boolean;
  readonly canApply: boolean;
  readonly onApply: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-control border border-border bg-surface p-3.5">
      <div className="space-y-0.5">
        <p className="text-xs font-medium text-ink-secondary">
          Pensión neta estimada (12 pagas)
        </p>
        {isPending && result === null ? (
          <div role="status" aria-label="Calculando pensión neta">
            <Skeleton className="mt-1 h-7 w-36" />
          </div>
        ) : result !== null ? (
          <>
            <p className="font-display text-xl font-bold text-ink-primary tabular-nums">
              {formatCentsToEur(result.netMonthly12PaymentsCents)}/mes
            </p>
            <p className="text-xs text-ink-muted tabular-nums">
              {formatCentsToEur(result.grossAnnualCents)} brutos/año →{" "}
              {formatCentsToEur(result.netAnnualCents)} netos/año
            </p>
          </>
        ) : (
          <p className="text-sm text-ink-muted">Introduce importes válidos</p>
        )}
      </div>

      <Button
        type="button"
        disabled={!canApply || result === null || isPending}
        onClick={onApply}
      >
        Aplicar al escenario
      </Button>
    </div>
  );
}

export function PensionConverterCard({
  onApplyPensionNetCents,
}: PensionConverterCardProps) {
  const grossId = useId();
  const irpfId = useId();
  const [grossCents, setGrossCents] = useState<number | null>(
    DEFAULT_GROSS_14_CENTS,
  );
  const [irpfRaw, setIrpfRaw] = useState<string>(() =>
    formatBpsToInput(DEFAULT_IRPF_BPS, { showSign: false }),
  );
  const [irpfBps, setIrpfBps] = useState<number | null>(DEFAULT_IRPF_BPS);
  const hasTriggeredInitialRef = useRef(false);

  const convertMutation = useConvertRetirementPension();
  const { mutate } = convertMutation;
  const validation = validateConverterFields(grossCents, irpfBps);
  const validGrossCents = validation.payload?.grossMonthly14PaymentsCents ?? null;
  const validIrpfBps = validation.payload?.estimatedIrpfBps ?? null;

  useEffect(() => {
    if (validGrossCents === null || validIrpfBps === null) {
      return;
    }
    const payload: ConvertRetirementPensionInput = {
      grossMonthly14PaymentsCents: validGrossCents,
      estimatedIrpfBps: validIrpfBps,
    };
    if (!hasTriggeredInitialRef.current) {
      hasTriggeredInitialRef.current = true;
      mutate(payload);
      return;
    }
    const timer = window.setTimeout(() => {
      mutate(payload);
    }, CONVERT_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [validGrossCents, validIrpfBps, mutate]);

  function handleIrpfChange(nextRaw: string) {
    setIrpfRaw(nextRaw);
    if (nextRaw.trim().length === 0) {
      setIrpfBps(null);
      return;
    }
    setIrpfBps(parsePercentInputToBps(nextRaw));
  }

  const isPayloadValid = validGrossCents !== null && validIrpfBps !== null;
  const result = isPayloadValid ? (convertMutation.data ?? null) : null;

  return (
    <section className="rounded-card border border-border bg-surface-subtle/50 p-4 space-y-3.5">
      <div className="space-y-1">
        <h3 className="font-display text-sm font-semibold text-ink-primary">
          Conversor rápido: 14 pagas brutas → 12 pagas netas
        </h3>
        <p className="text-xs leading-4.5 text-ink-secondary">
          Import@ss suele mostrar la pensión bruta en 14 pagas. Conviértela aquí
          a 12 pagas netas aproximadas.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <label
            htmlFor={grossId}
            className="block text-xs font-medium text-ink-secondary"
          >
            Bruto mensual (14 pagas)
          </label>
          <MoneyInput
            id={grossId}
            valueCents={grossCents}
            onChangeCents={setGrossCents}
            {...(validation.grossError !== undefined
              ? { error: validation.grossError }
              : {})}
          />
        </div>

        <div className="space-y-1">
          <label
            htmlFor={irpfId}
            className="block text-xs font-medium text-ink-secondary"
          >
            IRPF estimado (%)
          </label>
          <div className="relative">
            <Input
              id={irpfId}
              type="text"
              inputMode="decimal"
              value={irpfRaw}
              onChange={(event) => handleIrpfChange(event.target.value)}
              aria-invalid={validation.irpfError !== undefined ? "true" : undefined}
              className="pr-8 text-right tabular-nums"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-ink-muted"
            >
              %
            </span>
          </div>
          {validation.irpfError !== undefined && (
            <p role="alert" className="text-xs text-negative">
              {validation.irpfError}
            </p>
          )}
        </div>
      </div>

      {convertMutation.isError && isPayloadValid && (
        <InlineBanner
          variant="error"
          title="No se pudo convertir la pensión"
          message={getRetirementErrorMessage(
            convertMutation.error,
            "Error al consultar el conversor de pensión.",
          )}
          onRetry={() =>
            mutate({
              grossMonthly14PaymentsCents: validGrossCents,
              estimatedIrpfBps: validIrpfBps,
            })
          }
        />
      )}

      <ConversionResultBox
        result={result}
        isPending={convertMutation.isPending}
        canApply={isPayloadValid}
        onApply={() => {
          if (result !== null) {
            onApplyPensionNetCents(result.netMonthly12PaymentsCents);
          }
        }}
      />
    </section>
  );
}
