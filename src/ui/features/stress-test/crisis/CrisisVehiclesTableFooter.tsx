import type { StressTestCrisisReplayResultDto } from "@/shared/contracts/stress-test.contract";
import { formatBpsToPercent, formatCentsToEur } from "@/shared/formatters";
import {
  DataTableCell,
  DataTableFooter,
  DataTableRow,
} from "@/ui/components/DataTableCard";
import { Badge } from "@/ui/components/ui/badge";
import { formatSourceBreakdownSummary } from "@/ui/features/stress-test/crisis/crisis-replay.helpers";
import { cn } from "@/ui/lib/utils";

export interface CrisisVehiclesTableFooterProps {
  readonly crisisReplay: StressTestCrisisReplayResultDto;
}

export function CrisisVehiclesTableFooter({
  crisisReplay,
}: CrisisVehiclesTableFooterProps) {
  const hasAnyVehicleLoss = crisisReplay.vehicles.some(
    (vehicle) => vehicle.lossContributionBps > 0,
  );
  const totalImpactTone =
    crisisReplay.estimatedImpactCents < 0
      ? "text-negative"
      : crisisReplay.estimatedImpactCents > 0
        ? "text-positive-text"
        : "text-ink-primary";

  return (
    <DataTableFooter>
      <DataTableRow hoverable={false} className="font-normal">
        <DataTableCell className="py-3 text-xs text-ink-secondary">
          Cuentas y efectivo (0,0% caída)
        </DataTableCell>
        <DataTableCell align="right" className="py-3 text-xs text-ink-secondary tabular-nums">
          {formatCentsToEur(crisisReplay.cashAccountsTotalCents)}
        </DataTableCell>
        <DataTableCell className="py-3">
          <Badge variant="neutral">Efectivo · 0%</Badge>
        </DataTableCell>
        <DataTableCell align="right" className="py-3 text-xs text-ink-muted tabular-nums">
          0,0%
        </DataTableCell>
        <DataTableCell align="right" className="py-3 text-xs text-ink-muted tabular-nums">
          0,00 €
        </DataTableCell>
        <DataTableCell align="right" className="py-3 text-xs text-ink-secondary tabular-nums">
          {formatCentsToEur(crisisReplay.cashAccountsTotalCents)}
        </DataTableCell>
        <DataTableCell align="right" className="py-3 text-xs text-ink-muted tabular-nums">
          0,0%
        </DataTableCell>
        <DataTableCell align="right" className="py-3 text-xs text-ink-muted">
          —
        </DataTableCell>
      </DataTableRow>
      <DataTableRow hoverable={false}>
        <DataTableCell className="py-3.5 text-sm font-semibold text-ink-primary">
          Total cartera analizada
        </DataTableCell>
        <DataTableCell align="right" className="whitespace-nowrap py-3.5 text-sm font-semibold text-ink-primary tabular-nums">
          {formatCentsToEur(crisisReplay.analyzedPortfolioCents)}
        </DataTableCell>
        <DataTableCell className="py-3.5 text-xs font-medium text-ink-secondary tabular-nums">
          {formatSourceBreakdownSummary(crisisReplay.sourceBreakdown)}
        </DataTableCell>
        <DataTableCell align="right" className={cn("py-3.5 text-sm font-semibold tabular-nums", totalImpactTone)}>
          {formatBpsToPercent(crisisReplay.estimatedDrawdownBps, {
            decimals: 1,
            showSign: crisisReplay.estimatedDrawdownBps > 0,
          })}
        </DataTableCell>
        <DataTableCell align="right" className={cn("whitespace-nowrap py-3.5 text-sm font-semibold tabular-nums", totalImpactTone)}>
          {formatCentsToEur(crisisReplay.estimatedImpactCents, {
            showSign: crisisReplay.estimatedImpactCents > 0,
          })}
        </DataTableCell>
        <DataTableCell align="right" className="whitespace-nowrap py-3.5 text-sm font-semibold text-ink-primary tabular-nums">
          {formatCentsToEur(crisisReplay.postStressPortfolioCents)}
        </DataTableCell>
        <DataTableCell align="right" className="py-3.5 text-xs font-semibold text-ink-primary tabular-nums">
          {hasAnyVehicleLoss ? "100,0%" : "0,0%"}
        </DataTableCell>
        <DataTableCell align="right" className="py-3.5" />
      </DataTableRow>
    </DataTableFooter>
  );
}
