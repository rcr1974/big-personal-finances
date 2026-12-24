import { AlertCircle, CheckCircle2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  type BucketRowDto,
  type UpdateBucketTargetsInput,
  UpdateBucketTargetsInputSchema,
} from "@/shared/contracts/buckets.contract";
import type { PatrimonialBucket } from "@/shared/contracts/enums.contract";
import {
  formatBpsToInput,
  formatBpsToPercent,
  parsePercentInputToBps,
} from "@/shared/formatters";
import { DrawerShell } from "@/ui/components/DrawerShell";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { Button } from "@/ui/components/ui/button";
import { Input } from "@/ui/components/ui/input";
import {
  BUCKET_COLORS,
  BUCKET_ORDER,
  DEFAULT_BUCKET_TARGETS_UI,
} from "@/ui/features/buckets/bucket-styles";
import { cn } from "@/ui/lib/utils";

interface BucketTargetDraft {
  readonly targetInput: string;
  readonly toleranceInput: string;
}

type DraftMap = Record<PatrimonialBucket, BucketTargetDraft>;

const FORM_ID = "bucket-targets-drawer-form";
const PERCENT_RANGE_ERROR = "Introduce un porcentaje entre 0,00% y 100,00%";

function buildDraftFromBuckets(buckets: readonly BucketRowDto[]): DraftMap {
  const map = {} as DraftMap;
  for (const key of BUCKET_ORDER) {
    const found = buckets.find((item) => item.bucketKey === key);
    const defaults = DEFAULT_BUCKET_TARGETS_UI[key];
    map[key] = {
      targetInput: formatBpsToInput(found?.targetBps ?? defaults.targetBps, {
        showSign: false,
      }),
      toleranceInput: formatBpsToInput(
        found?.toleranceBps ?? defaults.toleranceBps,
        { showSign: false },
      ),
    };
  }
  return map;
}

function buildDefaultDraft(): DraftMap {
  const map = {} as DraftMap;
  for (const key of BUCKET_ORDER) {
    const defaults = DEFAULT_BUCKET_TARGETS_UI[key];
    map[key] = {
      targetInput: formatBpsToInput(defaults.targetBps, { showSign: false }),
      toleranceInput: formatBpsToInput(defaults.toleranceBps, {
        showSign: false,
      }),
    };
  }
  return map;
}

function parseBoundedBps(raw: string): number | null {
  const parsed = parsePercentInputToBps(raw);
  if (parsed === null || parsed < 0 || parsed > 10000) {
    return null;
  }
  return parsed;
}

export interface BucketTargetsDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  buckets: readonly BucketRowDto[];
  onSubmit: (input: UpdateBucketTargetsInput) => Promise<void> | void;
  isSubmitting?: boolean;
  submitError?: string | null;
}

