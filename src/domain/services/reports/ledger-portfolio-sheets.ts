import type { Account } from "@/domain/entities/Account";
import type { CapitalTransaction } from "@/domain/entities/CapitalTransaction";
import type { Valuation } from "@/domain/entities/Valuation";
import type { Vehicle } from "@/domain/entities/Vehicle";
import type {
  SpreadsheetColumn,
  SpreadsheetRow,
  SpreadsheetSheet,
} from "@/domain/ports/SpreadsheetGenerator";
import { mapValuationsToDtos } from "@/domain/services/portfolio/portfolio-helpers";
import type {
  GetPortfolioOverviewResponseDto,
  ValuationDto,
} from "@/shared/contracts/portfolio.contract";
import {
  TRANSACTION_TYPE_LABELS,
  VEHICLE_TYPE_LABELS,
  boolCell,
  centsCell,
  dateCell,
  decCell,
  extractIsoDate,
  extractYearNumber,
  formatBucketLabel,
  intCell,
  ratioCell,
  strCell,
} from "./ledger-cell.helpers";

export interface BuildPortfolioSheetsInput {
  readonly accounts: readonly Account[];
  readonly vehicles: readonly Vehicle[];
  readonly valuationsUpToAsOf: readonly Valuation[];
  readonly transactionsUpToAsOf: readonly CapitalTransaction[];
  readonly portfolioOverview: GetPortfolioOverviewResponseDto;
}

const VEHICLES_COLUMNS: readonly SpreadsheetColumn[] = [
  { header: "ID", width: 38 },
  { header: "Nombre", width: 30 },
  { header: "ISIN / Ticker", width: 18 },
  { header: "Ticker Yahoo", width: 16 },
  { header: "Tipo", width: 20 },
  { header: "Entidad", width: 22 },
  { header: "Cubo", width: 34 },
  { header: "KID (0-7)", width: 12 },
  { header: "Mes inicio", width: 14 },
  { header: "Valor inicial", width: 18 },
  { header: "Aportado neto", width: 18 },
  { header: "Valor al corte", width: 18 },
  { header: "Plusvalía / Minusvalía", width: 22 },
  { header: "Rentabilidad", width: 14 },
  { header: "Peso cartera", width: 14 },
  { header: "Estimado", width: 12 },
  { header: "Última valoración", width: 18 },
  { header: "Participaciones (info)", width: 20 },
  { header: "Estado", width: 14 },
  { header: "Fecha archivo", width: 16 },
];

const VALUATIONS_COLUMNS: readonly SpreadsheetColumn[] = [
  { header: "Mes", width: 12 },
  { header: "Año", width: 10 },
  { header: "Vehículo", width: 30 },
  { header: "ISIN / Ticker", width: 18 },
  { header: "Entidad", width: 22 },
  { header: "Tipo", width: 20 },
  { header: "Valor total", width: 18 },
  { header: "Variación mensual", width: 18 },
  { header: "Variación mensual %", width: 20 },
  { header: "Participaciones (info)", width: 20 },
  { header: "Precio unitario (info)", width: 20 },
  { header: "Actualizado", width: 16 },
];

const TRANSACTIONS_COLUMNS: readonly SpreadsheetColumn[] = [
  { header: "Fecha", width: 14 },
  { header: "Mes", width: 12 },
  { header: "Año", width: 10 },
  { header: "Tipo", width: 20 },
  { header: "Origen", width: 28 },
  { header: "Entidad origen", width: 22 },
  { header: "Destino", width: 28 },
  { header: "Entidad destino", width: 22 },
  { header: "Importe", width: 18 },
  { header: "Liquidación total", width: 18 },
  { header: "Notas", width: 36 },
];

interface ParticipantMeta {
  readonly name: string | null;
  readonly institution: string | null;
}

function resolveParticipant(
  accountId: string | null,
  vehicleId: string | null,
  accountsById: ReadonlyMap<string, Account>,
  vehiclesById: ReadonlyMap<string, Vehicle>,
): ParticipantMeta {
  if (accountId !== null) {
    const account = accountsById.get(accountId);
    return {
      name: account?.name ?? null,
      institution: account?.institution ?? null,
    };
  }
  if (vehicleId !== null) {
    const vehicle = vehiclesById.get(vehicleId);
    return {
      name: vehicle?.name ?? null,
      institution: vehicle?.institution ?? null,
    };
  }
  return { name: null, institution: null };
}

