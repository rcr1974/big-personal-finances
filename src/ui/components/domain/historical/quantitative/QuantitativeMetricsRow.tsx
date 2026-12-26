import { Link } from "react-router-dom";
import type { InstrumentQuantitativeRowDto } from "@/shared/contracts/quantitative-analytics.contract";
import { formatBpsToPercent } from "@/shared/formatters";
import { getReturnToneClass } from "@/ui/components/domain/historical/historical-utils";
import {
  formatCapturePair,
  formatDrawdownRecoveryText,
  formatRatioValue,
  formatRSquared,
} from "@/ui/components/domain/historical/quantitative/quantitative-formatters";
import { Badge } from "@/ui/components/ui/badge";
import { cn } from "@/ui/lib/utils";

const EMPTY_METRIC_CELLS = 11;

export interface QuantitativeMetricsRowProps {
  readonly row: InstrumentQuantitativeRowDto;
  readonly isSelectedBenchmark: boolean;
  readonly color: string;
  readonly detailPath: string;
  readonly onImportYahoo: (instrumentId: string) => void;
}

export function QuantitativeMetricsRow({
  row,
  isSelectedBenchmark,
  color,
  detailPath,
  onImportYahoo,
}: QuantitativeMetricsRowProps) {
  const { instrument, risk, benchmark } = row;

  if (!risk.hasSufficientMonthlyData) {
    return (
      <tr className="bg-surface-subtle/30 text-[13px] transition-colors hover:bg-surface-hover/60">
        <td className="px-4 py-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to={detailPath}
              className="font-medium text-ink-primary hover:text-action hover:underline"
            >
              {instrument.name}
            </Link>
            <Badge variant="neutral" className="text-[11px] font-medium">
              Requiere serie mensual
            </Badge>
            <button
              type="button"
              onClick={() => onImportYahoo(instrument.id)}
              className="cursor-pointer text-xs font-medium text-action hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40"
            >
              Importar Yahoo
            </button>
          </div>
        </td>
        {Array.from({ length: EMPTY_METRIC_CELLS }, (_, idx) => (
          <td
            key={`empty-${instrument.id}-${idx}`}
            className="px-3 py-3.5 text-right text-ink-muted tabular-nums"
          >
            —
          </td>
        ))}
      </tr>
    );
  }

  const recoveryText = formatDrawdownRecoveryText(risk.drawdown);

  return (
    <tr className="text-[13px] transition-colors hover:bg-surface-hover/50">
      <td className="px-4 py-3.5">
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className="h-2.5 w-2.5 shrink-0 rounded-full"
            style={{ backgroundColor: color }}
          />
          <Link
            to={detailPath}
            className={cn(
              "truncate hover:text-action hover:underline",
              isSelectedBenchmark
                ? "font-semibold text-ink-primary"
                : "font-medium text-ink-primary",
            )}
          >
            {instrument.name}
            {isSelectedBenchmark ? " (Benchmark)" : ""}
          </Link>
        </div>
      </td>
      <td
        className="px-3 py-3.5 text-right text-ink-secondary tabular-nums"
        title={
          risk.hasMonthlyGaps
            ? "La serie contiene huecos entre meses calendario"
            : undefined
        }
      >
        {risk.monthsCount}
      </td>
      <td
        className={cn(
          "px-3 py-3.5 text-right font-semibold tabular-nums",
          getReturnToneClass(risk.cagrBps),
        )}
      >
        {formatBpsToPercent(risk.cagrBps, { showSign: true, decimals: 1 })}
      </td>
      <td className="px-3 py-3.5 text-right text-ink-primary tabular-nums">
        {formatBpsToPercent(risk.volatilityBps, { decimals: 1 })}
      </td>
      <td className="px-3 py-3.5 text-right tabular-nums">
        <div className="font-semibold text-negative">
          {formatBpsToPercent(risk.drawdown.maxDrawdownBps, { decimals: 1 })}
        </div>
        {recoveryText !== null && (
          <div className="text-[11px] text-ink-muted">{recoveryText}</div>
        )}
      </td>
      <td className="px-3 py-3.5 text-right text-ink-primary tabular-nums">
        {formatRatioValue(risk.sharpeRatio)}
      </td>
      <td className="px-3 py-3.5 text-right text-ink-primary tabular-nums">
        {formatRatioValue(risk.sortinoRatio)}
      </td>
      <td className="px-3 py-3.5 text-right text-ink-primary tabular-nums">
        {formatRatioValue(risk.calmarRatio)}
      </td>
      <td className="px-3 py-3.5 text-right text-ink-primary tabular-nums">
        {formatRatioValue(benchmark.beta)}
      </td>
      <td
        className={cn(
          "px-3 py-3.5 text-right font-medium tabular-nums",
          getReturnToneClass(benchmark.alphaBps),
        )}
      >
        {formatBpsToPercent(benchmark.alphaBps, {
          showSign: benchmark.alphaBps !== 0,
          decimals: 2,
        })}
      </td>
      <td className="px-3 py-3.5 text-right text-ink-primary tabular-nums">
        {formatRSquared(benchmark.rSquaredBps, "decimal")}
      </td>
      <td className="whitespace-nowrap px-3 py-3.5 text-right text-ink-primary tabular-nums">
        {formatCapturePair(
          benchmark.upsideCaptureBps,
          benchmark.downsideCaptureBps,
        )}
      </td>
    </tr>
  );
}
