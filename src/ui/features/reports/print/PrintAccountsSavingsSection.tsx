import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  XAxis,
  YAxis,
} from "recharts";
import type { ListCatalogOptionsResponseDto } from "@/shared/contracts/catalog-options.contract";
import type { MonthlyFlowHistoryPointDto } from "@/shared/contracts/monthly-flows.contract";
import type { ExecutiveAccountsSectionDto } from "@/shared/contracts/reports.contract";
import {
  formatCentsCompactEur,
  formatCentsToEur,
  getAccountTypeLabel,
} from "@/shared/formatters";
import {
  formatChartMonthTick,
  isSameCalendarYear,
} from "@/ui/features/reports/print/print-formatters.helpers";

export interface PrintAccountsSavingsSectionProps {
  readonly accounts: ExecutiveAccountsSectionDto;
  readonly savingsSeries: readonly MonthlyFlowHistoryPointDto[];
  readonly accountBucketLabels: ReadonlyMap<string, string>;
  readonly catalogOptions?: ListCatalogOptionsResponseDto | undefined;
}

function PrintSavingsComposedChart({
  savingsSeries,
}: {
  readonly savingsSeries: readonly MonthlyFlowHistoryPointDto[];
}) {
  const sameYear = isSameCalendarYear(savingsSeries);
  const chartData = savingsSeries.map((point) => ({
    label: formatChartMonthTick(point.yearMonth, sameYear),
    incomeCents: point.incomeCents,
    expenseCents: point.expenseCents,
    netSavingsCents: point.netSavingsCents,
  }));

  if (chartData.length === 0) {
    return null;
  }

  return (
    <div className="rounded-control border border-border bg-surface p-3.5">
      <div className="flex justify-center overflow-x-auto">
        <ComposedChart
          width={680}
          height={190}
          data={chartData}
          margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
        >
          <CartesianGrid
            vertical={false}
            stroke="var(--color-border)"
            strokeDasharray="3 3"
          />
          <XAxis
            dataKey="label"
            axisLine={false}
            tickLine={false}
            tick={{ fontSize: 10, fill: "var(--color-ink-muted)" }}
          />
          <YAxis
            width={54}
            axisLine={false}
            tickLine={false}
            tick={{ fontSize: 10, fill: "var(--color-ink-muted)" }}
            tickFormatter={(value: number) => formatCentsCompactEur(value)}
          />
          <Bar
            dataKey="incomeCents"
            fill="var(--color-positive)"
            radius={[3, 3, 0, 0]}
            maxBarSize={14}
            isAnimationActive={false}
          />
          <Bar
            dataKey="expenseCents"
            fill="var(--color-negative)"
            radius={[3, 3, 0, 0]}
            maxBarSize={14}
            isAnimationActive={false}
          />
          <Line
            type="monotone"
            dataKey="netSavingsCents"
            stroke="var(--color-brand)"
            strokeWidth={2}
            dot={false}
            isAnimationActive={false}
          />
        </ComposedChart>
      </div>
    </div>
  );
}

function PrintAccountsTable({
  accounts,
  accountBucketLabels,
  catalogOptions,
}: {
  readonly accounts: ExecutiveAccountsSectionDto;
  readonly accountBucketLabels: ReadonlyMap<string, string>;
  readonly catalogOptions?: ListCatalogOptionsResponseDto | undefined;
}) {
  if (accounts.rows.length === 0) {
    return (
      <p className="rounded-control border border-border bg-surface p-3.5 text-xs text-ink-muted">
        No hay cuentas activas o con saldo al cierre del periodo.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-xs">
        <thead>
          <tr className="border-b border-border text-[10px] font-semibold uppercase tracking-wide text-ink-muted">
            <th className="py-1.5 pr-2 text-left">Cuenta</th>
            <th className="py-1.5 px-2 text-left">Entidad</th>
            <th className="py-1.5 px-2 text-left">Tipo</th>
            <th className="py-1.5 px-2 text-left">Cubo</th>
            <th className="py-1.5 px-2 text-right">Ingresos</th>
            <th className="py-1.5 px-2 text-right">Gastos</th>
            <th className="py-1.5 pl-2 text-right">Saldo cierre</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border/60">
          {accounts.rows.map((row) => (
            <tr key={row.accountId}>
              <td className="py-2 pr-2 font-medium text-ink-primary">
                {row.name}
              </td>
              <td className="py-2 px-2 text-ink-secondary">
                {row.institution}
              </td>
              <td className="py-2 px-2 text-ink-secondary">
                {getAccountTypeLabel(row.type, catalogOptions)}
              </td>
              <td className="py-2 px-2 text-ink-secondary">
                {accountBucketLabels.get(row.accountId) ?? "—"}
              </td>
              <td className="py-2 px-2 text-right text-positive-text tabular-nums">
                {formatCentsToEur(row.periodIncomeCents)}
              </td>
              <td className="py-2 px-2 text-right text-negative tabular-nums">
                {formatCentsToEur(row.periodExpenseCents)}
              </td>
              <td className="py-2 pl-2 text-right font-semibold text-ink-primary tabular-nums">
                {formatCentsToEur(row.closingBalanceCents)}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t border-border-strong font-semibold text-ink-primary">
            <td colSpan={4} className="py-2 pr-2">
              Total cuentas
            </td>
            <td className="py-2 px-2 text-right text-positive-text tabular-nums">
              {formatCentsToEur(accounts.totals.periodIncomeCents)}
            </td>
            <td className="py-2 px-2 text-right text-negative tabular-nums">
              {formatCentsToEur(accounts.totals.periodExpenseCents)}
            </td>
            <td className="py-2 pl-2 text-right tabular-nums">
              {formatCentsToEur(accounts.totals.closingBalanceCents)}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

export function PrintAccountsSavingsSection({
  accounts,
  savingsSeries,
  accountBucketLabels,
  catalogOptions,
}: PrintAccountsSavingsSectionProps) {
  const archivedNote =
    accounts.archivedInPeriodCount === 1
      ? "Nota: 1 cuenta archivada con actividad durante el periodo está incluida en las series y totales históricos."
      : `Nota: ${accounts.archivedInPeriodCount} cuentas archivadas con actividad durante el periodo están incluidas en las series y totales históricos.`;

  return (
    <section className="space-y-3 break-inside-avoid">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-sm font-semibold text-ink-primary">
          Cuentas y evolución del ahorro
        </h2>
        <div className="flex items-center gap-3.5 text-[11px] text-ink-secondary">
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="h-2 w-2 rounded-full bg-positive"
            />
            Ingresos
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="h-2 w-2 rounded-full bg-negative"
            />
            Gastos
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="h-0.5 w-3 bg-brand" />
            Ahorro neto
          </span>
        </div>
      </div>

      <PrintSavingsComposedChart savingsSeries={savingsSeries} />
      <PrintAccountsTable
        accounts={accounts}
        accountBucketLabels={accountBucketLabels}
        catalogOptions={catalogOptions}
      />

      {accounts.archivedInPeriodCount > 0 && (
        <p className="text-[11px] italic text-ink-muted">{archivedNote}</p>
      )}
    </section>
  );
}
