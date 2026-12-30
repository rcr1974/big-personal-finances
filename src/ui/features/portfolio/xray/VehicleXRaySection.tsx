import { ChevronDown, ChevronRight, ChevronUp, RefreshCw } from "lucide-react";
import { MAX_XRAY_HOLDINGS } from "@/shared/contracts/xray.contract";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { XRayHoldingsQuickPastePanel } from "@/ui/components/domain/historical/xray/editor/XRayHoldingsQuickPastePanel";
import { XRaySectorsAndAllocationTab } from "@/ui/components/domain/historical/xray/editor/XRaySectorsAndAllocationTab";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import type { useVehicleDrawerXRay } from "./useVehicleDrawerXRay";
import {
  buildDrawerXRaySummaryPill,
  countFilledSectors,
} from "./vehicle-xray.helpers";
import { VehicleXRayCompactRow } from "./VehicleXRayCompactRow";
import { VehicleXRayInlineAddRow } from "./VehicleXRayInlineAddRow";

export interface VehicleXRaySectionProps {
  readonly controller: ReturnType<typeof useVehicleDrawerXRay>;
  readonly yahooTicker: string;
  readonly vehicleName: string;
  readonly vehicleType: string;
  readonly isSubmitting: boolean;
}

interface ActionBarProps {
  readonly hasTicker: boolean;
  readonly isPreviewing: boolean;
  readonly isSubmitting: boolean;
  readonly showSingleAssetShortcut: boolean;
  readonly onFetchYahoo: () => void;
  readonly onToggleQuickPaste: () => void;
  readonly onApplySingleAsset100: () => void;
}

function VehicleXRayActionBar({
  hasTicker,
  isPreviewing,
  isSubmitting,
  showSingleAssetShortcut,
  onFetchYahoo,
  onToggleQuickPaste,
  onApplySingleAsset100,
}: ActionBarProps) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        type="button"
        variant="secondary"
        size="sm"
        disabled={!hasTicker || isPreviewing || isSubmitting}
        onClick={onFetchYahoo}
      >
        <RefreshCw
          className={`h-3.5 w-3.5 ${isPreviewing ? "animate-spin" : ""}`}
        />
        {isPreviewing ? "Consultando..." : "Obtener de Yahoo"}
      </Button>

      <Button
        type="button"
        variant="ghost"
        size="sm"
        disabled={isSubmitting}
        onClick={onToggleQuickPaste}
      >
        Pegado rápido
      </Button>

      {showSingleAssetShortcut && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={isSubmitting}
          onClick={onApplySingleAsset100}
          className="text-brand hover:text-brand"
        >
          100% este valor
        </Button>
      )}
    </div>
  );
}

function VehicleXRaySectorsAccordion({
  controller,
}: {
  readonly controller: ReturnType<typeof useVehicleDrawerXRay>;
}) {
  const filledSectorsCount = countFilledSectors(controller.draft);
  const hasSecondaryOverflow =
    controller.metrics.hasSectorsOverflow ||
    controller.metrics.hasAllocationOverflow;

  return (
    <div className="border-t border-border pt-2.5">
      <button
        type="button"
        aria-expanded={controller.panels.sectorsOpen}
        onClick={controller.toggleSectors}
        className="flex w-full cursor-pointer items-center gap-1.5 text-left text-[12px] font-medium text-ink-secondary transition-colors hover:text-ink-primary"
      >
        {controller.panels.sectorsOpen ? (
          <ChevronDown className="h-3.5 w-3.5 shrink-0" />
        ) : (
          <ChevronRight className="h-3.5 w-3.5 shrink-0" />
        )}
        <span>
          Sectores y reparto de activos (opcional)
          {filledSectorsCount > 0
            ? ` — ${filledSectorsCount} sectores precargados`
            : ""}
        </span>
        {hasSecondaryOverflow && (
          <Badge variant="negative" className="ml-auto tabular-nums">
            &gt; 100%
          </Badge>
        )}
      </button>

      {controller.panels.sectorsOpen && (
        <div className="mt-3">
          <XRaySectorsAndAllocationTab
            allocation={controller.draft.allocation}
            sectors={controller.draft.sectors}
            metrics={controller.metrics}
            onChangeAllocation={controller.updateAllocationField}
            onChangeSector={controller.updateSectorField}
            onClearSectors={controller.clearSectors}
          />
        </div>
      )}
    </div>
  );
}

