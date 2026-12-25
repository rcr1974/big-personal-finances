import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { MonthlyCellDto } from "@/shared/contracts/instruments.contract";
import { formatBpsToPercent, formatDecimalPrice } from "@/shared/formatters";
import { ChartTooltip } from "@/ui/components/ChartTooltip";
import {
  formatMonthYearLabel,
  getMonthlyReturnOriginLabel,
  getReturnToneClass,
} from "@/ui/components/domain/historical/historical-utils";

export interface MonthlyChartDatum {
  readonly month: number;
  readonly monthShort: string;
  readonly effectiveReturnBps: number | null;
  readonly pricePlotValue: number | null;
  readonly cell: MonthlyCellDto;
}

function getBarColor(bps: number | null): string {
  if (bps === null) {
    return "transparent";
  }
  if (bps > 0) {
    return "var(--color-positive)";
  }
  if (bps < 0) {
    return "var(--color-negative)";
  }
  return "var(--color-ink-muted)";
}

function formatAxisPrice(value: number): string {
  if (!Number.isFinite(value)) {
    return "";
  }
  return new Intl.NumberFormat("es-ES", {
    maximumFractionDigits: 2,
  }).format(value);
}

export interface MonthlyYearTooltipContentProps {
  active?: boolean | undefined;
  cell?: MonthlyCellDto | undefined;
}

export function MonthlyYearTooltipContent({
  active,
  cell,
}: MonthlyYearTooltipContentProps) {
  if (!active || cell === undefined) {
    return null;
  }

  const originLabel = getMonthlyReturnOriginLabel(cell);
  const toneColor =
    cell.effectiveReturnBps === null
      ? "var(--color-ink-muted)"
      : cell.effectiveReturnBps > 0
        ? "var(--color-positive)"
        : cell.effectiveReturnBps < 0
          ? "var(--color-negative)"
          : "var(--color-ink-secondary)";

  return (
    <ChartTooltip
      title={formatMonthYearLabel(cell.yearMonth)}
      items={[
        {
          label: "Variación mensual",
          value: formatBpsToPercent(cell.effectiveReturnBps, { showSign: true }),
          color: toneColor,
          valueClassName: getReturnToneClass(cell.effectiveReturnBps),
        },
        {
          label: "Precio cierre (Último)",
          value: formatDecimalPrice(cell.closePrice),
          color: "var(--color-brand)",
          valueClassName:
            cell.closePrice !== null ? "text-ink-primary" : "text-ink-muted",
        },
        {
          label: "Origen",
          value: originLabel,
          valueClassName: "text-ink-secondary font-medium",
        },
      ]}
    />
  );
}

interface MonthlyChartCanvasProps {
  chartData: readonly MonthlyChartDatum[];
  cellByMonthShort: ReadonlyMap<string, MonthlyCellDto>;
}

export function MonthlyReturnBarCanvas({
  chartData,
  cellByMonthShort,
}: MonthlyChartCanvasProps) {
  return (
    <ResponsiveContainer
      width="100%"
      height="100%"
      minWidth={0}
      initialDimension={{ width: 640, height: 288 }}
    >
      <BarChart
        data={[...chartData]}
        margin={{ top: 14, right: 8, bottom: 0, left: 0 }}
        barCategoryGap="28%"
      >
        <CartesianGrid
          vertical={false}
          stroke="var(--color-border)"
          strokeDasharray="3 3"
        />
        <ReferenceLine y={0} stroke="var(--color-border-strong)" />
        <XAxis
          dataKey="monthShort"
          axisLine={false}
          tickLine={false}
          tick={{ fill: "var(--color-ink-muted)", fontSize: 12 }}
          dy={8}
        />
        <YAxis
          tickFormatter={(value: number) =>
            formatBpsToPercent(value, { showSign: true, decimals: 0 })
          }
          axisLine={false}
          tickLine={false}
          tick={{ fill: "var(--color-ink-muted)", fontSize: 12 }}
          width={54}
        />
        <Tooltip
          cursor={{ fill: "var(--color-surface-subtle)", opacity: 0.6 }}
          content={(tooltipProps) => {
            const labelKey =
              tooltipProps.label !== undefined
                ? String(tooltipProps.label)
                : "";
            return (
              <MonthlyYearTooltipContent
                active={tooltipProps.active}
                cell={cellByMonthShort.get(labelKey)}
              />
            );
          }}
        />
        <Bar
          dataKey="effectiveReturnBps"
          name="Variación mensual"
          radius={[4, 4, 0, 0]}
          maxBarSize={28}
        >
          {chartData.map((entry) => (
            <Cell
              key={entry.monthShort}
              fill={getBarColor(entry.effectiveReturnBps)}
            />
          ))}
        </Bar>
        {chartData
          .filter((entry) => entry.effectiveReturnBps === null)
          .map((entry) => (
            <ReferenceDot
              key={`nd-${entry.monthShort}`}
              x={entry.monthShort}
              y={0}
              r={0}
              ifOverflow="extendDomain"
              label={{
                value: "N/D",
                position: "top",
                fill: "var(--color-ink-muted)",
                fontSize: 11,
              }}
            />
          ))}
      </BarChart>
    </ResponsiveContainer>
  );
}

export function MonthlyPriceLineCanvas({
  chartData,
  cellByMonthShort,
}: MonthlyChartCanvasProps) {
  return (
    <ResponsiveContainer
      width="100%"
      height="100%"
      minWidth={0}
      initialDimension={{ width: 640, height: 288 }}
    >
      <LineChart
        data={[...chartData]}
        margin={{ top: 14, right: 12, bottom: 0, left: 0 }}
      >
        <CartesianGrid
          vertical={false}
          stroke="var(--color-border)"
          strokeDasharray="3 3"
        />
        <XAxis
          dataKey="monthShort"
          axisLine={false}
          tickLine={false}
          tick={{ fill: "var(--color-ink-muted)", fontSize: 12 }}
          dy={8}
        />
        <YAxis
          domain={["auto", "auto"]}
          tickFormatter={(value: number) => formatAxisPrice(value)}
          axisLine={false}
          tickLine={false}
          tick={{ fill: "var(--color-ink-muted)", fontSize: 12 }}
          width={62}
        />
        <Tooltip
          content={(tooltipProps) => {
            const labelKey =
              tooltipProps.label !== undefined
                ? String(tooltipProps.label)
                : "";
            return (
              <MonthlyYearTooltipContent
                active={tooltipProps.active}
                cell={cellByMonthShort.get(labelKey)}
              />
            );
          }}
        />
        <Line
          type="monotone"
          dataKey="pricePlotValue"
          name="Precio cierre (Último)"
          stroke="var(--color-brand)"
          strokeWidth={2.25}
          connectNulls={false}
          dot={{ r: 3.5, fill: "var(--color-brand)", strokeWidth: 0 }}
          activeDot={{ r: 5 }}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}
