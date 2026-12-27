import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import type { ExecutiveBucketsSectionDto } from "@/shared/contracts/reports.contract";
import {
  formatBpsToPercent,
  formatCentsToEur,
  formatKidHundredths,
} from "@/shared/formatters";
import { Badge } from "@/ui/components/ui/badge";
import {
  formatDeviationPp,
  getPrintBucketCompactLabel,
} from "@/ui/features/reports/print/print-formatters.helpers";
import { cn } from "@/ui/lib/utils";

export interface PrintBucketsSectionProps {
  readonly buckets: ExecutiveBucketsSectionDto;
}

function buildBucketsSummaryText(buckets: ExecutiveBucketsSectionDto): string {
  const kidText = `KID medio ponderado: ${formatKidHundredths(buckets.weightedKidHundredths)}`;
  const rebalanceText =
    buckets.rebalanceRequiredCount === 0
      ? "Todos en rango"
      : buckets.rebalanceRequiredCount === 1
        ? "1 cubo fuera de banda"
        : `${buckets.rebalanceRequiredCount} cubos fuera de banda`;
  if (buckets.ytdReturnBps === null) {
    return `${kidText} · ${rebalanceText}`;
  }
  const ytdText = formatBpsToPercent(buckets.ytdReturnBps, {
    showSign: true,
    decimals: 2,
  });
  return `${kidText} · ${rebalanceText} · YTD ${buckets.ytdYear}: ${ytdText}`;
}

function PrintBucketsTable({ buckets }: PrintBucketsSectionProps) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-xs">
        <thead>
          <tr className="border-b border-border text-[10px] font-semibold uppercase tracking-wide text-ink-muted">
            <th className="py-1.5 pr-2 text-left">Cubo</th>
            <th className="py-1.5 px-2 text-right">Real (€)</th>
            <th className="py-1.5 px-2 text-right">Real (%)</th>
            <th className="py-1.5 px-2 text-right">Objetivo (%)</th>
            <th className="py-1.5 px-2 text-right">Desv. (pp)</th>
            <th className="py-1.5 px-2 text-right">Ajuste (€)</th>
            <th className="py-1.5 pl-2 text-right">Estado</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border/60">
          {buckets.buckets.map((row) => {
            const needsRebalance = row.status === "rebalance_required";
            const toneClass = needsRebalance
              ? "font-semibold text-warning-text"
              : "text-ink-secondary";
            return (
              <tr key={row.bucketKey}>
                <td className="py-2 pr-2 font-medium text-ink-primary">
                  {row.shortLabel}
                </td>
                <td className="py-2 px-2 text-right font-medium text-ink-primary tabular-nums">
                  {formatCentsToEur(row.actualValueCents)}
                </td>
                <td className="py-2 px-2 text-right text-ink-primary tabular-nums">
                  {formatBpsToPercent(row.actualBps, { decimals: 1 })}
                </td>
                <td className="py-2 px-2 text-right text-ink-secondary tabular-nums">
                  {formatBpsToPercent(row.targetBps, { decimals: 1 })}
                </td>
                <td className={cn("py-2 px-2 text-right tabular-nums", toneClass)}>
                  {formatDeviationPp(row.deviationBps)}
                </td>
                <td className={cn("py-2 px-2 text-right tabular-nums", toneClass)}>
                  {formatCentsToEur(row.suggestedAdjustmentCents, {
                    showSign: true,
                  })}
                </td>
                <td className="py-2 pl-2 text-right">
                  <Badge variant={needsRebalance ? "warning" : "positive"}>
                    {needsRebalance ? "Rebalancear" : "En rango"}
                  </Badge>
                </td>
              </tr>
            );
          })}
          {buckets.unassigned.assetsCount > 0 && (
            <tr className="bg-surface-subtle/50">
              <td className="py-2 pr-2 font-medium text-ink-secondary">
                Sin asignar ({buckets.unassigned.assetsCount})
              </td>
              <td className="py-2 px-2 text-right font-medium text-ink-primary tabular-nums">
                {formatCentsToEur(buckets.unassigned.valueCents)}
              </td>
              <td className="py-2 px-2 text-right text-ink-secondary tabular-nums">
                {formatBpsToPercent(buckets.unassigned.shareBps, {
                  decimals: 1,
                })}
              </td>
              <td className="py-2 px-2 text-right text-ink-muted">—</td>
              <td className="py-2 px-2 text-right text-ink-muted">—</td>
              <td className="py-2 px-2 text-right text-ink-muted">—</td>
              <td className="py-2 pl-2 text-right">
                <Badge variant="neutral">Sin asignar</Badge>
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

function PrintBucketsBarChart({ buckets }: PrintBucketsSectionProps) {
  const barData = buckets.buckets.map((row) => ({
    label: getPrintBucketCompactLabel(row.bucketKey),
    actualBps: row.actualBps,
    targetBps: row.targetBps,
  }));

  return (
    <div className="space-y-1.5 border-t border-border/70 pt-3">
      <div className="flex items-center justify-end gap-4 text-[11px] text-ink-secondary">
        <span className="inline-flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="h-2 w-2 rounded-full bg-action"
          />
          Real (%)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="h-2 w-2 rounded-full bg-border-strong"
          />
          Objetivo (%)
        </span>
      </div>
      <div className="flex justify-center overflow-x-auto">
        <BarChart
          width={680}
          height={150}
          data={barData}
          margin={{ top: 6, right: 12, left: 0, bottom: 0 }}
        >
          <CartesianGrid
            vertical={false}
            stroke="var(--color-border)"
            strokeDasharray="3 3"
          />
          <XAxis
            dataKey="label"
            axisLine={false}
            tickLine={false}
            tick={{ fontSize: 10, fill: "var(--color-ink-secondary)" }}
          />
          <YAxis
            width={48}
            axisLine={false}
            tickLine={false}
            tick={{ fontSize: 10, fill: "var(--color-ink-muted)" }}
            tickFormatter={(value: number) =>
              formatBpsToPercent(value, { decimals: 0 })
            }
          />
          <Bar
            dataKey="actualBps"
            fill="var(--color-action)"
            radius={[4, 4, 0, 0]}
            maxBarSize={24}
            isAnimationActive={false}
          />
          <Bar
            dataKey="targetBps"
            fill="var(--color-border-strong)"
            radius={[4, 4, 0, 0]}
            maxBarSize={24}
            isAnimationActive={false}
          />
        </BarChart>
      </div>
    </div>
  );
}

export function PrintBucketsSection({ buckets }: PrintBucketsSectionProps) {
  return (
    <section className="space-y-3 rounded-control border border-border bg-surface p-4 break-inside-avoid">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-sm font-semibold text-ink-primary">
          Cubos patrimoniales y riesgo KID
        </h2>
        <p className="text-[11px] text-ink-secondary tabular-nums">
          {buildBucketsSummaryText(buckets)}
        </p>
      </div>
      <PrintBucketsTable buckets={buckets} />
      <PrintBucketsBarChart buckets={buckets} />
    </section>
  );
}
