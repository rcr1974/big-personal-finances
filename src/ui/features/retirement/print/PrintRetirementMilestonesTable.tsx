import type {
  RetirementAnnualPointDto,
  RetirementScenarioParamsDto,
  RetirementScenarioProjectionDto,
} from "@/shared/contracts/retirement.contract";
import { formatCentsToEur } from "@/shared/formatters";
import { selectRetirementMilestones } from "@/ui/features/retirement/print/retirement-print.helpers";
import {
  formatSwrPercent,
  formatTaxRatePercent,
} from "@/ui/features/retirement/retirement.helpers";
import { cn } from "@/ui/lib/utils";

export interface PrintRetirementMilestonesTableProps {
  readonly scenarioA: RetirementScenarioParamsDto;
  readonly projectionA: RetirementScenarioProjectionDto;
}

function formatMilestoneFlow(point: RetirementAnnualPointDto): {
  readonly label: string;
  readonly className: string;
} {
  if (point.phase === "accumulation") {
    const netInflow = point.annualContributionCents + point.annualEventsNetCents;
    return {
      label: formatCentsToEur(netInflow, { showSign: netInflow !== 0 }),
      className:
        netInflow > 0
          ? "text-positive-text"
          : netInflow < 0
            ? "text-negative-ink"
            : "text-ink-secondary",
    };
  }
  const withdrawal = point.annualNetWithdrawalCents;
  if (withdrawal > 0) {
    return {
      label: `-${formatCentsToEur(withdrawal)}`,
      className: "text-negative-ink",
    };
  }
  const surplus = point.annualEventsNetCents + point.annualPensionCents - point.annualBaseExpenseCents;
  return {
    label: formatCentsToEur(surplus, { showSign: surplus !== 0 }),
    className:
      surplus > 0
        ? "text-positive-text"
        : surplus < 0
          ? "text-negative-ink"
          : "text-ink-secondary",
  };
}

export function PrintRetirementMilestonesTable({
  scenarioA,
  projectionA,
}: PrintRetirementMilestonesTableProps) {
  const milestones = selectRetirementMilestones({
    annualSeries: projectionA.annualSeries,
    targetRetirementAge: scenarioA.targetRetirementAge,
    publicPensionStartAge: scenarioA.publicPensionStartAge,
    horizonAge: scenarioA.horizonAge,
    depletionAge: projectionA.depletionAge,
  });

  const taxRateLabel = formatTaxRatePercent(projectionA.withdrawalTaxRateBps);

  return (
    <section className="space-y-2.5 break-inside-avoid">
      <h2 className="font-display text-sm font-semibold text-ink-primary">
        Hitos proyectados por edad
      </h2>

      <div className="overflow-hidden rounded-control border border-border bg-surface">
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="border-b border-border bg-surface-subtle/60 text-[11px] font-semibold text-ink-secondary">
              <th className="px-3 py-2 text-left">Edad</th>
              <th className="px-3 py-2 text-left">Fase</th>
              <th className="px-3 py-2 text-right">Capital inicial</th>
              <th className="px-3 py-2 text-right">Flujo neto / Pensión</th>
              <th className="px-3 py-2 text-right">
                Impuesto est. ({taxRateLabel} s/ plusv.)
              </th>
              <th className="px-3 py-2 text-right">Capital final</th>
              <th className="px-3 py-2 text-right">SWR real</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/70">
            {milestones.map(({ point, phaseLabel }) => {
              const flow = formatMilestoneFlow(point);
              const isFinal = point.age === scenarioA.horizonAge;
              const isDepleted = point.endingCapitalCents === 0;

              return (
                <tr key={point.age}>
                  <td className="px-3 py-2 font-semibold text-ink-primary tabular-nums">
                    {point.age}
                  </td>
                  <td
                    className={cn(
                      "px-3 py-2",
                      phaseLabel === "Con pensión"
                        ? "font-medium text-positive-text"
                        : phaseLabel === "Agotamiento"
                          ? "font-semibold text-negative"
                          : "text-ink-secondary",
                    )}
                  >
                    {phaseLabel}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums text-ink-primary">
                    {formatCentsToEur(point.startingCapitalCents)}
                  </td>
                  <td
                    className={cn(
                      "px-3 py-2 text-right font-medium tabular-nums",
                      flow.className,
                    )}
                  >
                    {flow.label}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums text-ink-secondary">
                    {formatCentsToEur(point.annualEstimatedTaxCents)}
                  </td>
                  <td
                    className={cn(
                      "px-3 py-2 text-right font-semibold tabular-nums",
                      isDepleted
                        ? "text-negative"
                        : isFinal
                          ? "text-positive-text"
                          : "text-ink-primary",
                    )}
                  >
                    {formatCentsToEur(point.endingCapitalCents)}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums text-ink-secondary">
                    {point.realWithdrawalRateBps !== null
                      ? formatSwrPercent(point.realWithdrawalRateBps)
                      : "—"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
