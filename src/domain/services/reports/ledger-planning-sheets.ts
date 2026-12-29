import type { Account } from "@/domain/entities/Account";
import type { AnnualGoal } from "@/domain/entities/AnnualGoal";
import type { CapitalTransaction } from "@/domain/entities/CapitalTransaction";
import type { MonthlyFlow } from "@/domain/entities/MonthlyFlow";
import type { Valuation } from "@/domain/entities/Valuation";
import type { Vehicle } from "@/domain/entities/Vehicle";
import type {
  SpreadsheetColumn,
  SpreadsheetRow,
  SpreadsheetSheet,
} from "@/domain/ports/SpreadsheetGenerator";
import { GoalCalculator } from "@/domain/services/GoalCalculator";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import type { BucketsOverviewResponseDto } from "@/shared/contracts/buckets.contract";
import {
  GOAL_STATUS_LABELS,
  GOAL_TYPE_LABELS,
  REBALANCE_STATUS_LABELS,
  blankRow,
  bpsCell,
  centsCell,
  intCell,
  kidCell,
  ratioCell,
  strCell,
} from "./ledger-cell.helpers";

export interface BuildGoalsSheetInput {
  readonly goals: readonly AnnualGoal[];
  readonly accounts: readonly Account[];
  readonly flowsUpToAsOf: readonly MonthlyFlow[];
  readonly vehicles: readonly Vehicle[];
  readonly valuationsUpToAsOf: readonly Valuation[];
  readonly transactionsUpToAsOf: readonly CapitalTransaction[];
  readonly asOfMonth: YearMonth;
  readonly vehicleTypeLabels?: ReadonlyMap<string, string> | undefined;
}

const GOALS_COLUMNS: readonly SpreadsheetColumn[] = [
  { header: "Año", width: 10 },
  { header: "Nombre", width: 32 },
  { header: "Tipo", width: 24 },
  { header: "Ámbito", width: 30 },
  { header: "Acumulado previo", width: 18 },
  { header: "Progreso actual", width: 18 },
  { header: "Objetivo", width: 18 },
  { header: "Completado", width: 14 },
  { header: "Restante", width: 18 },
  { header: "Estado", width: 16 },
];

const BUCKETS_COLUMNS: readonly SpreadsheetColumn[] = [
  { header: "Cubo", width: 36 },
  { header: "Valor real", width: 18 },
  { header: "Peso real", width: 14 },
  { header: "Peso objetivo", width: 14 },
  { header: "Tolerancia", width: 14 },
  { header: "Desviación", width: 14 },
  { header: "Valor objetivo", width: 18 },
  { header: "Ajuste sugerido", width: 18 },
  { header: "Estado", width: 20 },
  { header: "KID ponderado", width: 15 },
  { header: "Nº activos", width: 12 },
];

export function buildGoalsSheet(input: BuildGoalsSheetInput): SpreadsheetSheet {
  const goalsByYear = new Map<number, AnnualGoal[]>();
  for (const goal of input.goals) {
    if (goal.year > input.asOfMonth.year) {
      continue;
    }
    const list = goalsByYear.get(goal.year);
    if (list !== undefined) {
      list.push(goal);
    } else {
      goalsByYear.set(goal.year, [goal]);
    }
  }

  const sortedYears = Array.from(goalsByYear.keys()).sort((a, b) => a - b);
  const rows: SpreadsheetRow[] = [];

  for (const year of sortedYears) {
    const yearGoals = goalsByYear.get(year) ?? [];
    const cutoffMonth =
      year === input.asOfMonth.year ? input.asOfMonth : YearMonth.of(year, 12);
    const evaluated = GoalCalculator.evaluateAnnualGoals(yearGoals, year, {
      accounts: input.accounts,
      flows: input.flowsUpToAsOf,
      vehicles: input.vehicles,
      valuations: input.valuationsUpToAsOf,
      transactions: input.transactionsUpToAsOf,
      currentYearMonth: cutoffMonth,
      ...(input.vehicleTypeLabels !== undefined
        ? { vehicleTypeLabels: input.vehicleTypeLabels }
        : {}),
    });

    const sortedDtos = [...evaluated.goals].sort((a, b) => {
      const nameCmp = a.name.localeCompare(b.name, "es-ES");
      return nameCmp !== 0 ? nameCmp : a.id.localeCompare(b.id);
    });

    for (const dto of sortedDtos) {
      rows.push({
        cells: [
          intCell(dto.year),
          strCell(dto.name),
          strCell(GOAL_TYPE_LABELS[dto.type]),
          strCell(dto.scopeLabels.join(", ")),
          centsCell(dto.priorAccumulatedCents),
          centsCell(dto.currentCents),
          centsCell(dto.targetCents),
          ratioCell(dto.progressRatio),
          centsCell(dto.remainingCents),
          strCell(GOAL_STATUS_LABELS[dto.status]),
        ],
      });
    }
  }

  return {
    name: "Objetivos",
    columns: GOALS_COLUMNS,
    rows,
    stickyRowsCount: 1,
  };
}

