import { Landmark } from "lucide-react";
import type { MonthlyFlowRowDto } from "@/shared/contracts/monthly-flows.contract";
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
import { ReconcilePopover } from "@/ui/components/domain/ReconcilePopover";
import { EmptyState } from "@/ui/components/EmptyState";
import { InlineMoneyCell } from "@/ui/components/InlineMoneyCell";
import { Badge } from "@/ui/components/ui/badge";
import { ACCOUNT_TYPE_LABELS } from "@/ui/features/monthly-close/utils";
import { cn } from "@/ui/lib/utils";

export interface EditableFlowDraft {
  incomeCents: number;
  expenseCents: number;
  adjustmentCents: number;
}

export interface Step2AccountFlowsProps {
  rows: readonly MonthlyFlowRowDto[];
  draftsByAccountId: Readonly<Record<string, EditableFlowDraft>>;
  disabled?: boolean;
  onUpdateFlow: (accountId: string, next: EditableFlowDraft) => void;
}

export function Step2AccountFlows({
  rows,
  draftsByAccountId,
  disabled = false,
  onUpdateFlow,
}: Step2AccountFlowsProps) {
  const computedRows = rows.map((row) => {
    const draft = draftsByAccountId[row.accountId];
    const incomeCents = draft?.incomeCents ?? row.incomeCents;
    const expenseCents = draft?.expenseCents ?? row.expenseCents;
    const adjustmentCents = draft?.adjustmentCents ?? row.adjustmentCents;
    const baseBalanceCents =
      row.openingBalanceCents +
      incomeCents -
      expenseCents +
      row.netCapitalMovementsCents;
    const closingBalanceCents = baseBalanceCents + adjustmentCents;

    return {
      row,
      incomeCents,
      expenseCents,
      adjustmentCents,
      baseBalanceCents,
      closingBalanceCents,
    };
  });

  const totalClosingCents = computedRows.reduce(
    (sum, item) => sum + item.closingBalanceCents,
    0,
  );

  return (
    <DataTableCard
      title="Cuentas bancarias y liquidez"
      badge={
        <Badge variant="neutral" className="tabular-nums">
          {rows.length} {rows.length === 1 ? "cuenta" : "cuentas"}
        </Badge>
      }
      headerRight={
        <div className="flex items-center gap-2 text-right">
          <span className="text-xs text-ink-muted">Total calculado:</span>
          <span className="font-display text-base font-bold text-ink-primary tabular-nums">
            {formatCentsToEur(totalClosingCents)}
          </span>
        </div>
      }
      isEmpty={rows.length === 0}
      emptyState={
        <EmptyState
          icon={<Landmark className="h-5 w-5" />}
          title="Sin cuentas visibles en este mes"
          description="No tienes cuentas activas para este periodo. Puedes continuar al Paso 3 para valorar tu cartera."
        />
      }
      footer={
        <p className="text-xs text-ink-muted">
          Movimientos de capital del Paso 1 ya aplicados automáticamente. Haz
          clic en Ingresos, Gastos o «Cuadrar saldo» para ajustar cada cuenta.
        </p>
      }
    >
      <DataTable>
        <DataTableHeader>
          <DataTableRow hoverable={false}>
            <DataTableHead>Cuenta</DataTableHead>
            <DataTableHead align="right">Saldo anterior</DataTableHead>
            <DataTableHead align="right">Ingresos (€)</DataTableHead>
            <DataTableHead align="right">Gastos (€)</DataTableHead>
            <DataTableHead align="right">Mov. Capital (auto)</DataTableHead>
            <DataTableHead align="right">Ajuste</DataTableHead>
            <DataTableHead align="right">Saldo calculado</DataTableHead>
            <DataTableHead align="right">Acción</DataTableHead>
          </DataTableRow>
        </DataTableHeader>

        <DataTableBody>
          {computedRows.map(
            ({
              row,
              incomeCents,
              expenseCents,
              adjustmentCents,
              baseBalanceCents,
              closingBalanceCents,
            }) => (
              <DataTableRow
                key={row.accountId}
                className={cn(row.isArchived && "bg-surface-subtle/20")}
              >
                <DataTableCell>
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-ink-primary">
                        {row.accountName}
                      </span>
                      {row.isArchived && (
                        <Badge variant="neutral">Archivada</Badge>
                      )}
                    </div>
                    <p className="text-xs text-ink-muted">
                      {row.institution} · {ACCOUNT_TYPE_LABELS[row.accountType]}
                    </p>
                  </div>
                </DataTableCell>

                <DataTableCell
                  align="right"
                  className="whitespace-nowrap text-ink-secondary tabular-nums"
                >
                  {formatCentsToEur(row.openingBalanceCents)}
                </DataTableCell>

                <DataTableCell align="right" className="whitespace-nowrap">
                  <InlineMoneyCell
                    valueCents={incomeCents}
                    allowNegative={false}
                    tone="positive"
                    disabled={disabled}
                    ariaLabel={`Ingresos de ${row.accountName}`}
                    onSave={(nextIncomeCents) => {
                      onUpdateFlow(row.accountId, {
                        incomeCents: nextIncomeCents,
                        expenseCents,
                        adjustmentCents,
                      });
                    }}
                  />
                </DataTableCell>

                <DataTableCell align="right" className="whitespace-nowrap">
                  <InlineMoneyCell
                    valueCents={expenseCents}
                    allowNegative={false}
                    tone="negative"
                    disabled={disabled}
                    ariaLabel={`Gastos de ${row.accountName}`}
                    onSave={(nextExpenseCents) => {
                      onUpdateFlow(row.accountId, {
                        incomeCents,
                        expenseCents: nextExpenseCents,
                        adjustmentCents,
                      });
                    }}
                  />
                </DataTableCell>

                <DataTableCell
                  align="right"
                  className={cn(
                    "whitespace-nowrap tabular-nums",
                    row.netCapitalMovementsCents > 0
                      ? "font-medium text-positive-text"
                      : "text-ink-secondary",
                  )}
                >
                  {formatCentsToEur(row.netCapitalMovementsCents, {
                    showSign: true,
                  })}
                </DataTableCell>

                <DataTableCell
                  align="right"
                  className={cn(
                    "whitespace-nowrap tabular-nums",
                    adjustmentCents !== 0
                      ? "font-medium text-warning-text"
                      : "text-ink-muted",
                  )}
                >
                  {formatCentsToEur(adjustmentCents, { showSign: true })}
                </DataTableCell>

                <DataTableCell align="right" className="whitespace-nowrap">
                  <span
                    className={cn(
                      "font-semibold tabular-nums",
                      closingBalanceCents < 0
                        ? "text-negative"
                        : "text-ink-primary",
                    )}
                  >
                    {formatCentsToEur(closingBalanceCents)}
                  </span>
                </DataTableCell>

                <DataTableCell align="right" className="whitespace-nowrap">
                  <ReconcilePopover
                    accountName={row.accountName}
                    baseBalanceCents={baseBalanceCents}
                    currentAdjustmentCents={adjustmentCents}
                    isPending={disabled}
                    triggerLabel="Cuadrar saldo"
                    onReconcile={(nextAdjustmentCents) => {
                      onUpdateFlow(row.accountId, {
                        incomeCents,
                        expenseCents,
                        adjustmentCents: nextAdjustmentCents,
                      });
                    }}
                  />
                </DataTableCell>
              </DataTableRow>
            ),
          )}
        </DataTableBody>
      </DataTable>
    </DataTableCard>
  );
}
