import {
  ArrowLeftRight,
  ArrowRight,
  MoreHorizontal,
  Pencil,
  SearchX,
  Trash2,
} from "lucide-react";
import type { TransactionDto } from "@/shared/contracts/transactions.contract";
import { formatCentsToEur } from "@/shared/formatters";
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
import {
  formatIsoDateToEs,
  getTransactionSourceName,
  getTransactionTargetName,
} from "@/ui/features/transactions/utils";
import { cn } from "@/ui/lib/utils";

function TransactionRow({
  tx,
  onEdit,
  onRequestDelete,
}: {
  tx: TransactionDto;
  onEdit: (tx: TransactionDto) => void;
  onRequestDelete: (tx: TransactionDto) => void;
}) {
  const formattedDate = formatIsoDateToEs(tx.date);

  return (
    <DataTableRow>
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
          <span>{getTransactionSourceName(tx)}</span>
          <ArrowRight
            aria-hidden="true"
            className="h-3.5 w-3.5 shrink-0 text-ink-muted"
          />
          <span>{getTransactionTargetName(tx)}</span>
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
            tx.type === "sell" ? "text-positive-text" : "text-ink-primary",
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
            <DropdownMenuItem onSelect={() => onEdit(tx)}>
              <Pencil className="h-3.5 w-3.5 text-ink-muted" />
              Editar
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              variant="destructive"
              onSelect={() => onRequestDelete(tx)}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Eliminar
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </DataTableCell>
    </DataTableRow>
  );
}

export interface TransactionsTableCardProps {
  transactions: readonly TransactionDto[];
  totalCount: number;
  isLoading: boolean;
  hasActiveFilters: boolean;
  onClearFilters: () => void;
  onOpenCreate: () => void;
  onEdit: (tx: TransactionDto) => void;
  onRequestDelete: (tx: TransactionDto) => void;
}

export function TransactionsTableCard({
  transactions,
  totalCount,
  isLoading,
  hasActiveFilters,
  onClearFilters,
  onOpenCreate,
  onEdit,
  onRequestDelete,
}: TransactionsTableCardProps) {
  const countLabel = `${totalCount} ${totalCount === 1 ? "movimiento" : "movimientos"}`;

  return (
    <DataTableCard
      title="Libro de movimientos"
      badge={
        <Badge variant="neutral" className="tabular-nums">
          {countLabel}
        </Badge>
      }
      headerRight="Ordenado por fecha descendente"
      isLoading={isLoading}
      skeletonRows={5}
      skeletonColumns={6}
      isEmpty={!isLoading && transactions.length === 0}
      emptyState={
        hasActiveFilters ? (
          <EmptyState
            icon={<SearchX className="h-5 w-5" />}
            title="No hay movimientos con estos filtros"
            description="Prueba a ajustar el rango de fechas, el tipo de operación o la cuenta y vehículo seleccionados."
            action={{
              label: "Limpiar filtros",
              onClick: onClearFilters,
            }}
          />
        ) : (
          <EmptyState
            icon={<ArrowLeftRight className="h-5 w-5" />}
            title="Aún no hay movimientos de capital"
            description="Registra transferencias entre cuentas, compras a cartera, reembolsos o traspasos entre vehículos."
            action={{
              label: "+ Registrar primer movimiento",
              onClick: onOpenCreate,
            }}
          />
        )
      }
      footer={
        <div className="flex flex-wrap items-center justify-between gap-4">
          <span className="text-xs text-ink-muted">
            Los saldos de cuentas y vehículos se recalculan automáticamente en
            servidor.
          </span>
          <span className="text-xs font-medium tabular-nums text-ink-secondary">
            {countLabel}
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
          {transactions.map((tx) => (
            <TransactionRow
              key={tx.id}
              tx={tx}
              onEdit={onEdit}
              onRequestDelete={onRequestDelete}
            />
          ))}
        </DataTableBody>
      </DataTable>
    </DataTableCard>
  );
}
