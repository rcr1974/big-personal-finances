import fs from "node:fs";
import path from "node:path";

/**
 * Generador determinista de copia de seguridad sintética (schemaVersion: 5)
 * con histórico continuo configurable (--years 1..20, por defecto 5 años
 * cerrados completos + mes en curso abierto) cubriendo las 16 tablas, todos
 * los enums persistidos/calculados (incluido yahooTicker y source=yahoo_finance)
 * y los casos borde de dominio.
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

const SEED = 20261224;
const APP_VERSION = "1.0.0";
const DEFAULT_YEARS = 5;
const MIN_YEARS = 1;
const MAX_YEARS = 20;
const MSCI_WORLD_BENCHMARK_KEY = "msci_world_eur";

const MSCI_WORLD_EUR_ANNUAL = [
  { year: 2001, returnBps: -1218 },
  { year: 2002, returnBps: -3267 },
  { year: 2003, returnBps: 1052 },
  { year: 2004, returnBps: 637 },
  { year: 2005, returnBps: 2641 },
  { year: 2006, returnBps: 755 },
  { year: 2007, returnBps: -245 },
  { year: 2008, returnBps: -3729 },
  { year: 2009, returnBps: 2558 },
  { year: 2010, returnBps: 2050 },
  { year: 2011, returnBps: -245 },
  { year: 2012, returnBps: 1359 },
  { year: 2013, returnBps: 2119 },
  { year: 2014, returnBps: 1950 },
  { year: 2015, returnBps: 1042 },
  { year: 2016, returnBps: 1073 },
  { year: 2017, returnBps: 751 },
  { year: 2018, returnBps: -411 },
  { year: 2019, returnBps: 3002 },
  { year: 2020, returnBps: 633 },
  { year: 2021, returnBps: 3107 },
  { year: 2022, returnBps: -1278 },
  { year: 2023, returnBps: 1960 },
  { year: 2024, returnBps: 2660 },
  { year: 2025, returnBps: 677 },
];

// ---------------------------------------------------------------------------
// PRNG determinista (Mulberry32) y UUID v4 determinista (FNV-1a)
// ---------------------------------------------------------------------------

function createRng(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function fnv1a32(input, seed) {
  let hash = seed >>> 0;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

function toHex8(value) {
  return (value >>> 0).toString(16).padStart(8, "0");
}

function deterministicUuid(key) {
  const base = `synthetic-5y::${key}`;
  const h1 = fnv1a32(`${base}:0`, 0x811c9dc5);
  const h2 = fnv1a32(`${base}:1`, 0x9e3779b9);
  const h3 = fnv1a32(`${base}:2`, 0x85ebca6b);
  const h4 = fnv1a32(`${base}:3`, 0xc2b2ae35);

  const part1 = toHex8(h1);
  const part2 = toHex8(h2).slice(0, 4);
  const part3 = `4${toHex8(h2).slice(5, 8)}`;
  const variantNibble = ((h3 >>> 28) & 0x3) | 0x8;
  const part4 = `${variantNibble.toString(16)}${toHex8(h3).slice(1, 4)}`;
  const part5 = `${toHex8(h3).slice(4, 8)}${toHex8(h4)}`;

  return `${part1}-${part2}-${part3}-${part4}-${part5}`;
}

// ---------------------------------------------------------------------------
// CLI y utilidades de fechas / YearMonth
// ---------------------------------------------------------------------------

function getArgValue(flag) {
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && process.argv[idx + 1] && !process.argv[idx + 1].startsWith("--")) {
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
      throw new Error(`--as-of debe tener formato YYYY-MM-DD (recibido: ${rawAsOf})`);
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

function formatYm(year, month) {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}`;
}

function parseYm(ym) {
  const [yStr, mStr] = ym.split("-");
  return { year: Number.parseInt(yStr, 10), month: Number.parseInt(mStr, 10) };
}

function compareYm(a, b) {
  return a.localeCompare(b);
}

function nextYm(ym) {
  const { year, month } = parseYm(ym);
  return month === 12 ? formatYm(year + 1, 1) : formatYm(year, month + 1);
}

function shiftYm(ym, deltaMonths) {
  const { year, month } = parseYm(ym);
  const total = year * 12 + (month - 1) + deltaMonths;
  const targetYear = Math.floor(total / 12);
  const targetMonth = (total % 12 + 12) % 12 + 1;
  return formatYm(targetYear, targetMonth);
}

function rangeYm(fromYm, toYm) {
  const out = [];
  let cur = fromYm;
  while (compareYm(cur, toYm) <= 0) {
    out.push(cur);
    cur = nextYm(cur);
  }
  return out;
}

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function daysInMonth(year, month) {
  if (month === 2) return isLeapYear(year) ? 29 : 28;
  if ([4, 6, 9, 11].includes(month)) return 30;
  return 31;
}

function monthEndIso(ym, hour = 18) {
  const { year, month } = parseYm(ym);
  const day = String(daysInMonth(year, month)).padStart(2, "0");
  return `${ym}-${day}T${String(hour).padStart(2, "0")}:00:00.000Z`;
}

function monthStartIso(ym) {
  return `${ym}-01T09:00:00.000Z`;
}

function normalizeTag(raw) {
  const tag = raw.trim().replace(/\s+/g, " ");
  return { tag, normalizedTag: tag.toLocaleLowerCase("es-ES") };
}

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

// ---------------------------------------------------------------------------
// Construcción del dataset sintético
// ---------------------------------------------------------------------------

function buildSyntheticBackup(asOfDate, years) {
  const rng = createRng(SEED ^ (years * 2654435761));
  const asOfYm = asOfDate.slice(0, 7);
  const { year: asOfYear } = parseYm(asOfYm);
  const totalClosedMonths = years * 12;
  const startYm = shiftYm(asOfYm, -totalClosedMonths);
  const { year: startYear } = parseYm(startYm);
  const exportedAt = `${asOfDate}T12:00:00.000Z`;

  // Exactamente (years * 12) meses cerrados + 1 mes actual abierto = (years * 12 + 1) meses
  const allMonths = rangeYm(startYm, asOfYm);
  const L = allMonths.length; // >= 13
  const lastClosedIdx = L - 2; // prevAsOfYm
  const prevAsOfYm = allMonths[lastClosedIdx];
  const goldLastValIdx = L - 3; // 2 meses antes de asOfYm (valoración desactualizada)
  const goldLastValYm = allMonths[goldLastValIdx];

  const span = L - 3; // índices 0..L-3 (>= 10) seguros para hitos históricos
  const idxAt = (frac, minIdx = 1, maxIdx = span) =>
    clamp(Math.floor(span * frac), minIdx, maxIdx);

  const ymAtIdx = (idx) => allMonths[clamp(idx, 0, L - 1)];
  const randInt = (min, max) => min + Math.floor(rng() * (max - min + 1));

  // Hitos escalonados proporcionales al horizonte elegido (siempre ordenados y sin colisiones)
  const fiscalStartIdx = idxAt(0.05, 1, Math.max(1, span - 6));
  const techStartIdx = idxAt(0.08, 1, Math.max(1, span - 6));
  const cashStartIdx = idxAt(0.10, 1, Math.max(1, span - 5));
  const monetaryStartIdx = idxAt(0.12, 1, Math.max(1, span - 5));
  const degiroStartIdx = idxAt(0.22, 2, Math.max(2, span - 4));
  const jointStartIdx = idxAt(0.36, 3, Math.max(3, span - 4));
  const inditexStartIdx = idxAt(0.38, 3, Math.max(3, span - 4));
  const techArchiveIdx = idxAt(0.48, techStartIdx + 2, span - 2);
  const fiscalArchiveIdx = idxAt(0.52, fiscalStartIdx + 2, span - 1);
  const promoStartIdx = idxAt(0.54, 4, Math.max(4, span - 3));

  // Preferir un febrero de año bisiesto para el switch hacia Vanguard Global Bond si cae en rango
  let bondStartIdx = idxAt(0.56, monetaryStartIdx + 2, span - 2);
  for (let i = monetaryStartIdx + 2; i <= span - 1; i += 1) {
    const { year: y, month: m } = parseYm(allMonths[i]);
    if (m === 2 && isLeapYear(y)) {
      bondStartIdx = i;
      break;
    }
  }

  const biotechStartIdx = idxAt(0.60, degiroStartIdx + 1, Math.max(degiroStartIdx + 1, span - 3));
  const goldStartIdx = idxAt(0.70, degiroStartIdx + 1, Math.max(degiroStartIdx + 1, goldLastValIdx - 1));
  const promoArchiveIdx = idxAt(0.78, promoStartIdx + 2, span);
  const biotechArchiveIdx = idxAt(0.84, biotechStartIdx + 2, span);
  const inactiveStartIdx = idxAt(0.80, 5, Math.max(5, lastClosedIdx - 2));
  const inactiveTransitIdx = Math.min(lastClosedIdx - 1, inactiveStartIdx + 1);

  const janCurrentIdx = allMonths.indexOf(formatYm(asOfYear, 1));
  const marCurrentIdx = allMonths.indexOf(formatYm(asOfYear, 3));
  const junCurrentIdx = allMonths.indexOf(formatYm(asOfYear, 6));

  const iberdrolaStartIdx = clamp(
    janCurrentIdx !== -1 ? janCurrentIdx : lastClosedIdx - 3,
    degiroStartIdx + 1,
    lastClosedIdx - 1,
  );
  const revolutStartIdx = clamp(
    marCurrentIdx !== -1 ? marCurrentIdx : lastClosedIdx - 2,
    1,
    lastClosedIdx - 1,
  );
  const emergingStartIdx = clamp(
    junCurrentIdx !== -1 ? junCurrentIdx : lastClosedIdx - 1,
    1,
    lastClosedIdx,
  );

  // Hitos de eventos intermedios garantizados dentro de la ventana activa de cada entidad
  const techExtraBuy1Idx = clamp(techStartIdx + 1, techStartIdx + 1, techArchiveIdx - 1);
  const techExtraBuy2Idx = clamp(
    Math.floor((techStartIdx + techArchiveIdx) / 2),
    techStartIdx + 1,
    techArchiveIdx - 1,
  );
  const switchDipIdx = clamp(
    Math.floor((monetaryStartIdx + bondStartIdx) / 2),
    monetaryStartIdx + 1,
    lastClosedIdx - 1,
  );
  const monetarySellIdx = clamp(
    bondStartIdx + Math.max(1, Math.floor((lastClosedIdx - bondStartIdx) / 3)),
    monetaryStartIdx + 1,
    lastClosedIdx - 1,
  );
  const inditexBuy2Idx = clamp(
    inditexStartIdx + Math.max(1, Math.floor((lastClosedIdx - inditexStartIdx) / 3)),
    inditexStartIdx + 1,
    lastClosedIdx - 2,
  );
  const inditexSellIdx = clamp(
    inditexStartIdx + Math.max(2, Math.floor(((lastClosedIdx - inditexStartIdx) * 2) / 3)),
    inditexBuy2Idx + 1,
    lastClosedIdx - 1,
  );
  const goldBuy2Idx = clamp(goldStartIdx + 1, goldStartIdx + 1, goldLastValIdx);
  const jointDipIdx = clamp(
    Math.floor((jointStartIdx + lastClosedIdx) / 2),
    jointStartIdx + 1,
    lastClosedIdx - 2,
  );
  const jointRecoveryIdx = jointDipIdx + 1;
  const microTransferIdx = clamp(Math.floor(span * 0.62), 1, lastClosedIdx - 1);

  // Año bajista de referencia dentro de la ventana para asegurar retorno negativo en Modified Dietz
  const bearYear = years >= 2 ? asOfYear - Math.min(4, years - 1) : startYear;

  // Meses sin fila monthly_flows en Efectivo Doméstico (nunca diciembre ni prevAsOfYm)
  const cashOmittedFlowMonths = new Set();
  for (const frac of [0.24, 0.44, 0.64, 0.82]) {
    const candidateIdx = idxAt(frac, cashStartIdx + 1, lastClosedIdx - 1);
    const candidateYm = ymAtIdx(candidateIdx);
    const { month: m } = parseYm(candidateYm);
    if (m !== 12 && candidateYm !== prevAsOfYm) {
      cashOmittedFlowMonths.add(candidateYm);
    }
  }

  // =========================================================================
  // 1. SETTINGS
  // =========================================================================
  const settings = {
    currency: "EUR",
    anomalyThresholdPct: 25,
    anomalyAlertsEnabled: true,
  };

  // =========================================================================
  // 2. ACCOUNTS (10 cuentas · altas escalonadas · todos los AccountType)
  // =========================================================================
  const accIds = {
    checking: deterministicUuid("account:checking_main"),
    savings: deterministicUuid("account:savings_cushion"),
    brokerMyInvestor: deterministicUuid("account:broker_myinvestor"),
    cash: deterministicUuid("account:cash_home"),
    fiscalArchived: deterministicUuid("account:savings_fiscal_archived"),
    brokerDegiro: deterministicUuid("account:broker_degiro"),
    jointOverdraft: deterministicUuid("account:checking_joint_overdraft"),
    promoArchived: deterministicUuid("account:savings_promo_archived"),
    inactiveZero: deterministicUuid("account:checking_inactive_zero"),
    revolutUnassigned: deterministicUuid("account:savings_revolut_unassigned"),
  };

  const fiscalArchiveYm = ymAtIdx(fiscalArchiveIdx);
  const promoArchiveYm = ymAtIdx(promoArchiveIdx);

  const accounts = [
    {
      id: accIds.checking,
      name: "Cuenta Nómina Principal",
      institution: "BBVA",
      type: "checking",
      initialBalanceCents: 385_420,
      startMonth: startYm,
      bucketKey: "safety_liquidity",
      kidRiskLevel: 0,
      archivedAt: null,
      createdAt: monthStartIso(startYm),
      updatedAt: exportedAt,
    },
    {
      id: accIds.savings,
      name: "Cuenta Remunerada Colchón",
      institution: "MyInvestor",
      type: "savings",
      initialBalanceCents: 1_250_000,
      startMonth: startYm,
      bucketKey: "safety_liquidity",
      kidRiskLevel: 1,
      archivedAt: null,
      createdAt: monthStartIso(startYm),
      updatedAt: exportedAt,
    },
    {
      id: accIds.brokerMyInvestor,
      name: "Efectivo Bróker MyInvestor",
      institution: "MyInvestor",
      type: "broker_cash",
      initialBalanceCents: 180_000,
      startMonth: startYm,
      bucketKey: "safety_liquidity",
      kidRiskLevel: 0,
      archivedAt: null,
      createdAt: monthStartIso(startYm),
      updatedAt: exportedAt,
    },
    {
      id: accIds.cash,
      name: "Efectivo Doméstico",
      institution: "Efectivo",
      type: "cash",
      initialBalanceCents: 45_000,
      startMonth: ymAtIdx(cashStartIdx),
      bucketKey: "safety_liquidity",
      kidRiskLevel: 0,
      archivedAt: null,
      createdAt: monthStartIso(ymAtIdx(cashStartIdx)),
      updatedAt: exportedAt,
    },
    {
      id: accIds.fiscalArchived,
      name: "Cuenta Ahorro Fiscal (Archivada)",
      institution: "ING",
      type: "savings",
      initialBalanceCents: 300_000,
      startMonth: ymAtIdx(fiscalStartIdx),
      bucketKey: "safety_liquidity",
      kidRiskLevel: 1,
      archivedAt: monthEndIso(fiscalArchiveYm, 18),
      createdAt: monthStartIso(ymAtIdx(fiscalStartIdx)),
      updatedAt: monthEndIso(fiscalArchiveYm, 18),
    },
    {
      id: accIds.brokerDegiro,
      name: "Efectivo Bróker DEGIRO",
      institution: "DEGIRO",
      type: "broker_cash",
      initialBalanceCents: 0,
      startMonth: ymAtIdx(degiroStartIdx),
      bucketKey: "defensive_income",
      kidRiskLevel: 1,
      archivedAt: null,
      createdAt: monthStartIso(ymAtIdx(degiroStartIdx)),
      updatedAt: exportedAt,
    },
    {
      id: accIds.jointOverdraft,
      name: "Cuenta Gastos Conjuntos",
      institution: "Openbank",
      type: "checking",
      initialBalanceCents: 120_000,
      startMonth: ymAtIdx(jointStartIdx),
      bucketKey: "safety_liquidity",
      kidRiskLevel: 0,
      archivedAt: null,
      createdAt: monthStartIso(ymAtIdx(jointStartIdx)),
      updatedAt: exportedAt,
    },
    {
      id: accIds.promoArchived,
      name: "Cuenta Depósito Promocional (Archivada)",
      institution: "Trade Republic",
      type: "savings",
      initialBalanceCents: 500_000,
      startMonth: ymAtIdx(promoStartIdx),
      bucketKey: "defensive_income",
      kidRiskLevel: 1,
      archivedAt: monthEndIso(promoArchiveYm, 19),
      createdAt: monthStartIso(ymAtIdx(promoStartIdx)),
      updatedAt: monthEndIso(promoArchiveYm, 19),
    },
    {
      id: accIds.inactiveZero,
      name: "Cuenta Secundaria Inactiva",
      institution: "N26",
      type: "checking",
      initialBalanceCents: 0,
      startMonth: ymAtIdx(inactiveStartIdx),
      bucketKey: "safety_liquidity",
      kidRiskLevel: 0,
      archivedAt: null,
      createdAt: monthStartIso(ymAtIdx(inactiveStartIdx)),
      updatedAt: exportedAt,
    },
    {
      id: accIds.revolutUnassigned,
      name: "Cuenta Remunerada Revolut",
      institution: "Revolut",
      type: "savings",
      initialBalanceCents: 150_001,
      startMonth: ymAtIdx(revolutStartIdx),
      bucketKey: null,
      kidRiskLevel: null,
      archivedAt: null,
      createdAt: monthStartIso(ymAtIdx(revolutStartIdx)),
      updatedAt: exportedAt,
    },
  ];

  // =========================================================================
  // 3. VEHICLES (11 vehículos · altas escalonadas · todos los VehicleType y KID 1..7 + null)
  // =========================================================================
  const vehIds = {
    vanguardGlobal: deterministicUuid("vehicle:vanguard_global"),
    pension: deterministicUuid("vehicle:pension_indexado"),
    monetary: deterministicUuid("vehicle:fondo_monetario"),
    techArchived: deterministicUuid("vehicle:fondo_tech_liquidado"),
    etfWorld: deterministicUuid("vehicle:ishares_msci_world_etf"),
    inditex: deterministicUuid("vehicle:inditex_stock"),
    vanguardBond: deterministicUuid("vehicle:vanguard_global_bond"),
    biotechArchived: deterministicUuid("vehicle:biotech_liquidado"),
    goldEtf: deterministicUuid("vehicle:gold_etc_estimated"),
    iberdrola: deterministicUuid("vehicle:iberdrola_stock"),
    emergingNew: deterministicUuid("vehicle:emerging_no_valuations"),
  };

  const techArchiveYm = ymAtIdx(techArchiveIdx);
  const biotechArchiveYm = ymAtIdx(biotechArchiveIdx);

  const vehicles = [
    {
      id: vehIds.vanguardGlobal,
      name: "Vanguard Global Stock Index",
      isinOrTicker: "IE00B03HD191",
      yahooTicker: "0P00000RQC.F",
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 1_500_000,
      startMonth: startYm,
      infoUnits: null,
      infoUnitPriceCents: null,
      infoUpdatedAt: null,
      bucketKey: "liquid_growth",
      kidRiskLevel: 4,
      archivedAt: null,
      createdAt: monthStartIso(startYm),
      updatedAt: exportedAt,
    },
    {
      id: vehIds.pension,
      name: "Plan Pensiones Indexado Global",
      isinOrTicker: "N5394",
      yahooTicker: null,
      type: "pension_plan",
      institution: "Indexa Capital",
      initialValueCents: 600_000,
      startMonth: startYm,
      infoUnits: null,
      infoUnitPriceCents: null,
      infoUpdatedAt: null,
      bucketKey: "alternatives_illiquid",
      kidRiskLevel: 5,
      archivedAt: null,
      createdAt: monthStartIso(startYm),
      updatedAt: exportedAt,
    },
    {
      id: vehIds.monetary,
      name: "Fondo Monetario Euro Corto Plazo",
      isinOrTicker: "FR0000989626",
      yahooTicker: null,
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 400_000,
      startMonth: ymAtIdx(monetaryStartIdx),
      infoUnits: null,
      infoUnitPriceCents: null,
      infoUpdatedAt: null,
      bucketKey: "defensive_income",
      kidRiskLevel: 1,
      archivedAt: null,
      createdAt: monthStartIso(ymAtIdx(monetaryStartIdx)),
      updatedAt: exportedAt,
    },
    {
      id: vehIds.techArchived,
      name: "Fondo Tecnológico Temático (Liquidado)",
      isinOrTicker: "LU0099574567",
      yahooTicker: null,
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 350_000,
      startMonth: ymAtIdx(techStartIdx),
      infoUnits: null,
      infoUnitPriceCents: null,
      infoUpdatedAt: null,
      bucketKey: "liquid_growth",
      kidRiskLevel: 6,
      archivedAt: `${techArchiveYm}-20T16:30:00.000Z`,
      createdAt: monthStartIso(ymAtIdx(techStartIdx)),
      updatedAt: `${techArchiveYm}-20T16:30:00.000Z`,
    },
    {
      id: vehIds.etfWorld,
      name: "iShares Core MSCI World ETF",
      isinOrTicker: "IE00B4L5Y983",
      yahooTicker: "IWDA.AS",
      type: "etf",
      institution: "DEGIRO",
      initialValueCents: 0,
      startMonth: ymAtIdx(degiroStartIdx),
      infoUnits: null,
      infoUnitPriceCents: null,
      infoUpdatedAt: null,
      bucketKey: "liquid_growth",
      kidRiskLevel: 4,
      archivedAt: null,
      createdAt: monthStartIso(ymAtIdx(degiroStartIdx)),
      updatedAt: exportedAt,
    },
    {
      id: vehIds.inditex,
      name: "Inditex S.A.",
      isinOrTicker: "ITX.MC",
      yahooTicker: "ITX.MC",
      type: "stock",
      institution: "DEGIRO",
      initialValueCents: 0,
      startMonth: ymAtIdx(inditexStartIdx),
      infoUnits: null,
      infoUnitPriceCents: null,
      infoUpdatedAt: null,
      bucketKey: "liquid_growth",
      kidRiskLevel: 6,
      archivedAt: null,
      createdAt: monthStartIso(ymAtIdx(inditexStartIdx)),
      updatedAt: exportedAt,
    },
    {
      id: vehIds.vanguardBond,
      name: "Vanguard Global Bond EUR Hedged",
      isinOrTicker: "IE00B18GC888",
      yahooTicker: "0P00000W30.F",
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 0,
      startMonth: ymAtIdx(bondStartIdx),
      infoUnits: null,
      infoUnitPriceCents: null,
      infoUpdatedAt: null,
      bucketKey: "defensive_income",
      kidRiskLevel: 2,
      archivedAt: null,
      createdAt: monthStartIso(ymAtIdx(bondStartIdx)),
      updatedAt: exportedAt,
    },
    {
      id: vehIds.biotechArchived,
      name: "Acción BioTech Especulativa (Liquidada)",
      isinOrTicker: "MRNA",
      yahooTicker: "MRNA",
      type: "stock",
      institution: "DEGIRO",
      initialValueCents: 0,
      startMonth: ymAtIdx(biotechStartIdx),
      infoUnits: null,
      infoUnitPriceCents: null,
      infoUpdatedAt: null,
      bucketKey: "alternatives_illiquid",
      kidRiskLevel: 7,
      archivedAt: `${biotechArchiveYm}-15T15:00:00.000Z`,
      createdAt: monthStartIso(ymAtIdx(biotechStartIdx)),
      updatedAt: `${biotechArchiveYm}-15T15:00:00.000Z`,
    },
    {
      id: vehIds.goldEtf,
      name: "ETF Oro Físico (ETC)",
      isinOrTicker: "IE00B4ND3602",
      yahooTicker: "SGLD.MI",
      type: "etf",
      institution: "DEGIRO",
      initialValueCents: 0,
      startMonth: ymAtIdx(goldStartIdx),
      infoUnits: null,
      infoUnitPriceCents: null,
      infoUpdatedAt: null,
      bucketKey: "alternatives_illiquid",
      kidRiskLevel: 3,
      archivedAt: null,
      createdAt: monthStartIso(ymAtIdx(goldStartIdx)),
      updatedAt: monthEndIso(goldLastValYm, 18),
    },
    {
      id: vehIds.iberdrola,
      name: "Iberdrola S.A.",
      isinOrTicker: "IBE.MC",
      yahooTicker: "IBE.MC",
      type: "stock",
      institution: "DEGIRO",
      initialValueCents: 0,
      startMonth: ymAtIdx(iberdrolaStartIdx),
      infoUnits: null,
      infoUnitPriceCents: null,
      infoUpdatedAt: null,
      bucketKey: "defensive_income",
      kidRiskLevel: 7,
      archivedAt: null,
      createdAt: monthStartIso(ymAtIdx(iberdrolaStartIdx)),
      updatedAt: exportedAt,
    },
    {
      id: vehIds.emergingNew,
      name: "Fondo Renta Variable Emergentes",
      isinOrTicker: "IE0031786696",
      yahooTicker: null,
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 250_000,
      startMonth: ymAtIdx(emergingStartIdx),
      infoUnits: null,
      infoUnitPriceCents: null,
      infoUpdatedAt: null,
      bucketKey: null,
      kidRiskLevel: null,
      archivedAt: null,
      createdAt: monthStartIso(ymAtIdx(emergingStartIdx)),
      updatedAt: monthStartIso(ymAtIdx(emergingStartIdx)),
    },
  ];

  // =========================================================================
  // 4. TRANSACTIONS + MONTHLY FLOWS (construcción cronológica exacta)
  // =========================================================================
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

  for (let i = 0; i < L; i += 1) {
    const ym = allMonths[i];
    const { year, month } = parseYm(ym);
    const yearProgress = Math.min(1, i / Math.max(1, L - 1));
    const isCurrentOpenMonth = i === L - 1;
    const isClosed = !isCurrentOpenMonth;
    const updatedAt = isCurrentOpenMonth ? exportedAt : monthEndIso(ym, 19);

    // Ahorro periódico hacia Cuenta Remunerada Colchón
    if (month % 2 === 1) {
      addTx({
        date: `${ym}-04`,
        type: "transfer",
        sourceAccountId: accIds.checking,
        targetAccountId: accIds.savings,
        amountCents: 25_000 + Math.round(yearProgress * 25_000),
        notes: month === 1 ? "Refuerzo colchón inicio de año" : "Ahorro periódico a remunerada",
      });
    }

    // Fondeo mensual Bróker MyInvestor + compra DCA Vanguard Global Stock Index
    const vanguardBuy = 40_000 + Math.round(yearProgress * 17_500);
    addTx({
      date: `${ym}-05`,
      type: "transfer",
      sourceAccountId: accIds.checking,
      targetAccountId: accIds.brokerMyInvestor,
      amountCents: vanguardBuy + 5_000,
      notes: "Traspaso mensual para DCA en fondos",
    });
    addTx({
      date: `${ym}-07`,
      type: "buy",
      sourceAccountId: accIds.brokerMyInvestor,
      targetVehicleId: vehIds.vanguardGlobal,
      amountCents: vanguardBuy,
      notes: "Aportación DCA mensual Vanguard Global",
    });

    // Aportación Plan de Pensiones desde Cuenta Nómina (125 €/mes)
    addTx({
      date: `${ym}-12`,
      type: "buy",
      sourceAccountId: accIds.checking,
      targetVehicleId: vehIds.pension,
      amountCents: 12_500,
      notes: "Aportación periódica plan de pensiones",
    });

    // Fondo Monetario: aportaciones trimestrales tras su apertura
    if (i >= monetaryStartIdx && month % 3 === 0) {
      addTx({
        date: `${ym}-09`,
        type: "transfer",
        sourceAccountId: accIds.checking,
        targetAccountId: accIds.brokerMyInvestor,
        amountCents: 30_000,
        notes: null,
      });
      addTx({
        date: `${ym}-10`,
        type: "buy",
        sourceAccountId: accIds.brokerMyInvestor,
        targetVehicleId: vehIds.monetary,
        amountCents: 30_000,
        notes: "Aportación trimestral fondo monetario",
      });
    }

    // Fondo Tecnológico: compras puntuales y liquidación total con plusvalía
    if (i === techExtraBuy1Idx || (i === techExtraBuy2Idx && techExtraBuy2Idx !== techExtraBuy1Idx)) {
      addTx({
        date: `${ym}-14`,
        type: "transfer",
        sourceAccountId: accIds.checking,
        targetAccountId: accIds.brokerMyInvestor,
        amountCents: 100_000,
        notes: "Fondeo compra fondo temático",
      });
      addTx({
        date: `${ym}-15`,
        type: "buy",
        sourceAccountId: accIds.brokerMyInvestor,
        targetVehicleId: vehIds.techArchived,
        amountCents: 100_000,
        notes: "Aportación adicional fondo tecnológico",
      });
    }
    if (i === techArchiveIdx) {
      // Total aportado <= 550_000 -> liquidación por 640_000 garantiza plusvalía y netContributed <= 0 (gainLossRatio = null)
      addTx({
        date: `${techArchiveYm}-20`,
        type: "sell",
        sourceVehicleId: vehIds.techArchived,
        targetAccountId: accIds.brokerMyInvestor,
        amountCents: 640_000,
        isFullLiquidation: true,
        notes: "Liquidación total fondo tecnológico con plusvalías",
      });
    }

    // Switch oportunista Monetario -> Vanguard Global
    if (i === switchDipIdx) {
      addTx({
        date: `${ym}-18`,
        type: "switch",
        sourceVehicleId: vehIds.monetary,
        targetVehicleId: vehIds.vanguardGlobal,
        amountCents: 120_000,
        notes: "Traspaso fiscal oportunista en corrección de mercado",
      });
    }

    // Switch hacia Vanguard Global Bond EUR Hedged (en 29 feb si el mes cae en año bisiesto)
    if (i === bondStartIdx) {
      const safeDay = String(Math.min(29, daysInMonth(year, month))).padStart(2, "0");
      addTx({
        date: `${ym}-${safeDay}`,
        type: "switch",
        sourceVehicleId: vehIds.monetary,
        targetVehicleId: vehIds.vanguardBond,
        amountCents: 300_000,
        notes:
          month === 2 && safeDay === "29"
            ? "Traspaso en día bisiesto (29 feb) hacia renta fija global"
            : "Traspaso inicial hacia renta fija global",
      });
    }

    // Aportaciones semestrales a Vanguard Global Bond tras su apertura
    if (i > bondStartIdx && (month === 1 || month === 7)) {
      addTx({
        date: `${ym}-11`,
        type: "transfer",
        sourceAccountId: accIds.checking,
        targetAccountId: accIds.brokerMyInvestor,
        amountCents: 60_000,
        notes: "Fondeo renta fija",
      });
      addTx({
        date: `${ym}-12`,
        type: "buy",
        sourceAccountId: accIds.brokerMyInvestor,
        targetVehicleId: vehIds.vanguardBond,
        amountCents: 60_000,
        notes: "Compra semestral Vanguard Global Bond",
      });
    }

    // Venta parcial Fondo Monetario
    if (i === monetarySellIdx) {
      addTx({
        date: `${ym}-22`,
        type: "sell",
        sourceVehicleId: vehIds.monetary,
        targetAccountId: accIds.brokerMyInvestor,
        amountCents: 100_000,
        isFullLiquidation: false,
        notes: "Reembolso parcial fondo monetario para liquidez",
      });
    }

    // Micro-transferencia exacta de 0,01 € (1 céntimo)
    if (i === microTransferIdx) {
      addTx({
        date: `${ym}-15`,
        type: "transfer",
        sourceAccountId: accIds.checking,
        targetAccountId: accIds.savings,
        amountCents: 1,
        notes: null,
      });
    }

    // Efectivo Bróker DEGIRO + ETF World
    if (i === degiroStartIdx) {
      addTx({
        date: `${ym}-06`,
        type: "transfer",
        sourceAccountId: accIds.checking,
        targetAccountId: accIds.brokerDegiro,
        amountCents: 350_000,
        notes: "Fondeo inicial cuenta DEGIRO",
      });
      addTx({
        date: `${ym}-08`,
        type: "buy",
        sourceAccountId: accIds.brokerDegiro,
        targetVehicleId: vehIds.etfWorld,
        amountCents: 250_000,
        notes: "Compra inicial iShares Core MSCI World ETF",
      });
    } else if (i > degiroStartIdx && month % 2 === 0 && !isCurrentOpenMonth) {
      const etfBuy = 60_000 + Math.round(yearProgress * 25_000);
      addTx({
        date: `${ym}-06`,
        type: "transfer",
        sourceAccountId: accIds.checking,
        targetAccountId: accIds.brokerDegiro,
        amountCents: etfBuy + 10_000,
        notes: "Traspaso bimestral a DEGIRO",
      });
      addTx({
        date: `${ym}-09`,
        type: "buy",
        sourceAccountId: accIds.brokerDegiro,
        targetVehicleId: vehIds.etfWorld,
        amountCents: etfBuy,
        notes: "Compra periódica ETF MSCI World",
      });
    }

    // Inditex: compra inicial, refuerzo y venta parcial
    if (i === inditexStartIdx) {
      addTx({
        date: `${ym}-10`,
        type: "transfer",
        sourceAccountId: accIds.checking,
        targetAccountId: accIds.brokerDegiro,
        amountCents: 280_000,
        notes: "Fondeo compra Inditex",
      });
      addTx({
        date: `${ym}-12`,
        type: "buy",
        sourceAccountId: accIds.brokerDegiro,
        targetVehicleId: vehIds.inditex,
        amountCents: 280_000,
        notes: "Compra inicial acciones Inditex S.A.",
      });
    }
    if (i === inditexBuy2Idx) {
      addTx({
        date: `${ym}-15`,
        type: "transfer",
        sourceAccountId: accIds.checking,
        targetAccountId: accIds.brokerDegiro,
        amountCents: 120_000,
        notes: "Ampliación posición Inditex",
      });
      addTx({
        date: `${ym}-16`,
        type: "buy",
        sourceAccountId: accIds.brokerDegiro,
        targetVehicleId: vehIds.inditex,
        amountCents: 120_000,
        notes: "Ampliación posición acciones Inditex",
      });
    }
    if (i === inditexSellIdx) {
      addTx({
        date: `${ym}-21`,
        type: "sell",
        sourceVehicleId: vehIds.inditex,
        targetAccountId: accIds.brokerDegiro,
        amountCents: 150_000,
        isFullLiquidation: false,
        notes: "Toma parcial de beneficios en Inditex",
      });
    }

    // BioTech Especulativa: compra y liquidación total con pérdidas
    if (i === biotechStartIdx) {
      addTx({
        date: `${ym}-08`,
        type: "transfer",
        sourceAccountId: accIds.checking,
        targetAccountId: accIds.brokerDegiro,
        amountCents: 300_000,
        notes: "Fondeo posición especulativa BioTech",
      });
      addTx({
        date: `${ym}-10`,
        type: "buy",
        sourceAccountId: accIds.brokerDegiro,
        targetVehicleId: vehIds.biotechArchived,
        amountCents: 300_000,
        notes: "Compra especulativa acción BioTech",
      });
    }
    if (i === biotechArchiveIdx) {
      addTx({
        date: `${biotechArchiveYm}-15`,
        type: "sell",
        sourceVehicleId: vehIds.biotechArchived,
        targetAccountId: accIds.brokerDegiro,
        amountCents: 175_000,
        isFullLiquidation: true,
        notes: "Liquidación total con pérdidas (stop-loss)",
      });
    }

    // ETF Oro Físico: compra inicial y refuerzo
    if (i === goldStartIdx) {
      addTx({
        date: `${ym}-10`,
        type: "transfer",
        sourceAccountId: accIds.checking,
        targetAccountId: accIds.brokerDegiro,
        amountCents: 240_000,
        notes: "Fondeo cobertura oro físico",
      });
      addTx({
        date: `${ym}-12`,
        type: "buy",
        sourceAccountId: accIds.brokerDegiro,
        targetVehicleId: vehIds.goldEtf,
        amountCents: 240_000,
        notes: "Compra inicial ETC Oro Físico",
      });
    }
    if (i === goldBuy2Idx) {
      addTx({
        date: `${ym}-14`,
        type: "transfer",
        sourceAccountId: accIds.checking,
        targetAccountId: accIds.brokerDegiro,
        amountCents: 110_000,
        notes: "Refuerzo oro físico",
      });
      addTx({
        date: `${ym}-15`,
        type: "buy",
        sourceAccountId: accIds.brokerDegiro,
        targetVehicleId: vehIds.goldEtf,
        amountCents: 110_000,
        notes: "Ampliación ETC Oro Físico",
      });
    }

    // Iberdrola: posición activa con plusvalía latente negativa
    if (i === iberdrolaStartIdx) {
      addTx({
        date: `${ym}-14`,
        type: "transfer",
        sourceAccountId: accIds.checking,
        targetAccountId: accIds.brokerDegiro,
        amountCents: 220_000,
        notes: "Fondeo compra Iberdrola",
      });
      addTx({
        date: `${ym}-16`,
        type: "buy",
        sourceAccountId: accIds.brokerDegiro,
        targetVehicleId: vehIds.iberdrola,
        amountCents: 220_000,
        notes: "Compra inicial acciones Iberdrola",
      });
    }

    // Cuenta Ahorro Fiscal: aportación anual en abril antes de archivar
    if (i >= fiscalStartIdx && i < fiscalArchiveIdx && month === 4) {
      addTx({
        date: `${ym}-15`,
        type: "transfer",
        sourceAccountId: accIds.checking,
        targetAccountId: accIds.fiscalArchived,
        amountCents: 100_000,
        notes: "Reserva anual para IRPF",
      });
    }

    // Cuenta Gastos Conjuntos: fondeo mensual + recuperación tras descubierto puntual
    if (i >= jointStartIdx) {
      addTx({
        date: `${ym}-03`,
        type: "transfer",
        sourceAccountId: accIds.checking,
        targetAccountId: accIds.jointOverdraft,
        amountCents: 65_000,
        notes: "Aportación mensual gastos conjuntos",
      });
      if (i === jointRecoveryIdx) {
        addTx({
          date: `${ym}-05`,
          type: "transfer",
          sourceAccountId: accIds.checking,
          targetAccountId: accIds.jointOverdraft,
          amountCents: 90_000,
          notes: "Regularización descubierto puntual",
        });
      }
    }

    // Cuenta Secundaria Inactiva N26: tránsito puntual a 0 €
    if (i === inactiveTransitIdx) {
      addTx({
        date: `${ym}-06`,
        type: "transfer",
        sourceAccountId: accIds.checking,
        targetAccountId: accIds.inactiveZero,
        amountCents: 50_000,
        notes: "Prueba transferencia cuenta N26",
      });
      addTx({
        date: `${ym}-18`,
        type: "transfer",
        sourceAccountId: accIds.inactiveZero,
        targetAccountId: accIds.checking,
        amountCents: 50_000,
        notes: "Devolución total cuenta N26 (saldo 0 €)",
      });
    }

    // Caso borde AnomalyDetector en mes abierto (DEGIRO < 25% exacto)
    if (isCurrentOpenMonth) {
      const degiroOpening = accountBalance.get(accIds.brokerDegiro) ?? 0;
      if (degiroOpening > 100) {
        const justBelow25Pct = Math.floor((degiroOpening * 25 - 1) / 100);
        addTx({
          date: `${ym}-10`,
          type: "transfer",
          sourceAccountId: accIds.checking,
          targetAccountId: accIds.brokerDegiro,
          amountCents: justBelow25Pct,
          notes: "Traspaso de fin de periodo a DEGIRO (<25% variación)",
        });
      }
    }

    // Flujos mensuales por cuenta visible
    for (const acc of accounts) {
      if (compareYm(ym, acc.startMonth) < 0) continue;
      if (acc.archivedAt !== null) {
        const archivedYm = acc.archivedAt.slice(0, 7);
        if (compareYm(ym, archivedYm) > 0) continue;
      }

      const opening = accountBalance.get(acc.id) ?? 0;
      let incomeCents = 0;
      let expenseCents = 0;
      let adjustmentCents = 0;
      let emitFlowRow = true;

      if (acc.id === accIds.checking) {
        const baseSalary = 295_000 + Math.round(yearProgress * 85_000) + randInt(-1_500, 2_500);
        const extraPay = month === 6 || month === 12 ? 195_000 + Math.round(yearProgress * 50_000) : 0;
        incomeCents = baseSalary + extraPay;

        const baseExpense = 128_000 + Math.round(yearProgress * 32_500) + randInt(-6_000, 9_000);
        const seasonal =
          month === 8 ? 38_000 : month === 12 ? 45_000 : month === 4 ? 14_000 : 0;
        expenseCents = baseExpense + seasonal;

        if (i === clamp(Math.floor(span * 0.30), 1, lastClosedIdx - 1)) adjustmentCents = -1_250;
        if (i === clamp(Math.floor(span * 0.42), 1, lastClosedIdx - 1)) adjustmentCents = 1; // +0,01 €
        if (i === clamp(Math.floor(span * 0.65), 1, lastClosedIdx - 1)) adjustmentCents = 3_400;
        if (i === clamp(Math.floor(span * 0.85), 1, lastClosedIdx - 1)) adjustmentCents = -850;
      } else if (acc.id === accIds.savings) {
        if (i === 1 || i === Math.min(4, lastClosedIdx - 1)) {
          incomeCents = 0;
        } else {
          const annualRateBps = Math.round(80 + Math.sin(yearProgress * Math.PI) * 240);
          incomeCents = Math.max(
            0,
            Math.round((Math.max(0, opening) * annualRateBps) / 120_000),
          );
        }
        expenseCents = 0;
      } else if (acc.id === accIds.brokerMyInvestor || acc.id === accIds.brokerDegiro) {
        incomeCents = 0;
        expenseCents = 0;
      } else if (acc.id === accIds.cash) {
        if (cashOmittedFlowMonths.has(ym)) {
          emitFlowRow = false;
        } else if (i === lastClosedIdx) {
          // Dejar cierre del mes previo en 80_000 céntimos (800,00 €) para +25,00% exacto en mes actual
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
          // Variación EXACTA +25,00% sobre 80_000 -> +20_000
          incomeCents = Math.round(opening / 4);
          expenseCents = 0;
        } else {
          incomeCents = month % 3 === 0 ? 15_000 : 5_000;
          expenseCents = 4_000 + randInt(0, 7_500);
        }
      } else if (acc.id === accIds.fiscalArchived) {
        incomeCents = Math.round((Math.max(0, opening) * 180) / 120_000);
        expenseCents = 0;
        if (i === fiscalArchiveIdx) {
          const preDrain =
            opening + incomeCents - expenseCents + netTxForAccountInMonth(acc.id, ym);
          if (preDrain > 0) {
            addTx({
              date: `${fiscalArchiveYm}-28`,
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
        if (i === jointDipIdx) {
          expenseCents = opening + incomeCents + netTxForAccountInMonth(acc.id, ym) + 28_500;
        } else if (isCurrentOpenMonth) {
          const preExpense = opening + incomeCents + netTxForAccountInMonth(acc.id, ym);
          expenseCents = Math.max(0, preExpense + 45_000);
        } else {
          expenseCents = 98_000 + randInt(0, 12_000);
        }
      } else if (acc.id === accIds.promoArchived) {
        incomeCents = Math.round((Math.max(0, opening) * 350) / 120_000);
        expenseCents = 0;
        if (i === promoArchiveIdx) {
          const preDrain =
            opening + incomeCents - expenseCents + netTxForAccountInMonth(acc.id, ym);
          if (preDrain > 0) {
            addTx({
              date: `${promoArchiveYm}-27`,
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

      const netTx = netTxForAccountInMonth(acc.id, ym);
      const closing = opening + incomeCents - expenseCents + netTx + adjustmentCents;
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

  // =========================================================================
  // 5. VALUATIONS (coherentes con flujos de capital y ciclos)
  // =========================================================================
  const valuations = [];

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

  const equityCycleBps = [1800, 1400, 2100, 950, 1250];
  const bondCycleBps = [320, 410, 290, 380, 350];
  const monetaryCycleBps = [120, 280, 340, 260, 220];
  const goldCycleBps = [650, 920, 1450, 1100, 880];

  function monthlyReturnBpsFor(profile, year, month, isBearSensitive) {
    let annual;
    if (isBearSensitive && year === bearYear) {
      annual = -1350;
    } else {
      const idx = ((year - startYear) % profile.length + profile.length) % profile.length;
      annual = profile[idx];
    }
    const base = Math.round(annual / 12);
    const wave = Math.round(Math.sin((year * 12 + month) * 1.15) * 120);
    const jitter = randInt(-80, 80);
    return base + (profile === monetaryCycleBps ? Math.round(jitter / 12) : wave + jitter);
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
    let unitPriceCents =
      veh.id === vehIds.vanguardGlobal
        ? 3_620
        : veh.id === vehIds.pension
          ? 1_120
          : veh.id === vehIds.monetary
            ? 10_000
            : veh.id === vehIds.techArchived
              ? 4_250
              : veh.id === vehIds.etfWorld
                ? 7_850
                : veh.id === vehIds.vanguardBond
                  ? 1_045
                  : veh.id === vehIds.biotechArchived
                    ? 11_500
                    : veh.id === vehIds.goldEtf
                      ? 5_180
                      : 1_380;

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

      let retBps;
      if (veh.id === vehIds.vanguardGlobal || veh.id === vehIds.etfWorld) {
        retBps = monthlyReturnBpsFor(equityCycleBps, year, month, true);
      } else if (veh.id === vehIds.pension) {
        retBps = Math.round(monthlyReturnBpsFor(equityCycleBps, year, month, true) * 0.85);
      } else if (veh.id === vehIds.monetary) {
        retBps = Math.max(0, monthlyReturnBpsFor(monetaryCycleBps, year, month, false));
      } else if (veh.id === vehIds.vanguardBond) {
        retBps = monthlyReturnBpsFor(bondCycleBps, year, month, false);
      } else if (veh.id === vehIds.goldEtf) {
        retBps = monthlyReturnBpsFor(goldCycleBps, year, month, false);
      } else if (veh.id === vehIds.inditex) {
        retBps = monthlyReturnBpsFor(equityCycleBps, year, month, true) + 60;
      } else if (veh.id === vehIds.techArchived) {
        retBps = year === bearYear ? -240 : 210;
      } else if (veh.id === vehIds.biotechArchived) {
        retBps = -310;
      } else if (veh.id === vehIds.iberdrola) {
        retBps = -95 + (month % 3 === 0 ? 40 : 0);
      } else {
        retBps = 50;
      }

      const base = Math.max(0, currentValue + netFlow);
      currentValue = Math.max(0, Math.round((base * (10_000 + retBps)) / 10_000));
      unitPriceCents = Math.max(
        100,
        Math.round((unitPriceCents * (10_000 + retBps)) / 10_000),
      );

      if (veh.id === vehIds.iberdrola && ym === asOfYm) {
        currentValue = 196_500; // pérdida latente nítida (-235,00 €)
      }
      if (veh.id === vehIds.goldEtf && ym === goldLastValYm) {
        currentValue = currentValue - (currentValue % 100) + 7; // micro-céntimos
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

  // =========================================================================
  // 6. HELPERS DE CÁLCULO EXACTO PARA CALIBRAR GOALS
  // =========================================================================
  function calcAccountBalanceAt(account, cutoffYm) {
    if (compareYm(cutoffYm, account.startMonth) < 0) return 0;
    const months = rangeYm(account.startMonth, cutoffYm);
    let bal = account.initialBalanceCents;
    for (const m of months) {
      const flow = monthlyFlows.find(
        (f) => f.accountId === account.id && f.yearMonth === m,
      );
      bal += (flow?.incomeCents ?? 0) - (flow?.expenseCents ?? 0) + (flow?.adjustmentCents ?? 0);
      bal += netTxForAccountInMonth(account.id, m);
    }
    return bal;
  }

  function calcVehicleValueAt(vehicle, cutoffYm) {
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

  function calcGoalCurrentCents(goalSpec) {
    const cutoffYm =
      goalSpec.year < asOfYear
        ? formatYm(goalSpec.year, 12)
        : goalSpec.year > asOfYear
          ? formatYm(goalSpec.year, 1)
          : asOfYm;
    const yearStart = formatYm(goalSpec.year, 1);

    if (goalSpec.type === "annual_savings") {
      let total = goalSpec.priorAccumulatedCents;
      if (goalSpec.scope === "global" || goalSpec.scope === "accounts") {
        const filter =
          goalSpec.scope === "accounts" ? new Set(goalSpec.scopeIds) : null;
        for (const f of monthlyFlows) {
          if (f.yearMonth < yearStart || f.yearMonth > cutoffYm) continue;
          if (filter && !filter.has(f.accountId)) continue;
          total += f.incomeCents - f.expenseCents;
        }
        return total;
      }
      const vehSet = new Set(
        goalSpec.scope === "vehicles"
          ? goalSpec.scopeIds
          : vehicles
              .filter((v) => goalSpec.scopeIds.includes(v.type))
              .map((v) => v.id),
      );
      for (const tx of transactions) {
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

    if (goalSpec.type === "net_worth_target") {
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
          liq += calcAccountBalanceAt(acc, cutoffYm);
        }
        let port = 0;
        for (const v of vehicles) {
          port += calcVehicleValueAt(v, cutoffYm);
        }
        return liq + port;
      }
      if (goalSpec.scope === "accounts") {
        let total = 0;
        for (const acc of accounts) {
          if (!goalSpec.scopeIds.includes(acc.id)) continue;
          total += calcAccountBalanceAt(acc, cutoffYm);
        }
        return total;
      }
      const scoped =
        goalSpec.scope === "vehicles"
          ? vehicles.filter((v) => goalSpec.scopeIds.includes(v.id))
          : vehicles.filter((v) => goalSpec.scopeIds.includes(v.type));
      return scoped.reduce((sum, v) => sum + calcVehicleValueAt(v, cutoffYm), 0);
    }

    const filter =
      goalSpec.scope === "accounts" ? new Set(goalSpec.scopeIds) : null;
    let total = goalSpec.priorAccumulatedCents;
    for (const f of monthlyFlows) {
      if (f.yearMonth < yearStart || f.yearMonth > cutoffYm) continue;
      if (filter && !filter.has(f.accountId)) continue;
      total += f.expenseCents;
    }
    return total;
  }

  // =========================================================================
  // 7. GOALS (históricos cerrados + año actual con los 6 estados + año futuro)
  // =========================================================================
  const goals = [];
  const { month: asOfMonthNum } = parseYm(asOfYm);
  const currentLowerNum = Math.max(1, 5 * asOfMonthNum - 3); // 57 cuando dic

  function pushCalibratedGoal(key, spec, targetBuilder) {
    const current = calcGoalCurrentCents(spec);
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
    (cur) => Math.max(100_000, Math.round(cur * 0.88)), // completed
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
    // En la frontera inferior exacta (60 * current >= (5*m - 3) * target y current < target) -> on_track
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
    (cur) => Math.floor((cur * 60) / Math.max(1, currentLowerNum - 6)) + 10_000, // behind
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
    (cur) => cur, // 100,00% -> completed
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
    (cur) => Math.floor((cur * 60) / currentLowerNum) + 1, // behind por 1 céntimo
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
    (cur) => Math.floor((cur * 60) / Math.max(1, currentLowerNum - 10)) + 10_000, // ahead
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
    (cur) => Math.floor((cur * 10) / 9), // >= 90% y <= 100% -> warning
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
    (cur) => Math.max(100, Math.round(cur / 1.12)), // exceeded
  );

  // Años históricos cerrados completos dentro del rango [startYear .. asOfYear - 1]
  for (let y = startYear; y < asOfYear; y += 1) {
    // Solo generar objetivos históricos para años que tienen al menos enero y diciembre en la serie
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
      (cur) => (yOffset % 3 === 1 ? Math.round(cur / 0.86) : Math.round(cur * 0.9)),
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

  // Año futuro (asOfYear + 1): monthsElapsed = 0, projectedYearEndCents = null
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

  // =========================================================================
  // 8. BUCKET TARGETS (4 cubos personalizados · calibrados para on_target + rebalance_required)
  // =========================================================================
  // Asegurar dinámicamente que al menos un cubo esté on_target y otro rebalance_required
  // independientemente de --years (1..20)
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
    const val = calcVehicleValueAt(veh, asOfYm);
    if (val > 0) {
      totalPosCents += val;
      if (veh.bucketKey) activeBucketTotals[veh.bucketKey] += val;
    }
  }

  const altShareBps =
    totalPosCents > 0
      ? clamp(Math.round((activeBucketTotals.alternatives_illiquid * 10_000) / totalPosCents), 500, 2000)
      : 1000;
  const safetyTargetBps = 2000;
  const defTargetBps = 2500;
  const growthTargetBps = 10_000 - safetyTargetBps - defTargetBps - altShareBps;

  const bucketTargets = [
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
      targetBps: altShareBps, // siempre on_target
      toleranceBps: 300,
      updatedAt: exportedAt,
    },
  ];

  // =========================================================================
  // 9. ANALYSIS MODULE (9 instrumentos · 5 tipos · 3 sources · Regla 2B completa)
  // =========================================================================
  const aiIds = {
    msciWorld: deterministicUuid("analysis:msci_world_eur"),
    eurostoxx: deterministicUuid("analysis:eurostoxx50"),
    vanguardGlobal: deterministicUuid("analysis:vanguard_global"),
    etfWorld: deterministicUuid("analysis:ishares_etf_world"),
    pension: deterministicUuid("analysis:pension_indexado"),
    inditex: deterministicUuid("analysis:inditex"),
    wipeoutStock: deterministicUuid("analysis:wipeout_minus_100"),
    emptyFund: deterministicUuid("analysis:empty_candidate"),
    singleYearFund: deterministicUuid("analysis:single_year_fund"),
  };

  const analysisInstruments = [
    {
      id: aiIds.msciWorld,
      name: "MSCI World (EUR, Acumulación)",
      isinOrTicker: "NDDUWI · Índice neto EUR",
      yahooTicker: null,
      type: "index",
      linkedVehicleId: null,
      benchmarkKey: MSCI_WORLD_BENCHMARK_KEY,
      isBenchmark: true,
      notes: null,
      createdAt: monthStartIso(startYm),
      updatedAt: exportedAt,
    },
    {
      id: aiIds.eurostoxx,
      name: "EuroStoxx 50 NR (EUR)",
      isinOrTicker: "SX5T",
      yahooTicker: "^STOXX50E",
      type: "index",
      linkedVehicleId: null,
      benchmarkKey: null,
      isBenchmark: false,
      notes: "Índice secundario de bolsa europea con dividendos netos.",
      createdAt: monthStartIso(startYm),
      updatedAt: exportedAt,
    },
    {
      id: aiIds.vanguardGlobal,
      name: "Vanguard Global Stock Index",
      isinOrTicker: "IE00B03HD191",
      yahooTicker: "0P00000RQC.F",
      type: "fund",
      linkedVehicleId: vehIds.vanguardGlobal,
      benchmarkKey: null,
      isBenchmark: false,
      notes: "Anual explícito (prevalece sobre 12 meses en 2025 · Regla 2B).",
      createdAt: monthStartIso(startYm),
      updatedAt: exportedAt,
    },
    {
      id: aiIds.etfWorld,
      name: "iShares Core MSCI World ETF",
      isinOrTicker: "IWDA / IE00B4L5Y983",
      yahooTicker: "IWDA.AS",
      type: "etf",
      linkedVehicleId: vehIds.etfWorld,
      benchmarkKey: null,
      isBenchmark: false,
      notes: "2024 y 2025 calculados por composición mensual 12/12; 2026 incompleto.",
      createdAt: monthStartIso(ymAtIdx(degiroStartIdx)),
      updatedAt: exportedAt,
    },
    {
      id: aiIds.pension,
      name: "Plan Pensiones Indexado Global",
      isinOrTicker: "N5394",
      yahooTicker: null,
      type: "pension_plan",
      linkedVehicleId: vehIds.pension,
      benchmarkKey: null,
      isBenchmark: false,
      notes: "Histórico anual con hueco deliberado en 2023 (reinicio Base 100).",
      createdAt: monthStartIso(startYm),
      updatedAt: exportedAt,
    },
    {
      id: aiIds.inditex,
      name: "Inditex S.A.",
      isinOrTicker: "ITX.MC",
      yahooTicker: "ITX.MC",
      type: "stock",
      linkedVehicleId: vehIds.inditex,
      benchmarkKey: null,
      isBenchmark: false,
      notes: "Incluye primer mes solo closePrice sin mes previo (origin=missing).",
      createdAt: monthStartIso(ymAtIdx(inditexStartIdx)),
      updatedAt: exportedAt,
    },
    {
      id: aiIds.wipeoutStock,
      name: "Acción BioTech Especulativa (Caso Borde -100%)",
      isinOrTicker: "MRNA",
      yahooTicker: "MRNA",
      type: "stock",
      linkedVehicleId: vehIds.biotechArchived,
      benchmarkKey: null,
      isBenchmark: false,
      notes: "Caso borde -10000 bps: verifica cagrBps = null sin NaN.",
      createdAt: monthStartIso(ymAtIdx(biotechStartIdx)),
      updatedAt: exportedAt,
    },
    {
      id: aiIds.emptyFund,
      name: "Fondo Emergentes Sin Histórico",
      isinOrTicker: "IE0031786696",
      yahooTicker: null,
      type: "fund",
      linkedVehicleId: vehIds.emergingNew,
      benchmarkKey: null,
      isBenchmark: false,
      notes: null,
      createdAt: monthStartIso(ymAtIdx(emergingStartIdx)),
      updatedAt: exportedAt,
    },
    {
      id: aiIds.singleYearFund,
      name: "Fondo Monetario Corto Plazo (1 año)",
      isinOrTicker: "FR0000989626",
      yahooTicker: null,
      type: "fund",
      linkedVehicleId: vehIds.monetary,
      benchmarkKey: null,
      isBenchmark: false,
      notes: "Caso borde CAGR con 1 único año de datos.",
      createdAt: monthStartIso(ymAtIdx(monetaryStartIdx)),
      updatedAt: exportedAt,
    },
  ];

  const instrumentAnnualReturns = [];
  const pushAiAnnual = (instrumentId, year, returnBps, source) => {
    instrumentAnnualReturns.push({
      id: deterministicUuid(`ai_annual:${instrumentId}:${year}`),
      instrumentId,
      year,
      returnBps,
      source,
      updatedAt: exportedAt,
    });
  };

  for (const row of MSCI_WORLD_EUR_ANNUAL) {
    pushAiAnnual(aiIds.msciWorld, row.year, row.returnBps, "system_seed");
  }

  for (const [y, bps] of [
    [2019, 2820],
    [2020, -321],
    [2021, 2334],
    [2022, -949],
    [2023, 2223],
    [2024, 1101],
    [2025, 845],
  ]) {
    pushAiAnnual(aiIds.eurostoxx, y, bps, "manual");
  }

  for (const [y, bps] of [
    [2019, 2975],
    [2020, 612],
    [2021, 3082],
    [2022, -1295],
    [2023, 1938],
    [2024, 2635],
    [2025, 658],
  ]) {
    pushAiAnnual(aiIds.vanguardGlobal, y, bps, y >= 2024 ? "csv" : "manual");
  }

  for (const [y, bps] of [
    [2021, 3090],
    [2022, -1282],
    [2023, 1948],
  ]) {
    pushAiAnnual(aiIds.etfWorld, y, bps, "manual");
  }

  for (const [y, bps] of [
    [2020, 485],
    [2021, 2410],
    [2022, -1140],
    [2024, 2190],
    [2025, 590],
  ]) {
    pushAiAnnual(aiIds.pension, y, bps, "manual");
  }

  pushAiAnnual(aiIds.wipeoutStock, 2021, 1500, "manual");
  pushAiAnnual(aiIds.wipeoutStock, 2022, -10000, "manual");
  pushAiAnnual(aiIds.singleYearFund, 2025, 295, "csv");

  const instrumentMonthlyReturns = [];
  const pushAiMonthly = (instrumentId, yearMonth, closePrice, returnBps, source) => {
    instrumentMonthlyReturns.push({
      id: deterministicUuid(`ai_monthly:${instrumentId}:${yearMonth}`),
      instrumentId,
      yearMonth,
      closePrice,
      returnBps,
      source,
      updatedAt: exportedAt,
    });
  };

  const vg2025Bps = [295, -60, -760, -390, 580, 90, 365, 25, 270, 350, -30, -15];
  let vgPrice = 42.15;
  for (let m = 1; m <= 12; m += 1) {
    const bps = vg2025Bps[m - 1];
    vgPrice = vgPrice * (1 + bps / 10_000);
    pushAiMonthly(
      aiIds.vanguardGlobal,
      `2025-${String(m).padStart(2, "0")}`,
      vgPrice.toFixed(4),
      bps,
      "csv",
    );
  }

  const etfMonthlySeries = [
    { ym: "2023-12", price: "81.790", bps: 390 },
    { ym: "2024-01", price: "84.120", bps: null },
    { ym: "2024-02", price: "87.905", bps: 450 },
    { ym: "2024-03", price: "90.894", bps: 340 },
    { ym: "2024-04", price: "88.349", bps: -280 },
    { ym: "2024-05", price: "91.044", bps: null },
    { ym: "2024-06", price: "94.003", bps: 325 },
    { ym: "2024-07", price: "94.003", bps: 0 },
    { ym: "2024-08", price: "94.379", bps: 40 },
    { ym: "2024-09", price: "95.276", bps: 95 },
    { ym: "2024-10", price: "95.990", bps: 75 },
    { ym: "2024-11", price: "103.141", bps: 745 },
    { ym: "2024-12", price: "102.419", bps: -70 },
    { ym: "2025-01", price: "105.645", bps: 315 },
    { ym: "2025-02", price: "104.853", bps: -75 },
    { ym: "2025-03", price: "96.570", bps: -790 },
    { ym: "2025-04", price: "92.562", bps: -415 },
    { ym: "2025-05", price: "98.162", bps: 605 },
    { ym: "2025-06", price: "99.095", bps: 95 },
    { ym: "2025-07", price: "102.861", bps: 380 },
    { ym: "2025-08", price: "103.170", bps: 30 },
    { ym: "2025-09", price: "106.059", bps: 280 },
    { ym: "2025-10", price: "109.983", bps: 370 },
    { ym: "2025-11", price: "109.708", bps: -25 },
    { ym: "2025-12", price: "109.489", bps: -20 },
    { ym: "2026-01", price: "111.898", bps: 220 },
    { ym: "2026-02", price: "110.611", bps: -115 },
    { ym: "2026-03", price: "113.763", bps: 285 },
    { ym: "2026-04", price: "115.356", bps: 140 },
    { ym: "2026-05", price: "117.375", bps: 175 },
    { ym: "2026-06", price: "116.612", bps: -65 },
    { ym: "2026-07", price: "119.352", bps: 235 },
    { ym: "2026-09", price: "120.605", bps: 105 },
    { ym: "2026-10", price: "122.474", bps: 155 },
  ];
  for (const row of etfMonthlySeries) {
    pushAiMonthly(
      aiIds.etfWorld,
      row.ym,
      row.price,
      row.bps,
      row.ym.startsWith("2026-") ? "yahoo_finance" : "csv",
    );
  }

  pushAiMonthly(aiIds.inditex, "2025-10", "48.2000", null, "manual");
  pushAiMonthly(aiIds.inditex, "2025-11", "49.6460", null, "manual");
  pushAiMonthly(aiIds.inditex, "2025-12", "51.1354", 300, "manual");
  pushAiMonthly(aiIds.inditex, "2026-01", null, -145, "manual");

  // =========================================================================
  // 10. WATCHLIST MODULE (9 instrumentos · 5 tipos · 5 link providers · tags es-ES)
  // =========================================================================
  const wlIds = {
    msciWorld: deterministicUuid("watchlist:msci_world_eur"),
    sp500: deterministicUuid("watchlist:sp500_eur"),
    vanguardGlobal: deterministicUuid("watchlist:vanguard_global_isin_match"),
    etfWorld: deterministicUuid("watchlist:ishares_etf_linked"),
    ftseAllWorld: deterministicUuid("watchlist:vwce_candidate"),
    fidelitySp500: deterministicUuid("watchlist:fidelity_sp500"),
    fundsmith: deterministicUuid("watchlist:fundsmith_no_links_tags"),
    microsoft: deterministicUuid("watchlist:microsoft_stock"),
    pensionCandidate: deterministicUuid("watchlist:pension_candidate"),
  };

  const watchlistInstruments = [
    {
      id: wlIds.msciWorld,
      name: "MSCI World (EUR, Acumulación)",
      isin: null,
      ticker: "NDDUWI",
      yahooTicker: null,
      morningstarId: null,
      type: "index",
      assetManager: "MSCI",
      terBps: null,
      benchmarkInstrumentId: null,
      benchmarkLabel: null,
      linkedVehicleId: null,
      benchmarkKey: MSCI_WORLD_BENCHMARK_KEY,
      isBenchmark: true,
      description:
        "Índice de referencia global de renta variable desarrollada en EUR (dividendos netos reinvertidos).",
      notes: null,
      createdAt: monthStartIso(startYm),
      updatedAt: exportedAt,
    },
    {
      id: wlIds.sp500,
      name: "S&P 500 (EUR, Acumulación)",
      isin: null,
      ticker: "SPXEUR",
      yahooTicker: "^GSPC",
      morningstarId: null,
      type: "index",
      assetManager: "S&P Dow Jones Indices",
      terBps: null,
      benchmarkInstrumentId: null,
      benchmarkLabel: null,
      linkedVehicleId: null,
      benchmarkKey: null,
      isBenchmark: false,
      description:
        "Índice de las 500 mayores empresas cotizadas de Estados Unidos en EUR.",
      notes: "Referencia secundaria para fondos USA.",
      createdAt: monthStartIso(startYm),
      updatedAt: exportedAt,
    },
    {
      id: wlIds.vanguardGlobal,
      name: "Vanguard Global Stock Index Fund EUR Acc",
      isin: "IE00B03HD191",
      ticker: "0P00000T7J",
      yahooTicker: "0P00000RQC.F",
      morningstarId: "F0GBR04SKK",
      type: "fund",
      assetManager: "Vanguard",
      terBps: 18,
      benchmarkInstrumentId: wlIds.msciWorld,
      benchmarkLabel: "MSCI World NR EUR",
      linkedVehicleId: null,
      benchmarkKey: null,
      isBenchmark: false,
      description:
        "Fondo índice de acumulación que replica el MSCI World con traspasabilidad fiscal en España.",
      notes: "Coincide por ISIN con la posición principal de Cartera.",
      createdAt: monthStartIso(startYm),
      updatedAt: exportedAt,
    },
    {
      id: wlIds.etfWorld,
      name: "iShares Core MSCI World UCITS ETF",
      isin: "IE00B4L5Y983",
      ticker: "IWDA",
      yahooTicker: "IWDA.AS",
      morningstarId: "0P0000M64Y",
      type: "etf",
      assetManager: "BlackRock (iShares)",
      terBps: 20,
      benchmarkInstrumentId: wlIds.msciWorld,
      benchmarkLabel: "MSCI World NR EUR",
      linkedVehicleId: vehIds.etfWorld,
      benchmarkKey: null,
      isBenchmark: false,
      description: "ETF físico de acumulación sobre renta variable desarrollada global.",
      notes: "Vinculado directamente al vehículo en DEGIRO.",
      createdAt: monthStartIso(ymAtIdx(degiroStartIdx)),
      updatedAt: exportedAt,
    },
    {
      id: wlIds.ftseAllWorld,
      name: "Vanguard FTSE All-World UCITS ETF",
      isin: "IE00BK5BQT80",
      ticker: "VWCE",
      yahooTicker: "VWCE.DE",
      morningstarId: "0P0001I3S0",
      type: "etf",
      assetManager: "Vanguard",
      terBps: 22,
      benchmarkInstrumentId: wlIds.msciWorld,
      benchmarkLabel: "FTSE All-World NR EUR",
      linkedVehicleId: null,
      benchmarkKey: null,
      isBenchmark: false,
      description: "ETF global todo-en-uno incluyendo mercados desarrollados y emergentes.",
      notes: "Candidato para simplificar cartera en una sola línea.",
      createdAt: monthStartIso(ymAtIdx(degiroStartIdx)),
      updatedAt: exportedAt,
    },
    {
      id: wlIds.fidelitySp500,
      name: "Fidelity S&P 500 Index Fund P-ACC-EUR",
      isin: "IE00BYX5MX67",
      ticker: null,
      yahooTicker: "0P0001CLDK.F",
      morningstarId: "F00001076P",
      type: "fund",
      assetManager: "Fidelity International",
      terBps: 6,
      benchmarkInstrumentId: wlIds.sp500,
      benchmarkLabel: "S&P 500 NR EUR",
      linkedVehicleId: null,
      benchmarkKey: null,
      isBenchmark: false,
      description: "Fondo indexado estadounidense de coste ultra bajo.",
      notes: "Seguimiento frente a S&P 500.",
      createdAt: monthStartIso(ymAtIdx(jointStartIdx)),
      updatedAt: exportedAt,
    },
    {
      id: wlIds.fundsmith,
      name: "Fundsmith Equity Fund T EUR Acc",
      isin: "LU0690375182",
      ticker: null,
      yahooTicker: null,
      morningstarId: "F00000N5U0",
      type: "fund",
      assetManager: "Fundsmith",
      terBps: 105,
      benchmarkInstrumentId: null,
      benchmarkLabel: "MSCI World NR EUR",
      linkedVehicleId: null,
      benchmarkKey: null,
      isBenchmark: false,
      description: "Gestión activa concentrada en compañías de alta calidad global.",
      notes: null,
      createdAt: monthStartIso(ymAtIdx(promoStartIdx)),
      updatedAt: exportedAt,
    },
    {
      id: wlIds.microsoft,
      name: "Microsoft Corporation",
      isin: "US5949181045",
      ticker: "MSFT",
      yahooTicker: "MSFT",
      morningstarId: null,
      type: "stock",
      assetManager: null,
      terBps: 0,
      benchmarkInstrumentId: wlIds.sp500,
      benchmarkLabel: "S&P 500 NR EUR",
      linkedVehicleId: null,
      benchmarkKey: null,
      isBenchmark: false,
      description: "Líder en software empresarial, nube Azure e inteligencia artificial.",
      notes: "Valoración en radar para compra en correcciones.",
      createdAt: monthStartIso(ymAtIdx(promoStartIdx)),
      updatedAt: exportedAt,
    },
    {
      id: wlIds.pensionCandidate,
      name: "Plan Pensiones MyInvestor Indexado Global",
      isin: null,
      ticker: "N5400",
      yahooTicker: null,
      morningstarId: null,
      type: "pension_plan",
      assetManager: "MyInvestor",
      terBps: 49,
      benchmarkInstrumentId: wlIds.msciWorld,
      benchmarkLabel: "MSCI World NR EUR",
      linkedVehicleId: null,
      benchmarkKey: null,
      isBenchmark: false,
      description: "Alternativa de plan de pensiones indexado global de bajo coste.",
      notes: "1 único año de histórico para probar CAGR con n=1.",
      createdAt: monthStartIso(ymAtIdx(inactiveStartIdx)),
      updatedAt: exportedAt,
    },
  ];

  const watchlistLinks = [];
  const pushWlLink = (instrumentId, provider, label, url, sortOrder) => {
    watchlistLinks.push({
      id: deterministicUuid(`wl_link:${instrumentId}:${sortOrder}:${provider}`),
      instrumentId,
      provider,
      label,
      url,
      sortOrder,
      createdAt: exportedAt,
    });
  };

  pushWlLink(
    wlIds.vanguardGlobal,
    "morningstar",
    "Ficha Morningstar ES",
    "https://www.morningstar.es/es/funds/snapshot/snapshot.aspx?id=F0GBR04SKK",
    0,
  );
  pushWlLink(
    wlIds.vanguardGlobal,
    "finect",
    "Comparador Finect",
    "https://www.finect.com/fondos-inversion/IE00B03HD191",
    1,
  );
  pushWlLink(
    wlIds.vanguardGlobal,
    "prospectus",
    "DFI / Folleto KID",
    "https://fund-docs.vanguard.com/ie00b03hd191-kid-es.pdf",
    2,
  );
  pushWlLink(
    wlIds.etfWorld,
    "justetf",
    "Ficha justETF",
    "https://www.justetf.com/es/etf-profile.html?isin=IE00B4L5Y983",
    0,
  );
  pushWlLink(
    wlIds.etfWorld,
    "morningstar",
    "Morningstar IWDA",
    "https://www.morningstar.es/es/etf/snapshot/snapshot.aspx?id=0P0000M64Y",
    1,
  );
  pushWlLink(
    wlIds.ftseAllWorld,
    "justetf",
    "Ficha justETF VWCE",
    "https://www.justetf.com/es/etf-profile.html?isin=IE00BK5BQT80",
    0,
  );
  pushWlLink(
    wlIds.ftseAllWorld,
    "other",
    "Web oficial Vanguard Europa",
    "https://www.nl.vanguard/professional/product/etf/equity/9679/ftse-all-world-ucits-etf-usd-accumulating",
    1,
  );
  pushWlLink(
    wlIds.fidelitySp500,
    "finect",
    "Ficha Finect S&P 500",
    "https://www.finect.com/fondos-inversion/IE00BYX5MX67",
    0,
  );
  pushWlLink(
    wlIds.microsoft,
    "other",
    "Relación con Inversores Microsoft",
    "https://www.microsoft.com/en-us/investor",
    0,
  );

  const watchlistTags = [];
  const pushWlTags = (instrumentId, rawTags) => {
    for (const raw of rawTags) {
      const { tag, normalizedTag } = normalizeTag(raw);
      watchlistTags.push({
        id: deterministicUuid(`wl_tag:${instrumentId}:${normalizedTag}`),
        instrumentId,
        tag,
        normalizedTag,
        createdAt: exportedAt,
      });
    }
  };

  pushWlTags(wlIds.vanguardGlobal, [
    "Renta Variable",
    "Índice Global",
    "Acumulación",
    "Traspasable",
  ]);
  pushWlTags(wlIds.etfWorld, [
    "Renta Variable",
    "Índice Global",
    "Bajo Coste",
    "Acumulación",
  ]);
  pushWlTags(wlIds.ftseAllWorld, [
    "Renta Variable",
    "Índice Global",
    "Emergentes",
    "Bajo Coste",
  ]);
  pushWlTags(wlIds.fidelitySp500, [
    "Renta Variable",
    "Estados Unidos",
    "Bajo Coste",
    "Traspasable",
  ]);
  pushWlTags(wlIds.microsoft, ["Tecnología", "Estados Unidos", "Calidad"]);
  pushWlTags(wlIds.pensionCandidate, ["Jubilación", "Índice Global", "Bajo Coste"]);

  const watchlistAnnualReturns = [];
  const pushWlAnnual = (instrumentId, year, returnBps, source) => {
    watchlistAnnualReturns.push({
      id: deterministicUuid(`wl_annual:${instrumentId}:${year}`),
      instrumentId,
      year,
      returnBps,
      source,
      updatedAt: exportedAt,
    });
  };

  for (const row of MSCI_WORLD_EUR_ANNUAL) {
    pushWlAnnual(wlIds.msciWorld, row.year, row.returnBps, "system_seed");
  }
  for (const [y, bps] of [
    [2019, 3310],
    [2020, 803],
    [2021, 3789],
    [2022, -1317],
    [2023, 2141],
    [2024, 3282],
    [2025, 920],
  ]) {
    pushWlAnnual(wlIds.sp500, y, bps, "manual");
  }
  for (const [y, bps] of [
    [2019, 2975],
    [2020, 612],
    [2021, 3082],
    [2022, -1295],
    [2023, 1938],
    [2024, 2635],
    [2025, 658],
  ]) {
    pushWlAnnual(wlIds.vanguardGlobal, y, bps, "manual");
  }
  for (const [y, bps] of [
    [2021, 3090],
    [2022, -1282],
    [2023, 1948],
  ]) {
    pushWlAnnual(wlIds.etfWorld, y, bps, "manual");
  }
  for (const [y, bps] of [
    [2020, 625],
    [2021, 2765],
    [2022, -1308],
    [2023, 1795],
    [2024, 2498],
    [2025, 712],
  ]) {
    pushWlAnnual(wlIds.ftseAllWorld, y, bps, "csv");
  }
  for (const [y, bps] of [
    [2020, 795],
    [2021, 3772],
    [2022, -1324],
    [2023, 2130],
    [2024, 3268],
    [2025, 910],
  ]) {
    pushWlAnnual(wlIds.fidelitySp500, y, bps, "csv");
  }
  for (const [y, bps] of [
    [2019, 3245],
    [2020, 815],
    [2021, 2890],
    [2022, -1780],
    [2023, 1450],
    [2024, 1520],
    [2025, 610],
  ]) {
    pushWlAnnual(wlIds.fundsmith, y, bps, "manual");
  }
  for (const [y, bps] of [
    [2021, 5120],
    [2022, -2380],
    [2023, 5240],
    [2024, 1980],
    [2025, 1460],
  ]) {
    pushWlAnnual(wlIds.microsoft, y, bps, "manual");
  }
  pushWlAnnual(wlIds.pensionCandidate, 2025, 635, "manual");

  const watchlistMonthlyReturns = [];
  const pushWlMonthly = (instrumentId, yearMonth, closePrice, returnBps, source) => {
    watchlistMonthlyReturns.push({
      id: deterministicUuid(`wl_monthly:${instrumentId}:${yearMonth}`),
      instrumentId,
      yearMonth,
      closePrice,
      returnBps,
      source,
      updatedAt: exportedAt,
    });
  };

  for (const row of etfMonthlySeries) {
    pushWlMonthly(
      wlIds.etfWorld,
      row.ym,
      row.price,
      row.bps,
      row.ym.startsWith("2026-") ? "yahoo_finance" : "csv",
    );
  }
  for (const [ym, price, bps] of [
    ["2026-01", "412.50", null],
    ["2026-02", "424.875", null],
    ["2026-03", "431.25", 150],
    ["2026-04", "428.00", -75],
  ]) {
    pushWlMonthly(wlIds.microsoft, ym, price, bps, "manual");
  }

  return {
    schemaVersion: 5,
    exportedAt,
    appVersion: APP_VERSION,
    data: {
      settings,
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
    },
  };
}

// ---------------------------------------------------------------------------
// Ejecución principal
// ---------------------------------------------------------------------------

function main() {
  const { asOfDate, years, outPath, syncDocs } = parseCliOptions();
  const backup = buildSyntheticBackup(asOfDate, years);
  const jsonText = `${JSON.stringify(backup, null, 2)}\n`;

  const rootDir = process.cwd();
  const outputs = [];
  if (outPath !== null) {
    outputs.push(path.resolve(rootDir, outPath));
    if (syncDocs) {
      outputs.push(
        path.join(rootDir, "docs", "sample-data", "synthetic-5y.backup.json"),
      );
    }
  } else if (years === DEFAULT_YEARS) {
    outputs.push(
      path.join(rootDir, "data", "synthetic-5y.backup.json"),
      path.join(rootDir, "docs", "sample-data", "synthetic-5y.backup.json"),
    );
  } else {
    outputs.push(
      path.join(rootDir, "data", `synthetic-${years}y.backup.json`),
    );
    if (syncDocs) {
      outputs.push(
        path.join(rootDir, "docs", "sample-data", `synthetic-${years}y.backup.json`),
      );
    }
  }

  for (const targetPath of outputs) {
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    fs.writeFileSync(targetPath, jsonText, "utf8");
  }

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
}

main();
