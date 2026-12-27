import type {
  SpreadsheetColumn,
  SpreadsheetRow,
  SpreadsheetSheet,
} from "@/domain/ports/SpreadsheetGenerator";
import type { DistributionCalculationResult } from "@/domain/services/DistributionCalculator";
import { Money } from "@/domain/value-objects/Money";
import type { BucketsOverviewResponseDto } from "@/shared/contracts/buckets.contract";
import type { DistributionSliceDto } from "@/shared/contracts/dashboard.contract";
import type { GetPortfolioOverviewResponseDto } from "@/shared/contracts/portfolio.contract";
import {
  blankRow,
  boolCell,
  bpsCell,
  centsCell,
  dateCell,
  extractIsoDate,
  intCell,
  kidCell,
  ratioCell,
  strCell,
} from "./ledger-cell.helpers";

export interface BuildSummarySheetInput {
  readonly asOfMonthStr: string;
  readonly generatedAt: string;
  readonly liquidityCents: number;
  readonly portfolioOverview: GetPortfolioOverviewResponseDto;
  readonly distribution: DistributionCalculationResult;
  readonly bucketsOverview: BucketsOverviewResponseDto;
  readonly activeAccountsCount: number;
  readonly activeVehiclesCount: number;
}

const SUMMARY_COLUMNS: readonly SpreadsheetColumn[] = [
  { header: "Indicador / Concepto", width: 34 },
  { header: "Valor", width: 20 },
  { header: "Detalle / Peso", width: 22 },
];

function kpiRow(
  label: string,
  valueCell: SpreadsheetRow["cells"][number],
  detail: string | null = null,
  kind?: SpreadsheetRow["kind"],
): SpreadsheetRow {
  return kind !== undefined
    ? { kind, cells: [strCell(label), valueCell, strCell(detail)] }
    : { cells: [strCell(label), valueCell, strCell(detail)] };
}

function buildKpiRows(input: BuildSummarySheetInput): SpreadsheetRow[] {
  const liquidityMoney = Money.fromCents(input.liquidityCents);
  const portfolioMoney = Money.fromCents(
    input.portfolioOverview.kpis.totalValueCents,
  );
  const netWorthMoney = liquidityMoney.add(portfolioMoney);
  const liquidityShareRatio =
    netWorthMoney.isPositive() && !liquidityMoney.isNegative()
      ? liquidityMoney.ratioTo(netWorthMoney)
      : null;

  return [
    kpiRow("Mes de corte", strCell(input.asOfMonthStr)),
    kpiRow("Fecha generación", dateCell(extractIsoDate(input.generatedAt))),
    kpiRow(
      "Patrimonio neto",
      centsCell(netWorthMoney.cents),
      "Liquidez + Cartera",
      "total",
    ),
    kpiRow("Liquidez", centsCell(liquidityMoney.cents)),
    kpiRow("Peso liquidez", ratioCell(liquidityShareRatio)),
    kpiRow("Cartera", centsCell(portfolioMoney.cents)),
    kpiRow(
      "Aportado neto cartera",
      centsCell(input.portfolioOverview.kpis.netContributedCents),
    ),
    kpiRow(
      "Plusvalía cartera",
      centsCell(input.portfolioOverview.kpis.gainLossCents),
    ),
    kpiRow(
      "Rentabilidad cartera",
      ratioCell(input.portfolioOverview.kpis.gainLossRatio),
    ),
    kpiRow(
      "KID medio ponderado",
      kidCell(input.bucketsOverview.kpis.weightedKidHundredths),
      "Escala 0-7",
    ),
    kpiRow("Cobertura KID", bpsCell(input.bucketsOverview.kpis.kidCoverageBps)),
    kpiRow("Cuentas activas", intCell(input.activeAccountsCount)),
    kpiRow("Vehículos activos", intCell(input.activeVehiclesCount)),
    kpiRow(
      "Contiene estimados",
      boolCell(input.portfolioOverview.kpis.hasEstimatedPositions),
    ),
  ];
}

function buildDistributionSubtable(
  title: string,
  firstColumnHeader: string,
  slices: readonly DistributionSliceDto[],
): SpreadsheetRow[] {
  const rows: SpreadsheetRow[] = [
    blankRow(3),
    {
      kind: "section",
      cells: [strCell(title), strCell(null), strCell(null)],
    },
    {
      kind: "header",
      cells: [strCell(firstColumnHeader), strCell("Importe"), strCell("Peso")],
    },
  ];

  for (const slice of slices) {
    rows.push({
      cells: [
        strCell(slice.label),
        centsCell(slice.amountCents),
        ratioCell(slice.shareRatio),
      ],
    });
  }

  return rows;
}

export function buildSummarySheet(
  input: BuildSummarySheetInput,
): SpreadsheetSheet {
  const rows: SpreadsheetRow[] = [
    ...buildKpiRows(input),
    ...buildDistributionSubtable(
      "Distribución por tipo de activo",
      "Tipo de activo",
      input.distribution.byAssetType,
    ),
    ...buildDistributionSubtable(
      "Distribución por entidad",
      "Entidad",
      input.distribution.byInstitution,
    ),
  ];

  return {
    name: "Resumen",
    columns: SUMMARY_COLUMNS,
    rows,
    stickyRowsCount: 1,
  };
}
