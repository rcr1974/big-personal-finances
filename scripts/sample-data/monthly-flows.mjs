import { emitScheduledMonthTransactions } from "./monthly-transactions.mjs";
import {
  clamp,
  compareYm,
  deterministicUuid,
  monthEndIso,
  parseYm,
} from "./utils.mjs";

function computeAccountFlowForMonth(params) {
  const {
    acc,
    i,
    ym,
    month,
    yearProgress,
    isCurrentOpenMonth,
    opening,
    timeline,
    accIds,
    netTxForAccountInMonth,
    addTx,
  } = params;

  const { span, lastClosedIdx, randInt, cashOmittedFlowMonths } = timeline;
  let incomeCents = 0;
  let expenseCents = 0;
  let adjustmentCents = 0;
  let emitFlowRow = true;

  if (acc.id === accIds.checking) {
    const baseSalary =
      295_000 + Math.round(yearProgress * 85_000) + randInt(-1_500, 2_500);
    const extraPay =
      month === 6 || month === 12
        ? 195_000 + Math.round(yearProgress * 50_000)
        : 0;
    incomeCents = baseSalary + extraPay;

    const baseExpense =
      128_000 + Math.round(yearProgress * 32_500) + randInt(-6_000, 9_000);
    const seasonal =
      month === 8 ? 38_000 : month === 12 ? 45_000 : month === 4 ? 14_000 : 0;
    expenseCents = baseExpense + seasonal;

    if (i === clamp(Math.floor(span * 0.3), 1, lastClosedIdx - 1))
      adjustmentCents = -1_250;
    if (i === clamp(Math.floor(span * 0.42), 1, lastClosedIdx - 1))
      adjustmentCents = 1;
    if (i === clamp(Math.floor(span * 0.65), 1, lastClosedIdx - 1))
      adjustmentCents = 3_400;
    if (i === clamp(Math.floor(span * 0.85), 1, lastClosedIdx - 1))
      adjustmentCents = -850;
  } else if (acc.id === accIds.savings) {
    if (i === 1 || i === Math.min(4, lastClosedIdx - 1)) {
      incomeCents = 0;
    } else {
      const annualRateBps = Math.round(
        80 + Math.sin(yearProgress * Math.PI) * 240,
      );
      incomeCents = Math.max(
        0,
        Math.round((Math.max(0, opening) * annualRateBps) / 120_000),
      );
    }
    expenseCents = 0;
  } else if (
    acc.id === accIds.brokerMyInvestor ||
    acc.id === accIds.brokerDegiro
  ) {
    incomeCents = 0;
    expenseCents = 0;
  } else if (acc.id === accIds.cash) {
    if (cashOmittedFlowMonths.has(ym)) {
      emitFlowRow = false;
    } else if (i === lastClosedIdx) {
      const targetPrevClosing = 80_000;
      const netTx = netTxForAccountInMonth(acc.id, ym);
      const diffNeeded = targetPrevClosing - opening - netTx;
      if (diffNeeded >= 0) {
        incomeCents = diffNeeded;
        expenseCents = 0;
      } else {
        incomeCents = 0;
        expenseCents = -diffNeeded;
      }
    } else if (isCurrentOpenMonth) {
      incomeCents = Math.round(opening / 4);
      expenseCents = 0;
    } else {
      incomeCents = month % 3 === 0 ? 15_000 : 5_000;
      expenseCents = 4_000 + randInt(0, 7_500);
    }
  } else if (acc.id === accIds.fiscalArchived) {
    incomeCents = Math.round((Math.max(0, opening) * 180) / 120_000);
    expenseCents = 0;
    if (i === timeline.fiscalArchiveIdx) {
      const preDrain =
        opening +
        incomeCents -
        expenseCents +
        netTxForAccountInMonth(acc.id, ym);
      if (preDrain > 0) {
        addTx({
          date: `${timeline.fiscalArchiveYm}-28`,
          type: "transfer",
          sourceAccountId: accIds.fiscalArchived,
          targetAccountId: accIds.savings,
          amountCents: preDrain,
          notes: "Vaciado total cuenta fiscal antes de archivar (0,00 €)",
        });
      }
    }
  } else if (acc.id === accIds.jointOverdraft) {
    incomeCents = 45_000;
    if (i === timeline.jointDipIdx) {
      expenseCents =
        opening + incomeCents + netTxForAccountInMonth(acc.id, ym) + 28_500;
    } else if (isCurrentOpenMonth) {
      const preExpense =
        opening + incomeCents + netTxForAccountInMonth(acc.id, ym);
      expenseCents = Math.max(0, preExpense + 45_000);
    } else {
      expenseCents = 98_000 + randInt(0, 12_000);
    }
  } else if (acc.id === accIds.promoArchived) {
    incomeCents = Math.round((Math.max(0, opening) * 350) / 120_000);
    expenseCents = 0;
    if (i === timeline.promoArchiveIdx) {
      const preDrain =
        opening +
        incomeCents -
        expenseCents +
        netTxForAccountInMonth(acc.id, ym);
      if (preDrain > 0) {
        addTx({
          date: `${timeline.promoArchiveYm}-27`,
          type: "transfer",
          sourceAccountId: accIds.promoArchived,
          targetAccountId: accIds.savings,
          amountCents: preDrain,
          notes: "Cancelación depósito promocional a 0,00 €",
        });
      }
    }
  } else if (acc.id === accIds.inactiveZero) {
    incomeCents = 0;
    expenseCents = 0;
  } else if (acc.id === accIds.revolutUnassigned) {
    incomeCents = Math.round((Math.max(0, opening) * 280) / 120_000);
    expenseCents = 0;
  }

  return { incomeCents, expenseCents, adjustmentCents, emitFlowRow };
}

