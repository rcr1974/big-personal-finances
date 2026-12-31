import type { InstrumentQuantitativeRowDto } from "@/shared/contracts/quantitative-analytics.contract";

export type RollingWindowOption = 36 | 60;

export interface RollingChartDatum {
  endMonth: string;
  [instrumentId: string]: string | number | null;
}

export function buildRollingChartData(
  selectedRows: readonly InstrumentQuantitativeRowDto[],
  windowMonths: RollingWindowOption,
): RollingChartDatum[] {
  const monthSet = new Set<string>();
  const lookup = new Map<string, Map<string, number>>();
  for (const row of selectedRows) {
    const summary = windowMonths === 36 ? row.rolling3y : row.rolling5y;
    const pointMap = new Map(
      summary.points.map((pt) => [pt.endMonth, pt.cagrBps]),
    );
    for (const pt of summary.points) {
      monthSet.add(pt.endMonth);
    }
    lookup.set(row.instrument.id, pointMap);
  }
  return Array.from(monthSet)
    .sort()
    .map((ym) => {
      const entries = new Map<string, string | number | null>();
      for (const row of selectedRows) {
        entries.set(
          row.instrument.id,
          lookup.get(row.instrument.id)?.get(ym) ?? null,
        );
      }
      return { ...Object.fromEntries(entries), endMonth: ym };
    });
}
