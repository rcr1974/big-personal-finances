import { ArrowLeftRight, ArrowRight, Plus } from "lucide-react";
import { useState } from "react";
import type { TransactionDto } from "@/shared/contracts/transactions.contract";
import { formatCentsToEur, formatYearMonthLong } from "@/shared/formatters";
import {
  DataTable,
  DataTableBody,
  DataTableCard,
  DataTableCell,
  DataTableHead,
  DataTableHeader,
  DataTableRow,
} from "@/ui/components/DataTableCard";
import { TransactionDrawer } from "@/ui/components/domain/TransactionDrawer";
import { EmptyState } from "@/ui/components/EmptyState";
import { TransactionTypeBadge } from "@/ui/components/TransactionTypeBadge";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import {
  formatIsoDateToEs,
  getDefaultDateForYearMonth,
  getTransactionSourceName,
  getTransactionTargetName,
} from "@/ui/features/monthly-close/utils";
import { cn } from "@/ui/lib/utils";

export interface Step1TransactionsProps {
  yearMonth: string;
  transactions: readonly TransactionDto[];
  disabled?: boolean;
  onTransactionRecorded?: () => void;
}

export function Step1Transactions({
  yearMonth,
  transactions,
  disabled = false,
  onTransactionRecorded,
}: Step1TransactionsProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  const monthLabel = formatYearMonthLong(yearMonth);
  const defaultDate = getDefaultDateForYearMonth(yearMonth);

  return (
    <>
      <DataTableCard
        title="Movimientos de capital del mes"
        badge={
          <Badge variant="neutral" className="tabular-nums">
            {transactions.length}{" "}
            {transactions.length === 1 ? "movimiento" : "movimientos"}
          </Badge>
        }
        headerRight={
          <Button
            type="button"
            size="sm"
            disabled={disabled}
            onClick={() => setDrawerOpen(true)}
            className="bg-brand text-white hover:bg-brand-hover"
          >
            <Plus className="h-3.5 w-3.5" />
            Registrar movimiento
          </Button>
        }
        isEmpty={transactions.length === 0}
        emptyState={
          <EmptyState
            icon={<ArrowLeftRight className="h-5 w-5" />}
            title={`Sin movimientos de capital en ${monthLabel}`}
            description="Si hiciste transferencias, compras, ventas o traspasos este mes, regístralos aquí antes de revisar tus cuentas. Si no hubo movimientos, continúa al Paso 2."
            action={{
              label: "+ Registrar movimiento",
              onClick: () => setDrawerOpen(true),
            }}
          />
        }
        footer={
          <p className="text-xs text-ink-muted">
            Los movimientos registrados aquí se aplican automáticamente a los
            saldos del Paso 2 y a los flujos de cartera del Paso 3.
          </p>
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
            </DataTableRow>
          </DataTableHeader>
          <DataTableBody>
            {transactions.map((tx) => (
              <DataTableRow key={tx.id}>
                <DataTableCell className="whitespace-nowrap tabular-nums text-ink-secondary">
                  {formatIsoDateToEs(tx.date)}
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
                      className="block max-w-[240px] truncate text-xs text-ink-muted"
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
              </DataTableRow>
            ))}
          </DataTableBody>
        </DataTable>
      </DataTableCard>

      <TransactionDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        defaultDate={defaultDate}
        {...(onTransactionRecorded !== undefined
          ? { onSuccess: onTransactionRecorded }
          : {})}
      />
    </>
  );
}
