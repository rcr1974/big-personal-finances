import {
  clamp,
  compareYm,
  deterministicUuid,
  formatYm,
  parseYm,
  rangeYm,
} from "./utils.mjs";

function calcAccountBalanceAt(
  account,
  cutoffYm,
  monthlyFlows,
  netTxForAccountInMonth,
) {
  if (compareYm(cutoffYm, account.startMonth) < 0) return 0;
  const months = rangeYm(account.startMonth, cutoffYm);
  let bal = account.initialBalanceCents;
  for (const m of months) {
    const flow = monthlyFlows.find(
      (f) => f.accountId === account.id && f.yearMonth === m,
    );
    bal +=
      (flow?.incomeCents ?? 0) -
      (flow?.expenseCents ?? 0) +
      (flow?.adjustmentCents ?? 0);
    bal += netTxForAccountInMonth(account.id, m);
  }
  return bal;
}

export function calcVehicleValueAt(vehicle, cutoffYm, valuations) {
  if (compareYm(cutoffYm, vehicle.startMonth) < 0) return 0;
  let latest = null;
  for (const v of valuations) {
    if (v.vehicleId !== vehicle.id) continue;
    if (compareYm(v.yearMonth, cutoffYm) > 0) continue;
    if (latest === null || compareYm(v.yearMonth, latest.yearMonth) > 0) {
      latest = v;
    }
  }
  return latest !== null ? latest.totalValueCents : vehicle.initialValueCents;
}

function calcAnnualSavingsCurrent(goalSpec, cutoffYm, yearStart, state) {
  let total = goalSpec.priorAccumulatedCents;
  if (goalSpec.scope === "global" || goalSpec.scope === "accounts") {
    const filter =
      goalSpec.scope === "accounts" ? new Set(goalSpec.scopeIds) : null;
    for (const f of state.monthlyFlows) {
      if (f.yearMonth < yearStart || f.yearMonth > cutoffYm) continue;
      if (filter && !filter.has(f.accountId)) continue;
      total += f.incomeCents - f.expenseCents;
    }
    return total;
  }

  const vehSet = new Set(
    goalSpec.scope === "vehicles"
      ? goalSpec.scopeIds
      : state.vehicles
          .filter((v) => goalSpec.scopeIds.includes(v.type))
          .map((v) => v.id),
  );
  for (const tx of state.transactions) {
    if (tx.yearMonth < yearStart || tx.yearMonth > cutoffYm) continue;
    if (
      (tx.type === "buy" || tx.type === "switch") &&
      tx.targetVehicleId &&
      vehSet.has(tx.targetVehicleId)
    ) {
      total += tx.amountCents;
    }
    if (
      (tx.type === "sell" || tx.type === "switch") &&
      tx.sourceVehicleId &&
      vehSet.has(tx.sourceVehicleId)
    ) {
      total -= tx.amountCents;
    }
  }
  return total;
}

function calcNetWorthCurrent(goalSpec, cutoffYm, state) {
  const { accounts, vehicles, monthlyFlows, valuations, transactions } = state;

  if (goalSpec.scope === "global") {
    let liq = 0;
    for (const acc of accounts) {
      if (compareYm(cutoffYm, acc.startMonth) < 0) continue;
      const archYm = acc.archivedAt ? acc.archivedAt.slice(0, 7) : null;
      const hasActivity =
        monthlyFlows.some(
          (f) => f.accountId === acc.id && f.yearMonth === cutoffYm,
        ) ||
        transactions.some(
          (t) =>
            t.yearMonth === cutoffYm &&
            (t.sourceAccountId === acc.id || t.targetAccountId === acc.id),
        );
      if (archYm !== null && compareYm(archYm, cutoffYm) < 0 && !hasActivity) {
        continue;
      }
      liq += calcAccountBalanceAt(
        acc,
        cutoffYm,
        monthlyFlows,
        state.netTxForAccountInMonth,
      );
    }
    let port = 0;
    for (const v of vehicles) {
      port += calcVehicleValueAt(v, cutoffYm, valuations);
    }
    return liq + port;
  }

  if (goalSpec.scope === "accounts") {
    let total = 0;
    for (const acc of accounts) {
      if (!goalSpec.scopeIds.includes(acc.id)) continue;
      total += calcAccountBalanceAt(
        acc,
        cutoffYm,
        monthlyFlows,
        state.netTxForAccountInMonth,
      );
    }
    return total;
  }

  const scoped =
    goalSpec.scope === "vehicles"
      ? vehicles.filter((v) => goalSpec.scopeIds.includes(v.id))
      : vehicles.filter((v) => goalSpec.scopeIds.includes(v.type));
  return scoped.reduce(
    (sum, v) => sum + calcVehicleValueAt(v, cutoffYm, valuations),
    0,
  );
}

