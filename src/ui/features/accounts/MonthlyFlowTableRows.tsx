import { Link } from "react-router-dom";
import type { ListCatalogOptionsResponseDto } from "@/shared/contracts/catalog-options.contract";
import type {
  GetMonthlyFlowsResponseDto,
  MonthlyFlowRowDto,
  UpsertMonthlyFlowInput,
} from "@/shared/contracts/monthly-flows.contract";
import { formatCentsToEur, getAccountTypeLabel } from "@/shared/formatters";
import {
  DataTableCell,
  DataTableFooter,
  DataTableRow,
} from "@/ui/components/DataTableCard";
import { InlineMoneyCell } from "@/ui/components/InlineMoneyCell";
import { ReconcilePopover } from "@/ui/components/domain/ReconcilePopover";
import { Badge } from "@/ui/components/ui/badge";
import { cn } from "@/ui/lib/utils";

export type FlowFieldKey = "income" | "expense" | "adjustment";

export interface MonthlyFlowAccountRowProps {
  row: MonthlyFlowRowDto;
  catalogOptions?: ListCatalogOptionsResponseDto | undefined;
  savingKey: string | null;
  onSaveFlow: (
    row: MonthlyFlowRowDto,
    fieldKey: FlowFieldKey,
    input: UpsertMonthlyFlowInput,
    successMessage: string,
  ) => Promise<void>;
}

export function MonthlyFlowAccountRow({
  row,
  catalogOptions,
  savingKey,
  onSaveFlow,
}: MonthlyFlowAccountRowProps) {
  const baseBalanceCents = row.closingBalanceCents - row.adjustmentCents;
  const isNegativeClosing = row.closingBalanceCents < 0;

  return (
    <DataTableRow className={cn(row.isArchived && "bg-surface-subtle/20")}>
      <DataTableCell>
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <span className="font-medium text-ink-primary">
              {row.accountName}
            </span>
            {row.isArchived && <Badge variant="neutral">Archivada</Badge>}
          </div>
          <p className="text-xs text-ink-muted">
            {row.institution} · {getAccountTypeLabel(row.accountType, catalogOptions)}
          </p>
        </div>
      </DataTableCell>

      <DataTableCell
        align="right"
        className="whitespace-nowrap tabular-nums text-ink-secondary"
      >
        {formatCentsToEur(row.openingBalanceCents)}
      </DataTableCell>

      <DataTableCell align="right" className="whitespace-nowrap">
        <InlineMoneyCell
          valueCents={row.incomeCents}
          allowNegative={false}
          tone="positive"
          ariaLabel={`Ingresos de ${row.accountName}`}
          isSaving={savingKey === `${row.accountId}:income`}
          onSave={(nextIncomeCents) =>
            onSaveFlow(
              row,
              "income",
              {
                incomeCents: nextIncomeCents,
                expenseCents: row.expenseCents,
                adjustmentCents: row.adjustmentCents,
              },
              `Ingresos de «${row.accountName}» actualizados.`,
            )
          }
        />
      </DataTableCell>

      <DataTableCell align="right" className="whitespace-nowrap">
        <InlineMoneyCell
          valueCents={row.expenseCents}
          allowNegative={false}
          tone="negative"
          ariaLabel={`Gastos de ${row.accountName}`}
          isSaving={savingKey === `${row.accountId}:expense`}
          onSave={(nextExpenseCents) =>
            onSaveFlow(
              row,
              "expense",
              {
                incomeCents: row.incomeCents,
                expenseCents: nextExpenseCents,
                adjustmentCents: row.adjustmentCents,
              },
              `Gastos de «${row.accountName}» actualizados.`,
            )
          }
        />
      </DataTableCell>

      <DataTableCell align="right" className="whitespace-nowrap">
        <Link
          to="/transactions"
          title="Ver movimientos en Transacciones"
          aria-label={`Ver movimientos en Transacciones de ${row.accountName}`}
          className={cn(
            "inline-block tabular-nums underline-offset-4 transition-colors hover:underline",
            row.netCapitalMovementsCents > 0
              ? "font-medium text-positive-text"
              : "text-ink-secondary",
          )}
        >
          {formatCentsToEur(row.netCapitalMovementsCents, { showSign: true })}
        </Link>
      </DataTableCell>

      <DataTableCell align="right" className="whitespace-nowrap">
        <div className="inline-flex items-center justify-end gap-1.5">
          <span
            className={cn(
              "tabular-nums",
              row.adjustmentCents !== 0
                ? "font-medium text-warning-text"
                : "text-ink-muted",
            )}
          >
            {formatCentsToEur(row.adjustmentCents, { showSign: true })}
          </span>
          <ReconcilePopover
            accountName={row.accountName}
            baseBalanceCents={baseBalanceCents}
            currentAdjustmentCents={row.adjustmentCents}
            isPending={savingKey === `${row.accountId}:adjustment`}
            onReconcile={(nextAdjustmentCents) =>
              onSaveFlow(
                row,
                "adjustment",
                {
                  incomeCents: row.incomeCents,
                  expenseCents: row.expenseCents,
                  adjustmentCents: nextAdjustmentCents,
                },
                `Saldo de «${row.accountName}» cuadrado correctamente.`,
              )
            }
          />
        </div>
      </DataTableCell>

      <DataTableCell align="right" className="whitespace-nowrap">
        <span
          className={cn(
            "font-semibold tabular-nums",
            isNegativeClosing ? "text-negative" : "text-ink-primary",
          )}
        >
          {formatCentsToEur(row.closingBalanceCents)}
        </span>
      </DataTableCell>
    </DataTableRow>
  );
}

