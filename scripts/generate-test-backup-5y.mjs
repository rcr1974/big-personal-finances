import fs from "node:fs";
import path from "node:path";
import {
  buildSyntheticAccounts,
  buildSyntheticSettings,
  buildSyntheticVehicles,
} from "./sample-data/accounts-vehicles.mjs";
import { buildSyntheticAnalysis } from "./sample-data/analysis.mjs";
import { buildSyntheticCatalogOptions } from "./sample-data/catalog-options.mjs";
import { buildSyntheticEnrichment } from "./sample-data/enrichment.mjs";
import {
  buildSyntheticBucketTargets,
  buildSyntheticGoals,
} from "./sample-data/goals-buckets.mjs";
import { buildSyntheticMarketFundSheets } from "./sample-data/market-fund-sheet.mjs";
import { buildSyntheticTransactionsAndFlows } from "./sample-data/monthly-flows.mjs";
import { buildSyntheticRetirementScenarios } from "./sample-data/retirement.mjs";
import { buildSyntheticStressTest } from "./sample-data/stress-test.mjs";
import { buildSyntheticTimeline } from "./sample-data/timeline.mjs";
import {
  APP_VERSION,
  DEFAULT_YEARS,
  MAX_YEARS,
  MIN_YEARS,
} from "./sample-data/utils.mjs";
import { buildSyntheticValuations } from "./sample-data/valuations.mjs";
import { buildSyntheticWatchlist } from "./sample-data/watchlist.mjs";

/**
 * Generador determinista de copia de seguridad sintética (schemaVersion: 11)
 * con histórico continuo configurable (--years 1..20, por defecto 5 años
 * cerrados completos + mes en curso abierto) cubriendo las 24 tablas, todos
 * los enums persistidos/calculados (incluidos catálogos configurables v8,
 * escenarios de Plan de Jubilación v9, snapshots X-Ray híbridos/manuales por
 * vehículo v10, fichas unificadas de mercado y cotizaciones mensuales v11,
 * yahooTicker, metadatos Watchlist v6, dividendos/splits,
 * source=yahoo_finance y supuestos/crisis de Test de Estrés v7) y los casos
 * borde de dominio.
 *
 * Uso:
 *   node scripts/generate-test-backup-5y.mjs
 *   node scripts/generate-test-backup-5y.mjs --years 10
 *   node scripts/generate-test-backup-5y.mjs --years 3 --as-of 2026-12-24 --out data/custom-3y.backup.json
 *
 * Salida por defecto:
 *   - Con --years 5 (sin --out): data/synthetic-5y.backup.json y docs/sample-data/synthetic-5y.backup.json
 *   - Con --years N != 5 (sin --out): data/synthetic-<N>y.backup.json (sin sobreescribir docs/sample-data/)
 */

function getArgValue(flag) {
  const idx = process.argv.indexOf(flag);
  if (
    idx !== -1 &&
    process.argv[idx + 1] &&
    !process.argv[idx + 1].startsWith("--")
  ) {
    return process.argv[idx + 1].trim();
  }
  const prefix = `${flag}=`;
  const inline = process.argv.find((arg) => arg.startsWith(prefix));
  return inline ? inline.slice(prefix.length).trim() : null;
}

function parseCliOptions() {
  const rawAsOf = getArgValue("--as-of");
  let asOfDate;
  if (rawAsOf !== null) {
    if (!/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(rawAsOf)) {
      throw new Error(
        `--as-of debe tener formato YYYY-MM-DD (recibido: ${rawAsOf})`,
      );
    }
    asOfDate = rawAsOf;
  } else {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    asOfDate = `${y}-${m}-${d}`;
  }

  const rawYears = getArgValue("--years");
  let years = DEFAULT_YEARS;
  if (rawYears !== null) {
    const parsed = Number.parseInt(rawYears, 10);
    if (
      !/^\d+$/.test(rawYears) ||
      !Number.isSafeInteger(parsed) ||
      parsed < MIN_YEARS ||
      parsed > MAX_YEARS
    ) {
      throw new Error(
        `--years debe ser un entero entre ${MIN_YEARS} y ${MAX_YEARS} (recibido: ${rawYears})`,
      );
    }
    years = parsed;
  }

  const outPath = getArgValue("--out");
  const syncDocs = process.argv.includes("--sync-docs");

  return { asOfDate, years, outPath, syncDocs };
}

