import { CalendarRange } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import type {
  ChartRange,
  MonthlyFlowRowDto,
  RetroactiveWarningDto,
  UpsertMonthlyFlowInput,
} from "@/shared/contracts/monthly-flows.contract";
import {
  formatCentsToEur,
  formatRatioToPercent,
} from "@/shared/formatters";
import {
  useMonthlyFlows,
  useMonthlyFlowsHistory,
  useUpsertMonthlyFlow,
} from "@/ui/api/monthly-flows.api";
import {
  DataTable,
  DataTableBody,
  DataTableCard,
  DataTableCell,
  DataTableFooter,
  DataTableHead,
  DataTableHeader,
  DataTableRow,
} from "@/ui/components/DataTableCard";
import { EmptyState } from "@/ui/components/EmptyState";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { InlineMoneyCell } from "@/ui/components/InlineMoneyCell";
import { MonthNavigator } from "@/ui/components/MonthNavigator";
import { PercentBadge } from "@/ui/components/PercentBadge";
import { Badge } from "@/ui/components/ui/badge";
import {
  ACCOUNT_TYPE_LABELS,
  getCurrentYearMonth,
} from "@/ui/features/accounts/account-labels";
import { IncomeExpenseChart } from "@/ui/features/accounts/IncomeExpenseChart";
import { ReconcilePopover } from "@/ui/components/domain/ReconcilePopover";
import { cn } from "@/ui/lib/utils";

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.length > 0) {
    return error.message;
  }
  return fallback;
}

export interface MonthlyFlowTabProps {
  initialYearMonth?: string;
  onGoToCatalog: () => void;
}

