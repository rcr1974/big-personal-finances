import { FinTrackMark } from "@/ui/components/FinTrackMark";
import { Badge } from "@/ui/components/ui/badge";
import { formatPrintReferenceMonth } from "@/ui/features/retirement/print/retirement-print.helpers";
import { formatTaxRatePercent } from "@/ui/features/retirement/retirement.helpers";

export interface PrintRetirementHeaderProps {
  readonly asOfMonth: string;
  readonly scenarioAName: string;
  readonly scenarioBName: string | null;
  readonly withdrawalTaxRateBps: number;
}

export function PrintRetirementHeader({
  asOfMonth,
  scenarioAName,
  scenarioBName,
  withdrawalTaxRateBps,
}: PrintRetirementHeaderProps) {
  const referenceMonthLabel = formatPrintReferenceMonth(asOfMonth);
  const taxRateLabel = formatTaxRatePercent(withdrawalTaxRateBps);
  const isComparing = scenarioBName !== null;

  return (
    <header className="space-y-4 break-inside-avoid">
      <div className="flex items-start justify-between gap-6">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <FinTrackMark className="h-6 w-6" />
            <span className="font-display text-sm font-bold tracking-tight text-brand">
              FinTrack
            </span>
          </div>
          <h1 className="font-display text-[22px] font-bold leading-7 tracking-tight text-ink-primary">
            Plan de jubilación y escenarios puente
          </h1>
        </div>

        <div className="flex shrink-0 flex-col items-end gap-1.5 text-right">
          <p className="text-xs text-ink-secondary tabular-nums">
            Corte de datos: {referenceMonthLabel}
          </p>
          <Badge variant="brand">
            {isComparing ? "Escenario A vs. B" : scenarioAName}
          </Badge>
        </div>
      </div>

      <div className="rounded-control border border-border bg-surface-subtle/60 px-4 py-3 text-xs leading-5 text-ink-secondary">
        <p>
          {`Todos los importes están expresados en euros constantes de hoy (poder adquisitivo real) y netos. Rescates calculados con retención estimada del ${taxRateLabel} sobre la fracción de plusvalía acumulada.`}
        </p>
      </div>
    </header>
  );
}
