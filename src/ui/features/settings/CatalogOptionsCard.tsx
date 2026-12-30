import { Info, Layers, Plus } from "lucide-react";
import {
  type CatalogOptionDto,
  type CatalogType,
  MAX_CATALOG_OPTIONS_PER_TYPE,
} from "@/shared/contracts/catalog-options.contract";
import { ConfirmDialog } from "@/ui/components/ConfirmDialog";
import { EmptyState } from "@/ui/components/EmptyState";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { Button } from "@/ui/components/ui/button";
import { Skeleton } from "@/ui/components/ui/skeleton";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/ui/components/ui/tabs";
import { CatalogOptionDialog } from "@/ui/features/settings/CatalogOptionDialog";
import { CatalogOptionRow } from "@/ui/features/settings/CatalogOptionRow";
import { useCatalogOptionsController } from "@/ui/features/settings/useCatalogOptionsController";
import { getSettingsErrorMessage } from "@/ui/features/settings/utils";

function CatalogLoadingSkeleton() {
  return (
    <div
      role="status"
      aria-label="Cargando catálogos de tipos"
      className="mt-5 space-y-3"
    >
      <Skeleton className="h-8 w-64" />
      <Skeleton className="h-14 w-full" />
      <Skeleton className="h-14 w-full" />
      <Skeleton className="h-14 w-full" />
    </div>
  );
}

interface CatalogListPanelProps {
  options: readonly CatalogOptionDto[];
  busyOptionId: string | null;
  showVehicleScopeNote: boolean;
  onCreate: () => void;
  onMove: (option: CatalogOptionDto, direction: "up" | "down") => void;
  onEdit: (option: CatalogOptionDto) => void;
  onToggleActive: (option: CatalogOptionDto) => void;
  onRequestDelete: (option: CatalogOptionDto) => void;
}

