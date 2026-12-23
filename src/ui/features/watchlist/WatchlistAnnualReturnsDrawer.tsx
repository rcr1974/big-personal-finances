import type { UpsertAnnualReturnsInput } from "@/shared/contracts/instruments.contract";
import type { WatchlistInstrumentDto } from "@/shared/contracts/watchlist.contract";
import { DrawerShell } from "@/ui/components/DrawerShell";
import { InlineBanner } from "@/ui/components/InlineBanner";
import {
  type AnnualReturnEntry,
  AnnualReturnsEditorForm,
} from "@/ui/components/domain/historical/AnnualReturnsEditorForm";
import { Button } from "@/ui/components/ui/button";

const FORM_ID = "watchlist-annual-returns-form";

export type WatchlistAnnualReturnEntry = AnnualReturnEntry;

export interface WatchlistAnnualReturnsDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  instrument: WatchlistInstrumentDto | null;
  existingEntries: readonly WatchlistAnnualReturnEntry[];
  isLoadingHistory?: boolean;
  historyError?: string | null;
  onRetryHistory?: () => void;
  onSubmit: (input: UpsertAnnualReturnsInput) => Promise<void> | void;
  isSubmitting?: boolean;
  submitError?: string | null;
}

export function WatchlistAnnualReturnsDrawer({
  open,
  onOpenChange,
  instrument,
  existingEntries,
  isLoadingHistory = false,
  historyError = null,
  onRetryHistory,
  onSubmit,
  isSubmitting = false,
  submitError = null,
}: WatchlistAnnualReturnsDrawerProps) {
  function handleOpenChange(nextOpen: boolean) {
    if (isSubmitting && !nextOpen) {
      return;
    }
    onOpenChange(nextOpen);
  }

  const canSubmit =
    !isSubmitting && !isLoadingHistory && historyError === null;

  return (
    <DrawerShell
      open={open}
      onOpenChange={handleOpenChange}
      title={
        instrument !== null
          ? `Rentabilidades anuales · ${instrument.name}`
          : "Rentabilidades anuales"
      }
      description="Edita, añade o elimina rentabilidades anuales explícitas en EUR (acumulación)."
      footer={
        <>
          <Button
            type="button"
            variant="secondary"
            disabled={isSubmitting}
            onClick={() => handleOpenChange(false)}
          >
            Cancelar
          </Button>
          <Button type="submit" form={FORM_ID} disabled={!canSubmit}>
            {isSubmitting ? "Guardando..." : "Guardar cambios"}
          </Button>
        </>
      }
    >
      {historyError !== null ? (
        <InlineBanner
          variant="error"
          title="No se pudo cargar el histórico anual"
          message={historyError}
          {...(onRetryHistory !== undefined
            ? { onRetry: onRetryHistory }
            : {})}
        />
      ) : (
        <div className="space-y-4">
          {submitError !== null && submitError.length > 0 && (
            <InlineBanner variant="error" message={submitError} />
          )}

          <AnnualReturnsEditorForm
            formId={FORM_ID}
            open={open}
            existingEntries={existingEntries}
            isLoadingHistory={isLoadingHistory}
            isSubmitting={isSubmitting}
            onSubmit={onSubmit}
          />
        </div>
      )}
    </DrawerShell>
  );
}
