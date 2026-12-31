import { AlertTriangle, Calculator, Info } from "lucide-react";
import { Link } from "react-router-dom";
import {
  HELP_SECTION_GROUP_LABELS,
  type HelpCalculationId,
  type HelpSectionEntry,
} from "@/shared/contracts/help.contract";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import { HELP_CALCULATIONS_BY_ID } from "@/ui/features/help/content/calculations";
import { HelpSectionFieldsCard } from "@/ui/features/help/HelpSectionFieldsCard";
import { HelpSectionOptionsCard } from "@/ui/features/help/HelpSectionOptionsCard";
import { cn } from "@/ui/lib/utils";

export interface HelpSectionArticleProps {
  readonly section: HelpSectionEntry;
  readonly onOpenCalculation: (calculationId: HelpCalculationId) => void;
}

export function HelpSectionArticle({
  section,
  onOpenCalculation,
}: HelpSectionArticleProps) {
  const calculations = section.calculationIds.map(
    (calcId) => HELP_CALCULATIONS_BY_ID[calcId],
  );

  return (
    <article className="space-y-6">
      <header className="rounded-card border border-border bg-surface p-6 shadow-card">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1 space-y-2">
            <Badge variant="brand">
              {HELP_SECTION_GROUP_LABELS[section.group]}
            </Badge>
            <h2 className="font-display text-xl font-semibold tracking-tight text-ink-primary">
              {section.title}
            </h2>
            <p className="text-sm leading-6 text-ink-secondary">
              {section.summary}
            </p>
            <p className="text-[13px] leading-5 text-ink-muted">
              <span className="font-medium text-ink-secondary">
                Cuándo usarla:{" "}
              </span>
              {section.whenToUse}
            </p>
          </div>

          <Button asChild variant="secondary" size="sm" className="shrink-0">
            <Link to={section.appRoute}>Ir a {section.shortLabel} →</Link>
          </Button>
        </div>
      </header>

      <HelpSectionOptionsCard section={section} />

      <HelpSectionFieldsCard fields={section.fields} />

      {calculations.length > 0 && (
        <section className="rounded-card border border-border bg-surface p-6 shadow-card">
          <div className="space-y-1">
            <h3 className="font-display text-lg font-semibold tracking-tight text-ink-primary">
              Cálculos técnicos de esta sección
            </h3>
            <p className="text-[13px] text-ink-secondary">
              Pulsa en cualquier indicador para abrir la explicación matemática
              detallada y un ejemplo numérico.
            </p>
          </div>

          <div className="mt-4 divide-y divide-border">
            {calculations.map((calc) => (
              <div
                key={calc.id}
                className="flex flex-col gap-3 py-3.5 first:pt-1 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-sm bg-brand-soft text-brand">
                    <Calculator className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="space-y-0.5">
                    <p className="text-sm font-semibold text-ink-primary">
                      {calc.title}
                    </p>
                    <p className="text-[13px] leading-5 text-ink-secondary">
                      {calc.shortSummary}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenCalculation(calc.id)}
                  className="shrink-0 self-start text-[13px] font-medium text-action transition-colors hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40 sm:self-center cursor-pointer"
                >
                  Ver cálculo detallado →
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="rounded-card border border-border bg-surface p-6 shadow-card">
        <h3 className="font-display text-lg font-semibold tracking-tight text-ink-primary">
          Consejos prácticos y casos borde
        </h3>
        <div className="mt-4 space-y-3">
          {section.tips.map((tip) => {
            const isWarning = tip.variant === "warning";
            return (
              <div
                key={tip.title}
                className={cn(
                  "flex items-start gap-3 rounded-card border px-4 py-3 text-[13px] leading-5",
                  isWarning
                    ? "border-warning/30 bg-warning-soft text-warning-ink"
                    : "border-action/20 bg-brand-soft/60 text-brand",
                )}
              >
                {isWarning ? (
                  <AlertTriangle
                    className="mt-0.5 h-4 w-4 shrink-0 text-warning"
                    aria-hidden="true"
                  />
                ) : (
                  <Info
                    className="mt-0.5 h-4 w-4 shrink-0 text-action"
                    aria-hidden="true"
                  />
                )}
                <p>
                  <span className="font-semibold">{tip.title}: </span>
                  {tip.body}
                </p>
              </div>
            );
          })}
        </div>
      </section>
    </article>
  );
}
