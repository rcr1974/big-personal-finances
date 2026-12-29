import type { Account } from "@/domain/entities/Account";
import type { CapitalTransaction } from "@/domain/entities/CapitalTransaction";
import type { MonthlyFlow } from "@/domain/entities/MonthlyFlow";
import type {
  SpreadsheetColumn,
  SpreadsheetRow,
  SpreadsheetSheet,
} from "@/domain/ports/SpreadsheetGenerator";
import { BalanceCalculator } from "@/domain/services/BalanceCalculator";
import { Money } from "@/domain/value-objects/Money";
import type { YearMonth } from "@/domain/value-objects/YearMonth";
import type { GetMonthlyFlowsResponseDto } from "@/shared/contracts/monthly-flows.contract";
import { resolveAccountTypeLabel } from "@/shared/formatters";
import {
  boolCell,
  centsCell,
  dateCell,
  extractIsoDate,
  extractYearNumber,
  formatBucketLabel,
  intCell,
  ratioCell,
  strCell,
} from "./ledger-cell.helpers";

export interface BuildAccountsSheetInput {
  readonly accounts: readonly Account[];
  readonly flowsUpToAsOf: readonly MonthlyFlow[];
  readonly transactionsUpToAsOf: readonly CapitalTransaction[];
  readonly balancesByMonth: ReadonlyMap<string, GetMonthlyFlowsResponseDto>;
  readonly asOfMonth: YearMonth;
  readonly accountTypeLabels?: ReadonlyMap<string, string> | undefined;
}

export interface BuildMonthlyFlowsSheetInput {
  readonly balancesByMonth: ReadonlyMap<string, GetMonthlyFlowsResponseDto>;
  readonly transactionsUpToAsOf: readonly CapitalTransaction[];
}

const ACCOUNTS_COLUMNS: readonly SpreadsheetColumn[] = [
  { header: "ID", width: 38 },
  { header: "Nombre", width: 28 },
  { header: "Entidad", width: 22 },
  { header: "Tipo", width: 24 },
  { header: "Cubo", width: 34 },
  { header: "KID (0-7)", width: 12 },
  { header: "Mes inicio", width: 14 },
  { header: "Saldo inicial", width: 18 },
  { header: "Saldo al corte", width: 18 },
  { header: "Estado", width: 14 },
  { header: "Fecha archivo", width: 16 },
];

const MONTHLY_FLOWS_COLUMNS: readonly SpreadsheetColumn[] = [
  { header: "Mes", width: 12 },
  { header: "Año", width: 10 },
  { header: "Cuenta", width: 28 },
  { header: "Entidad", width: 22 },
  { header: "Saldo apertura", width: 18 },
  { header: "Ingresos", width: 16 },
  { header: "Gastos", width: 16 },
  { header: "Ahorro neto", width: 16 },
  { header: "Tasa ahorro", width: 14 },
  { header: "Transferencias netas", width: 20 },
  { header: "Flujos cartera netos", width: 20 },
  { header: "Ajuste cuadre", width: 16 },
  { header: "Saldo cierre", width: 18 },
  { header: "Mes cerrado", width: 14 },
];

function sortAccountsForLedger(accounts: readonly Account[]): Account[] {
  return [...accounts].sort((a, b) => {
    const aArchived = a.archivedAt !== null ? 1 : 0;
    const bArchived = b.archivedAt !== null ? 1 : 0;
    if (aArchived !== bArchived) {
      return aArchived - bArchived;
    }
    const nameCmp = a.name.localeCompare(b.name, "es-ES");
    if (nameCmp !== 0) {
      return nameCmp;
    }
    return a.id.localeCompare(b.id);
  });
}

function resolveAccountClosingBalanceAtCutoff(params: {
  readonly account: Account;
  readonly asOfMonth: YearMonth;
  readonly asOfMonthStr: string;
  readonly closingByAccountId: ReadonlyMap<string, number>;
  readonly flowsUpToAsOf: readonly MonthlyFlow[];
  readonly transactionsUpToAsOf: readonly CapitalTransaction[];
}): number | null {
  if (params.account.startMonth > params.asOfMonthStr) {
    return null;
  }
  const fromCascade = params.closingByAccountId.get(params.account.id);
  if (fromCascade !== undefined) {
    return fromCascade;
  }
  return BalanceCalculator.calculateAccountMonth(
    params.account,
    params.flowsUpToAsOf,
    params.transactionsUpToAsOf,
    params.asOfMonth,
  ).closingBalanceCents;
}

