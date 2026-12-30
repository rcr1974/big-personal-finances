import { formatBpsToPercent } from "@/shared/formatters/percent";
import { Badge } from "@/ui/components/ui/badge";
import { Input } from "@/ui/components/ui/input";
import { parseNonNegativeBps } from "./xray-editor.helpers";
import type {
  DraftAssetAllocation,
  DraftAssetAllocationKey,
} from "./xray-editor.types";

const ALLOCATION_FIELDS: readonly {
  readonly key: DraftAssetAllocationKey;
  readonly label: string;
  readonly dotClassName: string;
  readonly barClassName: string;
}[] = [
  {
    key: "stockText",
    label: "Renta variable (%)",
    dotClassName: "bg-action",
    barClassName: "bg-action",
  },
  {
    key: "bondText",
    label: "Renta fija (%)",
    dotClassName: "bg-brand",
    barClassName: "bg-brand",
  },
  {
    key: "cashText",
    label: "Liquidez (%)",
    dotClassName: "bg-positive",
    barClassName: "bg-positive",
  },
  {
    key: "otherText",
    label: "Otros (%)",
    dotClassName: "bg-ink-muted",
    barClassName: "bg-ink-muted",
  },
];

export interface XRayAssetAllocationEditorCardProps {
  readonly allocation: DraftAssetAllocation;
  readonly totalBps: number;
  readonly hasOverflow: boolean;
  readonly onChangeAllocation: (
    key: DraftAssetAllocationKey,
    value: string,
  ) => void;
}

export function XRayAssetAllocationEditorCard({
  allocation,
  totalBps,
  hasOverflow,
  onChangeAllocation,
}: XRayAssetAllocationEditorCardProps) {
  const denominator = Math.max(10_000, totalBps);

  return (
    <section className="space-y-3 rounded-card border border-border bg-surface p-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[14px] font-semibold text-ink-primary">
          Reparto por clase de activo
        </h3>
        <Badge
          variant={hasOverflow ? "negative" : totalBps > 0 ? "positive" : "neutral"}
          className="tabular-nums"
        >
          Suma: {formatBpsToPercent(totalBps)}
        </Badge>
      </div>

      <div className="flex h-2 w-full overflow-hidden rounded-full bg-surface-subtle">
        {ALLOCATION_FIELDS.map((field) => {
          const bps = parseNonNegativeBps(allocation[field.key]) ?? 0;
          if (bps <= 0) {
            return null;
          }
          return (
            <div
              key={field.key}
              className={field.barClassName}
              style={{ width: `${(bps / denominator) * 100}%` }}
            />
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {ALLOCATION_FIELDS.map((field) => (
          <div
            key={field.key}
            className="flex items-center justify-between gap-3 rounded-control border border-border px-3 py-2"
          >
            <label
              htmlFor={`xray-alloc-${field.key}`}
              className="flex items-center gap-2 text-[13px] text-ink-primary"
            >
              <span
                className={`h-2 w-2 shrink-0 rounded-full ${field.dotClassName}`}
              />
              {field.label}
            </label>
            <div className="relative w-24 shrink-0">
              <Input
                id={`xray-alloc-${field.key}`}
                aria-label={field.label}
                value={allocation[field.key]}
                onChange={(event) =>
                  onChangeAllocation(field.key, event.target.value)
                }
                placeholder="0,00"
                className="h-8 pr-6 text-right text-[13px] tabular-nums"
              />
              <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[12px] text-ink-muted">
                %
              </span>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
