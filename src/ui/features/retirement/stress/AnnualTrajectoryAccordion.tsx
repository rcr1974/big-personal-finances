import { useState } from "react";
import type { RetirementPhase } from "@/shared/contracts/enums.contract";
import type { RetirementAnnualPointDto } from "@/shared/contracts/retirement.contract";
import { formatCentsToEur } from "@/shared/formatters";
import {
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableHead,
  DataTableHeader,
  DataTableRow,
} from "@/ui/components/DataTableCard";
import { Skeleton } from "@/ui/components/ui/skeleton";
import { RetirementAccordionCard } from "@/ui/features/retirement/RetirementAccordionCard";
import {
  formatPhaseLabel,
  formatSwrPercent,
} from "@/ui/features/retirement/retirement.helpers";
import { cn } from "@/ui/lib/utils";

export interface AnnualTrajectoryAccordionProps {
  readonly currentAge: number;
  readonly horizonAge: number;
  readonly annualSeries: readonly RetirementAnnualPointDto[];
  readonly isLoading: boolean;
}

const PHASE_BADGE_CLASS: Record<RetirementPhase, string> = {
  accumulation: "bg-brand-soft text-brand",
  bridge: "bg-warning-soft text-warning-ink",
  pension: "bg-positive-soft text-positive-ink",
};

function AnnualFlowCell({
  point,
}: {
  readonly point: RetirementAnnualPointDto;
}) {
  const isAccumulation = point.phase === "accumulation";
  const mainAmount = isAccumulation
    ? point.annualContributionCents > 0
      ? `+${formatCentsToEur(point.annualContributionCents)}`
      : formatCentsToEur(0)
    : point.annualNetWithdrawalCents > 0
      ? `-${formatCentsToEur(point.annualNetWithdrawalCents)}`
      : formatCentsToEur(0);

  const mainClass = isAccumulation
    ? point.annualContributionCents > 0
      ? "text-positive-text"
      : "text-ink-secondary"
    : point.annualNetWithdrawalCents > 0
      ? "text-negative-ink"
      : "text-ink-secondary";

  return (
    <div className="space-y-0.5 tabular-nums">
      <div className={cn("font-medium", mainClass)}>{mainAmount}</div>
      {point.annualEventsNetCents !== 0 && (
        <div className="text-[11px] text-ink-muted">
          Eventos:{" "}
          {formatCentsToEur(point.annualEventsNetCents, { showSign: true })}
        </div>
      )}
    </div>
  );
}

export function AnnualTrajectoryAccordion({
  currentAge,
  horizonAge,
  annualSeries,
  isLoading,
}: AnnualTrajectoryAccordionProps) {
  const [open, setOpen] = useState(false);

  return (
    <RetirementAccordionCard
      title={`Tabla de evolución año a año (${currentAge}–${horizonAge} años)`}
      open={open}
      onToggle={() => setOpen((prev) => !prev)}
    >
      {isLoading ? (
        <div role="status" aria-label="Cargando tabla anual" className="space-y-2">
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-8 w-full" />
        </div>
      ) : annualSeries.length === 0 ? (
        <p className="text-xs text-ink-secondary">
          No hay serie anual disponible para los parámetros actuales.
        </p>
      ) : (
        <div className="max-h-[420px] overflow-auto rounded-control border border-border">
          <DataTable className="text-xs">
            <DataTableHeader className="sticky top-0 z-10 bg-surface-subtle">
              <tr>
                <DataTableHead className="px-3 py-2.5">Edad</DataTableHead>
                <DataTableHead className="px-3 py-2.5">Fase</DataTableHead>
                <DataTableHead align="right" className="px-3 py-2.5">
                  Capital inicial
                </DataTableHead>
                <DataTableHead align="right" className="px-3 py-2.5">
                  Aportación / Flujo
                </DataTableHead>
                <DataTableHead align="right" className="px-3 py-2.5">
                  Pensión
                </DataTableHead>
                <DataTableHead align="right" className="px-3 py-2.5">
                  Impuesto est.
                </DataTableHead>
                <DataTableHead align="right" className="px-3 py-2.5">
                  Capital final
                </DataTableHead>
                <DataTableHead align="right" className="px-3 py-2.5">
                  SWR real
                </DataTableHead>
              </tr>
            </DataTableHeader>
            <DataTableBody>
              {annualSeries.map((point) => (
                <DataTableRow key={point.age}>
                  <DataTableCell className="px-3 py-2.5 font-medium tabular-nums">
                    {point.age}
                  </DataTableCell>
                  <DataTableCell className="px-3 py-2.5">
                    <span
                      className={cn(
                        "inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium whitespace-nowrap",
                        PHASE_BADGE_CLASS[point.phase],
                      )}
                    >
                      {formatPhaseLabel(point.phase)}
                    </span>
                  </DataTableCell>
                  <DataTableCell
                    align="right"
                    className="px-3 py-2.5 tabular-nums whitespace-nowrap"
                  >
                    {formatCentsToEur(point.startingCapitalCents)}
                  </DataTableCell>
                  <DataTableCell
                    align="right"
                    className="px-3 py-2.5 whitespace-nowrap"
                  >
                    <AnnualFlowCell point={point} />
                  </DataTableCell>
                  <DataTableCell
                    align="right"
                    className="px-3 py-2.5 tabular-nums whitespace-nowrap"
                  >
                    {formatCentsToEur(point.annualPensionCents)}
                  </DataTableCell>
                  <DataTableCell
                    align="right"
                    className="px-3 py-2.5 tabular-nums whitespace-nowrap text-ink-secondary"
                  >
                    {formatCentsToEur(point.annualEstimatedTaxCents)}
                  </DataTableCell>
                  <DataTableCell
                    align="right"
                    className={cn(
                      "px-3 py-2.5 font-semibold tabular-nums whitespace-nowrap",
                      point.endingCapitalCents === 0 && "text-negative",
                    )}
                  >
                    {formatCentsToEur(point.endingCapitalCents)}
                  </DataTableCell>
                  <DataTableCell
                    align="right"
                    className="px-3 py-2.5 tabular-nums whitespace-nowrap text-ink-secondary"
                  >
                    {point.realWithdrawalRateBps !== null
                      ? formatSwrPercent(point.realWithdrawalRateBps)
                      : "—"}
                  </DataTableCell>
                </DataTableRow>
              ))}
            </DataTableBody>
          </DataTable>
        </div>
      )}
    </RetirementAccordionCard>
  );
}
