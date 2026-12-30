import { Search } from "lucide-react";
import type {
  BucketAssetItemDto,
  BulkAssignBucketsInput,
} from "@/shared/contracts/buckets.contract";
import type { ListCatalogOptionsResponseDto } from "@/shared/contracts/catalog-options.contract";
import { DrawerShell } from "@/ui/components/DrawerShell";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { Button } from "@/ui/components/ui/button";
import { Input } from "@/ui/components/ui/input";
import { BulkAssignAssetCard } from "@/ui/features/buckets/BulkAssignAssetCard";
import {
  type BulkAssignFilter,
  getAssetCompositeKey,
  useBulkAssignBuckets,
} from "@/ui/features/buckets/useBulkAssignBuckets";
import { cn } from "@/ui/lib/utils";

export type { BulkAssignFilter } from "@/ui/features/buckets/useBulkAssignBuckets";

const FORM_ID = "bulk-assign-buckets-form";

export interface BulkAssignBucketsDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  assets: readonly BucketAssetItemDto[];
  catalogOptions?: ListCatalogOptionsResponseDto | undefined;
  initialFilter?: BulkAssignFilter;
  onSubmit: (input: BulkAssignBucketsInput) => Promise<void> | void;
  isSubmitting?: boolean;
  submitError?: string | null;
}

export function BulkAssignBucketsDrawer({
  open,
  onOpenChange,
  assets,
  catalogOptions,
  initialFilter = "all",
  onSubmit,
  isSubmitting = false,
  submitError = null,
}: BulkAssignBucketsDrawerProps) {
  const controller = useBulkAssignBuckets({
    open,
    assets,
    initialFilter,
    onSubmit,
  });

  function handleOpenChange(nextOpen: boolean) {
    if (isSubmitting && !nextOpen) {
      return;
    }
    onOpenChange(nextOpen);
  }

  const pendingLabel =
    controller.pendingCount === 0
      ? "Sin cambios pendientes"
      : controller.pendingCount === 1
        ? "1 cambio pendiente"
        : `${controller.pendingCount} cambios pendientes`;

  const filterPills: readonly { value: BulkAssignFilter; label: string }[] = [
    { value: "all", label: `Todos (${controller.counts.all})` },
    {
      value: "unassigned",
      label: `Sin asignar (${controller.counts.unassigned})`,
    },
    { value: "accounts", label: `Cuentas (${controller.counts.accounts})` },
    { value: "vehicles", label: `Vehículos (${controller.counts.vehicles})` },
  ];

  return (
    <DrawerShell
      open={open}
      onOpenChange={handleOpenChange}
      title="Asignar cubos y nivel KID"
      description="Clasifica tus cuentas y vehículos en un cubo patrimonial e indica su nivel de riesgo KID (0 = liquidez sin riesgo de mercado, 1–7 escala PRIIPs)."
      contentClassName="sm:max-w-[540px]"
      footer={
        <div className="flex w-full items-center justify-between gap-3">
          <span className="text-xs font-medium tabular-nums text-ink-secondary">
            {pendingLabel}
          </span>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              disabled={isSubmitting}
              onClick={() => handleOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              form={FORM_ID}
              disabled={isSubmitting || controller.pendingCount === 0}
            >
              {isSubmitting ? "Guardando..." : "Guardar asignaciones"}
            </Button>
          </div>
        </div>
      }
    >
      <form
        id={FORM_ID}
        noValidate
        onSubmit={(event) => {
          void controller.handleFormSubmit(event);
        }}
        className="space-y-4"
      >
        {submitError !== null && submitError.length > 0 && (
          <InlineBanner variant="error" message={submitError} />
        )}

        {controller.formError !== null && controller.formError.length > 0 && (
          <InlineBanner variant="error" message={controller.formError} />
        )}

        <div
          role="group"
          aria-label="Filtrar activos"
          className="flex flex-wrap items-center gap-1.5"
        >
          {filterPills.map((pill) => {
            const isSelected = controller.filter === pill.value;
            return (
              <button
                key={pill.value}
                type="button"
                aria-pressed={isSelected}
                onClick={() => controller.setFilter(pill.value)}
                className={cn(
                  "cursor-pointer rounded-full px-3 py-1 text-xs font-medium tabular-nums transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/30",
                  isSelected
                    ? "bg-brand-soft text-brand"
                    : "border border-border bg-surface text-ink-secondary hover:bg-surface-hover hover:text-ink-primary",
                )}
              >
                {pill.label}
              </button>
            );
          })}
        </div>

        <div className="relative">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
          />
          <Input
            type="search"
            value={controller.search}
            onChange={(event) => controller.setSearch(event.target.value)}
            placeholder="Buscar cuenta o vehículo..."
            aria-label="Buscar cuenta o vehículo"
            className="pl-9"
          />
        </div>

        {controller.filteredAssets.length === 0 ? (
          <div className="rounded-card border border-border bg-canvas px-4 py-8 text-center text-xs text-ink-muted">
            No hay cuentas ni vehículos que coincidan con el filtro actual.
          </div>
        ) : (
          <div className="space-y-3">
            {controller.filteredAssets.map((asset) => {
              const compositeKey = getAssetCompositeKey(asset);
              const current = controller.draft[compositeKey] ?? {
                bucketKey: asset.bucketKey,
                kidRiskLevel: asset.kidRiskLevel,
              };
              return (
                <BulkAssignAssetCard
                  key={compositeKey}
                  asset={asset}
                  catalogOptions={catalogOptions}
                  compositeKey={compositeKey}
                  current={current}
                  isSubmitting={isSubmitting}
                  onChangeBucket={(bucketKey) =>
                    controller.updateAssetBucket(asset, bucketKey)
                  }
                  onChangeKid={(kid) => controller.updateAssetKid(asset, kid)}
                />
              );
            })}
          </div>
        )}
      </form>
    </DrawerShell>
  );
}
