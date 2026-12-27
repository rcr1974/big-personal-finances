import type { ExecutiveReportPeriodDto } from "@/shared/contracts/reports.contract";
import { FinTrackMark } from "@/ui/components/FinTrackMark";
import { Badge } from "@/ui/components/ui/badge";
import {
  formatGeneratedDateEs,
  formatPeriodRangeLong,
} from "@/ui/features/reports/print/print-formatters.helpers";

export interface PrintDocumentHeaderProps {
  readonly period: ExecutiveReportPeriodDto;
}

export function PrintDocumentHeader({ period }: PrintDocumentHeaderProps) {
  const periodLabel = formatPeriodRangeLong(period.fromMonth, period.toMonth);
  const generatedLabel = formatGeneratedDateEs(period.generatedAt);

  return (
    <header className="flex items-start justify-between gap-6 border-b border-border pb-5 break-inside-avoid">
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <FinTrackMark className="h-6 w-6" />
          <span className="font-display text-sm font-bold tracking-tight text-brand">
            FinTrack
          </span>
        </div>
        <h1 className="font-display text-[22px] font-bold leading-7 tracking-tight text-ink-primary">
          Dossier de situación y evolución patrimonial
        </h1>
      </div>

      <div className="flex shrink-0 flex-col items-end gap-1 text-right">
        <p className="text-xs font-medium text-ink-primary">
          Periodo: {periodLabel}
        </p>
        <p className="text-[11px] text-ink-secondary tabular-nums">
          Generado: {generatedLabel}
        </p>
        {period.hasEstimatedValues && (
          <Badge variant="warning" className="mt-1">
            Incluye mes abierto / estimado
          </Badge>
        )}
      </div>
    </header>
  );
}