export function buildVehiclesSheet(
  portfolioOverview: GetPortfolioOverviewResponseDto,
): SpreadsheetSheet {
  const rows: SpreadsheetRow[] = portfolioOverview.positions.map((pos) => {
    const { vehicle } = pos;
    return {
      cells: [
        strCell(vehicle.id),
        strCell(vehicle.name),
        strCell(vehicle.isinOrTicker),
        strCell(vehicle.yahooTicker),
        strCell(VEHICLE_TYPE_LABELS[vehicle.type]),
        strCell(vehicle.institution),
        strCell(formatBucketLabel(vehicle.bucketKey)),
        intCell(vehicle.kidRiskLevel),
        strCell(vehicle.startMonth),
        centsCell(vehicle.initialValueCents),
        centsCell(pos.netContributedCents),
        centsCell(pos.currentValueCents),
        centsCell(pos.gainLossCents),
        ratioCell(pos.gainLossRatio),
        ratioCell(pos.weightRatio),
        boolCell(pos.isEstimated),
        strCell(pos.lastValuationMonth),
        decCell(vehicle.infoUnits),
        strCell(vehicle.archivedAt === null ? "Activo" : "Archivado"),
        dateCell(extractIsoDate(vehicle.archivedAt)),
      ],
    };
  });

  return {
    name: "Vehículos",
    columns: VEHICLES_COLUMNS,
    rows,
    stickyRowsCount: 1,
  };
}

export function buildValuationsSheet(
  vehicles: readonly Vehicle[],
  valuationsUpToAsOf: readonly Valuation[],
): SpreadsheetSheet {
  const entries: Array<{ readonly vehicle: Vehicle; readonly dto: ValuationDto }> =
    [];

  for (const vehicle of vehicles) {
    const dtosDesc = mapValuationsToDtos(vehicle.id, valuationsUpToAsOf);
    for (const dto of dtosDesc) {
      entries.push({ vehicle, dto });
    }
  }

  entries.sort((a, b) => {
    const monthCmp = a.dto.yearMonth.localeCompare(b.dto.yearMonth);
    if (monthCmp !== 0) {
      return monthCmp;
    }
    const nameCmp = a.vehicle.name.localeCompare(b.vehicle.name, "es-ES");
    if (nameCmp !== 0) {
      return nameCmp;
    }
    return a.dto.id.localeCompare(b.dto.id);
  });

  const rows: SpreadsheetRow[] = entries.map(({ vehicle, dto }) => ({
    cells: [
      strCell(dto.yearMonth),
      intCell(extractYearNumber(dto.yearMonth)),
      strCell(vehicle.name),
      strCell(vehicle.isinOrTicker),
      strCell(vehicle.institution),
      strCell(VEHICLE_TYPE_LABELS[vehicle.type]),
      centsCell(dto.totalValueCents),
      centsCell(dto.monthlyChangeCents),
      ratioCell(dto.monthlyChangeRatio),
      decCell(dto.infoUnits),
      centsCell(dto.infoUnitPriceCents),
      dateCell(extractIsoDate(dto.updatedAt)),
    ],
  }));

  return {
    name: "Valoraciones",
    columns: VALUATIONS_COLUMNS,
    rows,
    stickyRowsCount: 1,
  };
}

export function buildTransactionsSheet(
  accounts: readonly Account[],
  vehicles: readonly Vehicle[],
  transactionsUpToAsOf: readonly CapitalTransaction[],
): SpreadsheetSheet {
  const accountsById = new Map<string, Account>(
    accounts.map((acc) => [acc.id, acc]),
  );
  const vehiclesById = new Map<string, Vehicle>(
    vehicles.map((veh) => [veh.id, veh]),
  );

  const sortedTxs = [...transactionsUpToAsOf].sort((a, b) => {
    const dateCmp = a.date.localeCompare(b.date);
    if (dateCmp !== 0) {
      return dateCmp;
    }
    const createdCmp = a.createdAt.localeCompare(b.createdAt);
    if (createdCmp !== 0) {
      return createdCmp;
    }
    return a.id.localeCompare(b.id);
  });

  const rows: SpreadsheetRow[] = sortedTxs.map((tx) => {
    const source = resolveParticipant(
      tx.sourceAccountId,
      tx.sourceVehicleId,
      accountsById,
      vehiclesById,
    );
    const target = resolveParticipant(
      tx.targetAccountId,
      tx.targetVehicleId,
      accountsById,
      vehiclesById,
    );

    return {
      cells: [
        dateCell(tx.date),
        strCell(tx.yearMonth),
        intCell(extractYearNumber(tx.yearMonth)),
        strCell(TRANSACTION_TYPE_LABELS[tx.type]),
        strCell(source.name),
        strCell(source.institution),
        strCell(target.name),
        strCell(target.institution),
        centsCell(tx.amountCents),
        boolCell(tx.isFullLiquidation),
        strCell(tx.notes),
      ],
    };
  });

  return {
    name: "Transacciones",
    columns: TRANSACTIONS_COLUMNS,
    rows,
    stickyRowsCount: 1,
  };
}
