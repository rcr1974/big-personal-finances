import { Info, PieChart } from "lucide-react";
import type { SuggestedMonthlyCloseValuationDto } from "@/shared/contracts/monthly-close.contract";
import { formatYearMonthLong } from "@/shared/formatters";
import { EmptyState } from "@/ui/components/EmptyState";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { TableSkeleton } from "@/ui/components/TableSkeleton";
import { Button } from "@/ui/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/ui/components/ui/dialog";
import {
  MonthlyCloseYahooEligibleTable,
  MonthlyCloseYahooExcludedList,
} from "@/ui/features/monthly-close/yahoo-suggest/MonthlyCloseYahooSuggestSections";
import { useMonthlyCloseYahooSuggestDialog } from "@/ui/features/monthly-close/yahoo-suggest/useMonthlyCloseYahooSuggestDialog";

export interface MonthlyCloseYahooSuggestDialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly yearMonth: string;
  readonly onApplySuggestions: (
    suggestions: readonly SuggestedMonthlyCloseValuationDto[],
  ) => void;
}

export function MonthlyCloseYahooSuggestDialog({
  open,
  onOpenChange,
  yearMonth,
  onApplySuggestions,
}: MonthlyCloseYahooSuggestDialogProps) {
  const controller = useMonthlyCloseYahooSuggestDialog({ open, yearMonth });
  const { data, isLoading, errorMessage, selectedCount } = controller;

  function handleApply() {
    if (selectedCount === 0) {
      return;
    }
    onApplySuggestions(controller.selectedSuggestions);
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] max-w-3xl flex-col gap-0 overflow-hidden p-0">
        <DialogHeader className="border-b border-border px-6 py-5">
          <DialogTitle>Sugerir valoraciones desde Yahoo</DialogTitle>
          <DialogDescription>
            {formatYearMonthLong(yearMonth)} · Precio de cierre real (close) del
            último día hábil en EUR
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {isLoading ? (
            <div role="status" aria-label="Consultando cierres en Yahoo Finance">
              <TableSkeleton rows={4} columns={5} />
            </div>
          ) : errorMessage !== null ? (
            <InlineBanner
              variant="error"
              title="No se pudieron obtener sugerencias desde Yahoo"
              message={errorMessage}
              onRetry={controller.retry}
            />
          ) : data === null ? null : (
            <>
              <div className="flex items-start gap-2.5 rounded-card border border-brand/15 bg-brand-soft/70 px-4 py-3 text-[13px] leading-5 text-brand">
                <Info
                  className="mt-0.5 h-4 w-4 shrink-0 text-brand"
                  aria-hidden="true"
                />
                <p>
                  Las cifras seleccionadas se cargarán únicamente como borrador
                  editable en el Paso 3. Podrás revisarlas y contrastarlas con
                  tu bróker antes de cerrar el mes.
                </p>
              </div>

              {data.isPartialMonth && (
                <InlineBanner
                  variant="warning"
                  message="El mes seleccionado corresponde al mes en curso: los cierres mostrados reflejan el último día hábil disponible hasta hoy."
                />
              )}

              {data.suggestions.length === 0 ? (
                <EmptyState
                  icon={<PieChart className="h-5 w-5" />}
                  title="Ningún vehículo es elegible para sugerencia en EUR"
                  description="Revisa los motivos de exclusión debajo o introduce las valoraciones manualmente en el Paso 3."
                />
              ) : (
                <MonthlyCloseYahooEligibleTable
                  suggestions={data.suggestions}
                  selectedIds={controller.selectedIds}
                  onToggleVehicle={controller.toggleVehicle}
                />
              )}

              {data.excluded.length > 0 && (
                <MonthlyCloseYahooExcludedList excluded={data.excluded} />
              )}
            </>
          )}
        </div>

        <footer className="space-y-3 border-t border-border bg-surface px-6 py-4">
          <p className="text-xs text-ink-muted">
            Ningún valor se guarda en base de datos hasta confirmar el cierre.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              disabled={isLoading || selectedCount === 0}
              onClick={handleApply}
              className="bg-brand text-white hover:bg-brand-hover"
            >
              Aplicar {selectedCount}{" "}
              {selectedCount === 1 ? "sugerencia" : "sugerencias"} al borrador
            </Button>
          </div>
        </footer>
      </DialogContent>
    </Dialog>
  );
}
