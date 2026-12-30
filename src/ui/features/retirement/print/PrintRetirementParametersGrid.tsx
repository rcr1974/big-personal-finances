import type {
  RetirementScenarioParamsDto,
  RetirementScenarioProjectionDto,
} from "@/shared/contracts/retirement.contract";
import { formatBpsToPercent, formatCentsToEur } from "@/shared/formatters";
import {
  formatPrintEventCompact,
  formatPrintMarketProfileLabel,
} from "@/ui/features/retirement/print/retirement-print.helpers";
import { formatTaxRatePercent } from "@/ui/features/retirement/retirement.helpers";
import { cn } from "@/ui/lib/utils";

export interface PrintRetirementParametersGridProps {
  readonly scenarioA: RetirementScenarioParamsDto;
  readonly scenarioBName: string | null;
  readonly projectionA: RetirementScenarioProjectionDto;
}

interface AssumptionRow {
  readonly label: string;
  readonly value: string;
}

export function PrintRetirementParametersGrid({
  scenarioA,
  scenarioBName,
  projectionA,
}: PrintRetirementParametersGridProps) {
  const realReturnLabel = `${formatBpsToPercent(
    projectionA.effectiveRealReturnBps,
    { decimals: 1 },
  )} real`;

  const rows: readonly AssumptionRow[] = [
    {
      label: scenarioA.includeIlliquidAssets
        ? "Patrimonio inicial (incl. Cubo 4)"
        : "Patrimonio líquido inicial",
      value: formatCentsToEur(projectionA.initialCapitalCents),
    },
    {
      label: "Edad actual / retiro / horizonte",
      value: `${scenarioA.currentAge} / ${scenarioA.targetRetirementAge} / ${scenarioA.horizonAge}`,
    },
    {
      label: "Aportación mensual",
      value: formatCentsToEur(scenarioA.monthlyContributionCents),
    },
    {
      label: "Gasto neto retiro",
      value: formatCentsToEur(scenarioA.monthlyRetirementExpenseCents),
    },
    {
      label: `Pensión neta 12p a los ${scenarioA.publicPensionStartAge}`,
      value: formatCentsToEur(scenarioA.publicPensionMonthlyNetCents),
    },
    {
      label: formatPrintMarketProfileLabel(
        scenarioA.marketProfile,
        projectionA.returnSource,
      ),
      value: realReturnLabel,
    },
    {
      label: "Fiscalidad rescate",
      value: `${formatTaxRatePercent(projectionA.withdrawalTaxRateBps)} s/ plusvalía`,
    },
  ];

  const inflationLabel = formatBpsToPercent(scenarioA.referenceInflationBps, {
    decimals: 1,
  });

  return (
    <section className="grid grid-cols-2 gap-4 break-inside-avoid">
      <div className="rounded-control border border-border bg-surface p-4">
        <h2 className="font-display text-xs font-semibold text-ink-primary">
          Supuestos del escenario principal (A)
        </h2>
        <dl className="mt-3 divide-y divide-border/70 text-xs">
          {rows.map((row) => (
            <div
              key={row.label}
              className="flex items-center justify-between gap-3 py-1.5"
            >
              <dt className="text-ink-secondary">{row.label}</dt>
              <dd className="font-semibold text-ink-primary tabular-nums text-right">
                {row.value}
              </dd>
            </div>
          ))}
        </dl>
      </div>

      <div className="flex flex-col justify-between rounded-control border border-border bg-surface p-4">
        <div>
          <h2 className="font-display text-xs font-semibold text-ink-primary">
            Eventos puente configurados
          </h2>
          {scenarioA.events.length === 0 ? (
            <p className="mt-3 text-xs text-ink-muted">
              Sin eventos puente configurados en este escenario.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-border/70 text-xs">
              {scenarioA.events.map((event) => (
                <li
                  key={event.id}
                  className="flex items-start justify-between gap-3 py-2"
                >
                  <span className="font-medium text-ink-primary">
                    {event.name}
                  </span>
                  <span
                    className={cn(
                      "shrink-0 text-right font-medium tabular-nums",
                      event.kind === "income"
                        ? "text-positive-text"
                        : "text-negative-ink",
                    )}
                  >
                    {formatPrintEventCompact(event)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="mt-4 space-y-1.5 border-t border-border/70 pt-2.5 text-[11px] leading-4 text-ink-muted">
          <p>
            Los flujos no indexados pierden poder adquisitivo al ritmo de la
            inflación de referencia ({inflationLabel} anual).
          </p>
          {scenarioBName !== null && (
            <p className="text-ink-secondary">
              Comparativa activa frente a Escenario B:{" "}
              <strong className="font-medium text-ink-primary">
                {scenarioBName}
              </strong>
              .
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