export function BucketTargetsDrawer({
  open,
  onOpenChange,
  buckets,
  onSubmit,
  isSubmitting = false,
  submitError = null,
}: BucketTargetsDrawerProps) {
  const [draft, setDraft] = useState<DraftMap>(() =>
    buildDraftFromBuckets(buckets),
  );
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setDraft(buildDraftFromBuckets(buckets));
      setFormError(null);
    }
  }, [open, buckets]);

  const parsedMap = useMemo(() => {
    const entries = BUCKET_ORDER.map((key) => {
      const item = draft[key];
      const targetBps = parseBoundedBps(item.targetInput);
      const toleranceBps = parseBoundedBps(item.toleranceInput);
      return [key, { targetBps, toleranceBps }] as const;
    });
    return Object.fromEntries(entries) as Record<
      PatrimonialBucket,
      { readonly targetBps: number | null; readonly toleranceBps: number | null }
    >;
  }, [draft]);

  const sumBps = BUCKET_ORDER.reduce(
    (acc, key) => acc + (parsedMap[key].targetBps ?? 0),
    0,
  );
  const allFieldsValid = BUCKET_ORDER.every(
    (key) =>
      parsedMap[key].targetBps !== null && parsedMap[key].toleranceBps !== null,
  );
  const isSumValid = allFieldsValid && sumBps === 10000;
  const barTotalBps = Math.max(sumBps, 10000);

  function handleOpenChange(nextOpen: boolean) {
    if (isSubmitting && !nextOpen) {
      return;
    }
    onOpenChange(nextOpen);
  }

  function updateField(
    bucketKey: PatrimonialBucket,
    field: "targetInput" | "toleranceInput",
    value: string,
  ) {
    setFormError(null);
    setDraft((prev) => ({
      ...prev,
      [bucketKey]: {
        ...prev[bucketKey],
        [field]: value,
      },
    }));
  }

  function handleRestoreDefaults() {
    setFormError(null);
    setDraft(buildDefaultDraft());
  }

  async function handleFormSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    if (!allFieldsValid) {
      setFormError(PERCENT_RANGE_ERROR);
      return;
    }

    const candidate: UpdateBucketTargetsInput = {
      targets: BUCKET_ORDER.map((bucketKey) => ({
        bucketKey,
        targetBps: parsedMap[bucketKey].targetBps ?? 0,
        toleranceBps: parsedMap[bucketKey].toleranceBps ?? 0,
      })),
    };

    const parsed = UpdateBucketTargetsInputSchema.safeParse(candidate);
    if (!parsed.success) {
      setFormError(
        parsed.error.issues[0]?.message ??
          "La suma de los porcentajes objetivo debe ser exactamente 100,00%",
      );
      return;
    }

    await onSubmit(parsed.data);
  }

  const diffBps = sumBps - 10000;
  const statusLabel = !allFieldsValid
    ? "Revisa los campos"
    : diffBps === 0
      ? "Configuración válida"
      : diffBps > 0
        ? `Excede ${formatBpsToPercent(diffBps, { decimals: 2 })}`
        : `Falta ${formatBpsToPercent(Math.abs(diffBps), { decimals: 2 })}`;

  return (
    <DrawerShell
      open={open}
      onOpenChange={handleOpenChange}
      title="Editar objetivos y bandas"
      description="Define el peso objetivo (suma exacta 100,00%) y la banda de tolerancia absoluta de cada cubo."
      contentClassName="sm:max-w-[480px]"
      footer={
        <div className="flex w-full items-center justify-between gap-3">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={isSubmitting}
            onClick={handleRestoreDefaults}
          >
            Restaurar sugeridos
          </Button>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              disabled={isSubmitting}
              onClick={() => handleOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              form={FORM_ID}
              disabled={isSubmitting || !isSumValid}
            >
              {isSubmitting ? "Guardando..." : "Guardar objetivos"}
            </Button>
          </div>
        </div>
      }
    >
      <form
        id={FORM_ID}
        noValidate
        onSubmit={(event) => {
          void handleFormSubmit(event);
        }}
        className="space-y-4"
      >
        {submitError !== null && submitError.length > 0 && (
          <InlineBanner variant="error" message={submitError} />
        )}

        {formError !== null && formError.length > 0 && (
          <InlineBanner variant="error" message={formError} />
        )}

        <div
          className={cn(
            "space-y-2.5 rounded-card border p-4",
            isSumValid
              ? "border-positive/30 bg-positive-soft/70 text-positive-ink"
              : "border-negative/30 bg-negative-soft/70 text-negative-ink",
          )}
        >
          <div className="flex items-center justify-between gap-3 text-[13px]">
            <span className="inline-flex items-center gap-2 font-semibold tabular-nums">
              {isSumValid ? (
                <CheckCircle2 className="h-4 w-4 text-positive shrink-0" />
              ) : (
                <AlertCircle className="h-4 w-4 text-negative shrink-0" />
              )}
              Suma de objetivos: {formatBpsToPercent(sumBps, { decimals: 2 })}
            </span>
            <span className="text-xs font-semibold tabular-nums">
              {statusLabel}
            </span>
          </div>

          <div
            aria-hidden="true"
            className="flex h-2 w-full overflow-hidden rounded-full bg-surface"
          >
            {BUCKET_ORDER.map((key) => {
              const targetBps = parsedMap[key].targetBps ?? 0;
              if (targetBps <= 0) {
                return null;
              }
              const widthPercent = (targetBps * 100) / barTotalBps;
              return (
                <div
                  key={key}
                  style={{
                    width: `${widthPercent}%`,
                    backgroundColor: BUCKET_COLORS[key],
                  }}
                  className="h-full transition-all duration-150"
                />
              );
            })}
          </div>
        </div>

        <div className="space-y-3">
          {buckets.map((bucket) => {
            const key = bucket.bucketKey;
            const fields = draft[key];
            const parsed = parsedMap[key];
            const targetInvalid = parsed.targetBps === null;
            const toleranceInvalid = parsed.toleranceBps === null;

            const minRangeBps =
              parsed.targetBps !== null && parsed.toleranceBps !== null
                ? Math.max(0, parsed.targetBps - parsed.toleranceBps)
                : null;
            const maxRangeBps =
              parsed.targetBps !== null && parsed.toleranceBps !== null
                ? Math.min(10000, parsed.targetBps + parsed.toleranceBps)
                : null;

            return (
              <div
                key={key}
                className="space-y-3 rounded-card border border-border bg-surface p-4"
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span
                      aria-hidden="true"
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: BUCKET_COLORS[key] }}
                    />
                    <p className="text-sm font-semibold text-ink-primary">
                      {bucket.label}
                    </p>
                  </div>
                  <p className="text-xs text-ink-secondary">
                    {bucket.description}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label
                      htmlFor={`target-${key}`}
                      className="block text-xs font-medium text-ink-secondary"
                    >
                      Objetivo (%)
                    </label>
                    <div className="relative">
                      <Input
                        id={`target-${key}`}
                        aria-label={`Objetivo (%) de ${bucket.label}`}
                        type="text"
                        inputMode="decimal"
                        value={fields.targetInput}
                        disabled={isSubmitting}
                        aria-invalid={targetInvalid ? "true" : undefined}
                        onChange={(event) =>
                          updateField(key, "targetInput", event.target.value)
                        }
                        className="pr-8 text-right tabular-nums"
                      />
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-ink-muted"
                      >
                        %
                      </span>
                    </div>
                    {targetInvalid && (
                      <p role="alert" className="text-[11px] text-negative">
                        {PERCENT_RANGE_ERROR}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor={`tolerance-${key}`}
                      className="block text-xs font-medium text-ink-secondary"
                    >
                      Tolerancia (± pp)
                    </label>
                    <div className="relative">
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-ink-muted"
                      >
                        ±
                      </span>
                      <Input
                        id={`tolerance-${key}`}
                        aria-label={`Tolerancia (± pp) de ${bucket.label}`}
                        type="text"
                        inputMode="decimal"
                        value={fields.toleranceInput}
                        disabled={isSubmitting}
                        aria-invalid={toleranceInvalid ? "true" : undefined}
                        onChange={(event) =>
                          updateField(key, "toleranceInput", event.target.value)
                        }
                        className="pl-7 pr-8 text-right tabular-nums"
                      />
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-ink-muted"
                      >
                        %
                      </span>
                    </div>
                    {toleranceInvalid && (
                      <p role="alert" className="text-[11px] text-negative">
                        {PERCENT_RANGE_ERROR}
                      </p>
                    )}
                  </div>
                </div>

                {minRangeBps !== null && maxRangeBps !== null && (
                  <p className="text-xs text-ink-muted tabular-nums">
                    Rango sin alerta:{" "}
                    {formatBpsToPercent(minRangeBps, { decimals: 2 })} –{" "}
                    {formatBpsToPercent(maxRangeBps, { decimals: 2 })}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </form>
    </DrawerShell>
  );
}
