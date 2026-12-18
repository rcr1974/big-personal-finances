import {
  Archive,
  ArchiveRestore,
  Briefcase,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  SearchX,
  Trash2,
} from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import type { VehicleType } from "@/shared/contracts/enums.contract";
import type {
  CreateVehicleInput,
  ListVehiclesQuery,
  VehicleDto,
} from "@/shared/contracts/vehicles.contract";
import { formatCentsToEur } from "@/shared/formatters";
import {
  useArchiveVehicle,
  useCreateVehicle,
  useDeleteVehicle,
  useUnarchiveVehicle,
  useUpdateVehicle,
  useVehicles,
} from "@/ui/api/vehicles.api";
import { ConfirmDialog } from "@/ui/components/ConfirmDialog";
import {
  DataTable,
  DataTableBody,
  DataTableCard,
  DataTableCell,
  DataTableHead,
  DataTableHeader,
  DataTableRow,
} from "@/ui/components/DataTableCard";
import { EmptyState } from "@/ui/components/EmptyState";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/ui/components/ui/dropdown-menu";
import { Input } from "@/ui/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/components/ui/select";
import { Switch } from "@/ui/components/ui/switch";
import {
  VEHICLE_TYPE_LABELS,
  VEHICLE_TYPE_PILL_OPTIONS,
} from "@/ui/features/portfolio/utils";
import { VehicleDrawer } from "@/ui/features/portfolio/VehicleDrawer";
import { cn } from "@/ui/lib/utils";

const ALL_INSTITUTIONS_VALUE = "__all__";
const SEARCH_DEBOUNCE_MS = 250;

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.length > 0) {
    return error.message;
  }
  return fallback;
}

