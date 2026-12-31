import type { ListCatalogOptionsResponseDto } from "@/shared/contracts/catalog-options.contract";
import type { PortfolioPositionDto } from "@/shared/contracts/portfolio.contract";
import type { VehicleDto } from "@/shared/contracts/vehicles.contract";
import { formatYearMonthLong } from "@/shared/formatters";
import { ConfirmDialog } from "@/ui/components/ConfirmDialog";
import { ArchivedDuplicateConfirmDialog } from "@/ui/features/portfolio/ArchivedDuplicateConfirmDialog";
import type { useVehicleDetailActions } from "@/ui/features/portfolio/useVehicleDetailActions";
import { ValuationDrawer } from "@/ui/features/portfolio/ValuationDrawer";
import { VehicleDrawer } from "@/ui/features/portfolio/VehicleDrawer";

export interface VehicleDetailDialogsHostProps {
  readonly vehicle: VehicleDto | null;
  readonly position: PortfolioPositionDto | undefined;
  readonly asOfMonth: string | undefined;
  readonly catalogOptions: ListCatalogOptionsResponseDto | undefined;
  readonly actions: ReturnType<typeof useVehicleDetailActions>;
}

export function VehicleDetailDialogsHost({
  vehicle,
  position,
  asOfMonth,
  catalogOptions,
  actions,
}: VehicleDetailDialogsHostProps) {
  return (
    <>
      <ValuationDrawer
        open={actions.valuationDrawerOpen}
        onOpenChange={actions.handleValuationDrawerOpenChange}
        vehicle={vehicle}
        initialValuation={actions.editingValuation}
        {...(position !== undefined
          ? {
              netContributedCents: position.netContributedCents,
              currentValueCents: position.currentValueCents,
            }
          : {})}
        {...(asOfMonth !== undefined ? { defaultYearMonth: asOfMonth } : {})}
        onSubmit={actions.handleValuationSubmit}
        isSubmitting={actions.isSavingValuation}
        submitError={actions.valuationError}
      />

      <VehicleDrawer
        open={actions.vehicleDrawerOpen}
        onOpenChange={actions.handleVehicleDrawerOpenChange}
        vehicle={vehicle}
        catalogOptions={catalogOptions}
        onSubmit={actions.handleVehicleSubmit}
        isSubmitting={actions.isUpdatingVehicle}
        submitError={actions.vehicleDrawerError}
      />

      <ArchivedDuplicateConfirmDialog
        prompt={actions.archivedDuplicatePrompt}
        isLoading={actions.isUpdatingVehicle}
        onCancel={actions.clearArchivedDuplicatePrompt}
        onConfirm={actions.handleConfirmArchivedDuplicate}
      />

      <ConfirmDialog
        open={actions.deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            actions.setDeleteTarget(null);
          }
        }}
        title={
          actions.deleteTarget !== null
            ? `¿Eliminar valoración de ${formatYearMonthLong(actions.deleteTarget.yearMonth)}?`
            : "Eliminar valoración"
        }
        description="El mes pasará a calcularse automáticamente por arrastre desde la valoración anterior (o el valor inicial del vehículo)."
        confirmLabel="Eliminar valoración"
        variant="destructive"
        isLoading={actions.isDeletingValuation}
        onConfirm={actions.handleConfirmDeleteValuation}
      />
    </>
  );
}
