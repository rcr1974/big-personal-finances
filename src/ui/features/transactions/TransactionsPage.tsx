import {
  ArrowLeftRight,
  ArrowRight,
  MoreHorizontal,
  Pencil,
  Plus,
  RotateCcw,
  SearchX,
  Trash2,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { IsoDateSchema } from "@/shared/contracts/common.contract";
import {
  type TransactionType,
  TransactionTypeSchema,
} from "@/shared/contracts/enums.contract";
import type {
  ListTransactionsQuery,
  TransactionDto,
} from "@/shared/contracts/transactions.contract";
import { formatCentsToEur } from "@/shared/formatters";
import { useAccounts } from "@/ui/api/accounts.api";
import {
  useDeleteTransaction,
  useTransactions,
} from "@/ui/api/transactions.api";
import { useVehicles } from "@/ui/api/vehicles.api";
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
import { TransactionTypeBadge } from "@/ui/components/TransactionTypeBadge";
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
import { TransactionDrawer } from "@/ui/features/transactions/TransactionDrawer";
import {
  formatIsoDateToEs,
  getErrorMessage,
  getTransactionSourceName,
  getTransactionTargetName,
  TRANSACTION_TYPE_OPTIONS,
} from "@/ui/features/transactions/utils";
import { cn } from "@/ui/lib/utils";

const ALL_VALUE = "__all__";

function toValidIsoDateOrUndefined(value: string): string | undefined {
  if (value.length === 0) {
    return undefined;
  }
  return IsoDateSchema.safeParse(value).success ? value : undefined;
}

export function TransactionsPage() {
  const [fromDateInput, setFromDateInput] = useState("");
  const [toDateInput, setToDateInput] = useState("");
  const [selectedType, setSelectedType] = useState<TransactionType | undefined>(
    undefined,
  );
  const [selectedAccountId, setSelectedAccountId] = useState<
    string | undefined
  >(undefined);
  const [selectedVehicleId, setSelectedVehicleId] = useState<
    string | undefined
  >(undefined);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingTransaction, setEditingTransaction] =
    useState<TransactionDto | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<TransactionDto | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const validFromDate = toValidIsoDateOrUndefined(fromDateInput);
  const validToDate = toValidIsoDateOrUndefined(toDateInput);

  const queryFilters: ListTransactionsQuery = {
    ...(validFromDate !== undefined ? { fromDate: validFromDate } : {}),
    ...(validToDate !== undefined ? { toDate: validToDate } : {}),
    ...(selectedType !== undefined ? { type: selectedType } : {}),
    ...(selectedAccountId !== undefined
      ? { accountId: selectedAccountId }
      : {}),
    ...(selectedVehicleId !== undefined
      ? { vehicleId: selectedVehicleId }
      : {}),
  };

  const transactionsQuery = useTransactions(queryFilters);
  const accountsQuery = useAccounts(true);
  const vehiclesQuery = useVehicles({ includeArchived: true });
  const deleteMutation = useDeleteTransaction();

  const transactions = transactionsQuery.data?.transactions ?? [];
  const totalCount = transactionsQuery.data?.totalCount ?? 0;
  const filterAccounts = accountsQuery.data?.accounts ?? [];
  const filterVehicles = vehiclesQuery.data?.vehicles ?? [];

  const hasActiveFilters =
    fromDateInput.length > 0 ||
    toDateInput.length > 0 ||
    selectedType !== undefined ||
    selectedAccountId !== undefined ||
    selectedVehicleId !== undefined;

  function handleClearFilters() {
    setFromDateInput("");
    setToDateInput("");
    setSelectedType(undefined);
    setSelectedAccountId(undefined);
    setSelectedVehicleId(undefined);
  }

  function handleOpenCreate() {
    setEditingTransaction(null);
    setActionError(null);
    setDrawerOpen(true);
  }

  function handleOpenEdit(transaction: TransactionDto) {
    setEditingTransaction(transaction);
    setActionError(null);
    setDrawerOpen(true);
  }

  function handleDrawerOpenChange(nextOpen: boolean) {
    setDrawerOpen(nextOpen);
    if (!nextOpen) {
      setEditingTransaction(null);
    }
  }

  async function handleConfirmDelete() {
    if (deleteTarget === null) {
      return;
    }

    setActionError(null);
    try {
      await deleteMutation.mutateAsync(deleteTarget.id);
      toast.success("Movimiento eliminado correctamente.");
      setDeleteTarget(null);
    } catch (err) {
      const message = getErrorMessage(
        err,
        "No se pudo eliminar el movimiento.",
      );
      setDeleteTarget(null);
      setActionError(message);
      toast.error(message);
    }
  }

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-ink-primary">
            Movimientos de Capital
          </h1>
          <p className="text-[13px] text-ink-secondary">
            Aportaciones, reembolsos, transferencias entre cuentas y traspasos
            de cartera.
          </p>
        </div>

        <Button type="button" onClick={handleOpenCreate}>
          <Plus className="h-4 w-4" />
          Nuevo movimiento
        </Button>
      </header>

      <div className="flex flex-wrap items-end gap-3 rounded-card border border-border bg-surface p-4 shadow-card">
        <div className="w-full sm:w-40">
          <label
            htmlFor="filter-from-date"
            className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.04em] text-ink-muted"
          >
            Desde
          </label>
          <Input
            id="filter-from-date"
            type="date"
            aria-label="Fecha desde"
            value={fromDateInput}
            onChange={(event) => setFromDateInput(event.target.value)}
            className="tabular-nums"
          />
        </div>

        <div className="w-full sm:w-40">
          <label
            htmlFor="filter-to-date"
            className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.04em] text-ink-muted"
          >
            Hasta
          </label>
          <Input
            id="filter-to-date"
            type="date"
            aria-label="Fecha hasta"
            value={toDateInput}
            onChange={(event) => setToDateInput(event.target.value)}
            className="tabular-nums"
          />
        </div>

        <div className="w-full sm:w-48">
          <label
            htmlFor="filter-tx-type"
            className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.04em] text-ink-muted"
          >
            Tipo
          </label>
          <Select
            value={selectedType ?? ALL_VALUE}
            onValueChange={(value) => {
              if (value === ALL_VALUE) {
                setSelectedType(undefined);
                return;
              }
              const parsed = TransactionTypeSchema.safeParse(value);
              setSelectedType(parsed.success ? parsed.data : undefined);
            }}
          >
            <SelectTrigger
              id="filter-tx-type"
              aria-label="Filtrar por tipo de operación"
            >
              <SelectValue placeholder="Tipo de operación: Todos" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_VALUE}>Todos los tipos</SelectItem>
              {TRANSACTION_TYPE_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="w-full sm:w-52">
          <label
            htmlFor="filter-tx-account"
            className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.04em] text-ink-muted"
          >
            Cuenta
          </label>
          <Select
            value={selectedAccountId ?? ALL_VALUE}
            onValueChange={(value) => {
              setSelectedAccountId(value === ALL_VALUE ? undefined : value);
            }}
          >
            <SelectTrigger
              id="filter-tx-account"
              aria-label="Filtrar por cuenta"
            >
              <SelectValue placeholder="Todas las cuentas" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_VALUE}>Todas las cuentas</SelectItem>
              {filterAccounts.map((account) => (
                <SelectItem key={account.id} value={account.id}>
                  {account.archivedAt !== null
                    ? `${account.name} (archivada)`
                    : account.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="w-full sm:w-52">
          <label
            htmlFor="filter-tx-vehicle"
            className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.04em] text-ink-muted"
          >
            Vehículo
          </label>
          <Select
            value={selectedVehicleId ?? ALL_VALUE}
            onValueChange={(value) => {
              setSelectedVehicleId(value === ALL_VALUE ? undefined : value);
            }}
          >
            <SelectTrigger
              id="filter-tx-vehicle"
              aria-label="Filtrar por vehículo"
            >
              <SelectValue placeholder="Todos los vehículos" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_VALUE}>Todos los vehículos</SelectItem>
              {filterVehicles.map((vehicle) => (
                <SelectItem key={vehicle.id} value={vehicle.id}>
                  {vehicle.archivedAt !== null
                    ? `${vehicle.name} (archivado)`
                    : vehicle.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {hasActiveFilters && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleClearFilters}
            className="h-9 text-ink-secondary"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Limpiar filtros
          </Button>
        )}
      </div>

      {transactionsQuery.isError ? (
        <InlineBanner
          variant="error"
          title="No se pudieron cargar los movimientos de capital"
          message={getErrorMessage(
            transactionsQuery.error,
            "No se pudo conectar con el servidor local.",
          )}
          onRetry={() => {
            void transactionsQuery.refetch();
          }}
        />
      ) : (
        <div className="space-y-4">
          {actionError !== null && (
            <InlineBanner
              variant="error"
              title="No se pudo completar la acción"
              message={actionError}
            />
          )}

          <DataTableCard
            title="Libro de movimientos"
            badge={
              <Badge variant="neutral" className="tabular-nums">
                {totalCount}{" "}
                {totalCount === 1 ? "movimiento" : "movimientos"}
              </Badge>
            }
            headerRight="Ordenado por fecha descendente"
            isLoading={transactionsQuery.isLoading}
            skeletonRows={5}
            skeletonColumns={6}
            isEmpty={!transactionsQuery.isLoading && transactions.length === 0}
            emptyState={
              hasActiveFilters ? (
                <EmptyState
                  icon={<SearchX className="h-5 w-5" />}
                  title="No hay movimientos con estos filtros"
                  description="Prueba a ajustar el rango de fechas, el tipo de operación o la cuenta y vehículo seleccionados."
                  action={{
                    label: "Limpiar filtros",
                    onClick: handleClearFilters,
                  }}
                />
              ) : (
                <EmptyState
                  icon={<ArrowLeftRight className="h-5 w-5" />}
                  title="Aún no hay movimientos de capital"
                  description="Registra transferencias entre cuentas, compras a cartera, reembolsos o traspasos entre vehículos."
                  action={{
                    label: "+ Registrar primer movimiento",
                    onClick: handleOpenCreate,
                  }}
                />
              )
            }
            footer={
              <div className="flex flex-wrap items-center justify-between gap-4">
                <span className="text-xs text-ink-muted">
                  Los saldos de cuentas y vehículos se recalculan
                  automáticamente en servidor.
                </span>
                <span className="text-xs font-medium tabular-nums text-ink-secondary">
                  {totalCount}{" "}
                  {totalCount === 1 ? "movimiento" : "movimientos"}
                </span>
              </div>
            }
          >
            <DataTable>
              <DataTableHeader>
                <DataTableRow hoverable={false}>
                  <DataTableHead>Fecha</DataTableHead>
                  <DataTableHead>Tipo</DataTableHead>
                  <DataTableHead>Origen → Destino</DataTableHead>
                  <DataTableHead>Notas</DataTableHead>
                  <DataTableHead align="right">Importe</DataTableHead>
                  <DataTableHead align="right">Acciones</DataTableHead>
                </DataTableRow>
              </DataTableHeader>
              <DataTableBody>
                {transactions.map((tx) => {
                  const formattedDate = formatIsoDateToEs(tx.date);
                  const sourceName = getTransactionSourceName(tx);
                  const targetName = getTransactionTargetName(tx);

                  return (
                    <DataTableRow key={tx.id}>
                      <DataTableCell className="whitespace-nowrap tabular-nums text-ink-secondary">
                        {formattedDate}
                      </DataTableCell>

                      <DataTableCell>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <TransactionTypeBadge type={tx.type} />
                          {tx.isFullLiquidation && (
                            <Badge variant="warning">Liquidación total</Badge>
                          )}
                        </div>
                      </DataTableCell>

                      <DataTableCell>
                        <div className="flex flex-wrap items-center gap-2 font-medium text-ink-primary">
                          <span>{sourceName}</span>
                          <ArrowRight
                            aria-hidden="true"
                            className="h-3.5 w-3.5 shrink-0 text-ink-muted"
                          />
                          <span>{targetName}</span>
                        </div>
                      </DataTableCell>

                      <DataTableCell>
                        {tx.notes !== null ? (
                          <span
                            title={tx.notes}
                            className="block max-w-[220px] truncate text-xs text-ink-muted"
                          >
                            {tx.notes}
                          </span>
                        ) : (
                          <span className="text-xs text-ink-muted">—</span>
                        )}
                      </DataTableCell>

                      <DataTableCell align="right">
                        <span
                          className={cn(
                            "whitespace-nowrap font-semibold tabular-nums",
                            tx.type === "sell"
                              ? "text-positive-text"
                              : "text-ink-primary",
                          )}
                        >
                          {formatCentsToEur(tx.amountCents)}
                        </span>
                      </DataTableCell>

                      <DataTableCell align="right">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              aria-label={`Acciones del movimiento del ${formattedDate}`}
                              className="h-8 w-8"
                            >
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem
                              onSelect={() => handleOpenEdit(tx)}
                            >
                              <Pencil className="h-3.5 w-3.5 text-ink-muted" />
                              Editar
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              variant="destructive"
                              onSelect={() => {
                                setActionError(null);
                                setDeleteTarget(tx);
                              }}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Eliminar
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

      <TransactionDrawer
        open={drawerOpen}
        onOpenChange={handleDrawerOpenChange}
        transaction={editingTransaction}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteTarget(null);
          }
        }}
        title="¿Eliminar este movimiento?"
        description={
          deleteTarget !== null
            ? `Se eliminará permanentemente el movimiento del ${formatIsoDateToEs(deleteTarget.date)} por ${formatCentsToEur(deleteTarget.amountCents)}. Esta acción no desarchiva vehículos ni elimina valoraciones previas automáticamente.`
            : "Esta acción eliminará el movimiento de forma permanente."
        }
        confirmLabel="Eliminar movimiento"
        variant="destructive"
        isLoading={deleteMutation.isPending}
        onConfirm={handleConfirmDelete}
      />
    </section>
  );
}
