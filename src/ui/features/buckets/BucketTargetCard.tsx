import { AlertCircle, CheckCircle2 } from "lucide-react";
import type { BucketRowDto } from "@/shared/contracts/buckets.contract";
import type { PatrimonialBucket } from "@/shared/contracts/enums.contract";
import { formatBpsToPercent } from "@/shared/formatters";
import { Input } from "@/ui/components/ui/input";
import {
  BUCKET_COLORS,
  BUCKET_ORDER,
} from "@/ui/features/buckets/bucket-styles";
import { cn } from "@/ui/lib/utils";

export function BucketTargetsSummaryBanner({
  isSumValid,
  sumBps,
  barTotalBps,
  statusLabel,
  parsedTargetByKey,
}: {
  isSumValid: boolean;
  sumBps: number;
  barTotalBps: number;
  statusLabel: string;
  parsedTargetByKey: Readonly<Record<PatrimonialBucket, number | null>>;
}) {
  return (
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
            <CheckCircle2 className="h-4 w-4 shrink-0 text-positive" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0 text-negative" />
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
          const targetBps = parsedTargetByKey[key] ?? 0;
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
  );
}

export interface BucketTargetCardProps {
  bucket: BucketRowDto;
  targetInput: string;
  toleranceInput: string;
  targetBps: number | null;
  toleranceBps: number | null;
  percentRangeError: string;
  isSubmitting: boolean;
  onChangeField: (
    field: "targetInput" | "toleranceInput",
    value: string,
  ) => void;
}

export function BucketTargetCard({
  bucket,
  targetInput,
  toleranceInput,
  targetBps,
  toleranceBps,
  percentRangeError,
  isSubmitting,
  onChangeField,
}: BucketTargetCardProps) {
  const key = bucket.bucketKey;
  const targetInvalid = targetBps === null;
  const toleranceInvalid = toleranceBps === null;
  const hasRange = targetBps !== null && toleranceBps !== null;

  return (
    <div className="space-y-3 rounded-card border border-border bg-surface p-4">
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
        <p className="text-xs text-ink-secondary">{bucket.description}</p>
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
              value={targetInput}
              disabled={isSubmitting}
              aria-invalid={targetInvalid ? "true" : undefined}
              onChange={(event) =>
                onChangeField("targetInput", event.target.value)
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
              {percentRangeError}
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
              value={toleranceInput}
              disabled={isSubmitting}
              aria-invalid={toleranceInvalid ? "true" : undefined}
              onChange={(event) =>
                onChangeField("toleranceInput", event.target.value)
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
              {percentRangeError}
            </p>
          )}
        </div>
      </div>

      {hasRange && (
        <p className="text-xs tabular-nums text-ink-muted">
          Rango sin alerta:{" "}
          {formatBpsToPercent(Math.max(0, targetBps - toleranceBps), {
            decimals: 2,
          })}{" "}
          –{" "}
          {formatBpsToPercent(Math.min(10000, targetBps + toleranceBps), {
            decimals: 2,
          })}
        </p>
      )}
    </div>
  );
}
