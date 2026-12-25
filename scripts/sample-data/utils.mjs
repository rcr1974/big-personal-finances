export const SEED = 20261224;
export const APP_VERSION = "1.0.0";
export const DEFAULT_YEARS = 5;
export const MIN_YEARS = 1;
export const MAX_YEARS = 20;
export const MSCI_WORLD_BENCHMARK_KEY = "msci_world_eur";

export const MSCI_WORLD_EUR_ANNUAL = [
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

// PRNG determinista (Mulberry32) y UUID v4 determinista (FNV-1a)
export function createRng(seed) {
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

export function deterministicUuid(key) {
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

// Utilidades de fechas y YearMonth
export function formatYm(year, month) {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}`;
}

export function parseYm(ym) {
  const [yStr, mStr] = ym.split("-");
  return { year: Number.parseInt(yStr, 10), month: Number.parseInt(mStr, 10) };
}

export function compareYm(a, b) {
  return a.localeCompare(b);
}

export function nextYm(ym) {
  const { year, month } = parseYm(ym);
  return month === 12 ? formatYm(year + 1, 1) : formatYm(year, month + 1);
}

export function shiftYm(ym, deltaMonths) {
  const { year, month } = parseYm(ym);
  const total = year * 12 + (month - 1) + deltaMonths;
  const targetYear = Math.floor(total / 12);
  const targetMonth = (((total % 12) + 12) % 12) + 1;
  return formatYm(targetYear, targetMonth);
}

export function rangeYm(fromYm, toYm) {
  const out = [];
  let cur = fromYm;
  while (compareYm(cur, toYm) <= 0) {
    out.push(cur);
    cur = nextYm(cur);
  }
  return out;
}

export function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInMonth(year, month) {
  if (month === 2) return isLeapYear(year) ? 29 : 28;
  if ([4, 6, 9, 11].includes(month)) return 30;
  return 31;
}

export function monthEndIso(ym, hour = 18) {
  const { year, month } = parseYm(ym);
  const day = String(daysInMonth(year, month)).padStart(2, "0");
  return `${ym}-${day}T${String(hour).padStart(2, "0")}:00:00.000Z`;
}

export function monthStartIso(ym) {
  return `${ym}-01T09:00:00.000Z`;
}

export function normalizeTag(raw) {
  const tag = raw.trim().replace(/\s+/g, " ");
  return { tag, normalizedTag: tag.toLocaleLowerCase("es-ES") };
}

export function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}
