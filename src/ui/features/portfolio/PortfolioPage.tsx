import {
  Archive,
  ArchiveRestore,
  Briefcase,
  ExternalLink,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  SearchX,
  Trash2,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import type { VehicleType } from "@/shared/contracts/enums.contract";
import type { ChartRange } from "@/shared/contracts/monthly-flows.contract";
import type { PortfolioPositionDto } from "@/shared/contracts/portfolio.contract";
import type {
  CreateVehicleInput,
  VehicleDto,
} from "@/shared/contracts/vehicles.contract";
import {
  formatCentsToEur,
  formatRatioToPercent,
  formatYearMonthLong,
} from "@/shared/formatters";
import {
  usePortfolioOverview,
  useUpsertValuation,
} from "@/ui/api/portfolio.api";
import {
  useArchiveVehicle,
  useCreateVehicle,
  useDeleteVehicle,
  useUnarchiveVehicle,
  useUpdateVehicle,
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
import { KpiCard } from "@/ui/components/KpiCard";
import { PercentBadge } from "@/ui/components/PercentBadge";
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
import { PortfolioEvolutionChart } from "@/ui/features/portfolio/PortfolioEvolutionChart";
import {
  getGainBadgeVariant,
  getGainTone,
  getPortfolioErrorMessage,
  VEHICLE_TYPE_LABELS,
  VEHICLE_TYPE_PILL_OPTIONS,
} from "@/ui/features/portfolio/utils";
import {
  ValuationDrawer,
  type ValuationDrawerSubmitPayload,
} from "@/ui/features/portfolio/ValuationDrawer";
import { VehicleDrawer } from "@/ui/features/portfolio/VehicleDrawer";
import { cn } from "@/ui/lib/utils";

const ALL_INSTITUTIONS_VALUE = "__all__";
const SEARCH_DEBOUNCE_MS = 250;

export function PortfolioPage() {
  const navigate = useNavigate();

  const [range, setRange] = useState<ChartRange>("1y");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedType, setSelectedType] = useState<VehicleType | undefined>(
    undefined,
  );
  const [selectedInstitution, setSelectedInstitution] = useState<
    string | undefined
  >(undefined);
  const [includeArchived, setIncludeArchived] = useState(false);

  const [vehicleDrawerOpen, setVehicleDrawerOpen] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState<VehicleDto | null>(null);
  const [vehicleDrawerError, setVehicleDrawerError] = useState<string | null>(
    null,
  );

  const [valuationTarget, setValuationTarget] =
    useState<PortfolioPositionDto | null>(null);
  const [valuationError, setValuationError] = useState<string | null>(null);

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

  const overviewQuery = usePortfolioOverview({ range, includeArchived });
  const createMutation = useCreateVehicle();
  const updateMutation = useUpdateVehicle();
  const archiveMutation = useArchiveVehicle();
  const unarchiveMutation = useUnarchiveVehicle();
  const deleteMutation = useDeleteVehicle();
  const upsertValuationMutation = useUpsertValuation();

  const overview = overviewQuery.data;
  const allPositions = useMemo(
    () => overview?.positions ?? [],
    [overview?.positions],
  );

  const availableInstitutions = useMemo(() => {
    const unique = new Set<string>();
    for (const pos of allPositions) {
      unique.add(pos.vehicle.institution);
    }
    return Array.from(unique).sort((a, b) => a.localeCompare(b, "es-ES"));
  }, [allPositions]);

  const filteredPositions = useMemo(() => {
    const needle = debouncedSearch.toLowerCase();
    return allPositions.filter((pos) => {
      if (selectedType !== undefined && pos.vehicle.type !== selectedType) {
        return false;
      }
      if (
        selectedInstitution !== undefined &&
        pos.vehicle.institution !== selectedInstitution
      ) {
        return false;
      }
      if (needle.length > 0) {
        const matchesName = pos.vehicle.name.toLowerCase().includes(needle);
        const matchesIsin =
          pos.vehicle.isinOrTicker?.toLowerCase().includes(needle) ?? false;
        if (!matchesName && !matchesIsin) {
          return false;
        }
      }
      return true;
    });
  }, [allPositions, debouncedSearch, selectedType, selectedInstitution]);

  const activeCount = allPositions.filter(
    (pos) => pos.vehicle.archivedAt === null,
  ).length;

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
    setVehicleDrawerError(null);
    setVehicleDrawerOpen(true);
  }

  function handleOpenEdit(vehicle: VehicleDto) {
    setEditingVehicle(vehicle);
    setVehicleDrawerError(null);
    setActionError(null);
    setVehicleDrawerOpen(true);
  }

  function handleVehicleDrawerOpenChange(nextOpen: boolean) {
    setVehicleDrawerOpen(nextOpen);
    if (!nextOpen) {
      setEditingVehicle(null);
      setVehicleDrawerError(null);
    }
  }

  function handleOpenValuation(position: PortfolioPositionDto) {
    setValuationTarget(position);
    setValuationError(null);
    setActionError(null);
  }

  function handleValuationDrawerOpenChange(nextOpen: boolean) {
    if (!nextOpen) {
      setValuationTarget(null);
      setValuationError(null);
    }
  }

  async function handleVehicleSubmit(values: CreateVehicleInput) {
    setVehicleDrawerError(null);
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
      handleVehicleDrawerOpenChange(false);
    } catch (err) {
      const message = getPortfolioErrorMessage(
        err,
        "No se pudo guardar el vehículo. Inténtalo de nuevo.",
      );
      setVehicleDrawerError(message);
      toast.error(message);
    }
  }

  async function handleValuationSubmit(payload: ValuationDrawerSubmitPayload) {
    setValuationError(null);
    try {
      await upsertValuationMutation.mutateAsync(payload);
      toast.success(
        `Valoración de ${formatYearMonthLong(payload.yearMonth)} guardada correctamente.`,
      );
      handleValuationDrawerOpenChange(false);
    } catch (err) {
      const message = getPortfolioErrorMessage(
        err,
        "No se pudo guardar la valoración. Inténtalo de nuevo.",
      );
      setValuationError(message);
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
      const message = getPortfolioErrorMessage(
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
      const message = getPortfolioErrorMessage(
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
      const message = getPortfolioErrorMessage(
        err,
        "No se pudo eliminar el vehículo.",
      );
      setDeleteTarget(null);
      setActionError(message);
      toast.error(message);
    }
  }

  const isVehicleSubmitting =
    createMutation.isPending || updateMutation.isPending;

  const kpis = overview?.kpis;
  const gainTone = getGainTone(kpis?.gainLossCents ?? 0);
  const gainBadgeVariant = getGainBadgeVariant(kpis?.gainLossCents ?? 0);
  const gainPercentLabel =
    kpis !== undefined && kpis.gainLossRatio !== null
      ? formatRatioToPercent(kpis.gainLossRatio, { showSign: true })
      : "—";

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
          <Button type="button" onClick={handleOpenCreate}>
            <Plus className="h-4 w-4" />
            Nuevo vehículo
          </Button>
        </div>
      </header>

      {overviewQuery.isError ? (
        <InlineBanner
          variant="error"
          title="No se pudo cargar la cartera de inversiones"
          message={getPortfolioErrorMessage(
            overviewQuery.error,
            "No se pudo conectar con el servidor local.",
          )}
          onRetry={() => {
            void overviewQuery.refetch();
          }}
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <KpiCard
              title="Valor actual de cartera"
              value={formatCentsToEur(kpis?.totalValueCents ?? 0)}
              subtitle={
                overview !== undefined
                  ? `A fecha de ${formatYearMonthLong(overview.asOfMonth)}`
                  : undefined
              }
              badge={
                kpis?.hasEstimatedPositions === true ? (
                  <Badge variant="warning">Estimado</Badge>
                ) : undefined
              }
              isLoading={overviewQuery.isLoading}
            />

            <KpiCard
              title="Aportado neto"
              value={formatCentsToEur(kpis?.netContributedCents ?? 0)}
              subtitle="Capital invertido acumulado (traspasos neutros)"
              isLoading={overviewQuery.isLoading}
            />

            <KpiCard
              title="Ganancia / Rentabilidad"
              value={formatCentsToEur(kpis?.gainLossCents ?? 0, {
                showSign: true,
              })}
              tone={gainTone}
              badge={
                <PercentBadge variant={gainBadgeVariant}>
                  {gainPercentLabel}
                </PercentBadge>
              }
              subtitle="Plusvalía o minusvalía sobre capital aportado"
              isLoading={overviewQuery.isLoading}
            />
          </div>

          <PortfolioEvolutionChart
            points={overview?.portfolioHistory ?? []}
            range={range}
            onRangeChange={setRange}
            isLoading={overviewQuery.isLoading}
          />

          <div className="space-y-4">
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

            {actionError !== null && (
              <InlineBanner
                variant="error"
                title="Acción no permitida"
                message={actionError}
              />
            )}

            <DataTableCard
              title="Posiciones en cartera"
              badge={
                <Badge variant="neutral" className="tabular-nums">
                  {includeArchived
                    ? `${allPositions.length} ${allPositions.length === 1 ? "vehículo" : "vehículos"}`
                    : `${activeCount} ${activeCount === 1 ? "activo" : "activos"}`}
                </Badge>
              }
              headerRight="Pulsa en un vehículo para consultar su ficha histórica"
              isLoading={overviewQuery.isLoading}
              skeletonRows={4}
              skeletonColumns={7}
              isEmpty={!overviewQuery.isLoading && filteredPositions.length === 0}
              emptyState={
                hasActiveFilters && allPositions.length > 0 ? (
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
                        ? "No existen vehículos activos ni archivados registrados en tu cartera."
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
                    Valor total de cartera
                  </span>
                  <div className="flex items-center gap-6">
                    <span className="text-sm font-semibold tabular-nums text-ink-primary">
                      {formatCentsToEur(kpis?.totalValueCents ?? 0)}
                    </span>
                    <span className="text-xs tabular-nums text-ink-muted">
                      {filteredPositions.length}{" "}
                      {filteredPositions.length === 1
                        ? "vehículo"
                        : "vehículos"}
                    </span>
                  </div>
                </div>
              }
            >
              <DataTable>
                <DataTableHeader>
                  <DataTableRow hoverable={false}>
                    <DataTableHead>Vehículo</DataTableHead>
                    <DataTableHead>Tipo / Entidad</DataTableHead>
                    <DataTableHead align="right">Aportado neto</DataTableHead>
                    <DataTableHead align="right">Valor actual</DataTableHead>
                    <DataTableHead align="right">Ganancia</DataTableHead>
                    <DataTableHead align="right">Peso</DataTableHead>
                    <DataTableHead align="right">Acciones</DataTableHead>
                  </DataTableRow>
                </DataTableHeader>
                <DataTableBody>
                  {filteredPositions.map((position) => {
                    const { vehicle } = position;
                    const isArchived = vehicle.archivedAt !== null;
                    const rowGainVariant = getGainBadgeVariant(
                      position.gainLossCents,
                    );
                    const rowGainClass =
                      position.gainLossCents > 0
                        ? "text-positive-text"
                        : position.gainLossCents < 0
                          ? "text-negative"
                          : "text-ink-primary";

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
                              <Link
                                to={`/portfolio/${vehicle.id}`}
                                className="font-medium text-ink-primary transition-colors hover:text-brand"
                              >
                                {vehicle.name}
                              </Link>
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
                          <div
                            className={cn(
                              "space-y-1",
                              isArchived && "opacity-60",
                            )}
                          >
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Badge variant="neutral">
                                {VEHICLE_TYPE_LABELS[vehicle.type]}
                              </Badge>
                              {vehicle.kidRiskLevel !== null && (
                                <Badge variant="brand" className="tabular-nums">
                                  KID {vehicle.kidRiskLevel}
                                </Badge>
                              )}
                            </div>
                            <p className="text-xs text-ink-muted">
                              {vehicle.institution}
                            </p>
                          </div>
                        </DataTableCell>

                        <DataTableCell align="right">
                          <span
                            className={cn(
                              "tabular-nums text-ink-secondary",
                              isArchived && "opacity-60",
                            )}
                          >
                            {formatCentsToEur(position.netContributedCents)}
                          </span>
                        </DataTableCell>

                        <DataTableCell align="right">
                          <div
                            className={cn(
                              "inline-flex items-center justify-end gap-1.5",
                              isArchived && "opacity-60",
                            )}
                          >
                            <span className="font-semibold tabular-nums text-ink-primary">
                              {formatCentsToEur(position.currentValueCents)}
                            </span>
                            {position.isEstimated && (
                              <Badge
                                variant="warning"
                                title="Valor estimado por arrastre desde el mes anterior"
                              >
                                Est.
                              </Badge>
                            )}
                          </div>
                        </DataTableCell>

                        <DataTableCell align="right">
                          <div
                            className={cn(
                              "inline-flex flex-wrap items-center justify-end gap-1.5",
                              isArchived && "opacity-60",
                            )}
                          >
                            <span
                              className={cn(
                                "font-medium tabular-nums",
                                rowGainClass,
                              )}
                            >
                              {formatCentsToEur(position.gainLossCents, {
                                showSign: true,
                              })}
                            </span>
                            {position.gainLossRatio !== null && (
                              <PercentBadge variant={rowGainVariant}>
                                {formatRatioToPercent(position.gainLossRatio, {
                                  showSign: true,
                                })}
                              </PercentBadge>
                            )}
                          </div>
                        </DataTableCell>

                        <DataTableCell align="right">
                          <span
                            className={cn(
                              "tabular-nums text-ink-secondary",
                              isArchived && "opacity-60",
                            )}
                          >
                            {position.weightRatio !== null
                              ? formatRatioToPercent(position.weightRatio)
                              : "—"}
                          </span>
                        </DataTableCell>

                        <DataTableCell align="right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {!isArchived && (
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                aria-label={`Valorar ${vehicle.name}`}
                                onClick={() => handleOpenValuation(position)}
                              >
                                Valorar
                              </Button>
                            )}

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
                                  onSelect={() => {
                                    void navigate(`/portfolio/${vehicle.id}`);
                                  }}
                                >
                                  <ExternalLink className="h-3.5 w-3.5 text-ink-muted" />
                                  Ver ficha
                                </DropdownMenuItem>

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
                          </div>
                        </DataTableCell>
                      </DataTableRow>
                    );
                  })}
                </DataTableBody>
              </DataTable>
            </DataTableCard>
          </div>
        </>
      )}

      <ValuationDrawer
        open={valuationTarget !== null}
        onOpenChange={handleValuationDrawerOpenChange}
        vehicle={valuationTarget?.vehicle ?? null}
        {...(valuationTarget !== null
          ? {
              netContributedCents: valuationTarget.netContributedCents,
              currentValueCents: valuationTarget.currentValueCents,
            }
          : {})}
        {...(overview?.asOfMonth !== undefined
          ? { defaultYearMonth: overview.asOfMonth }
          : {})}
        onSubmit={handleValuationSubmit}
        isSubmitting={upsertValuationMutation.isPending}
        submitError={valuationError}
      />

      <VehicleDrawer
        open={vehicleDrawerOpen}
        onOpenChange={handleVehicleDrawerOpenChange}
        vehicle={editingVehicle}
        onSubmit={handleVehicleSubmit}
        isSubmitting={isVehicleSubmitting}
        submitError={vehicleDrawerError}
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