function calcGoalCurrentCents(goalSpec, timeline, state) {
  const { asOfYear, asOfYm } = timeline;
  const cutoffYm =
    goalSpec.year < asOfYear
      ? formatYm(goalSpec.year, 12)
      : goalSpec.year > asOfYear
        ? formatYm(goalSpec.year, 1)
        : asOfYm;
  const yearStart = formatYm(goalSpec.year, 1);

  if (goalSpec.type === "annual_savings") {
    return calcAnnualSavingsCurrent(goalSpec, cutoffYm, yearStart, state);
  }
  if (goalSpec.type === "net_worth_target") {
    return calcNetWorthCurrent(goalSpec, cutoffYm, state);
  }

  const filter =
    goalSpec.scope === "accounts" ? new Set(goalSpec.scopeIds) : null;
  let total = goalSpec.priorAccumulatedCents;
  for (const f of state.monthlyFlows) {
    if (f.yearMonth < yearStart || f.yearMonth > cutoffYm) continue;
    if (filter && !filter.has(f.accountId)) continue;
    total += f.expenseCents;
  }
  return total;
}

export function buildSyntheticGoals({
  timeline,
  accounts,
  vehicles,
  accIds,
  vehIds,
  monthlyFlows,
  valuations,
  transactions,
  netTxForAccountInMonth,
}) {
  const { asOfYm, asOfYear, startYm, startYear, bearYear, exportedAt } =
    timeline;
  const state = {
    accounts,
    vehicles,
    monthlyFlows,
    valuations,
    transactions,
    netTxForAccountInMonth,
  };

  const goals = [];
  const { month: asOfMonthNum } = parseYm(asOfYm);
  const currentLowerNum = Math.max(1, 5 * asOfMonthNum - 3);

  function pushCalibratedGoal(key, spec, targetBuilder) {
    const current = calcGoalCurrentCents(spec, timeline, state);
    const targetCents = Math.max(100, targetBuilder(current));
    const createdAt = `${spec.year}-01-02T09:00:00.000Z`;
    goals.push({
      id: deterministicUuid(`goal:${key}`),
      year: spec.year,
      name: spec.name,
      type: spec.type,
      scope: spec.scope,
      scopeIds: spec.scopeIds,
      targetCents,
      priorAccumulatedCents: spec.priorAccumulatedCents,
      createdAt,
      updatedAt: spec.year <= asOfYear ? exportedAt : createdAt,
    });
  }

  // Año actual: 8 objetivos garantizando los 6 GoalStatus y fronteras exactas
  pushCalibratedGoal(
    "current:savings_global_completed",
    {
      year: asOfYear,
      name: `Ahorro global anual ${asOfYear}`,
      type: "annual_savings",
      scope: "global",
      scopeIds: [],
      priorAccumulatedCents: 0,
    },
    (cur) => Math.max(100_000, Math.round(cur * 0.88)),
  );
  pushCalibratedGoal(
    "current:nw_global_ontrack_boundary",
    {
      year: asOfYear,
      name: `Meta patrimonio neto ${asOfYear} (frontera ritmo)`,
      type: "net_worth_target",
      scope: "global",
      scopeIds: [],
      priorAccumulatedCents: 0,
    },
    (cur) => Math.max(cur + 1, Math.floor((cur * 60) / currentLowerNum)),
  );
  pushCalibratedGoal(
    "current:savings_vehicle_types_behind",
    {
      year: asOfYear,
      name: "Aportación anual a fondos y ETFs",
      type: "annual_savings",
      scope: "vehicle_types",
      scopeIds: ["fund", "etf"],
      priorAccumulatedCents: 150_000,
    },
    (cur) => Math.floor((cur * 60) / Math.max(1, currentLowerNum - 6)) + 10_000,
  );
  pushCalibratedGoal(
    "current:nw_vehicles_exact_100",
    {
      year: asOfYear,
      name: "Objetivo renta variable global (100% exacto)",
      type: "net_worth_target",
      scope: "vehicles",
      scopeIds: [vehIds.vanguardGlobal, vehIds.etfWorld],
      priorAccumulatedCents: 0,
    },
    (cur) => cur,
  );
  pushCalibratedGoal(
    "current:nw_accounts_behind_1cent",
    {
      year: asOfYear,
      name: "Colchón remunerado (1 céntimo bajo frontera)",
      type: "net_worth_target",
      scope: "accounts",
      scopeIds: [accIds.savings, accIds.revolutUnassigned],
      priorAccumulatedCents: 0,
    },
    (cur) => Math.floor((cur * 60) / currentLowerNum) + 1,
  );
  pushCalibratedGoal(
    "current:spending_global_ahead",
    {
      year: asOfYear,
      name: `Techo de gasto anual global ${asOfYear}`,
      type: "spending_cap",
      scope: "global",
      scopeIds: [],
      priorAccumulatedCents: 0,
    },
    (cur) =>
      Math.floor((cur * 60) / Math.max(1, currentLowerNum - 10)) + 10_000,
  );
  pushCalibratedGoal(
    "current:spending_checking_warning_90",
    {
      year: asOfYear,
      name: "Techo gasto Cuenta Nómina (frontera 90%)",
      type: "spending_cap",
      scope: "accounts",
      scopeIds: [accIds.checking],
      priorAccumulatedCents: 0,
    },
    (cur) => Math.floor((cur * 10) / 9),
  );
  pushCalibratedGoal(
    "current:spending_joint_exceeded",
    {
      year: asOfYear,
      name: "Techo gastos conjuntos (excedido)",
      type: "spending_cap",
      scope: "accounts",
      scopeIds: [accIds.jointOverdraft],
      priorAccumulatedCents: 50_000,
    },
    (cur) => Math.max(100, Math.round(cur / 1.12)),
  );

  // Años históricos cerrados completos dentro del rango [startYear .. asOfYear - 1]
  for (let y = startYear; y < asOfYear; y += 1) {
    if (
      compareYm(formatYm(y, 1), startYm) < 0 ||
      compareYm(formatYm(y, 12), asOfYm) > 0
    ) {
      continue;
    }
    const yOffset = y - startYear;
    pushCalibratedGoal(
      `hist:${y}:savings`,
      {
        year: y,
        name: `Ahorro anual ${y}`,
        type: "annual_savings",
        scope: yOffset % 2 === 0 ? "global" : "accounts",
        scopeIds: yOffset % 2 === 0 ? [] : [accIds.checking, accIds.savings],
        priorAccumulatedCents: yOffset === 1 ? 80_000 : 0,
      },
      (cur) =>
        yOffset % 3 === 1 ? Math.round(cur / 0.86) : Math.round(cur * 0.9),
    );
    pushCalibratedGoal(
      `hist:${y}:nw`,
      {
        year: y,
        name: `Patrimonio en fondos/pensiones ${y}`,
        type: "net_worth_target",
        scope: yOffset % 2 === 1 ? "vehicle_types" : "global",
        scopeIds: yOffset % 2 === 1 ? ["fund", "pension_plan"] : [],
        priorAccumulatedCents: 0,
      },
      (cur) => (y === bearYear ? Math.round(cur / 0.82) : Math.round(cur * 0.94)),
    );
    pushCalibratedGoal(
      `hist:${y}:spending`,
      {
        year: y,
        name: `Techo de gasto ${y}`,
        type: "spending_cap",
        scope: yOffset % 2 === 0 ? "accounts" : "global",
        scopeIds: yOffset % 2 === 0 ? [accIds.checking] : [],
        priorAccumulatedCents: 0,
      },
      (cur) =>
        yOffset % 3 === 0
          ? Math.round(cur / 1.06)
          : yOffset % 3 === 1
            ? Math.round(cur / 0.93)
            : Math.round(cur / 0.8),
    );
  }

  // Año futuro (asOfYear + 1)
  const nextYear = asOfYear + 1;
  goals.push(
    {
      id: deterministicUuid(`goal:future:${nextYear}:savings_zero`),
      year: nextYear,
      name: `Plan ahorro global ${nextYear} (año futuro)`,
      type: "annual_savings",
      scope: "global",
      scopeIds: [],
      targetCents: 2_000_000,
      priorAccumulatedCents: 0,
      createdAt: exportedAt,
      updatedAt: exportedAt,
    },
    {
      id: deterministicUuid(`goal:future:${nextYear}:savings_prior_ahead`),
      year: nextYear,
      name: `Reserva inicial ${nextYear} (adelantado con previo)`,
      type: "annual_savings",
      scope: "accounts",
      scopeIds: [accIds.savings],
      targetCents: 1_000_000,
      priorAccumulatedCents: 100_000,
      createdAt: exportedAt,
      updatedAt: exportedAt,
    },
  );

  return goals;
}