function buildBucketMainRows(
  overview: BucketsOverviewResponseDto,
): SpreadsheetRow[] {
  const rows: SpreadsheetRow[] = overview.buckets.map((bucket) => ({
    cells: [
      strCell(bucket.label),
      centsCell(bucket.actualValueCents),
      bpsCell(bucket.actualBps),
      bpsCell(bucket.targetBps),
      bpsCell(bucket.toleranceBps),
      bpsCell(bucket.deviationBps),
      centsCell(bucket.targetValueCents),
      centsCell(bucket.suggestedAdjustmentCents),
      strCell(REBALANCE_STATUS_LABELS[bucket.status]),
      kidCell(bucket.weightedKidHundredths),
      intCell(bucket.assetsCount),
    ],
  }));

  rows.push({
    cells: [
      strCell("Sin asignar"),
      centsCell(overview.unassigned.valueCents),
      bpsCell(overview.unassigned.shareBps),
      bpsCell(null),
      bpsCell(null),
      bpsCell(null),
      centsCell(null),
      centsCell(null),
      strCell(null),
      kidCell(null),
      intCell(overview.unassigned.assetsCount),
    ],
  });

  return rows;
}

function buildAnnualPerformanceRows(
  overview: BucketsOverviewResponseDto,
): SpreadsheetRow[] {
  const columnCount = BUCKETS_COLUMNS.length;
  const rows: SpreadsheetRow[] = [
    blankRow(columnCount),
    {
      kind: "section",
      cells: [
        strCell("Rendimiento anual por cubo (Modified Dietz)"),
        ...Array.from({ length: columnCount - 1 }, () => strCell(null)),
      ],
    },
    {
      kind: "header",
      cells: [
        strCell("Año"),
        strCell("Total %"),
        strCell("Total €"),
        strCell("Cubo 1 %"),
        strCell("Cubo 2 %"),
        strCell("Cubo 3 %"),
        strCell("Cubo 4 %"),
        strCell(null),
        strCell(null),
        strCell(null),
        strCell(null),
      ],
    },
  ];

  for (const annual of overview.annualPerformance) {
    rows.push({
      cells: [
        intCell(annual.year),
        bpsCell(annual.total.returnBps),
        centsCell(annual.total.gainLossCents),
        bpsCell(annual.byBucket.safety_liquidity.returnBps),
        bpsCell(annual.byBucket.defensive_income.returnBps),
        bpsCell(annual.byBucket.liquid_growth.returnBps),
        bpsCell(annual.byBucket.alternatives_illiquid.returnBps),
        strCell(null),
        strCell(null),
        strCell(null),
        strCell(null),
      ],
    });
  }

  return rows;
}

export function buildBucketsSheet(
  overview: BucketsOverviewResponseDto,
): SpreadsheetSheet {
  return {
    name: "Cubos y rebalanceo",
    columns: BUCKETS_COLUMNS,
    rows: [
      ...buildBucketMainRows(overview),
      ...buildAnnualPerformanceRows(overview),
    ],
    stickyRowsCount: 1,
  };
}
