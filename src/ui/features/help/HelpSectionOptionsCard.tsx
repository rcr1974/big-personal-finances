import type { HelpSectionEntry } from "@/shared/contracts/help.contract";
import { Badge } from "@/ui/components/ui/badge";

export interface HelpSectionOptionsCardProps {
  readonly section: HelpSectionEntry;
}

export function HelpSectionOptionsCard({
  section,
}: HelpSectionOptionsCardProps) {
  return (
    <section className="space-y-6 rounded-card border border-border bg-surface p-6 shadow-card">
      <div className="space-y-4">
        <h3 className="font-display text-lg font-semibold tracking-tight text-ink-primary">
          Opciones y pestañas principales
        </h3>

        <div className="grid gap-3.5 md:grid-cols-2">
          {section.options.map((option) => (
            <div
              key={option.title}
              className="flex flex-col gap-2 rounded-card border border-border bg-canvas/50 p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <h4 className="text-sm font-semibold text-ink-primary">
                  {option.title}
                </h4>
                {option.badge !== undefined && (
                  <Badge variant="neutral">{option.badge}</Badge>
                )}
              </div>
              <p className="text-[13px] leading-5 text-ink-secondary">
                {option.summary}
              </p>
              <ul className="list-disc space-y-1 pl-4 text-xs leading-5 text-ink-muted">
                {option.details.map((detail) => (
                  <li key={detail}>{detail}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-3 border-t border-border pt-5">
        <h4 className="text-[15px] font-semibold text-ink-primary">
          Flujo paso a paso
        </h4>
        <ol className="grid gap-3 md:grid-cols-2">
          {section.workflowSteps.map((step, index) => (
            <li
              key={step.title}
              className="flex items-start gap-3 rounded-control border border-border/80 bg-surface p-3.5"
            >
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-soft text-[11px] font-semibold text-brand tabular-nums">
                {index + 1}
              </span>
              <div className="space-y-0.5">
                <p className="text-[13px] font-semibold text-ink-primary">
                  {step.title}
                </p>
                <p className="text-xs leading-5 text-ink-secondary">
                  {step.description}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </div>

      {section.kpisAndCharts !== undefined &&
        section.kpisAndCharts.length > 0 && (
          <div className="space-y-3 border-t border-border pt-5">
            <h4 className="text-[15px] font-semibold text-ink-primary">
              KPIs y gráficas de esta sección
            </h4>
            <div className="grid gap-2.5 md:grid-cols-2">
              {section.kpisAndCharts.map((item) => (
                <div
                  key={item.name}
                  className="rounded-control bg-canvas px-3.5 py-2.5"
                >
                  <p className="text-xs font-semibold text-ink-primary">
                    {item.name}
                  </p>
                  <p className="mt-0.5 text-xs leading-5 text-ink-secondary">
                    {item.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
    </section>
  );
}