export function VehicleXRaySection({
  controller,
  yahooTicker,
  vehicleName,
  vehicleType,
  isSubmitting,
}: VehicleXRaySectionProps) {
  const { draft, metrics, panels, feedback, inlineInput } = controller;
  const summaryPill = buildDrawerXRaySummaryPill(
    draft.rows.length,
    metrics.totalHoldingsWeightBps,
  );
  const errorMessage = feedback.validationError ?? feedback.previewError;
  const showSingleAssetShortcut =
    vehicleName.trim().length > 0 &&
    (vehicleType === "stock" || draft.rows.length === 0);

  return (
    <div className="rounded-card border border-border bg-surface-subtle/30 p-4">
      <button
        type="button"
        aria-expanded={panels.sectionOpen}
        onClick={controller.toggleSection}
        className="flex w-full cursor-pointer items-center justify-between gap-2 text-left"
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[13px] font-semibold text-ink-primary">
            Composición y posiciones (X-Ray)
          </span>
          <Badge
            variant={draft.rows.length > 0 ? "brand" : "neutral"}
            className="tabular-nums"
          >
            {summaryPill}
          </Badge>
        </div>
        {panels.sectionOpen ? (
          <ChevronUp className="h-4 w-4 shrink-0 text-ink-muted" />
        ) : (
          <ChevronDown className="h-4 w-4 shrink-0 text-ink-muted" />
        )}
      </button>

      {panels.sectionOpen && (
        <div className="mt-3 space-y-3">
          <VehicleXRayActionBar
            hasTicker={yahooTicker.trim().length > 0}
            isPreviewing={controller.isPreviewing}
            isSubmitting={isSubmitting}
            showSingleAssetShortcut={showSingleAssetShortcut}
            onFetchYahoo={() => void controller.handleFetchFromYahoo()}
            onToggleQuickPaste={controller.toggleQuickPaste}
            onApplySingleAsset100={controller.handleApplySingleAsset100}
          />

          <p className="text-[12px] leading-relaxed text-ink-secondary">
            {feedback.previewNote ??
              `Opcional. Precarga desde Yahoo Finance o añade posiciones manualmente (hasta ${MAX_XRAY_HOLDINGS}).`}
          </p>

          {errorMessage !== null && (
            <InlineBanner variant="error" message={errorMessage} />
          )}

          {metrics.hasHoldingsOverflow && errorMessage === null && (
            <InlineBanner
              variant="warning"
              message="La suma de pesos supera el 100,00%. Ajusta los porcentajes antes de guardar."
            />
          )}

          {panels.quickPasteOpen && (
            <XRayHoldingsQuickPastePanel
              onApply={controller.handleApplyQuickPaste}
              onCancel={controller.closeQuickPaste}
            />
          )}

          {draft.rows.length > 0 && (
            <div className="rounded-control border border-border bg-surface px-3 py-1">
              {draft.rows.map((row) => (
                <VehicleXRayCompactRow
                  key={row.localId}
                  row={row}
                  error={feedback.rowErrors[row.localId]}
                  disabled={isSubmitting}
                  onChangeField={controller.updateRowField}
                  onRestoreYahoo={controller.restoreRowToYahoo}
                  onRemove={controller.removeRow}
                />
              ))}
            </div>
          )}

          <VehicleXRayInlineAddRow
            name={inlineInput.name}
            symbol={inlineInput.symbol}
            weight={inlineInput.weight}
            error={inlineInput.error}
            disabled={isSubmitting}
            canAddMore={draft.rows.length < MAX_XRAY_HOLDINGS}
            knownHoldings={controller.knownHoldings}
            onChangeName={(name) => controller.updateInlineInput({ name })}
            onChangeSymbol={(symbol) => controller.updateInlineInput({ symbol })}
            onChangeWeight={(weight) => controller.updateInlineInput({ weight })}
            onSelectKnown={controller.selectInlineKnown}
            onAdd={controller.handleAddInlineRow}
          />

          <VehicleXRaySectorsAccordion controller={controller} />
        </div>
      )}
    </div>
  );
}
