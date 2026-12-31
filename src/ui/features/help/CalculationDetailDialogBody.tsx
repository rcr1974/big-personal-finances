import { AlertTriangle } from "lucide-react";
import type {
  HelpCalculationEntry,
  HelpExampleRowEmphasis,
} from "@/shared/contracts/help.contract";
import { cn } from "@/ui/lib/utils";

const EMPHASIS_CLASSES: Readonly<Record<HelpExampleRowEmphasis, string>> = {
  default: "text-ink-primary font-medium",
  positive: "text-positive-text font-semibold",
  negative: "text-negative font-semibold",
  brand: "text-brand font-semibold",
};

export interface CalculationDetailDialogBodyProps {
  readonly calculation: HelpCalculationEntry;
}

export function CalculationDetailDialogBody({
  calculation,
}: CalculationDetailDialogBodyProps) {
  return (
    <div className="space-y-5 px-6 py-5">
      <section className="space-y-1.5">
        <h3 className="text-sm font-semibold text-ink-primary">
          Qué mide en la práctica
        </h3>
        <p className="text-[13px] leading-relaxed text-ink-secondary">
          {calculation.whatItMeasures}
        </p>
      </section>

      <section className="space-y-2.5">
        <h3 className="text-sm font-semibold text-ink-primary">
          Fórmula aplicada
        </h3>
        <pre className="overflow-x-auto whitespace-pre-wrap rounded-card border border-border bg-canvas px-4 py-3 font-mono text-[13px] leading-6 text-ink-primary">
          {calculation.formula}
        </pre>
        <dl className="grid gap-x-6 gap-y-1.5 pt-0.5 text-xs sm:grid-cols-2">
          {calculation.formulaLegend.map((item) => (
            <div key={item.symbol} className="flex items-baseline gap-1.5">
              <dt className="shrink-0 font-mono font-semibold text-ink-primary">
                {item.symbol}
              </dt>
              <dd className="text-ink-muted">{item.meaning}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="space-y-2.5">
        <h3 className="text-sm font-semibold text-ink-primary">
          Paso a paso del algoritmo en FinTrack
        </h3>
        <ol className="space-y-2.5">
          {calculation.steps.map((step, index) => (
            <li
              key={step}
              className="flex items-start gap-3 text-[13px] leading-5 text-ink-secondary"
            >
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-soft text-[11px] font-semibold text-brand tabular-nums">
                {index + 1}
              </span>
              <span>{step}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="space-y-2.5">
        <h3 className="text-sm font-semibold text-ink-primary">
          Ejemplo numérico guiado
        </h3>
        <div className="overflow-hidden rounded-card border border-border bg-surface">
          <div className="border-b border-border bg-canvas px-4 py-2.5 text-xs font-semibold text-ink-primary">
            {calculation.numericExample.title}
          </div>
          <div className="divide-y divide-border">
            {calculation.numericExample.rows.map((row) => (
              <div
                key={row.label}
                className="flex items-baseline justify-between gap-4 px-4 py-2.5 text-[13px]"
              >
                <span className="text-ink-secondary">{row.label}</span>
                <span
                  className={cn(
                    "shrink-0 text-right tabular-nums",
                    EMPHASIS_CLASSES[row.emphasis ?? "default"],
                  )}
                >
                  {row.value}
                </span>
              </div>
            ))}
          </div>
          <div className="border-t border-border bg-canvas/60 px-4 py-2.5 text-xs leading-5 text-ink-secondary">
            {calculation.numericExample.takeaway}
          </div>
        </div>
      </section>

      <section className="rounded-card border border-warning/30 bg-warning-soft/70 px-4 py-3 text-warning-ink">
        <div className="flex items-center gap-2 text-xs font-semibold">
          <AlertTriangle
            className="h-3.5 w-3.5 shrink-0 text-warning"
            aria-hidden="true"
          />
          <span>Casos borde y datos ausentes</span>
        </div>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-xs leading-5">
          {calculation.edgeCases.map((edgeCase) => (
            <li key={edgeCase}>{edgeCase}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}