export function buildSyntheticBucketTargets({
  timeline,
  accounts,
  vehicles,
  accountBalance,
  valuations,
}) {
  const { asOfYm, exportedAt } = timeline;

  let totalPosCents = 0;
  const activeBucketTotals = {
    safety_liquidity: 0,
    defensive_income: 0,
    liquid_growth: 0,
    alternatives_illiquid: 0,
  };
  for (const acc of accounts) {
    if (acc.archivedAt !== null) continue;
    const bal = accountBalance.get(acc.id) ?? 0;
    if (bal > 0) {
      totalPosCents += bal;
      if (acc.bucketKey) activeBucketTotals[acc.bucketKey] += bal;
    }
  }
  for (const veh of vehicles) {
    if (veh.archivedAt !== null) continue;
    const val = calcVehicleValueAt(veh, asOfYm, valuations);
    if (val > 0) {
      totalPosCents += val;
      if (veh.bucketKey) activeBucketTotals[veh.bucketKey] += val;
    }
  }

  const altShareBps =
    totalPosCents > 0
      ? clamp(
          Math.round(
            (activeBucketTotals.alternatives_illiquid * 10_000) / totalPosCents,
          ),
          500,
          2000,
        )
      : 1000;
  const safetyTargetBps = 2000;
  const defTargetBps = 2500;
  const growthTargetBps = 10_000 - safetyTargetBps - defTargetBps - altShareBps;

  return [
    {
      id: deterministicUuid("bucket_target:safety_liquidity"),
      bucketKey: "safety_liquidity",
      targetBps: safetyTargetBps,
      toleranceBps: 500,
      updatedAt: exportedAt,
    },
    {
      id: deterministicUuid("bucket_target:defensive_income"),
      bucketKey: "defensive_income",
      targetBps: defTargetBps,
      toleranceBps: 400,
      updatedAt: exportedAt,
    },
    {
      id: deterministicUuid("bucket_target:liquid_growth"),
      bucketKey: "liquid_growth",
      targetBps: growthTargetBps,
      toleranceBps: 500,
      updatedAt: exportedAt,
    },
    {
      id: deterministicUuid("bucket_target:alternatives_illiquid"),
      bucketKey: "alternatives_illiquid",
      targetBps: altShareBps,
      toleranceBps: 300,
      updatedAt: exportedAt,
    },
  ];
}