export function buildAccountsSheet(
  input: BuildAccountsSheetInput,
): SpreadsheetSheet {
  const asOfMonthStr = input.asOfMonth.toString();
  const closingByAccountId = new Map<string, number>();
  const asOfBalances = input.balancesByMonth.get(asOfMonthStr);
  if (asOfBalances !== undefined) {
    for (const row of asOfBalances.rows) {
      closingByAccountId.set(row.accountId, row.closingBalanceCents);
    }
  }

  const rows: SpreadsheetRow[] = sortAccountsForLedger(input.accounts).map(
    (account) => {
      const closingBalanceCents = resolveAccountClosingBalanceAtCutoff({
        account,
        asOfMonth: input.asOfMonth,
        asOfMonthStr,
        closingByAccountId,
        flowsUpToAsOf: input.flowsUpToAsOf,
        transactionsUpToAsOf: input.transactionsUpToAsOf,
      });

      return {
        cells: [
          strCell(account.id),
          strCell(account.name),
          strCell(account.institution),
          strCell(
            resolveAccountTypeLabel(account.type, input.accountTypeLabels),
          ),
          strCell(formatBucketLabel(account.bucketKey)),
          intCell(account.kidRiskLevel),
          strCell(account.startMonth),
          centsCell(account.initialBalanceCents),
          centsCell(closingBalanceCents),
          strCell(account.archivedAt === null ? "Activo" : "Archivado"),
          dateCell(extractIsoDate(account.archivedAt)),
        ],
      };
    },
  );

  return {
    name: "Cuentas",
    columns: ACCOUNTS_COLUMNS,
    rows,
    stickyRowsCount: 1,
  };
}

function addMoneyToKey(
  map: Map<string, Money>,
  key: string,
  delta: Money,
): void {
  const prev = map.get(key) ?? Money.zero();
  map.set(key, prev.add(delta));
}

function indexAccountCapitalMovements(
  transactions: readonly CapitalTransaction[],
): {
  readonly transferNetByKey: Map<string, Money>;
  readonly portfolioNetByKey: Map<string, Money>;
} {
  const transferNetByKey = new Map<string, Money>();
  const portfolioNetByKey = new Map<string, Money>();

  for (const tx of transactions) {
    const amount = Money.fromCents(tx.amountCents);
    const negativeAmount = Money.zero().subtract(amount);

    if (tx.type === "transfer") {
      if (tx.targetAccountId !== null) {
        addMoneyToKey(
          transferNetByKey,
          `${tx.targetAccountId}:${tx.yearMonth}`,
          amount,
        );
      }
      if (tx.sourceAccountId !== null) {
        addMoneyToKey(
          transferNetByKey,
          `${tx.sourceAccountId}:${tx.yearMonth}`,
          negativeAmount,
        );
      }
      continue;
    }

    if (tx.type === "buy" && tx.sourceAccountId !== null) {
      addMoneyToKey(
        portfolioNetByKey,
        `${tx.sourceAccountId}:${tx.yearMonth}`,
        negativeAmount,
      );
    } else if (tx.type === "sell" && tx.targetAccountId !== null) {
      addMoneyToKey(
        portfolioNetByKey,
        `${tx.targetAccountId}:${tx.yearMonth}`,
        amount,
      );
    }
  }

  return { transferNetByKey, portfolioNetByKey };
}

export function buildMonthlyFlowsSheet(
  input: BuildMonthlyFlowsSheetInput,
): SpreadsheetSheet {
  const { transferNetByKey, portfolioNetByKey } = indexAccountCapitalMovements(
    input.transactionsUpToAsOf,
  );

  const sortedMonths = Array.from(input.balancesByMonth.keys()).sort((a, b) =>
    a.localeCompare(b),
  );
  const rows: SpreadsheetRow[] = [];

  for (const ymStr of sortedMonths) {
    const monthResponse = input.balancesByMonth.get(ymStr);
    if (monthResponse === undefined) {
      continue;
    }

    const sortedRows = [...monthResponse.rows].sort((a, b) => {
      const nameCmp = a.accountName.localeCompare(b.accountName, "es-ES");
      return nameCmp !== 0 ? nameCmp : a.accountId.localeCompare(b.accountId);
    });

    for (const row of sortedRows) {
      const key = `${row.accountId}:${row.yearMonth}`;
      const incomeMoney = Money.fromCents(row.incomeCents);
      const expenseMoney = Money.fromCents(row.expenseCents);
      const netSavings = incomeMoney.subtract(expenseMoney);
      const savingsRateRatio = incomeMoney.isPositive()
        ? netSavings.ratioTo(incomeMoney)
        : null;
      const transferNetCents = (
        transferNetByKey.get(key) ?? Money.zero()
      ).cents;
      const portfolioNetCents = (
        portfolioNetByKey.get(key) ?? Money.zero()
      ).cents;

      rows.push({
        cells: [
          strCell(row.yearMonth),
          intCell(extractYearNumber(row.yearMonth)),
          strCell(row.accountName),
          strCell(row.institution),
          centsCell(row.openingBalanceCents),
          centsCell(row.incomeCents),
          centsCell(row.expenseCents),
          centsCell(netSavings.cents),
          ratioCell(savingsRateRatio),
          centsCell(transferNetCents),
          centsCell(portfolioNetCents),
          centsCell(row.adjustmentCents),
          centsCell(row.closingBalanceCents),
          boolCell(row.isClosed),
        ],
      });
    }
  }

  return {
    name: "Flujo mensual",
    columns: MONTHLY_FLOWS_COLUMNS,
    rows,
    stickyRowsCount: 1,
  };
}
