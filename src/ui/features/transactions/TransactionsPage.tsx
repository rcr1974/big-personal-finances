import { Plus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { IsoDateSchema } from "@/shared/contracts/common.contract";
import type { TransactionType } from "@/shared/contracts/enums.contract";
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
import { InlineBanner } from "@/ui/components/InlineBanner";
import { SectionHelpLink } from "@/ui/components/SectionHelpLink";
import { Button } from "@/ui/components/ui/button";
import { TransactionDrawer } from "@/ui/components/domain/TransactionDrawer";
import { TransactionsFilterBar } from "@/ui/features/transactions/TransactionsFilterBar";
import { TransactionsTableCard } from "@/ui/features/transactions/TransactionsTableCard";
import {
  formatIsoDateToEs,
  getErrorMessage,
} from "@/ui/features/transactions/utils";

function toValidIsoDateOrUndefined(value: string): string | undefined {
  if (value.length === 0) {
    return undefined;
  }
  return IsoDateSchema.safeParse(value).success ? value : undefined;
}

function buildTransactionsQueryFilters(params: {
  fromDateInput: string;
  toDateInput: string;
  selectedType: TransactionType | undefined;
  selectedAccountId: string | undefined;
  selectedVehicleId: string | undefined;
}): ListTransactionsQuery {
  const fromDate = toValidIsoDateOrUndefined(params.fromDateInput);
  const toDate = toValidIsoDateOrUndefined(params.toDateInput);

  return {
    ...(fromDate !== undefined ? { fromDate } : {}),
    ...(toDate !== undefined ? { toDate } : {}),
    ...(params.selectedType !== undefined ? { type: params.selectedType } : {}),
    ...(params.selectedAccountId !== undefined
      ? { accountId: params.selectedAccountId }
      : {}),
    ...(params.selectedVehicleId !== undefined
      ? { vehicleId: params.selectedVehicleId }
      : {}),
  };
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

  const queryFilters = buildTransactionsQueryFilters({
    fromDateInput,
    toDateInput,
    selectedType,
    selectedAccountId,
    selectedVehicleId,
  });

  const transactionsQuery = useTransactions(queryFilters);
  const accountsQuery = useAccounts(true);
  const vehiclesQuery = useVehicles({ includeArchived: true });
  const deleteMutation = useDeleteTransaction();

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
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-2xl font-semibold tracking-tight text-ink-primary">
              Movimientos de Capital
            </h1>
            <SectionHelpLink sectionId="transactions" />
          </div>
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

      <TransactionsFilterBar
        fromDateInput={fromDateInput}
        onFromDateChange={setFromDateInput}
        toDateInput={toDateInput}
        onToDateChange={setToDateInput}
        selectedType={selectedType}
        onTypeChange={setSelectedType}
        selectedAccountId={selectedAccountId}
        onAccountChange={setSelectedAccountId}
        selectedVehicleId={selectedVehicleId}
        onVehicleChange={setSelectedVehicleId}
        accounts={accountsQuery.data?.accounts ?? []}
        vehicles={vehiclesQuery.data?.vehicles ?? []}
        hasActiveFilters={hasActiveFilters}
        onClearFilters={handleClearFilters}
      />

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

          <TransactionsTableCard
            transactions={transactionsQuery.data?.transactions ?? []}
            totalCount={transactionsQuery.data?.totalCount ?? 0}
            isLoading={transactionsQuery.isLoading}
            hasActiveFilters={hasActiveFilters}
            onClearFilters={handleClearFilters}
            onOpenCreate={handleOpenCreate}
            onEdit={handleOpenEdit}
            onRequestDelete={(tx) => {
              setActionError(null);
              setDeleteTarget(tx);
            }}
          />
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
