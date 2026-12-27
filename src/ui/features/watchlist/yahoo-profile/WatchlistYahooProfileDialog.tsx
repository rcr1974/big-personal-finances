import { Info, SearchX } from "lucide-react";
import type { ProfileEnrichFieldKey } from "@/shared/contracts/enums.contract";
import type {
  WatchlistProfileCurrentValues,
  WatchlistProfileProposedPatchDto,
} from "@/shared/contracts/profile-enrichment.contract";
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
import { useWatchlistYahooProfileDialog } from "@/ui/features/watchlist/yahoo-profile/useWatchlistYahooProfileDialog";
import { WatchlistYahooProfileTable } from "@/ui/features/watchlist/yahoo-profile/WatchlistYahooProfileTable";

export interface WatchlistYahooProfileDialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly yahooTicker: string;
  readonly instrumentName: string;
  readonly instrumentId?: string | undefined;
  readonly currentValues?: WatchlistProfileCurrentValues | undefined;
  readonly onApplySelected: (
    selectedKeys: ReadonlySet<ProfileEnrichFieldKey>,
    proposedPatch: WatchlistProfileProposedPatchDto,
  ) => Promise<void> | void;
}

function WatchlistYahooProfileControlsBar({
  availableCount,
  totalCount,
  selectedCount,
  disabled,
  onSelectOnlyEmpty,
  onSelectAllAvailable,
  onClearSelection,
}: {
  readonly availableCount: number;
  readonly totalCount: number;
  readonly selectedCount: number;
  readonly disabled: boolean;
  readonly onSelectOnlyEmpty: () => void;
  readonly onSelectAllAvailable: () => void;
  readonly onClearSelection: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
      <p className="text-ink-secondary tabular-nums">
        {availableCount} de {totalCount} campos disponibles · {selectedCount}{" "}
        {selectedCount === 1 ? "seleccionado" : "seleccionados"}
      </p>

      <div className="flex flex-wrap items-center gap-3 text-xs font-medium">
        <button
          type="button"
          disabled={disabled}
          onClick={onSelectOnlyEmpty}
          className="cursor-pointer text-action hover:underline disabled:cursor-not-allowed disabled:opacity-50"
        >
          Solo vacíos
        </button>
        <span aria-hidden="true" className="text-border-strong">
          ·
        </span>
        <button
          type="button"
          disabled={disabled}
          onClick={onSelectAllAvailable}
          className="cursor-pointer text-action hover:underline disabled:cursor-not-allowed disabled:opacity-50"
        >
          Marcar disponibles
        </button>
        <span aria-hidden="true" className="text-border-strong">
          ·
        </span>
        <button
          type="button"
          disabled={disabled}
          onClick={onClearSelection}
          className="cursor-pointer text-ink-secondary hover:text-ink-primary hover:underline disabled:cursor-not-allowed disabled:opacity-50"
        >
          Desmarcar
        </button>
      </div>
    </div>
  );
}

type WatchlistYahooProfileController = ReturnType<
  typeof useWatchlistYahooProfileDialog
>;

function WatchlistYahooProfileBody({
  controller,
}: {
  readonly controller: WatchlistYahooProfileController;
}) {
  const { preview, isLoading, errorMessage, selectedCount, isApplying } =
    controller;

  if (isLoading) {
    return (
      <div role="status" aria-label="Consultando datos en Yahoo Finance">
        <TableSkeleton rows={6} columns={4} />
      </div>
    );
  }
  if (errorMessage !== null) {
    return (
      <InlineBanner
        variant="error"
        title="No se pudo consultar Yahoo Finance"
        message={errorMessage}
        onRetry={controller.retry}
      />
    );
  }
  if (preview === null) {
    return null;
  }
  if (preview.availableCount === 0) {
    return (
      <EmptyState
        icon={<SearchX className="h-5 w-5" />}
        title="Yahoo no tiene metadatos disponibles para este ticker"
        description="No se encontraron datos de gestora, categoría, TER, patrimonio, dividendo ni descripción para este símbolo. Puedes completar la ficha manualmente."
      />
    );
  }

  return (
    <>
      <div
        role="status"
        className="flex items-start gap-2.5 rounded-card border border-border bg-surface-subtle/60 px-4 py-3 text-[13px] leading-5 text-ink-secondary"
      >
        <Info
          className="mt-0.5 h-4 w-4 shrink-0 text-ink-muted"
          aria-hidden="true"
        />
        <p>
          Solo se premarcan los campos vacíos. Los campos con datos manuales
          aparecen desmarcados para evitar sobrescrituras accidentales.
        </p>
      </div>

      {controller.applyError !== null && (
        <InlineBanner variant="error" message={controller.applyError} />
      )}

      <WatchlistYahooProfileControlsBar
        availableCount={preview.availableCount}
        totalCount={preview.totalCount}
        selectedCount={selectedCount}
        disabled={isApplying}
        onSelectOnlyEmpty={controller.selectOnlyEmpty}
        onSelectAllAvailable={controller.selectAllAvailable}
        onClearSelection={controller.clearSelection}
      />

      <WatchlistYahooProfileTable
        fields={preview.fields}
        selectedKeys={controller.selectedKeys}
        disabled={isApplying}
        onToggleField={controller.toggleField}
      />
    </>
  );
}

export function WatchlistYahooProfileDialog({
  open,
  onOpenChange,
  yahooTicker,
  instrumentName,
  instrumentId,
  currentValues,
  onApplySelected,
}: WatchlistYahooProfileDialogProps) {
  const controller = useWatchlistYahooProfileDialog({
    open,
    yahooTicker,
    instrumentId,
    currentValues,
    onApplySelected,
    onClose: () => onOpenChange(false),
  });

  const { preview, isLoading, selectedCount, isApplying } = controller;
  const displayTicker = preview?.yahooTicker ?? yahooTicker.trim().toUpperCase();
  const displayName = instrumentName.trim() || preview?.shortName || displayTicker;

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (isApplying && !nextOpen) {
          return;
        }
        onOpenChange(nextOpen);
      }}
    >
      <DialogContent className="flex max-h-[90vh] max-w-3xl flex-col gap-0 overflow-hidden p-0">
        <DialogHeader className="border-b border-border px-6 py-5">
          <DialogTitle>Completar ficha desde Yahoo</DialogTitle>
          <DialogDescription className="flex flex-wrap items-center gap-2 pt-0.5">
            {displayTicker.length > 0 && (
              <span className="inline-flex items-center rounded-sm bg-surface-subtle px-2 py-0.5 font-mono text-xs font-semibold text-ink-primary">
                {displayTicker}
              </span>
            )}
            <span>· {displayName}</span>
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-5">
          <WatchlistYahooProfileBody controller={controller} />
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-surface px-6 py-4">
          <p className="text-xs text-ink-muted">
            Las notas personales, etiquetas y enlaces no se modifican.
          </p>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              disabled={isApplying}
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              disabled={isLoading || isApplying || selectedCount === 0}
              onClick={() => {
                void controller.handleConfirmApply();
              }}
              className="bg-brand text-white hover:bg-brand-hover"
            >
              {isApplying
                ? "Aplicando..."
                : `Aplicar ${selectedCount} ${selectedCount === 1 ? "campo seleccionado" : "campos seleccionados"}`}
            </Button>
          </div>
        </footer>
      </DialogContent>
    </Dialog>
  );
}
