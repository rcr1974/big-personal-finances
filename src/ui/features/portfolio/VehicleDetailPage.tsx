import {
  ArrowLeft,
  ArrowRight,
  CalendarPlus,
  FileSearch,
  Pencil,
  Plus,
  Repeat,
  Trash2,
} from "lucide-react";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { toast } from "sonner";
import type { ChartRange } from "@/shared/contracts/monthly-flows.contract";
import type { ValuationDto } from "@/shared/contracts/portfolio.contract";
import type { CreateVehicleInput } from "@/shared/contracts/vehicles.contract";
import {
  formatCentsToEur,
  formatRatioToPercent,
  formatYearMonthLong,
  formatYearMonthShort,
} from "@/shared/formatters";
import { ApiClientError } from "@/ui/api/http-client";
import {
  useDeleteValuation,
  useUpsertValuation,
  useVehicleDetail,
} from "@/ui/api/portfolio.api";
import { useUpdateVehicle } from "@/ui/api/vehicles.api";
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
import { TransactionTypeBadge } from "@/ui/components/TransactionTypeBadge";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import { Skeleton } from "@/ui/components/ui/skeleton";
import {
  formatIsoDateToEs,
  getGainBadgeVariant,
  getGainTone,
  getPortfolioErrorMessage,
  VEHICLE_TYPE_LABELS,
} from "@/ui/features/portfolio/utils";
import {
  ValuationDrawer,
  type ValuationDrawerSubmitPayload,
} from "@/ui/features/portfolio/ValuationDrawer";
import { VehicleDrawer } from "@/ui/features/portfolio/VehicleDrawer";
import { VehicleHistoryChart } from "@/ui/features/portfolio/VehicleHistoryChart";
import { cn } from "@/ui/lib/utils";

