import {
  Bar,
  BarChart,
  Cell,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ChartTooltip } from "@/ui/components/ChartTooltip";
import type {
  CrisisBarTone,
  CrisisComparisonBarDatum,
} from "@/ui/features/stress-test/crisis/crisis-replay.helpers";

const TONE_FILL: Readonly<Record<CrisisBarTone, string>> = {
  brand: "var(--color-brand)",
  neutral: "var(--color-border-strong)",
  positive: "var(--color-positive)",
  warning: "var(--color-warning)",
  negative: "var(--color-negative)",
  action: "var(--color-action)",
};

function CrisisComparisonTooltipContent({
  active,
  datum,
}: {
  readonly active?: boolean | undefined;
  readonly datum?: CrisisComparisonBarDatum | undefined;
}) {
  if (!active || datum === undefined) {
    return null;
  }

  return (
    <ChartTooltip
      title={datum.label}
      {...(datum.tooltipSubtitle !== undefined
        ? { subtitle: datum.tooltipSubtitle }
        : {})}
      items={datum.tooltipItems.map((item) => ({
        label: item.label,
        value: item.value,
        ...(item.valueClassName !== undefined
          ? { valueClassName: item.valueClassName }
          : {}),
      }))}
    />
  );
}

export interface CrisisComparisonBarSectionProps {
  readonly heading: string;
  readonly data: readonly CrisisComparisonBarDatum[];
  readonly domainMax: number;
}

export function CrisisComparisonBarSection({
  heading,
  data,
  domainMax,
}: CrisisComparisonBarSectionProps) {
  const chartHeight = Math.max(112, data.length * 40);

  return (
    <div className="space-y-1.5">
      <p className="text-[11px] font-semibold uppercase tracking-[0.04em] text-ink-muted">
        {heading}
      </p>
      <div style={{ height: `${chartHeight}px` }} className="w-full">
        <ResponsiveContainer
          width="100%"
          height="100%"
          minWidth={0}
          initialDimension={{ width: 460, height: chartHeight }}
        >
          <BarChart
            data={[...data]}
            layout="vertical"
            margin={{ top: 4, right: 64, bottom: 4, left: 4 }}
            barCategoryGap="28%"
          >
            <XAxis type="number" hide domain={[0, domainMax]} />
            <YAxis
              type="category"
              dataKey="label"
              width={148}
              axisLine={false}
              tickLine={false}
              tick={{ fill: "var(--color-ink-primary)", fontSize: 12 }}
            />
            <Tooltip
              cursor={{ fill: "var(--color-surface-subtle)", opacity: 0.6 }}
              content={(props) => (
                <CrisisComparisonTooltipContent
                  active={props.active}
                  datum={
                    props.payload?.[0]?.payload as
                      | CrisisComparisonBarDatum
                      | undefined
                  }
                />
              )}
            />
            <Bar
              dataKey="absDrawdownBps"
              name="Caída en el episodio"
              radius={[0, 4, 4, 0]}
              barSize={9}
              minPointSize={4}
            >
              {data.map((entry) => (
                <Cell key={entry.key} fill={TONE_FILL[entry.tone]} />
              ))}
              <LabelList
                dataKey="valueLabel"
                position="right"
                offset={10}
                style={{
                  fill: "var(--color-ink-primary)",
                  fontSize: 12,
                  fontWeight: 600,
                  fontVariantNumeric: "tabular-nums",
                }}
              />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
