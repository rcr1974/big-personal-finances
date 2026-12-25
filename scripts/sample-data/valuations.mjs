import {
  deterministicUuid,
  monthEndIso,
  parseYm,
  rangeYm,
} from "./utils.mjs";

const EQUITY_CYCLE_BPS = [1800, 1400, 2100, 950, 1250];
const BOND_CYCLE_BPS = [320, 410, 290, 380, 350];
const MONETARY_CYCLE_BPS = [120, 280, 340, 260, 220];
const GOLD_CYCLE_BPS = [650, 920, 1450, 1100, 880];

function initialUnitPriceFor(vehId, vehIds) {
  if (vehId === vehIds.vanguardGlobal) return 3_620;
  if (vehId === vehIds.pension) return 1_120;
  if (vehId === vehIds.monetary) return 10_000;
  if (vehId === vehIds.techArchived) return 4_250;
  if (vehId === vehIds.etfWorld) return 7_850;
  if (vehId === vehIds.vanguardBond) return 1_045;
  if (vehId === vehIds.biotechArchived) return 11_500;
  if (vehId === vehIds.goldEtf) return 5_180;
  return 1_380;
}

function buildVehNetTxByYm(transactions) {
  const vehNetTxByYm = new Map();
  for (const tx of transactions) {
    if ((tx.type === "buy" || tx.type === "switch") && tx.targetVehicleId) {
      const key = `${tx.targetVehicleId}::${tx.yearMonth}`;
      vehNetTxByYm.set(key, (vehNetTxByYm.get(key) ?? 0) + tx.amountCents);
    }
    if ((tx.type === "sell" || tx.type === "switch") && tx.sourceVehicleId) {
      const key = `${tx.sourceVehicleId}::${tx.yearMonth}`;
      vehNetTxByYm.set(key, (vehNetTxByYm.get(key) ?? 0) - tx.amountCents);
    }
  }
  return vehNetTxByYm;
}

export function buildSyntheticValuations({
  timeline,
  vehicles,
  vehIds,
  transactions,
}) {
  const {
    asOfYm,
    exportedAt,
    startYear,
    bearYear,
    goldLastValYm,
    techArchiveYm,
    biotechArchiveYm,
    randInt,
  } = timeline;

  const valuations = [];
  const vehNetTxByYm = buildVehNetTxByYm(transactions);

  function monthlyReturnBpsFor(profile, year, month, isBearSensitive) {
    let annual;
    if (isBearSensitive && year === bearYear) {
      annual = -1350;
    } else {
      const idx =
        (((year - startYear) % profile.length) + profile.length) %
        profile.length;
      annual = profile[idx];
    }
    const base = Math.round(annual / 12);
    const wave = Math.round(Math.sin((year * 12 + month) * 1.15) * 120);
    const jitter = randInt(-80, 80);
    return (
      base +
      (profile === MONETARY_CYCLE_BPS ? Math.round(jitter / 12) : wave + jitter)
    );
  }

  function resolveMonthlyReturnBps(vehId, year, month) {
    if (vehId === vehIds.vanguardGlobal || vehId === vehIds.etfWorld) {
      return monthlyReturnBpsFor(EQUITY_CYCLE_BPS, year, month, true);
    }
    if (vehId === vehIds.pension) {
      return Math.round(
        monthlyReturnBpsFor(EQUITY_CYCLE_BPS, year, month, true) * 0.85,
      );
    }
    if (vehId === vehIds.monetary) {
      return Math.max(
        0,
        monthlyReturnBpsFor(MONETARY_CYCLE_BPS, year, month, false),
      );
    }
    if (vehId === vehIds.vanguardBond) {
      return monthlyReturnBpsFor(BOND_CYCLE_BPS, year, month, false);
    }
    if (vehId === vehIds.goldEtf) {
      return monthlyReturnBpsFor(GOLD_CYCLE_BPS, year, month, false);
    }
    if (vehId === vehIds.inditex) {
      return monthlyReturnBpsFor(EQUITY_CYCLE_BPS, year, month, true) + 60;
    }
    if (vehId === vehIds.techArchived) {
      return year === bearYear ? -240 : 210;
    }
    if (vehId === vehIds.biotechArchived) {
      return -310;
    }
    if (vehId === vehIds.iberdrola) {
      return -95 + (month % 3 === 0 ? 40 : 0);
    }
    return 50;
  }

  for (const veh of vehicles) {
    if (veh.id === vehIds.emergingNew) {
      continue;
    }

    const endYm =
      veh.id === vehIds.goldEtf
        ? goldLastValYm
        : veh.archivedAt !== null
          ? veh.archivedAt.slice(0, 7)
          : asOfYm;

    const vehMonths = rangeYm(veh.startMonth, endYm);
    let currentValue = veh.initialValueCents;
    let unitPriceCents = initialUnitPriceFor(veh.id, vehIds);

    const hasInformativeUnits = veh.id !== vehIds.inditex;
    let lastVal = null;

    for (const ym of vehMonths) {
      const { year, month } = parseYm(ym);
      const netFlow = vehNetTxByYm.get(`${veh.id}::${ym}`) ?? 0;
      const updatedAt = ym === asOfYm ? exportedAt : monthEndIso(ym, 19);

      if (
        (veh.id === vehIds.techArchived && ym === techArchiveYm) ||
        (veh.id === vehIds.biotechArchived && ym === biotechArchiveYm)
      ) {
        currentValue = 0;
        const val = {
          id: deterministicUuid(`val:${veh.id}:${ym}`),
          vehicleId: veh.id,
          yearMonth: ym,
          totalValueCents: 0,
          infoUnits: null,
          infoUnitPriceCents: null,
          updatedAt: veh.archivedAt,
        };
        valuations.push(val);
        lastVal = val;
        continue;
      }

      const retBps = resolveMonthlyReturnBps(veh.id, year, month);
      const base = Math.max(0, currentValue + netFlow);
      currentValue = Math.max(
        0,
        Math.round((base * (10_000 + retBps)) / 10_000),
      );
      unitPriceCents = Math.max(
        100,
        Math.round((unitPriceCents * (10_000 + retBps)) / 10_000),
      );

      if (veh.id === vehIds.iberdrola && ym === asOfYm) {
        currentValue = 196_500;
      }
      if (veh.id === vehIds.goldEtf && ym === goldLastValYm) {
        currentValue = currentValue - (currentValue % 100) + 7;
      }

      let infoUnits = null;
      let infoUnitPriceCents = null;
      if (hasInformativeUnits && currentValue > 0) {
        infoUnitPriceCents = unitPriceCents;
        infoUnits = (currentValue / unitPriceCents).toFixed(4);
      }

      const val = {
        id: deterministicUuid(`val:${veh.id}:${ym}`),
        vehicleId: veh.id,
        yearMonth: ym,
        totalValueCents: currentValue,
        infoUnits,
        infoUnitPriceCents,
        updatedAt,
      };
      valuations.push(val);
      lastVal = val;
    }

    if (lastVal !== null && veh.archivedAt === null) {
      veh.infoUnits = lastVal.infoUnits;
      veh.infoUnitPriceCents = lastVal.infoUnitPriceCents;
      veh.infoUpdatedAt = lastVal.infoUnits !== null ? lastVal.updatedAt : null;
    }
  }

  return valuations;
}