export function VehicleDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [range, setRange] = useState<ChartRange>("1y");

  const [valuationDrawerOpen, setValuationDrawerOpen] = useState(false);
  const [editingValuation, setEditingValuation] = useState<ValuationDto | null>(
    null,
  );
  const [valuationError, setValuationError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ValuationDto | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [vehicleDrawerOpen, setVehicleDrawerOpen] = useState(false);
  const [vehicleDrawerError, setVehicleDrawerError] = useState<string | null>(
    null,
  );

  const detailQuery = useVehicleDetail(id, range);
  const upsertValuationMutation = useUpsertValuation();
  const deleteValuationMutation = useDeleteValuation();
  const updateVehicleMutation = useUpdateVehicle();

  const detail = detailQuery.data;
  const position = detail?.position;
  const vehicle = position?.vehicle ?? null;
  const isArchived = vehicle !== null && vehicle.archivedAt !== null;
  const valuations = detail?.valuations ?? [];
  const transactions = detail?.transactions ?? [];

  const isNotFoundError =
    detailQuery.isError &&
    detailQuery.error instanceof ApiClientError &&
    detailQuery.error.status === 404;

  function handleOpenCreateValuation() {
    setEditingValuation(null);
    setValuationError(null);
    setActionError(null);
    setValuationDrawerOpen(true);
  }

  function handleOpenEditValuation(valuation: ValuationDto) {
    setEditingValuation(valuation);
    setValuationError(null);
    setActionError(null);
    setValuationDrawerOpen(true);
  }

  function handleValuationDrawerOpenChange(nextOpen: boolean) {
    setValuationDrawerOpen(nextOpen);
    if (!nextOpen) {
      setEditingValuation(null);
      setValuationError(null);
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

  async function handleConfirmDeleteValuation() {
    if (deleteTarget === null || vehicle === null) {
      return;
    }

    setActionError(null);
    try {
      await deleteValuationMutation.mutateAsync({
        vehicleId: vehicle.id,
        yearMonth: deleteTarget.yearMonth,
      });
      toast.success(
        `Valoración de ${formatYearMonthLong(deleteTarget.yearMonth)} eliminada correctamente.`,
      );
      setDeleteTarget(null);
    } catch (err) {
      const message = getPortfolioErrorMessage(
        err,
        "No se pudo eliminar la valoración.",
      );
      setDeleteTarget(null);
      setActionError(message);
      toast.error(message);
    }
  }

  async function handleVehicleSubmit(values: CreateVehicleInput) {
    if (vehicle === null) {
      return;
    }

    setVehicleDrawerError(null);
    try {
      await updateVehicleMutation.mutateAsync({
        id: vehicle.id,
        input: values,
      });
      toast.success(`Vehículo «${values.name}» actualizado correctamente.`);
      setVehicleDrawerOpen(false);
    } catch (err) {
      const message = getPortfolioErrorMessage(
        err,
        "No se pudo actualizar el vehículo.",
      );
      setVehicleDrawerError(message);
      toast.error(message);
    }
  }

  if (isNotFoundError) {
    return (
      <section className="space-y-6">
        <nav aria-label="Ruta de navegación">
          <Link
            to="/portfolio"
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-secondary transition-colors hover:text-brand"
          >
            <ArrowLeft className="h-4 w-4" />
            Cartera
          </Link>
        </nav>

        <div className="rounded-card border border-border bg-surface p-8 shadow-card">
          <EmptyState
            icon={<FileSearch className="h-5 w-5" />}
            title="Vehículo no encontrado"
            description="El vehículo que buscas no existe o ha sido eliminado de tu cartera."
            className="border-0 py-6 shadow-none"
          />
          <div className="mt-2 flex justify-center">
            <Link
              to="/portfolio"
              className="inline-flex h-9 items-center justify-center gap-2 rounded-control bg-brand px-4 py-2 text-[13px] font-medium text-white transition-colors hover:bg-brand-hover"
            >
              <ArrowLeft className="h-4 w-4" />
              Volver a cartera
            </Link>
          </div>
        </div>
      </section>
    );
  }

  const gainTone = getGainTone(position?.gainLossCents ?? 0);
  const gainBadgeVariant = getGainBadgeVariant(position?.gainLossCents ?? 0);
  const gainPercentLabel =
    position !== undefined && position.gainLossRatio !== null
      ? formatRatioToPercent(position.gainLossRatio, { showSign: true })
      : "—";

  const weightLabel =
    position !== undefined && position.weightRatio !== null
      ? formatRatioToPercent(position.weightRatio)
      : "—";

  return (
    <section className="space-y-6">
      <nav
        aria-label="Ruta de navegación"
        className="flex flex-wrap items-center gap-2 text-[13px] text-ink-muted"
      >
        <Link
          to="/portfolio"
          className="inline-flex items-center gap-1.5 font-medium text-ink-secondary transition-colors hover:text-brand"
        >
          <ArrowLeft className="h-4 w-4" />
          Cartera
        </Link>
        <span aria-hidden="true">/</span>
        <span className="font-medium text-ink-primary">
          {vehicle?.name ?? "Detalle del vehículo"}
        </span>
      </nav>

      {detailQuery.isError ? (
        <InlineBanner
          variant="error"
          title="No se pudo cargar la ficha del vehículo"
          message={getPortfolioErrorMessage(
            detailQuery.error,
            "No se pudo conectar con el servidor local.",
          )}
          onRetry={() => {
            void detailQuery.refetch();
          }}
        />
      ) : (
        <>
          <header className="flex flex-wrap items-start justify-between gap-4">
            {detailQuery.isLoading || vehicle === null ? (
              <div className="space-y-2">
                <Skeleton className="h-8 w-72" />
                <Skeleton className="h-4 w-96" />
              </div>
            ) : (
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="font-display text-2xl font-semibold tracking-tight text-ink-primary">
                    {vehicle.name}
                  </h1>
                  <Badge variant="neutral">
                    {VEHICLE_TYPE_LABELS[vehicle.type]}
                  </Badge>
                  {vehicle.archivedAt !== null && (
                    <Badge variant="neutral">Archivado</Badge>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-ink-secondary">
                  {vehicle.isinOrTicker !== null && (
                    <span className="font-mono text-xs text-ink-muted">
                      {vehicle.isinOrTicker}
                    </span>
                  )}
                  {vehicle.yahooTicker !== null && (
                    <span className="rounded-sm bg-surface-subtle px-1.5 py-0.5 font-mono text-xs text-ink-secondary">
                      Yahoo: {vehicle.yahooTicker}
                    </span>
                  )}
                  <span>{vehicle.institution}</span>
                  <span className="text-ink-muted">
                    Inicio: {formatYearMonthShort(vehicle.startMonth)}
                  </span>
                  {vehicle.infoUnits !== null &&
                    vehicle.infoUnitPriceCents !== null && (
                      <span className="tabular-nums text-ink-muted">
                        Posición informativa: {vehicle.infoUnits} uds ·{" "}
                        {formatCentsToEur(vehicle.infoUnitPriceCents)}
                      </span>
                    )}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2.5">
              <Button
                type="button"
                variant="secondary"
                disabled={vehicle === null}
                onClick={() => {
                  setVehicleDrawerError(null);
                  setVehicleDrawerOpen(true);
                }}
              >
                <Pencil className="h-4 w-4" />
                Editar vehículo
              </Button>
              <Button
                type="button"
                disabled={vehicle === null || isArchived}
                title={
                  isArchived
                    ? "Reactiva el vehículo para registrar valoraciones"
                    : undefined
                }
                onClick={handleOpenCreateValuation}
              >
                <Plus className="h-4 w-4" />
                Registrar valoración
              </Button>
            </div>
          </header>

          {isArchived && (
            <InlineBanner
              variant="info"
              title="Vehículo archivado"
              message="Las valoraciones están en modo solo lectura mientras el vehículo permanezca archivado. Reactívalo desde Cartera para modificarlas."
            />
          )}

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <KpiCard
              title="Valor actual"
              value={formatCentsToEur(position?.currentValueCents ?? 0)}
              badge={
                position?.isEstimated === true ? (
                  <Badge variant="warning">Estimado</Badge>
                ) : undefined
              }
              subtitle={
                position !== undefined
                  ? position.lastValuationMonth !== null
                    ? `Última valoración: ${formatYearMonthLong(position.lastValuationMonth)}`
                    : `Valor inicial (${formatYearMonthShort(position.vehicle.startMonth)})`
                  : undefined
              }
              isLoading={detailQuery.isLoading}
            />

            <KpiCard
              title="Aportado neto"
              value={formatCentsToEur(position?.netContributedCents ?? 0)}
              subtitle={`Peso en cartera: ${weightLabel}`}
              isLoading={detailQuery.isLoading}
            />

            <KpiCard
              title="Ganancia / Rentabilidad"
              value={formatCentsToEur(position?.gainLossCents ?? 0, {
                showSign: true,
              })}
              tone={gainTone}
              badge={
                <PercentBadge variant={gainBadgeVariant}>
                  {gainPercentLabel}
                </PercentBadge>
              }
              subtitle="Plusvalía o minusvalía sobre capital aportado"
              isLoading={detailQuery.isLoading}
            />
          </div>

          <VehicleHistoryChart
            points={detail?.vehicleHistory ?? []}
            range={range}
            onRangeChange={setRange}
            isLoading={detailQuery.isLoading}
          />

          {actionError !== null && (
            <InlineBanner
              variant="error"
              title="No se pudo completar la acción"
              message={actionError}
            />
          )}

          <DataTableCard
            title="Historial de valoraciones"
            badge={
              <Badge variant="neutral" className="tabular-nums">
                {valuations.length}{" "}
                {valuations.length === 1 ? "registro" : "registros"}
              </Badge>
            }
            headerRight="Los meses sin valoración se calculan por arrastre automático"
            isLoading={detailQuery.isLoading}
            skeletonRows={3}
            skeletonColumns={5}
            isEmpty={!detailQuery.isLoading && valuations.length === 0}
            emptyState={
              <EmptyState
                icon={<CalendarPlus className="h-5 w-5" />}
                title="Aún no hay valoraciones registradas"
                description="Registra el valor mensual de este vehículo para seguir su evolución histórica."
                {...(!isArchived
                  ? {
                      action: {
                        label: "+ Registrar primera valoración",
                        onClick: handleOpenCreateValuation,
                      },
                    }
                  : {})}
              />
            }
          >
            <DataTable>
              <DataTableHeader>
                <DataTableRow hoverable={false}>
                  <DataTableHead>Mes</DataTableHead>
                  <DataTableHead align="right">Valor total</DataTableHead>
                  <DataTableHead align="right">Variación mensual</DataTableHead>
                  <DataTableHead align="right">
                    Posición informativa
                  </DataTableHead>
                  <DataTableHead align="right">Acciones</DataTableHead>
                </DataTableRow>
              </DataTableHeader>
              <DataTableBody>
                {valuations.map((valuation) => {
                  const monthLabel = formatYearMonthLong(valuation.yearMonth);
                  const changeCents = valuation.monthlyChangeCents;
                  const changeToneClass =
                    changeCents === null
                      ? "text-ink-muted"
                      : changeCents > 0
                        ? "text-positive-text"
                        : changeCents < 0
                          ? "text-negative"
                          : "text-ink-primary";

                  return (
                    <DataTableRow key={valuation.id}>
                      <DataTableCell>
                        <span className="font-medium text-ink-primary">
                          {monthLabel}
                        </span>
                      </DataTableCell>

                      <DataTableCell align="right">
                        <span className="font-semibold tabular-nums text-ink-primary">
                          {formatCentsToEur(valuation.totalValueCents)}
                        </span>
                      </DataTableCell>

                      <DataTableCell align="right">
                        {changeCents !== null ? (
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                            <span
                              className={cn(
                                "font-medium tabular-nums",
                                changeToneClass,
                              )}
                            >
                              {formatCentsToEur(changeCents, {
                                showSign: true,
                              })}
                            </span>
                            {valuation.monthlyChangeRatio !== null && (
                              <PercentBadge
                                variant={getGainBadgeVariant(changeCents)}
                              >
                                {formatRatioToPercent(
                                  valuation.monthlyChangeRatio,
                                  { showSign: true },
                                )}
                              </PercentBadge>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-ink-muted">—</span>
                        )}
                      </DataTableCell>

                      <DataTableCell align="right">
                        {valuation.infoUnits !== null &&
                        valuation.infoUnitPriceCents !== null ? (
                          <span className="text-xs tabular-nums text-ink-muted">
                            {valuation.infoUnits} uds ·{" "}
                            {formatCentsToEur(valuation.infoUnitPriceCents)}
                          </span>
                        ) : valuation.infoUnits !== null ? (
                          <span className="text-xs tabular-nums text-ink-muted">
                            {valuation.infoUnits} uds
                          </span>
                        ) : valuation.infoUnitPriceCents !== null ? (
                          <span className="text-xs tabular-nums text-ink-muted">
                            {formatCentsToEur(valuation.infoUnitPriceCents)} /
                            ud
                          </span>
                        ) : (
                          <span className="text-xs text-ink-muted">—</span>
                        )}
                      </DataTableCell>

                      <DataTableCell align="right">
                        <div className="inline-flex items-center justify-end gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            disabled={isArchived}
                            title={
                              isArchived
                                ? "Reactiva el vehículo para editar valoraciones"
                                : undefined
                            }
                            aria-label={`Editar valoración de ${monthLabel}`}
                            onClick={() => handleOpenEditValuation(valuation)}
                          >
                            <Pencil className="h-4 w-4 text-ink-secondary" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-negative hover:bg-negative-soft hover:text-negative"
                            disabled={isArchived}
                            title={
                              isArchived
                                ? "Reactiva el vehículo para eliminar valoraciones"
                                : undefined
                            }
                            aria-label={`Eliminar valoración de ${monthLabel}`}
                            onClick={() => {
                              setActionError(null);
                              setDeleteTarget(valuation);
                            }}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </DataTableCell>
                    </DataTableRow>
                  );
                })}
              </DataTableBody>
            </DataTable>
          </DataTableCard>

          <DataTableCard
            title="Movimientos vinculados"
            badge={
              <Badge variant="neutral" className="tabular-nums">
                {transactions.length}{" "}
                {transactions.length === 1 ? "movimiento" : "movimientos"}
              </Badge>
            }
            headerRight={
              <Link
                to="/transactions"
                className="text-xs font-medium text-brand hover:underline"
              >
                Ir a Transacciones →
              </Link>
            }
            isLoading={detailQuery.isLoading}
            skeletonRows={3}
            skeletonColumns={5}
            isEmpty={!detailQuery.isLoading && transactions.length === 0}
            emptyState={
              <EmptyState
                icon={<Repeat className="h-5 w-5" />}
                title="Sin movimientos vinculados"
                description="Las compras, ventas y traspasos de este vehículo aparecerán aquí automáticamente."
              />
            }
          >
            <DataTable>
              <DataTableHeader>
                <DataTableRow hoverable={false}>
                  <DataTableHead>Fecha</DataTableHead>
                  <DataTableHead>Tipo</DataTableHead>
                  <DataTableHead>Origen → Destino</DataTableHead>
                  <DataTableHead align="right">Importe</DataTableHead>
                  <DataTableHead>Notas</DataTableHead>
                </DataTableRow>
              </DataTableHeader>
              <DataTableBody>
                {transactions.map((tx) => {
                  const sourceName =
                    tx.sourceAccountName ?? tx.sourceVehicleName ?? "—";
                  const targetName =
                    tx.targetAccountName ?? tx.targetVehicleName ?? "—";

                  return (
                    <DataTableRow key={tx.id}>
                      <DataTableCell>
                        <span className="tabular-nums text-ink-secondary">
                          {formatIsoDateToEs(tx.date)}
                        </span>
                      </DataTableCell>

                      <DataTableCell>
                        <TransactionTypeBadge type={tx.type} />
                      </DataTableCell>

                      <DataTableCell>
                        <span className="inline-flex flex-wrap items-center gap-1.5 text-ink-primary">
                          <span>{sourceName}</span>
                          <ArrowRight
                            aria-hidden="true"
                            className="h-3.5 w-3.5 text-ink-muted"
                          />
                          <span>{targetName}</span>
                        </span>
                      </DataTableCell>

                      <DataTableCell align="right">
                        <span className="font-semibold tabular-nums text-ink-primary">
                          {formatCentsToEur(tx.amountCents)}
                        </span>
                      </DataTableCell>

                      <DataTableCell>
                        <span className="text-xs text-ink-muted">
                          {tx.notes ?? "—"}
                        </span>
                      </DataTableCell>
                    </DataTableRow>
                  );
                })}
              </DataTableBody>
            </DataTable>
          </DataTableCard>
        </>
      )}

      <ValuationDrawer
        open={valuationDrawerOpen}
        onOpenChange={handleValuationDrawerOpenChange}
        vehicle={vehicle}
        initialValuation={editingValuation}
        {...(position !== undefined
          ? {
              netContributedCents: position.netContributedCents,
              currentValueCents: position.currentValueCents,
            }
          : {})}
        {...(detail?.asOfMonth !== undefined
          ? { defaultYearMonth: detail.asOfMonth }
          : {})}
        onSubmit={handleValuationSubmit}
        isSubmitting={upsertValuationMutation.isPending}
        submitError={valuationError}
      />

      <VehicleDrawer
        open={vehicleDrawerOpen}
        onOpenChange={(open) => {
          setVehicleDrawerOpen(open);
          if (!open) {
            setVehicleDrawerError(null);
          }
        }}
        vehicle={vehicle}
        onSubmit={handleVehicleSubmit}
        isSubmitting={updateVehicleMutation.isPending}
        submitError={vehicleDrawerError}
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
            ? `¿Eliminar valoración de ${formatYearMonthLong(deleteTarget.yearMonth)}?`
            : "Eliminar valoración"
        }
        description="El mes pasará a calcularse automáticamente por arrastre desde la valoración anterior (o el valor inicial del vehículo)."
        confirmLabel="Eliminar valoración"
        variant="destructive"
        isLoading={deleteValuationMutation.isPending}
        onConfirm={handleConfirmDeleteValuation}
      />
    </section>
  );
}
