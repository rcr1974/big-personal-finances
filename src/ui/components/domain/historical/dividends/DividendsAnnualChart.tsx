import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { AnnualDividendRowDto } from "@/shared/contracts/dividends.contract";
import { formatBpsToPercent } from "@/shared/formatters";
import { ChartCard } from "@/ui/components/ChartCard";
import { ChartTooltip } from "@/ui/components/ChartTooltip";
import {
  formatDividendAxisTick,
  formatDividendCurrencyAmount,
  toDividendPlotValue,
} from "@/ui/components/domain/historical/dividends/dividends-formatters";
import { getReturnToneClass } from "@/ui/components/domain/historical/historical-utils";

const FULL_YEAR_BAR_COLOR = "var(--color-action)";
const PARTIAL_YEAR_BAR_COLOR =
  "color-mix(in srgb, var(--color-action) 45%, white)";

export interface DividendsAnnualTooltipContentProps {
  readonly active?: boolean | undefined;
  readonly row?: AnnualDividendRowDto | undefined;
  readonly currency: string | null;
}

export function DividendsAnnualTooltipContent({
  active,
  row,
  currency,
}: DividendsAnnualTooltipContentProps) {
  if (!active || row === undefined) {
    return null;
  }

  return (
    <ChartTooltip
      title={row.isCurrentPartialYear ? `${row.year} (En curso)` : `${row.year}`}
      items={[
        {
          label: "Total / participación",
          value: formatDividendCurrencyAmount(row.totalAmountText, currency),
          color: row.isCurrentPartialYear
            ? PARTIAL_YEAR_BAR_COLOR
            : FULL_YEAR_BAR_COLOR,
        },
        {
          label: "Nº de pagos",
          value: String(row.paymentsCount),
          valueClassName: "text-ink-secondary font-medium",
        },
        {
          label: "Var. interanual",
          value: formatBpsToPercent(row.yoyChangeBps, { showSign: true }),
          valueClassName: getReturnToneClass(row.yoyChangeBps),
        },
      ]}
    />
  );
}

export interface DividendsAnnualChartProps {
  readonly annualRows: readonly AnnualDividendRowDto[];
  readonly currency: string | null;
}

interface AnnualChartDatum {
  readonly yearLabel: string;
  readonly plotAmount: number;
  readonly compactLabel: string;
  readonly isCurrentPartialYear: boolean;
  readonly row: AnnualDividendRowDto;
}

export function DividendsAnnualChart({
  annualRows,
  currency,
}: DividendsAnnualChartProps) {
  const orderedRows = [...annualRows].sort((a, b) => a.year - b.year);
  const partialRow = orderedRows.find((row) => row.isCurrentPartialYear);
  const chartData: AnnualChartDatum[] = orderedRows.map((row) => ({
    yearLabel: String(row.year),
    plotAmount: toDividendPlotValue(row.totalAmountText),
    compactLabel: formatDividendCurrencyAmount(row.totalAmountText, currency, {
      compact: true,
    }),
    isCurrentPartialYear: row.isCurrentPartialYear,
    row,
  }));

  const rowByYear = new Map<string, AnnualDividendRowDto>(
    orderedRows.map((row) => [String(row.year), row]),
  );

  const title =
    currency !== null && currency.trim().length > 0
      ? `Evolución anual de dividendos por participación (${currency.trim().toUpperCase()})`
      : "Evolución anual de dividendos por participación";

  return (
    <ChartCard
      title={title}
      headerAction={
        annualRows.length > 0 ? (
          <div className="flex flex-wrap items-center gap-4 text-xs text-ink-secondary">
            <span className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="inline-block h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: FULL_YEAR_BAR_COLOR }}
              />
              Año completo
            </span>
            {partialRow !== undefined && (
              <span className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="inline-block h-2.5 w-2.5 rounded-sm"
                  style={{ backgroundColor: PARTIAL_YEAR_BAR_COLOR }}
                />
                Año en curso ({partialRow.year})
              </span>
            )}
          </div>
        ) : undefined
      }
      isEmpty={annualRows.length === 0}
      emptyState={
        <p className="rounded-control border border-border bg-surface-subtle/50 px-4 py-6 text-[13px] text-ink-secondary">
          Sin pagos de dividendos registrados en el período consultado.
        </p>
      }
    >
      <ResponsiveContainer
        width="100%"
        height="100%"
        minWidth={0}
        initialDimension={{ width: 720, height: 288 }}
      >
        <BarChart
          data={chartData}
          margin={{ top: 26, right: 12, bottom: 0, left: 4 }}
          barCategoryGap="28%"
        >
          <CartesianGrid
            vertical={false}
            stroke="var(--color-border)"
            strokeDasharray="3 3"
          />
          <XAxis
            dataKey="yearLabel"
            axisLine={false}
            tickLine={false}
            tick={{ fill: "var(--color-ink-muted)", fontSize: 12 }}
            dy={8}
          />
          <YAxis
            tickFormatter={(value: number) =>
              formatDividendAxisTick(value, currency)
            }
            axisLine={false}
            tickLine={false}
            tick={{ fill: "var(--color-ink-muted)", fontSize: 12 }}
            width={68}
          />
          <Tooltip
            cursor={{ fill: "var(--color-surface-subtle)", opacity: 0.6 }}
            content={(tooltipProps) => {
              const yearKey =
                tooltipProps.label !== undefined
                  ? String(tooltipProps.label)
                  : "";
              return (
                <DividendsAnnualTooltipContent
                  active={tooltipProps.active}
                  row={rowByYear.get(yearKey)}
                  currency={currency}
                />
              );
            }}
          />
          <Bar
            dataKey="plotAmount"
            name="Dividendo anual"
            radius={[4, 4, 0, 0]}
            maxBarSize={44}
          >
            {chartData.map((entry) => (
              <Cell
                key={entry.yearLabel}
                fill={
                  entry.isCurrentPartialYear
                    ? PARTIAL_YEAR_BAR_COLOR
                    : FULL_YEAR_BAR_COLOR
                }
              />
            ))}
            <LabelList
              dataKey="compactLabel"
              position="top"
              offset={8}
              style={{
                fill: "var(--color-ink-secondary)",
                fontSize: 11,
                fontWeight: 600,
                fontVariantNumeric: "tabular-nums",
              }}
            />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}
