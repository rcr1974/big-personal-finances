import type { MonthlyCloseSuggestionExclusionReason } from "@/shared/contracts/enums.contract";
import type {
  ExcludedMonthlyCloseSuggestionDto,
  SuggestedMonthlyCloseValuationDto,
} from "@/shared/contracts/monthly-close.contract";
import {
  formatBpsToPercent,
  formatCentsToEur,
  formatDecimalPrice,
} from "@/shared/formatters";
import { Badge } from "@/ui/components/ui/badge";
import { formatIsoDateShortEs } from "@/ui/features/monthly-close/utils";
import { cn } from "@/ui/lib/utils";

function getExclusionBadgeVariant(
  reason: MonthlyCloseSuggestionExclusionReason,
): "warning" | "negative" | "neutral" {
  if (reason === "non_eur_currency") {
    return "warning";
  }
  if (reason === "provider_error") {
    return "negative";
  }
  return "neutral";
}

export interface MonthlyCloseYahooEligibleTableProps {
  readonly suggestions: readonly SuggestedMonthlyCloseValuationDto[];
  readonly selectedIds: ReadonlySet<string>;
  readonly onToggleVehicle: (vehicleId: string) => void;
}

export function MonthlyCloseYahooEligibleTable({
  suggestions,
  selectedIds,
  onToggleVehicle,
}: MonthlyCloseYahooEligibleTableProps) {
  return (
    <div className="space-y-2.5">
      <h3 className="text-[13px] font-semibold text-ink-primary">
        Vehículos elegibles en EUR ({suggestions.length})
      </h3>

      <div className="overflow-x-auto rounded-card border border-border">
        <table className="w-full border-collapse text-left text-[13px]">
          <thead>
            <tr className="border-b border-border bg-surface-subtle/60 text-[11px] font-semibold tracking-[0.04em] text-ink-muted">
              <th className="w-10 px-3 py-2.5">
                <span className="sr-only">Seleccionar</span>
              </th>
              <th className="px-3 py-2.5">Vehículo</th>
              <th className="px-3 py-2.5 text-right">Participaciones</th>
              <th className="px-3 py-2.5 text-right">Cierre Yahoo</th>
              <th className="px-3 py-2.5 text-right">Valor anterior</th>
              <th className="px-3 py-2.5 text-right">Valor sugerido</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-border bg-surface">
            {suggestions.map((item) => {
              const isChecked = selectedIds.has(item.vehicleId);
              const deltaText =
                item.deltaVsPreviousBps !== null
                  ? formatBpsToPercent(item.deltaVsPreviousBps, {
                      showSign: true,
                    })
                  : null;
              const deltaColor =
                item.deltaVsPreviousBps !== null && item.deltaVsPreviousBps > 0
                  ? "text-positive-text"
                  : item.deltaVsPreviousBps !== null &&
                      item.deltaVsPreviousBps < 0
                    ? "text-negative"
                    : "text-ink-muted";

              return (
                <tr
                  key={item.vehicleId}
                  className="transition-colors hover:bg-surface-hover/50"
                >
                  <td className="px-3 py-3 align-middle">
                    <input
                      type="checkbox"
                      checked={isChecked}
                      aria-label={`Seleccionar ${item.vehicleName}`}
                      onChange={() => onToggleVehicle(item.vehicleId)}
                      className="h-4 w-4 cursor-pointer rounded border-border-strong accent-brand"
                    />
                  </td>

                  <td className="px-3 py-3 align-middle">
                    <p className="font-medium text-ink-primary">
                      {item.vehicleName}
                    </p>
                    <p className="text-xs text-ink-muted">
                      <span className="font-mono">{item.yahooTicker}</span> ·{" "}
                      {formatIsoDateShortEs(item.lastTradingDate)}
                    </p>
                  </td>

                  <td className="px-3 py-3 text-right align-middle whitespace-nowrap text-ink-secondary tabular-nums">
                    {formatDecimalPrice(item.infoUnits)}
                  </td>

                  <td className="px-3 py-3 text-right align-middle whitespace-nowrap text-ink-primary tabular-nums">
                    {formatDecimalPrice(item.closePrice)} €
                  </td>

                  <td className="px-3 py-3 text-right align-middle whitespace-nowrap text-ink-secondary tabular-nums">
                    {formatCentsToEur(item.previousValueCents)}
                  </td>

                  <td className="px-3 py-3 text-right align-middle whitespace-nowrap tabular-nums">
                    <p className="font-semibold text-ink-primary">
                      {formatCentsToEur(item.suggestedTotalValueCents)}
                    </p>
                    {deltaText !== null && (
                      <p className={cn("text-xs font-medium", deltaColor)}>
                        {deltaText}
                      </p>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export interface MonthlyCloseYahooExcludedListProps {
  readonly excluded: readonly ExcludedMonthlyCloseSuggestionDto[];
}

export function MonthlyCloseYahooExcludedList({
  excluded,
}: MonthlyCloseYahooExcludedListProps) {
  return (
    <div className="space-y-2.5">
      <h3 className="text-[13px] font-semibold text-ink-primary">
        Vehículos excluidos automáticamente ({excluded.length})
      </h3>

      <ul className="divide-y divide-border overflow-hidden rounded-card border border-border bg-surface">
        {excluded.map((item) => (
          <li
            key={item.vehicleId}
            className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-[13px]"
          >
            <div className="flex flex-wrap items-baseline gap-2">
              <span className="font-medium text-ink-primary">
                {item.vehicleName}
              </span>
              {item.yahooTicker !== null && (
                <span className="font-mono text-xs text-ink-muted">
                  {item.yahooTicker}
                </span>
              )}
            </div>

            <Badge variant={getExclusionBadgeVariant(item.reason)}>
              {item.message}
            </Badge>
          </li>
        ))}
      </ul>
    </div>
  );
}
