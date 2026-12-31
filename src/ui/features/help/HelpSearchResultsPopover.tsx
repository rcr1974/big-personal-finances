import { BookOpen, Calculator } from "lucide-react";
import type {
  HelpCalculationId,
  HelpSectionId,
} from "@/shared/contracts/help.contract";
import { HELP_CALCULATIONS } from "@/ui/features/help/content/calculations";
import type { HelpSearchResult } from "@/ui/features/help/help-search.helpers";
import { splitHighlightSegments } from "@/ui/features/help/help-ui.helpers";

export interface HelpSearchResultsPopoverProps {
  readonly results: HelpSearchResult;
  readonly onSelectCalculation: (calculationId: HelpCalculationId) => void;
  readonly onSelectSection: (sectionId: HelpSectionId) => void;
  readonly onOpenCalculationsIndex: () => void;
}

function HighlightedText({
  text,
  query,
}: {
  readonly text: string;
  readonly query: string;
}) {
  const segments = splitHighlightSegments(text, query);
  return (
    <>
      {segments.map((segment, index) =>
        segment.highlighted ? (
          <mark
            key={`${index}-${segment.text}`}
            className="rounded-xs bg-action-soft px-0.5 text-brand"
          >
            {segment.text}
          </mark>
        ) : (
          <span key={`${index}-${segment.text}`}>{segment.text}</span>
        ),
      )}
    </>
  );
}

export function HelpSearchResultsPopover({
  results,
  onSelectCalculation,
  onSelectSection,
  onOpenCalculationsIndex,
}: HelpSearchResultsPopoverProps) {
  return (
    <div
      role="region"
      aria-label="Resultados de búsqueda"
      className="absolute right-0 top-full z-30 mt-2 max-h-[420px] w-full overflow-y-auto rounded-overlay border border-border bg-surface p-2 shadow-overlay sm:w-[440px]"
    >
      {results.totalMatches === 0 ? (
        <div className="space-y-2 px-3 py-4 text-center">
          <p className="text-[13px] text-ink-secondary">
            No se encontraron resultados para «{results.query}».
          </p>
          <button
            type="button"
            onClick={onOpenCalculationsIndex}
            className="text-xs font-medium text-action hover:underline cursor-pointer"
          >
            Explorar índice de los {HELP_CALCULATIONS.length} cálculos →
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {results.calculations.length > 0 && (
            <div className="space-y-1">
              <p className="px-2.5 pt-1 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                Cálculos técnicos
              </p>
              {results.calculations.map(({ calculation }) => (
                <button
                  key={calculation.id}
                  type="button"
                  onClick={() => onSelectCalculation(calculation.id)}
                  className="flex w-full items-center justify-between gap-3 rounded-control bg-canvas/70 px-2.5 py-2 text-left transition-colors hover:bg-brand-soft/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40 cursor-pointer"
                >
                  <span className="flex min-w-0 items-start gap-2.5">
                    <Calculator
                      className="mt-0.5 h-4 w-4 shrink-0 text-brand"
                      aria-hidden="true"
                    />
                    <span className="text-[13px] font-medium leading-5 text-ink-primary">
                      <HighlightedText
                        text={calculation.title}
                        query={results.query}
                      />
                    </span>
                  </span>
                  <span className="shrink-0 text-xs font-medium text-action">
                    Abrir ventana técnica →
                  </span>
                </button>
              ))}
            </div>
          )}

          {results.sections.length > 0 && (
            <div className="space-y-1 border-t border-border pt-2 first:border-t-0 first:pt-0">
              <p className="px-2.5 pt-1 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                Secciones y campos
              </p>
              {results.sections.map(({ section, matchContext }) => (
                <button
                  key={section.id}
                  type="button"
                  onClick={() => onSelectSection(section.id)}
                  className="flex w-full items-start gap-2.5 rounded-control px-2.5 py-2 text-left transition-colors hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40 cursor-pointer"
                >
                  <BookOpen
                    className="mt-0.5 h-4 w-4 shrink-0 text-ink-muted"
                    aria-hidden="true"
                  />
                  <span className="min-w-0 text-[13px] leading-5 text-ink-primary">
                    <span className="font-medium">{section.shortLabel}</span>
                    <span className="mx-1.5 text-ink-muted">→</span>
                    <span className="text-ink-secondary">
                      <HighlightedText
                        text={matchContext}
                        query={results.query}
                      />
                    </span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