export function MonthlyFlowTab({
  initialYearMonth,
  onGoToCatalog,
}: MonthlyFlowTabProps) {
  const [yearMonth, setYearMonth] = useState<string>(
    () => initialYearMonth ?? getCurrentYearMonth(),
  );
  const [chartRange, setChartRange] = useState<ChartRange>("1y");
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<readonly RetroactiveWarningDto[]>(
    [],
  );
  const [mutationError, setMutationError] = useState<string | null>(null);

  const flowsQuery = useMonthlyFlows(yearMonth);
  const historyQuery = useMonthlyFlowsHistory(chartRange);
  const upsertMutation = useUpsertMonthlyFlow();

  function handleMonthChange(nextYearMonth: string) {
    setYearMonth(nextYearMonth);
    setWarnings([]);
    setMutationError(null);
  }

  async function saveRowFlow(
    row: MonthlyFlowRowDto,
    fieldKey: "income" | "expense" | "adjustment",
    input: UpsertMonthlyFlowInput,
    successMessage: string,
  ) {
    const key = `${row.accountId}:${fieldKey}`;
    setSavingKey(key);
    setMutationError(null);
    try {
      const response = await upsertMutation.mutateAsync({
        accountId: row.accountId,
        yearMonth,
        input,
      });
      setWarnings(response.warnings);
      toast.success(successMessage);
    } catch (err) {
      const message = getErrorMessage(
        err,
        "No se pudo guardar el flujo mensual. Inténtalo de nuevo.",
      );
      setMutationError(message);
      toast.error(message);
    } finally {
      setSavingKey(null);
    }
  }

  const data = flowsQuery.data;
  const rows = data?.rows ?? [];
  const totals = data?.totals;

  const savingsRateVariant =
    totals?.savingsRateRatio === null || totals === undefined
      ? "neutral"
      : totals.savingsRateRatio > 0
        ? "positive"
        : totals.savingsRateRatio < 0
          ? "negative"
          : "neutral";

  const warningSummaryMessage = warnings.map((item) => item.message).join(" ");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <MonthNavigator value={yearMonth} onChange={handleMonthChange} />

        {data !== undefined && totals !== undefined && (
          <div className="flex flex-wrap items-center gap-3">
            <Badge variant={data.isMonthClosed ? "positive" : "neutral"}>
              {data.isMonthClosed ? "Mes cerrado" : "Mes abierto"}
            </Badge>

            <div className="flex items-center gap-2 rounded-control border border-border bg-surface px-3 py-1.5 shadow-card">
              <span className="text-xs text-ink-secondary">Ahorro neto:</span>
              <span
                className={cn(
                  "text-[13px] font-semibold tabular-nums",
                  totals.netSavingsCents > 0
                    ? "text-positive-text"
                    : totals.netSavingsCents < 0
                      ? "text-negative"
                      : "text-ink-primary",
                )}
              >
                {formatCentsToEur(totals.netSavingsCents, { showSign: true })}
              </span>
              <PercentBadge variant={savingsRateVariant}>
                {totals.savingsRateRatio !== null
                  ? formatRatioToPercent(totals.savingsRateRatio)
                  : "—"}
              </PercentBadge>
            </div>
          </div>
        )}
      </div>

      {warnings.length > 0 && (
        <InlineBanner
          variant="warning"
          title="Meses posteriores con ajustes afectados"
          message={warningSummaryMessage}
        />
      )}

      {mutationError !== null && (
        <InlineBanner
          variant="error"
          title="No se pudo guardar el flujo mensual"
          message={mutationError}
        />
      )}

      {flowsQuery.isError ? (
        <InlineBanner
          variant="error"
          title="No se pudo cargar el flujo mensual"
          message={getErrorMessage(
            flowsQuery.error,
            "No se pudo conectar con el servidor local.",
          )}
          onRetry={() => {
            void flowsQuery.refetch();
          }}
        />
      ) : (
        <DataTableCard
          title="Desglose por cuenta"
          badge={<Badge variant="neutral">Modo edición en línea</Badge>}
          headerRight="Haz clic en Ingresos o Gastos para editar el valor del mes."
          isLoading={flowsQuery.isLoading}
          skeletonRows={4}
          skeletonColumns={7}
          isEmpty={!flowsQuery.isLoading && rows.length === 0}
          emptyState={
            <EmptyState
              icon={<CalendarRange className="h-5 w-5" />}
              title="Sin cuentas visibles en este mes"
              description="Añade una cuenta o revisa su mes de inicio en el Catálogo de Cuentas para registrar el flujo mensual."
              action={{
                label: "Ir al Catálogo de Cuentas",
                onClick: onGoToCatalog,
              }}
            />
          }
        >
          <DataTable>
            <DataTableHeader>
              <DataTableRow hoverable={false}>
                <DataTableHead>Cuenta</DataTableHead>
                <DataTableHead align="right">Saldo inicial</DataTableHead>
                <DataTableHead align="right">Ingresos</DataTableHead>
                <DataTableHead align="right">Gastos</DataTableHead>
                <DataTableHead align="right">Mov. Capital</DataTableHead>
                <DataTableHead align="right">Ajuste</DataTableHead>
                <DataTableHead align="right">Saldo final</DataTableHead>
              </DataTableRow>
            </DataTableHeader>

            <DataTableBody>
              {rows.map((row) => {
                const baseBalanceCents =
                  row.closingBalanceCents - row.adjustmentCents;
                const isNegativeClosing = row.closingBalanceCents < 0;

                return (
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
                          {row.institution} ·{" "}
                          {ACCOUNT_TYPE_LABELS[row.accountType]}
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
                        valueCents={row.incomeCents}
                        allowNegative={false}
                        tone="positive"
                        ariaLabel={`Ingresos de ${row.accountName}`}
                        isSaving={savingKey === `${row.accountId}:income`}
                        onSave={(nextIncomeCents) =>
                          saveRowFlow(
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
                          saveRowFlow(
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
                            ? "text-positive-text font-medium"
                            : "text-ink-secondary",
                        )}
                      >
                        {formatCentsToEur(row.netCapitalMovementsCents, {
                          showSign: true,
                        })}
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
                          {formatCentsToEur(row.adjustmentCents, {
                            showSign: true,
                          })}
                        </span>
                        <ReconcilePopover
                          accountName={row.accountName}
                          baseBalanceCents={baseBalanceCents}
                          currentAdjustmentCents={row.adjustmentCents}
                          isPending={
                            savingKey === `${row.accountId}:adjustment`
                          }
                          onReconcile={(nextAdjustmentCents) =>
                            saveRowFlow(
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
                          isNegativeClosing
                            ? "text-negative"
                            : "text-ink-primary",
                        )}
                      >
                        {formatCentsToEur(row.closingBalanceCents)}
                      </span>
                    </DataTableCell>
                  </DataTableRow>
                );
              })}
            </DataTableBody>

            {totals !== undefined && (
              <DataTableFooter>
                <DataTableRow hoverable={false}>
                  <DataTableCell>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-ink-primary">
                        Totales del periodo
                      </span>
                      <span className="text-xs font-normal text-ink-muted tabular-nums">
                        {rows.length} {rows.length === 1 ? "cuenta" : "cuentas"}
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
                    className="whitespace-nowrap font-semibold text-positive-text tabular-nums"
                  >
                    {formatCentsToEur(totals.incomeCents)}
                  </DataTableCell>
                  <DataTableCell
                    align="right"
                    className="whitespace-nowrap font-semibold text-negative tabular-nums"
                  >
                    {formatCentsToEur(totals.expenseCents)}
                  </DataTableCell>
                  <DataTableCell
                    align="right"
                    className="whitespace-nowrap font-semibold text-ink-secondary tabular-nums"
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
                    {formatCentsToEur(totals.adjustmentCents, {
                      showSign: true,
                    })}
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
            )}
          </DataTable>
        </DataTableCard>
      )}

      <IncomeExpenseChart
        points={historyQuery.data?.points ?? []}
        range={chartRange}
        onRangeChange={setChartRange}
        isLoading={historyQuery.isLoading}
        error={
          historyQuery.isError
            ? getErrorMessage(
                historyQuery.error,
                "No se pudo cargar el histórico mensual.",
              )
            : null
        }
        onRetry={() => {
          void historyQuery.refetch();
        }}
      />
    </div>
  );
}