export function buildSyntheticTransactionsAndFlows({
  timeline,
  accounts,
  accIds,
  vehIds,
}) {
  const transactions = [];
  const monthlyFlows = [];
  let txSeq = 0;

  function addTx({
    date,
    type,
    sourceAccountId = null,
    targetAccountId = null,
    sourceVehicleId = null,
    targetVehicleId = null,
    amountCents,
    isFullLiquidation = false,
    notes = null,
  }) {
    txSeq += 1;
    const ym = date.slice(0, 7);
    transactions.push({
      id: deterministicUuid(`tx:${txSeq}:${date}:${type}`),
      date,
      yearMonth: ym,
      type,
      sourceAccountId,
      targetAccountId,
      sourceVehicleId,
      targetVehicleId,
      amountCents,
      isFullLiquidation,
      notes,
      createdAt: `${date}T10:30:00.000Z`,
    });
  }

  const accountBalance = new Map();
  for (const acc of accounts) {
    accountBalance.set(acc.id, acc.initialBalanceCents);
  }

  function netTxForAccountInMonth(accountId, ym) {
    let net = 0;
    for (const tx of transactions) {
      if (tx.yearMonth !== ym) continue;
      if (tx.targetAccountId === accountId) net += tx.amountCents;
      if (tx.sourceAccountId === accountId) net -= tx.amountCents;
    }
    return net;
  }

  const { allMonths, L, exportedAt } = timeline;

  for (let i = 0; i < L; i += 1) {
    const ym = allMonths[i];
    const { year, month } = parseYm(ym);
    const yearProgress = Math.min(1, i / Math.max(1, L - 1));
    const isCurrentOpenMonth = i === L - 1;
    const isClosed = !isCurrentOpenMonth;
    const updatedAt = isCurrentOpenMonth ? exportedAt : monthEndIso(ym, 19);

    emitScheduledMonthTransactions({
      i,
      ym,
      year,
      month,
      yearProgress,
      isCurrentOpenMonth,
      timeline,
      accIds,
      vehIds,
      accountBalance,
      addTx,
    });

    for (const acc of accounts) {
      if (compareYm(ym, acc.startMonth) < 0) continue;
      if (acc.archivedAt !== null) {
        const archivedYm = acc.archivedAt.slice(0, 7);
        if (compareYm(ym, archivedYm) > 0) continue;
      }

      const opening = accountBalance.get(acc.id) ?? 0;
      const { incomeCents, expenseCents, adjustmentCents, emitFlowRow } =
        computeAccountFlowForMonth({
          acc,
          i,
          ym,
          month,
          yearProgress,
          isCurrentOpenMonth,
          opening,
          timeline,
          accIds,
          netTxForAccountInMonth,
          addTx,
        });

      const netTx = netTxForAccountInMonth(acc.id, ym);
      const closing =
        opening + incomeCents - expenseCents + netTx + adjustmentCents;
      accountBalance.set(acc.id, closing);

      if (emitFlowRow) {
        monthlyFlows.push({
          id: deterministicUuid(`flow:${acc.id}:${ym}`),
          accountId: acc.id,
          yearMonth: ym,
          incomeCents,
          expenseCents,
          adjustmentCents,
          isClosed,
          updatedAt,
        });
      }
    }
  }

  return { transactions, monthlyFlows, accountBalance, netTxForAccountInMonth };
}