function buildSyntheticBackup(asOfDate, years) {
  const timeline = buildSyntheticTimeline(asOfDate, years);
  const settings = buildSyntheticSettings();
  const { accIds, accounts } = buildSyntheticAccounts(timeline);
  const { vehIds, vehicles } = buildSyntheticVehicles(timeline);

  const { transactions, monthlyFlows, accountBalance, netTxForAccountInMonth } =
    buildSyntheticTransactionsAndFlows({
      timeline,
      accounts,
      accIds,
      vehIds,
    });

  const valuations = buildSyntheticValuations({
    timeline,
    vehicles,
    vehIds,
    transactions,
  });

  const goals = buildSyntheticGoals({
    timeline,
    accounts,
    vehicles,
    accIds,
    vehIds,
    monthlyFlows,
    valuations,
    transactions,
    netTxForAccountInMonth,
  });

  const bucketTargets = buildSyntheticBucketTargets({
    timeline,
    accounts,
    vehicles,
    accountBalance,
    valuations,
  });

  const {
    aiIds,
    analysisInstruments,
    instrumentAnnualReturns,
    instrumentMonthlyReturns,
  } = buildSyntheticAnalysis({ timeline, vehIds });

  const {
    wlIds,
    watchlistInstruments,
    watchlistLinks,
    watchlistTags,
    watchlistAnnualReturns,
    watchlistMonthlyReturns,
  } = buildSyntheticWatchlist({ timeline, vehIds });

  const { instrumentXraySnapshots, instrumentDividendSnapshots } =
    buildSyntheticEnrichment({ timeline, vehIds, aiIds, wlIds });

  const { stressTestAssumptions, stressTestCustomCrises } =
    buildSyntheticStressTest({ timeline, vehIds });

  const catalogOptions = buildSyntheticCatalogOptions(timeline);
  const retirementScenarios = buildSyntheticRetirementScenarios({ timeline });
  const { marketFundSheets, marketFundMonthlyQuotes } =
    buildSyntheticMarketFundSheets({ timeline });

  return {
    schemaVersion: 11,
    exportedAt: timeline.exportedAt,
    appVersion: APP_VERSION,
    data: {
      settings,
      catalogOptions,
      accounts,
      monthlyFlows,
      vehicles,
      valuations,
      transactions,
      goals,
      analysisInstruments,
      instrumentAnnualReturns,
      instrumentMonthlyReturns,
      watchlistInstruments,
      watchlistLinks,
      watchlistTags,
      watchlistAnnualReturns,
      watchlistMonthlyReturns,
      bucketTargets,
      instrumentXraySnapshots,
      instrumentDividendSnapshots,
      stressTestAssumptions,
      stressTestCustomCrises,
      retirementScenarios,
      marketFundSheets,
      marketFundMonthlyQuotes,
    },
  };
}

function resolveOutputPaths(rootDir, years, outPath, syncDocs) {
  const outputs = [];
  if (outPath !== null) {
    outputs.push(path.resolve(rootDir, outPath));
    if (syncDocs) {
      outputs.push(
        path.join(rootDir, "docs", "sample-data", "synthetic-5y.backup.json"),
      );
    }
    return outputs;
  }

  if (years === DEFAULT_YEARS) {
    outputs.push(
      path.join(rootDir, "data", "synthetic-5y.backup.json"),
      path.join(rootDir, "docs", "sample-data", "synthetic-5y.backup.json"),
    );
    return outputs;
  }

  outputs.push(path.join(rootDir, "data", `synthetic-${years}y.backup.json`));
  if (syncDocs) {
    outputs.push(
      path.join(
        rootDir,
        "docs",
        "sample-data",
        `synthetic-${years}y.backup.json`,
      ),
    );
  }
  return outputs;
}

function printSummary(rootDir, backup, asOfDate, years, outputs, jsonText) {
  const sizeKb = (Buffer.byteLength(jsonText, "utf8") / 1024).toFixed(1);
  const { data } = backup;
  const firstMonth = data.accounts.reduce(
    (min, acc) => (acc.startMonth < min ? acc.startMonth : min),
    "9999-12",
  );
  console.log(
    `Generado backup sintético schemaVersion=${backup.schemaVersion} (years=${years}, rango=${firstMonth}..${asOfDate.slice(0, 7)}, asOf=${asOfDate}, ${sizeKb} KB):`,
  );
  for (const targetPath of outputs) {
    console.log(`  - ${path.relative(rootDir, targetPath)}`);
  }
  console.log("Recuento por colección:");
  console.log(`  settings:                  1`);
  console.log(`  catalogOptions:            ${data.catalogOptions.length}`);
  console.log(`  accounts:                  ${data.accounts.length}`);
  console.log(`  monthlyFlows:              ${data.monthlyFlows.length}`);
  console.log(`  vehicles:                  ${data.vehicles.length}`);
  console.log(`  valuations:                ${data.valuations.length}`);
  console.log(`  transactions:              ${data.transactions.length}`);
  console.log(`  goals:                     ${data.goals.length}`);
  console.log(`  analysisInstruments:       ${data.analysisInstruments.length}`);
  console.log(`  instrumentAnnualReturns:   ${data.instrumentAnnualReturns.length}`);
  console.log(`  instrumentMonthlyReturns:  ${data.instrumentMonthlyReturns.length}`);
  console.log(`  watchlistInstruments:      ${data.watchlistInstruments.length}`);
  console.log(`  watchlistLinks:            ${data.watchlistLinks.length}`);
  console.log(`  watchlistTags:             ${data.watchlistTags.length}`);
  console.log(`  watchlistAnnualReturns:    ${data.watchlistAnnualReturns.length}`);
  console.log(`  watchlistMonthlyReturns:   ${data.watchlistMonthlyReturns.length}`);
  console.log(`  bucketTargets:             ${data.bucketTargets.length}`);
  console.log(`  instrumentXraySnapshots:   ${data.instrumentXraySnapshots.length}`);
  console.log(`  instrumentDividendSnaps:   ${data.instrumentDividendSnapshots.length}`);
  console.log(`  stressTestAssumptions:     ${data.stressTestAssumptions.length}`);
  console.log(`  stressTestCustomCrises:    ${data.stressTestCustomCrises.length}`);
  console.log(`  retirementScenarios:       ${data.retirementScenarios.length}`);
  console.log(`  marketFundSheets:          ${data.marketFundSheets.length}`);
  console.log(`  marketFundMonthlyQuotes:   ${data.marketFundMonthlyQuotes.length}`);
}

function main() {
  const { asOfDate, years, outPath, syncDocs } = parseCliOptions();
  const backup = buildSyntheticBackup(asOfDate, years);
  const jsonText = `${JSON.stringify(backup, null, 2)}\n`;

  const rootDir = process.cwd();
  const outputs = resolveOutputPaths(rootDir, years, outPath, syncDocs);

  for (const targetPath of outputs) {
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    fs.writeFileSync(targetPath, jsonText, "utf8");
  }

  printSummary(rootDir, backup, asOfDate, years, outputs, jsonText);
}

main();
