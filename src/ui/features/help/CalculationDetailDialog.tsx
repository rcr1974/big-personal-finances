import {
  HELP_CALCULATION_CATEGORY_LABELS,
  type HelpCalculationEntry,
  type HelpSectionId,
} from "@/shared/contracts/help.contract";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/ui/components/ui/dialog";
import { CalculationDetailDialogBody } from "@/ui/features/help/CalculationDetailDialogBody";
import { HELP_SECTIONS_BY_ID } from "@/ui/features/help/content/sections";

export interface CalculationDetailDialogProps {
  readonly calculation: HelpCalculationEntry | null;
  readonly onClose: () => void;
  readonly onSelectSection: (sectionId: HelpSectionId) => void;
  readonly onViewAllCalculations: () => void;
}

export function CalculationDetailDialog({
  calculation,
  onClose,
  onSelectSection,
  onViewAllCalculations,
}: CalculationDetailDialogProps) {
  return (
    <Dialog
      open={calculation !== null}
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
    >
      {calculation !== null && (
        <DialogContent className="flex max-h-[88vh] max-w-2xl flex-col gap-0 overflow-hidden p-0">
          <div className="shrink-0 border-b border-border px-6 pb-4 pt-6">
            <div className="mb-2.5 flex flex-wrap items-center gap-2 pr-6">
              <Badge variant="brand">
                {HELP_CALCULATION_CATEGORY_LABELS[calculation.category]}
              </Badge>
              <Badge variant="neutral">{calculation.precisionBadge}</Badge>
            </div>
            <DialogHeader>
              <DialogTitle className="text-xl leading-7">
                {calculation.title}
              </DialogTitle>
              <DialogDescription>{calculation.shortSummary}</DialogDescription>
            </DialogHeader>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            <CalculationDetailDialogBody calculation={calculation} />
          </div>

          <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-border bg-canvas/60 px-6 py-4">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-ink-muted">
                Secciones relacionadas:
              </span>
              {calculation.relatedSections.map((sectionId) => {
                const section = HELP_SECTIONS_BY_ID[sectionId];
                return (
                  <button
                    key={sectionId}
                    type="button"
                    onClick={() => onSelectSection(sectionId)}
                    className="rounded-sm border border-border bg-surface px-2 py-0.5 text-xs font-medium text-ink-primary transition-colors hover:border-border-strong hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40 cursor-pointer"
                  >
                    {section.shortLabel}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={onViewAllCalculations}
              >
                Ver todos los cálculos
              </Button>
              <Button type="button" size="sm" onClick={onClose}>
                Entendido
              </Button>
            </div>
          </div>
        </DialogContent>
      )}
    </Dialog>
  );
}
