import { createRng, rangeYm } from "./utils.mjs";

export const QUANTITATIVE_START_YM = "2021-01";
export const QUANTITATIVE_END_YM = "2025-12";
export const QUANTITATIVE_MONTHS_60 = rangeYm(
  QUANTITATIVE_START_YM,
  QUANTITATIVE_END_YM,
);

// 60 meses deterministas (2021-01..2025-12) para MSCI World EUR:
// - 2021: tramo alcista hasta pico en 2021-12
// - 2022: episodio de crisis severa (MDD ~ -19,0%, <= -15%) con suelo en 2022-09
// - 2023: recuperación completa hasta nuevo máximo en 2023-12
// - 2024: crecimiento sostenido (~ +26,5%)
// - 2025: corrección primaveral (~ -12,4%) con recuperación posterior en 2025-10
const MSCI_WORLD_60M_BPS = [
  // 2021
  120, 260, 480, 230, 150, 310, 180, 290, -240, 560, 180, 320,
  // 2022
  -380, -270, 210, -340, -180, -640, 580, -310, -690, 490, 260, -490,
  // 2023
  520, -40, 80, 140, 260, 350, 230, -90, -210, -250, 610, 390,
  // 2024
  290, 455, 340, -280, 305, 325, 10, 40, 95, 75, 745, -70,
  // 2025
  315, -75, -790, -415, 605, 95, 380, 30, 280, 370, -25, -20,
];

// Serie defensiva de Renta Fija Corto Plazo EUR (60 meses, baja volatilidad y baja correlación con RV)
const EURO_SHORT_BOND_60M_BPS = [
  // 2021 (tipos cero)
  -5, -15, 5, -10, -5, 10, 20, -10, -15, -25, 15, -15,
  // 2022 (subida de tipos: caída muy contenida ~ -3,5% frente a -19% en RV)
  -35, -45, -55, -40, -20, -50, 65, -70, -55, 10, 25, -30,
  // 2023 (devengo positivo estable)
  35, -20, 45, 20, 25, 10, 30, 25, 15, 35, 50, 65,
  // 2024 (estabilidad y recorte gradual de tipos)
  15, -10, 30, 5, 20, 35, 45, 30, 40, 10, 45, 15,
  // 2025 (refugio estable con baja volatilidad)
  20, 30, 15, 45, 25, 20, 15, 25, 20, 30, 20, 25,
];

function hashSeed(key) {
  let h = 2166136261;
  for (let i = 0; i < key.length; i += 1) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function buildPriceSeries(months, bpsList, initialPrice, sourceForYm) {
  let price = initialPrice;
  return months.map((ym, idx) => {
    const bps = bpsList[idx];
    price = price * (1 + bps / 10_000);
    return {
      ym,
      price: price.toFixed(4),
      bps,
      source: sourceForYm(ym, idx),
    };
  });
}

export const MSCI_WORLD_60M_SERIES = buildPriceSeries(
  QUANTITATIVE_MONTHS_60,
  MSCI_WORLD_60M_BPS,
  100,
  (ym) => (ym >= "2025-01" ? "yahoo_finance" : "csv"),
);

export const EURO_SHORT_BOND_60M_SERIES = buildPriceSeries(
  QUANTITATIVE_MONTHS_60,
  EURO_SHORT_BOND_60M_BPS,
  100,
  (ym) => (ym >= "2025-01" ? "yahoo_finance" : "csv"),
);

export function buildCorrelatedMonthlySeries({
  baseSeries,
  seedKey,
  beta,
  alphaMonthlyBps = 0,
  noiseAmpBps = 0,
  initialPrice = 100,
  sourceForYm = (ym) => (ym >= "2025-01" ? "yahoo_finance" : "csv"),
}) {
  const rng = createRng(hashSeed(seedKey));
  const bpsList = baseSeries.map((point) => {
    const noise =
      noiseAmpBps > 0 ? Math.round((rng() * 2 - 1) * noiseAmpBps) : 0;
    const raw = Math.round(point.bps * beta + alphaMonthlyBps + noise);
    return Math.max(-4500, Math.min(4500, raw));
  });
  const months = baseSeries.map((point) => point.ym);
  return buildPriceSeries(months, bpsList, initialPrice, sourceForYm);
}

// Prefijo 2021-01..2023-11 para iShares Core MSCI World ETF encadenado al precio de 2023-12 (81.790)
export function buildEtfWorldPrefixSeries() {
  const prefixBase = MSCI_WORLD_60M_SERIES.slice(0, 35); // 2021-01..2023-11
  const rawSeries = buildCorrelatedMonthlySeries({
    baseSeries: prefixBase,
    seedKey: "etf_world_prefix_2021_2023",
    beta: 0.99,
    alphaMonthlyBps: -2,
    noiseAmpBps: 18,
    initialPrice: 1,
    sourceForYm: () => "csv",
  });

  // Escalar precios para que el cierre de 2023-11 sea coherente con 2023-12 (81.790 / 1.039)
  const targetNov2023Price = 81.79 / 1.039;
  const lastPrice = Number(rawSeries[rawSeries.length - 1].price);
  const scale = targetNov2023Price / lastPrice;

  return rawSeries.map((row) => ({
    ...row,
    price: (Number(row.price) * scale).toFixed(3),
  }));
}
