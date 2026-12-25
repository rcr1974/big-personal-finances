import { ArrowRight, Repeat } from "lucide-react";
import { Link } from "react-router-dom";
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
import { formatIsoDateToEs } from "@/ui/features/portfolio/utils";

export interface VehicleLinkedTransactionsTableProps {
  transactions: readonly TransactionDto[];
  isLoading: boolean;
}

export function VehicleLinkedTransactionsTable({
  transactions,
  isLoading,
}: VehicleLinkedTransactionsTableProps) {
  return (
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
      isLoading={isLoading}
      skeletonRows={3}
      skeletonColumns={5}
      isEmpty={!isLoading && transactions.length === 0}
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
  );
}