function CatalogListPanel({
  options,
  busyOptionId,
  showVehicleScopeNote,
  onCreate,
  onMove,
  onEdit,
  onToggleActive,
  onRequestDelete,
}: CatalogListPanelProps) {
  const activeCount = options.filter((item) => item.isActive).length;

  return (
    <div className="space-y-4">
      {showVehicleScopeNote && (
        <div className="flex items-start gap-2.5 rounded-control border border-border bg-surface-subtle px-3.5 py-2.5 text-xs leading-5 text-ink-secondary">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-action" />
          <p>
            Los tipos de vehículo aplican automáticamente a{" "}
            <span className="font-medium text-ink-primary">
              Cartera, Análisis histórico y Watchlist
            </span>
            . El tipo{" "}
            <span className="font-medium text-ink-primary">
              Índice de referencia
            </span>{" "}
            está reservado por el sistema para benchmarks.
          </p>
        </div>
      )}

      {options.length === 0 ? (
        <EmptyState
          icon={<Layers className="h-5 w-5" />}
          title="No hay tipos configurados"
          description="Crea tu primer tipo para habilitar los selectores de este catálogo."
          action={{ label: "Nuevo tipo", onClick: onCreate }}
          className="py-8 shadow-none"
        />
      ) : (
        <ul className="space-y-2">
          {options.map((option, index) => (
            <CatalogOptionRow
              key={option.id}
              option={option}
              isFirst={index === 0}
              isLast={index === options.length - 1}
              activeCount={activeCount}
              isBusy={busyOptionId === option.id}
              onMove={onMove}
              onEdit={onEdit}
              onToggleActive={onToggleActive}
              onRequestDelete={onRequestDelete}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

export function CatalogOptionsCard() {
  const ctrl = useCatalogOptionsController();

  return (
    <section className="rounded-card border border-border bg-surface p-6 shadow-card">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h2 className="font-display text-lg font-semibold tracking-tight text-ink-primary">
            Catálogos de tipos
          </h2>
          <p className="text-[13px] text-ink-secondary">
            Añade, renombra, reordena u oculta opciones para los selectores de
            cuentas y vehículos.
          </p>
        </div>

        {ctrl.catalogQuery.isSuccess && (
          <div className="flex items-center gap-3">
            <span className="text-xs font-medium text-ink-muted tabular-nums">
              {ctrl.currentOptions.length} / {MAX_CATALOG_OPTIONS_PER_TYPE}
            </span>
            <Button
              type="button"
              size="sm"
              disabled={!ctrl.canCreate}
              title={
                ctrl.canCreate
                  ? "Crear un nuevo tipo en este catálogo"
                  : `Has alcanzado el límite máximo de ${MAX_CATALOG_OPTIONS_PER_TYPE} tipos`
              }
              onClick={ctrl.openCreateDialog}
            >
              <Plus className="h-4 w-4" />
              Nuevo tipo
            </Button>
          </div>
        )}
      </div>

      {ctrl.catalogQuery.isPending && <CatalogLoadingSkeleton />}

      {ctrl.catalogQuery.isError && (
        <div className="mt-5">
          <InlineBanner
            variant="error"
            title="No se pudieron cargar los catálogos de tipos"
            message={getSettingsErrorMessage(
              ctrl.catalogQuery.error,
              "No se pudo conectar con la API de catálogos.",
            )}
            onRetry={() => {
              void ctrl.catalogQuery.refetch();
            }}
          />
        </div>
      )}

      {ctrl.catalogQuery.isSuccess && (
        <div className="mt-5 space-y-4">
          {ctrl.actionError !== null && (
            <InlineBanner variant="error" message={ctrl.actionError} />
          )}

          <Tabs
            value={ctrl.activeTab}
            onValueChange={(value) => {
              if (value === "account_type" || value === "vehicle_type") {
                ctrl.setActiveTab(value as CatalogType);
              }
            }}
            className="gap-4"
          >
            <TabsList className="border-b border-border">
              <TabsTrigger value="account_type">
                Tipos de cuenta
                <span className="ml-1.5 text-xs text-ink-muted tabular-nums">
                  ({ctrl.accountOptions.length})
                </span>
              </TabsTrigger>
              <TabsTrigger value="vehicle_type">
                Tipos de vehículo
                <span className="ml-1.5 text-xs text-ink-muted tabular-nums">
                  ({ctrl.vehicleOptions.length})
                </span>
              </TabsTrigger>
            </TabsList>

            <TabsContent value="account_type">
              <CatalogListPanel
                options={ctrl.accountOptions}
                busyOptionId={ctrl.busyOptionId}
                showVehicleScopeNote={false}
                onCreate={ctrl.openCreateDialog}
                onMove={(opt, dir) => {
                  void ctrl.moveOption(opt, dir);
                }}
                onEdit={ctrl.openEditDialog}
                onToggleActive={(opt) => {
                  void ctrl.toggleOptionActive(opt);
                }}
                onRequestDelete={ctrl.setDeleteTarget}
              />
            </TabsContent>

            <TabsContent value="vehicle_type">
              <CatalogListPanel
                options={ctrl.vehicleOptions}
                busyOptionId={ctrl.busyOptionId}
                showVehicleScopeNote={true}
                onCreate={ctrl.openCreateDialog}
                onMove={(opt, dir) => {
                  void ctrl.moveOption(opt, dir);
                }}
                onEdit={ctrl.openEditDialog}
                onToggleActive={(opt) => {
                  void ctrl.toggleOptionActive(opt);
                }}
                onRequestDelete={ctrl.setDeleteTarget}
              />
            </TabsContent>
          </Tabs>
        </div>
      )}

      <CatalogOptionDialog
        state={ctrl.dialogState}
        isSubmitting={ctrl.isSubmittingDialog}
        onClose={ctrl.closeDialog}
        onSubmit={ctrl.submitDialog}
      />

      <ConfirmDialog
        open={ctrl.deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            ctrl.setDeleteTarget(null);
          }
        }}
        title={`Eliminar "${ctrl.deleteTarget?.label ?? ""}"`}
        description="Esta acción elimina definitivamente el tipo personalizado porque no tiene registros asociados. ¿Deseas continuar?"
        confirmLabel="Sí, eliminar"
        variant="destructive"
        isLoading={ctrl.isDeleting}
        onConfirm={ctrl.confirmDelete}
      />
    </section>
  );
}
