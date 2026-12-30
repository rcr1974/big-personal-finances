import { ConfirmDialog } from "@/ui/components/ConfirmDialog";
import { DrawerShell } from "@/ui/components/DrawerShell";
import { Button } from "@/ui/components/ui/button";
import { useXRayCompositionEditor } from "./useXRayCompositionEditor";
import type { XRayCompositionEditorDrawerProps } from "./xray-editor.types";
import { XRayEditorDrawerHeader } from "./XRayEditorDrawerHeader";
import { XRayHoldingsEditorTab } from "./XRayHoldingsEditorTab";
import { XRaySectorsAndAllocationTab } from "./XRaySectorsAndAllocationTab";

export function XRayCompositionEditorDrawer(
  props: XRayCompositionEditorDrawerProps,
) {
  const { open, onOpenChange, instrumentName, yahooTicker } = props;
  const editor = useXRayCompositionEditor(props);

  const hasTicker = yahooTicker !== null && yahooTicker.trim().length > 0;
  const errorMessage = editor.validationError ?? editor.actionError;
  const isBusy =
    editor.isSaving || editor.isMergingYahoo || editor.isResettingYahoo;

  const footer = (
    <div className="flex w-full flex-wrap items-center justify-between gap-3">
      <div>
        {hasTicker && (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => editor.setIsResetConfirmOpen(true)}
            className="text-[13px] font-medium text-negative transition-opacity hover:underline disabled:opacity-50 cursor-pointer"
          >
            Restablecer a datos de Yahoo
          </button>
        )}
      </div>
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="secondary"
          disabled={isBusy}
          onClick={() => onOpenChange(false)}
        >
          Cancelar
        </Button>
        <Button
          type="button"
          disabled={isBusy}
          onClick={() => void editor.handleSave()}
        >
          {editor.isSaving ? "Guardando..." : "Guardar composición"}
        </Button>
      </div>
    </div>
  );

  return (
    <>
      <DrawerShell
        open={open}
        onOpenChange={onOpenChange}
        title="Editar composición (X-Ray)"
        contentClassName="w-full sm:max-w-[640px]"
        footer={footer}
      >
        <div className="space-y-4">
          <XRayEditorDrawerHeader
            instrumentName={instrumentName}
            yahooTicker={yahooTicker}
            coverageStatus={editor.draft.coverageStatus}
            holdingsCount={editor.draft.rows.length}
            activeTab={editor.activeTab}
            isBusy={isBusy}
            isMergingYahoo={editor.isMergingYahoo}
            errorMessage={errorMessage}
            hasHoldingsOverflow={editor.metrics.hasHoldingsOverflow}
            onMergeFromYahoo={() => void editor.handleMergeFromYahoo()}
            onSelectTab={editor.setActiveTab}
          />

          {editor.activeTab === "holdings" ? (
            <XRayHoldingsEditorTab
              rows={editor.draft.rows}
              metrics={editor.metrics}
              rowErrors={editor.rowErrors}
              knownHoldings={editor.knownHoldings}
              isQuickPasteOpen={editor.isQuickPasteOpen}
              onToggleQuickPaste={() =>
                editor.setIsQuickPasteOpen((prev) => !prev)
              }
              onApplyQuickPaste={editor.applyQuickPaste}
              onApplySingleAsset100={editor.applySingleAsset100}
              onAddRow={editor.addRow}
              onChangeField={editor.updateRowField}
              onSelectKnown={editor.selectKnownHolding}
              onRestoreYahoo={editor.restoreRowToYahoo}
              onRemoveRow={editor.removeRow}
            />
          ) : (
            <XRaySectorsAndAllocationTab
              allocation={editor.draft.allocation}
              sectors={editor.draft.sectors}
              metrics={editor.metrics}
              onChangeAllocation={editor.updateAllocationField}
              onChangeSector={editor.updateSectorField}
              onClearSectors={editor.clearSectors}
            />
          )}
        </div>
      </DrawerShell>

      <ConfirmDialog
        open={editor.isResetConfirmOpen}
        onOpenChange={editor.setIsResetConfirmOpen}
        title="Restablecer composición a Yahoo"
        description="Se descartarán todas las posiciones, sectores y ajustes manuales de este activo para restaurar únicamente los datos publicados por Yahoo Finance."
        confirmLabel="Restablecer a Yahoo"
        variant="destructive"
        isLoading={editor.isResettingYahoo}
        onConfirm={editor.handleResetToYahoo}
      />
    </>
  );
}
