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
import {
  BUCKET_ORDER,
  DEFAULT_BUCKET_TARGETS_UI,
} from "@/ui/features/buckets/bucket-styles";
import {
  BucketTargetCard,
  BucketTargetsSummaryBanner,
} from "@/ui/features/buckets/BucketTargetCard";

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

function resolveTargetsStatusLabel(
  allFieldsValid: boolean,
  sumBps: number,
): string {
  if (!allFieldsValid) {
    return "Revisa los campos";
  }
  const diffBps = sumBps - 10000;
  if (diffBps === 0) {
    return "Configuración válida";
  }
  return diffBps > 0
    ? `Excede ${formatBpsToPercent(diffBps, { decimals: 2 })}`
    : `Falta ${formatBpsToPercent(Math.abs(diffBps), { decimals: 2 })}`;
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
    const entries = BUCKET_ORDER.map((key) => [
      key,
      {
        targetBps: parseBoundedBps(draft[key].targetInput),
        toleranceBps: parseBoundedBps(draft[key].toleranceInput),
      },
    ]);
    return Object.fromEntries(entries) as Record<
      PatrimonialBucket,
      { readonly targetBps: number | null; readonly toleranceBps: number | null }
    >;
  }, [draft]);

  const parsedTargetByKey = useMemo(() => {
    const entries = BUCKET_ORDER.map((key) => [key, parsedMap[key].targetBps]);
    return Object.fromEntries(entries) as Record<
      PatrimonialBucket,
      number | null
    >;
  }, [parsedMap]);

  const sumBps = BUCKET_ORDER.reduce(
    (acc, key) => acc + (parsedMap[key].targetBps ?? 0),
    0,
  );
  const allFieldsValid = BUCKET_ORDER.every(
    (key) =>
      parsedMap[key].targetBps !== null && parsedMap[key].toleranceBps !== null,
  );
  const isSumValid = allFieldsValid && sumBps === 10000;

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
      [bucketKey]: { ...prev[bucketKey], [field]: value },
    }));
  }

  async function handleFormSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    if (!allFieldsValid) {
      setFormError(PERCENT_RANGE_ERROR);
      return;
    }

    const parsed = UpdateBucketTargetsInputSchema.safeParse({
      targets: BUCKET_ORDER.map((bucketKey) => ({
        bucketKey,
        targetBps: parsedMap[bucketKey].targetBps ?? 0,
        toleranceBps: parsedMap[bucketKey].toleranceBps ?? 0,
      })),
    });
    if (!parsed.success) {
      setFormError(
        parsed.error.issues[0]?.message ??
          "La suma de los porcentajes objetivo debe ser exactamente 100,00%",
      );
      return;
    }

    await onSubmit(parsed.data);
  }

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
            onClick={() => {
              setFormError(null);
              setDraft(buildDefaultDraft());
            }}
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

        <BucketTargetsSummaryBanner
          isSumValid={isSumValid}
          sumBps={sumBps}
          barTotalBps={Math.max(sumBps, 10000)}
          statusLabel={resolveTargetsStatusLabel(allFieldsValid, sumBps)}
          parsedTargetByKey={parsedTargetByKey}
        />

        <div className="space-y-3">
          {buckets.map((bucket) => {
            const key = bucket.bucketKey;
            return (
              <BucketTargetCard
                key={key}
                bucket={bucket}
                targetInput={draft[key].targetInput}
                toleranceInput={draft[key].toleranceInput}
                targetBps={parsedMap[key].targetBps}
                toleranceBps={parsedMap[key].toleranceBps}
                percentRangeError={PERCENT_RANGE_ERROR}
                isSubmitting={isSubmitting}
                onChangeField={(field, value) => updateField(key, field, value)}
              />
            );
          })}
        </div>
      </form>
    </DrawerShell>
  );
}
