import type { DistributionSliceDto } from "@/shared/contracts/dashboard.contract";
import type { ExecutiveDistributionDto } from "@/shared/contracts/reports.contract";
import {
  formatCentsToEur,
  formatRatioToPercent,
  formatYearMonthLong,
} from "@/shared/formatters";

export interface PrintDistributionSectionProps {
  readonly distribution: ExecutiveDistributionDto;
  readonly toMonth: string;
}

interface DistributionMiniTableProps {
  readonly title: string;
  readonly slices: readonly DistributionSliceDto[];
}

function DistributionMiniTable({ title, slices }: DistributionMiniTableProps) {
  return (
    <div className="rounded-control border border-border bg-surface p-3.5">
      <h3 className="mb-2.5 text-xs font-semibold text-ink-secondary">
        {title}
      </h3>
      {slices.length === 0 ? (
        <p className="text-xs text-ink-muted">
          Sin activos positivos al cierre.
        </p>
      ) : (
        <table className="w-full border-collapse text-xs">
          <tbody className="divide-y divide-border/60">
            {slices.map((slice) => (
              <tr key={slice.key}>
                <td className="py-1.5 pr-2 text-ink-primary">{slice.label}</td>
                <td className="py-1.5 px-2 text-right font-medium text-ink-primary tabular-nums">
                  {formatCentsToEur(slice.amountCents)}
                </td>
                <td className="w-14 py-1.5 pl-1 text-right text-ink-secondary tabular-nums">
                  {formatRatioToPercent(slice.shareRatio, { decimals: 1 })}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

export function PrintDistributionSection({
  distribution,
  toMonth,
}: PrintDistributionSectionProps) {
  return (
    <section className="space-y-2.5 break-inside-avoid">
      <h2 className="font-display text-sm font-semibold text-ink-primary">
        Distribución al cierre · {formatYearMonthLong(toMonth)}
      </h2>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 print:grid-cols-2">
        <DistributionMiniTable
          title="Por tipo de activo"
          slices={distribution.byAssetType}
        />
        <DistributionMiniTable
          title="Por entidad"
          slices={distribution.byInstitution}
        />
      </div>
    </section>
  );
}
