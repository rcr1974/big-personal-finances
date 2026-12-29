import { CalendarRange } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import type { ListCatalogOptionsResponseDto } from "@/shared/contracts/catalog-options.contract";
import type {
  ChartRange,
  MonthlyFlowRowDto,
  RetroactiveWarningDto,
  UpsertMonthlyFlowInput,
} from "@/shared/contracts/monthly-flows.contract";
import { formatCentsToEur, formatRatioToPercent } from "@/shared/formatters";
import {
  useMonthlyFlows,
  useMonthlyFlowsHistory,
  useUpsertMonthlyFlow,
} from "@/ui/api/monthly-flows.api";
import {
  DataTable,
  DataTableBody,
  DataTableCard,
  DataTableHead,
  DataTableHeader,
  DataTableRow,
} from "@/ui/components/DataTableCard";
import { EmptyState } from "@/ui/components/EmptyState";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { MonthNavigator } from "@/ui/components/MonthNavigator";
import { PercentBadge } from "@/ui/components/PercentBadge";
import { Badge } from "@/ui/components/ui/badge";
import { getCurrentYearMonth } from "@/ui/features/accounts/account-labels";
import { IncomeExpenseChart } from "@/ui/features/accounts/IncomeExpenseChart";
import {
  type FlowFieldKey,
  MonthlyFlowAccountRow,
  MonthlyFlowTotalsFooter,
} from "@/ui/features/accounts/MonthlyFlowTableRows";
import { cn } from "@/ui/lib/utils";

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.length > 0) {
    return error.message;
  }
  return fallback;
}

function getSavingsRateVariant(
  ratio: number | null | undefined,
): "positive" | "negative" | "neutral" {
  if (ratio === null || ratio === undefined || ratio === 0) {
    return "neutral";
  }
  return ratio > 0 ? "positive" : "negative";
}

export interface MonthlyFlowTabProps {
  initialYearMonth?: string;
  catalogOptions?: ListCatalogOptionsResponseDto | undefined;
  onGoToCatalog: () => void;
}

export function MonthlyFlowTab({
  initialYearMonth,
  catalogOptions,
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
    fieldKey: FlowFieldKey,
    input: UpsertMonthlyFlowInput,
    successMessage: string,
  ) {
    setSavingKey(`${row.accountId}:${fieldKey}`);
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
              <PercentBadge
                variant={getSavingsRateVariant(totals.savingsRateRatio)}
              >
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
          message={warnings.map((item) => item.message).join(" ")}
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
              {rows.map((row) => (
                <MonthlyFlowAccountRow
                  key={row.accountId}
                  row={row}
                  catalogOptions={catalogOptions}
                  savingKey={savingKey}
                  onSaveFlow={saveRowFlow}
                />
              ))}
            </DataTableBody>

            {totals !== undefined && (
              <MonthlyFlowTotalsFooter totals={totals} rowsCount={rows.length} />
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