export function MonthlyFlowTotalsFooter({
  totals,
  rowsCount,
}: {
  totals: GetMonthlyFlowsResponseDto["totals"];
  rowsCount: number;
}) {
  return (
    <DataTableFooter>
      <DataTableRow hoverable={false}>
        <DataTableCell>
          <div className="flex items-center gap-2">
            <span className="font-semibold text-ink-primary">
              Totales del periodo
            </span>
            <span className="text-xs font-normal tabular-nums text-ink-muted">
              {rowsCount} {rowsCount === 1 ? "cuenta" : "cuentas"}
            </span>
          </div>
        </DataTableCell>
        <DataTableCell
          align="right"
          className="whitespace-nowrap font-semibold tabular-nums"
        >
          {formatCentsToEur(totals.openingBalanceCents)}
        </DataTableCell>
        <DataTableCell
          align="right"
          className="whitespace-nowrap font-semibold tabular-nums text-positive-text"
        >
          {formatCentsToEur(totals.incomeCents)}
        </DataTableCell>
        <DataTableCell
          align="right"
          className="whitespace-nowrap font-semibold tabular-nums text-negative"
        >
          {formatCentsToEur(totals.expenseCents)}
        </DataTableCell>
        <DataTableCell
          align="right"
          className="whitespace-nowrap font-semibold tabular-nums text-ink-secondary"
        >
          {formatCentsToEur(totals.netCapitalMovementsCents, {
            showSign: true,
          })}
        </DataTableCell>
        <DataTableCell
          align="right"
          className={cn(
            "whitespace-nowrap font-semibold tabular-nums",
            totals.adjustmentCents !== 0
              ? "text-warning-text"
              : "text-ink-muted",
          )}
        >
          {formatCentsToEur(totals.adjustmentCents, { showSign: true })}
        </DataTableCell>
        <DataTableCell
          align="right"
          className={cn(
            "whitespace-nowrap font-semibold tabular-nums",
            totals.closingBalanceCents < 0
              ? "text-negative"
              : "text-ink-primary",
          )}
        >
          {formatCentsToEur(totals.closingBalanceCents)}
        </DataTableCell>
      </DataTableRow>
    </DataTableFooter>
  );
}