export function PortfolioPage() {
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedType, setSelectedType] = useState<VehicleType | undefined>(
    undefined,
  );
  const [selectedInstitution, setSelectedInstitution] = useState<
    string | undefined
  >(undefined);
  const [includeArchived, setIncludeArchived] = useState(false);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState<VehicleDto | null>(null);
  const [drawerError, setDrawerError] = useState<string | null>(null);

  const [archiveTarget, setArchiveTarget] = useState<VehicleDto | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<VehicleDto | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, SEARCH_DEBOUNCE_MS);

    return () => {
      window.clearTimeout(timer);
    };
  }, [searchInput]);

  const queryFilters: ListVehiclesQuery = {
    ...(debouncedSearch.length > 0 ? { search: debouncedSearch } : {}),
    ...(selectedType !== undefined ? { type: selectedType } : {}),
    ...(selectedInstitution !== undefined
      ? { institution: selectedInstitution }
      : {}),
    includeArchived,
  };

  const vehiclesQuery = useVehicles(queryFilters);
  const createMutation = useCreateVehicle();
  const updateMutation = useUpdateVehicle();
  const archiveMutation = useArchiveVehicle();
  const unarchiveMutation = useUnarchiveVehicle();
  const deleteMutation = useDeleteVehicle();

  const vehicles = vehiclesQuery.data?.vehicles ?? [];
  const totalActiveValueCents = vehiclesQuery.data?.totalActiveValueCents ?? 0;
  const availableInstitutions =
    vehiclesQuery.data?.availableInstitutions ?? [];
  const activeCount = vehicles.filter((item) => item.archivedAt === null).length;

  const hasActiveFilters =
    debouncedSearch.length > 0 ||
    selectedType !== undefined ||
    selectedInstitution !== undefined;

  function handleClearFilters() {
    setSearchInput("");
    setDebouncedSearch("");
    setSelectedType(undefined);
    setSelectedInstitution(undefined);
  }

  function handleOpenCreate() {
    setEditingVehicle(null);
    setDrawerError(null);
    setDrawerOpen(true);
  }

  function handleOpenEdit(vehicle: VehicleDto) {
    setEditingVehicle(vehicle);
    setDrawerError(null);
    setActionError(null);
    setDrawerOpen(true);
  }

  function handleDrawerOpenChange(nextOpen: boolean) {
    setDrawerOpen(nextOpen);
    if (!nextOpen) {
      setEditingVehicle(null);
      setDrawerError(null);
    }
  }

  async function handleDrawerSubmit(values: CreateVehicleInput) {
    setDrawerError(null);
    try {
      if (editingVehicle !== null) {
        await updateMutation.mutateAsync({
          id: editingVehicle.id,
          input: values,
        });
        toast.success(`Vehículo «${values.name}» actualizado correctamente.`);
      } else {
        await createMutation.mutateAsync(values);
        toast.success(`Vehículo «${values.name}» creado correctamente.`);
      }
      handleDrawerOpenChange(false);
    } catch (err) {
      const message = getErrorMessage(
        err,
        "No se pudo guardar el vehículo. Inténtalo de nuevo.",
      );
      setDrawerError(message);
      toast.error(message);
    }
  }

  async function handleConfirmArchive() {
    if (archiveTarget === null) {
      return;
    }

    setActionError(null);
    try {
      await archiveMutation.mutateAsync(archiveTarget.id);
      toast.success(
        `Vehículo «${archiveTarget.name}» archivado correctamente.`,
      );
      setArchiveTarget(null);
    } catch (err) {
      const message = getErrorMessage(
        err,
        "No se pudo archivar el vehículo. Comprueba que su valor actual sea 0,00 €.",
      );
      setArchiveTarget(null);
      setActionError(message);
      toast.error(message);
    }
  }

  async function handleUnarchive(vehicle: VehicleDto) {
    setActionError(null);
    try {
      await unarchiveMutation.mutateAsync(vehicle.id);
      toast.success(`Vehículo «${vehicle.name}» reactivado correctamente.`);
    } catch (err) {
      const message = getErrorMessage(
        err,
        "No se pudo reactivar el vehículo.",
      );
      setActionError(message);
      toast.error(message);
    }
  }

  async function handleConfirmDelete() {
    if (deleteTarget === null) {
      return;
    }

    setActionError(null);
    try {
      await deleteMutation.mutateAsync(deleteTarget.id);
      toast.success(`Vehículo «${deleteTarget.name}» eliminado correctamente.`);
      setDeleteTarget(null);
    } catch (err) {
      const message = getErrorMessage(err, "No se pudo eliminar el vehículo.");
      setDeleteTarget(null);
      setActionError(message);
      toast.error(message);
    }
  }

  const isSubmitting = createMutation.isPending || updateMutation.isPending;

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-ink-primary">
            Cartera de Inversiones
          </h1>
          <p className="text-[13px] text-ink-secondary">
            Fondos indexados, ETFs, acciones y planes de pensiones consolidados.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {vehiclesQuery.data !== undefined && (
            <Badge
              variant="brand"
              className="gap-1.5 px-3 py-1.5 text-xs font-medium"
            >
              <span className="font-normal text-ink-secondary">
                Valor total activo:
              </span>
              <span className="font-semibold tabular-nums text-brand">
                {formatCentsToEur(totalActiveValueCents)}
              </span>
            </Badge>
          )}

          <Button type="button" onClick={handleOpenCreate}>
            <Plus className="h-4 w-4" />
            Nuevo vehículo
          </Button>
        </div>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-64">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
            />
            <Input
              type="search"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Buscar por nombre o ISIN..."
              aria-label="Buscar por nombre o ISIN"
              className="pl-9"
            />
          </div>

          <div
            role="group"
            aria-label="Filtrar por tipo de vehículo"
            className="flex flex-wrap items-center gap-1.5"
          >
            {VEHICLE_TYPE_PILL_OPTIONS.map((pill) => {
              const isSelected =
                pill.value === "all"
                  ? selectedType === undefined
                  : selectedType === pill.value;

              return (
                <button
                  key={pill.value}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => {
                    setSelectedType(
                      pill.value === "all" ? undefined : pill.value,
                    );
                  }}
                  className={cn(
                    "cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/30",
                    isSelected
                      ? "bg-brand text-white"
                      : "border border-border bg-surface text-ink-secondary hover:bg-surface-hover hover:text-ink-primary",
                  )}
                >
                  {pill.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="w-48">
            <Select
              value={selectedInstitution ?? ALL_INSTITUTIONS_VALUE}
              onValueChange={(value) => {
                setSelectedInstitution(
                  value === ALL_INSTITUTIONS_VALUE ? undefined : value,
                );
              }}
            >
              <SelectTrigger aria-label="Filtrar por entidad">
                <SelectValue placeholder="Todas las entidades" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_INSTITUTIONS_VALUE}>
                  Todas las entidades
                </SelectItem>
                {availableInstitutions.map((institution) => (
                  <SelectItem key={institution} value={institution}>
                    {institution}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-center gap-2.5">
            <Switch
              id="show-archived-vehicles"
              checked={includeArchived}
              onCheckedChange={setIncludeArchived}
              aria-label="Mostrar archivados"
            />
            <label
              htmlFor="show-archived-vehicles"
              className="cursor-pointer select-none text-[13px] text-ink-secondary"
            >
              Mostrar archivados
            </label>
          </div>
        </div>
      </div>

      {vehiclesQuery.isError ? (
        <InlineBanner
          variant="error"
          title="No se pudo cargar la cartera de vehículos"
          message={getErrorMessage(
            vehiclesQuery.error,
            "No se pudo conectar con el servidor local.",
          )}
          onRetry={() => {
            void vehiclesQuery.refetch();
          }}
        />
      ) : (
        <div className="space-y-4">
          {actionError !== null && (
            <InlineBanner
              variant="error"
              title="Acción no permitida"
              message={actionError}
            />
          )}

          <DataTableCard
            title="Catálogo de vehículos"
            badge={
              <Badge variant="neutral" className="tabular-nums">
                {includeArchived
                  ? `${vehicles.length} ${vehicles.length === 1 ? "vehículo" : "vehículos"}`
                  : `${activeCount} ${activeCount === 1 ? "activo" : "activos"}`}
              </Badge>
            }
            headerRight="Valores actuales según última valoración registrada"
            isLoading={vehiclesQuery.isLoading}
            skeletonRows={4}
            skeletonColumns={6}
            isEmpty={!vehiclesQuery.isLoading && vehicles.length === 0}
            emptyState={
              hasActiveFilters ? (
                <EmptyState
                  icon={<SearchX className="h-5 w-5" />}
                  title="Ningún vehículo coincide con los filtros"
                  description="Prueba a ajustar la búsqueda, el tipo o la entidad para ver los vehículos de tu cartera."
                  action={{
                    label: "Limpiar filtros",
                    onClick: handleClearFilters,
                  }}
                />
              ) : (
                <EmptyState
                  icon={<Briefcase className="h-5 w-5" />}
                  title="Aún no tienes vehículos en tu cartera"
                  description={
                    includeArchived
                      ? "No existen vehículos activos ni archivados registrados en tu catálogo."
                      : "Añade tu primer fondo, ETF, acción o plan de pensiones para consolidar tus inversiones."
                  }
                  action={{
                    label: "+ Añadir primer vehículo",
                    onClick: handleOpenCreate,
                  }}
                />
              )
            }
            footer={
              <div className="flex flex-wrap items-center justify-between gap-4">
                <span className="text-[13px] font-semibold text-ink-primary">
                  Valor total activo
                </span>
                <div className="flex items-center gap-6">
                  <span className="text-sm font-semibold tabular-nums text-ink-primary">
                    {formatCentsToEur(totalActiveValueCents)}
                  </span>
                  <span className="text-xs tabular-nums text-ink-muted">
                    {vehicles.length}{" "}
                    {vehicles.length === 1 ? "vehículo" : "vehículos"}
                  </span>
                </div>
              </div>
            }
          >
            <DataTable>
              <DataTableHeader>
                <DataTableRow hoverable={false}>
                  <DataTableHead>Vehículo</DataTableHead>
                  <DataTableHead>Tipo</DataTableHead>
                  <DataTableHead>Entidad</DataTableHead>
                  <DataTableHead align="right">
                    Posición informativa
                  </DataTableHead>
                  <DataTableHead align="right">Valor actual</DataTableHead>
                  <DataTableHead align="right">Acciones</DataTableHead>
                </DataTableRow>
              </DataTableHeader>
              <DataTableBody>
                {vehicles.map((vehicle) => {
                  const isArchived = vehicle.archivedAt !== null;
                  const hasInformativePosition =
                    vehicle.infoUnits !== null &&
                    vehicle.infoUnitPriceCents !== null;

                  return (
                    <DataTableRow
                      key={vehicle.id}
                      className={cn(isArchived && "bg-surface-subtle/20")}
                    >
                      <DataTableCell>
                        <div
                          className={cn(
                            "space-y-0.5",
                            isArchived && "opacity-60",
                          )}
                        >
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-ink-primary">
                              {vehicle.name}
                            </span>
                            {isArchived && (
                              <Badge variant="neutral">Archivado</Badge>
                            )}
                          </div>
                          {vehicle.isinOrTicker !== null && (
                            <p className="font-mono text-xs text-ink-muted">
                              {vehicle.isinOrTicker}
                            </p>
                          )}
                        </div>
                      </DataTableCell>

                      <DataTableCell>
                        <Badge
                          variant="neutral"
                          className={cn(isArchived && "opacity-60")}
                        >
                          {VEHICLE_TYPE_LABELS[vehicle.type]}
                        </Badge>
                      </DataTableCell>

                      <DataTableCell>
                        <span
                          className={cn(
                            "text-ink-secondary",
                            isArchived && "opacity-60",
                          )}
                        >
                          {vehicle.institution}
                        </span>
                      </DataTableCell>

                      <DataTableCell align="right">
                        {hasInformativePosition &&
                        vehicle.infoUnitPriceCents !== null ? (
                          <span
                            className={cn(
                              "text-xs tabular-nums text-ink-muted",
                              isArchived && "opacity-60",
                            )}
                          >
                            {vehicle.infoUnits} uds ·{" "}
                            {formatCentsToEur(vehicle.infoUnitPriceCents)}
                          </span>
                        ) : (
                          <span
                            className={cn(
                              "text-xs text-ink-muted",
                              isArchived && "opacity-60",
                            )}
                          >
                            —
                          </span>
                        )}
                      </DataTableCell>

                      <DataTableCell align="right">
                        <span
                          className={cn(
                            "font-semibold tabular-nums text-ink-primary",
                            isArchived && "opacity-60",
                          )}
                        >
                          {formatCentsToEur(vehicle.currentValueCents)}
                        </span>
                      </DataTableCell>

                      <DataTableCell align="right">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              aria-label={`Acciones de ${vehicle.name}`}
                              className="h-8 w-8"
                            >
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem
                              onSelect={() => handleOpenEdit(vehicle)}
                            >
                              <Pencil className="h-3.5 w-3.5 text-ink-muted" />
                              Editar
                            </DropdownMenuItem>

                            {isArchived ? (
                              <DropdownMenuItem
                                disabled={unarchiveMutation.isPending}
                                onSelect={() => {
                                  void handleUnarchive(vehicle);
                                }}
                              >
                                <ArchiveRestore className="h-3.5 w-3.5 text-ink-muted" />
                                Reactivar
                              </DropdownMenuItem>
                            ) : (
                              <DropdownMenuItem
                                onSelect={() => {
                                  setActionError(null);
                                  setArchiveTarget(vehicle);
                                }}
                              >
                                <Archive className="h-3.5 w-3.5 text-ink-muted" />
                                Archivar
                              </DropdownMenuItem>
                            )}

                            <DropdownMenuSeparator />

                            <DropdownMenuItem
                              variant="destructive"
                              disabled={vehicle.hasHistory}
                              title={
                                vehicle.hasHistory
                                  ? "No se puede eliminar un vehículo con historial. Llévalo a 0,00 € y archívalo."
                                  : undefined
                              }
                              onSelect={() => {
                                if (vehicle.hasHistory) {
                                  return;
                                }
                                setActionError(null);
                                setDeleteTarget(vehicle);
                              }}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <div className="flex flex-col">
                                <span>Eliminar</span>
                                {vehicle.hasHistory && (
                                  <span className="text-[11px] font-normal text-ink-muted">
                                    Con historial — archívalo a 0,00 €
                                  </span>
                                )}
                              </div>
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </DataTableCell>
                    </DataTableRow>
                  );
                })}
              </DataTableBody>
            </DataTable>
          </DataTableCard>
        </div>
      )}

      <VehicleDrawer
        open={drawerOpen}
        onOpenChange={handleDrawerOpenChange}
        vehicle={editingVehicle}
        onSubmit={handleDrawerSubmit}
        isSubmitting={isSubmitting}
        submitError={drawerError}
      />

      <ConfirmDialog
        open={archiveTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setArchiveTarget(null);
          }
        }}
        title={
          archiveTarget !== null
            ? `¿Archivar «${archiveTarget.name}»?`
            : "Archivar vehículo"
        }
        description="El vehículo dejará de mostrarse en el catálogo activo y podrás reactivarlo más adelante. Para archivarlo su valor actual debe ser 0,00 €."
        confirmLabel="Archivar vehículo"
        isLoading={archiveMutation.isPending}
        onConfirm={handleConfirmArchive}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteTarget(null);
          }
        }}
        title={
          deleteTarget !== null
            ? `¿Eliminar «${deleteTarget.name}»?`
            : "Eliminar vehículo"
        }
        description="Esta acción eliminará el vehículo de forma permanente y no se puede deshacer."
        confirmLabel="Eliminar vehículo"
        variant="destructive"
        isLoading={deleteMutation.isPending}
        onConfirm={handleConfirmDelete}
      />
    </section>
  );
}
