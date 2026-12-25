import {
  SEED,
  clamp,
  createRng,
  formatYm,
  isLeapYear,
  parseYm,
  rangeYm,
  shiftYm,
} from "./utils.mjs";

export function buildSyntheticTimeline(asOfDate, years) {
  const rng = createRng(SEED ^ (years * 2654435761));
  const asOfYm = asOfDate.slice(0, 7);
  const { year: asOfYear } = parseYm(asOfYm);
  const totalClosedMonths = years * 12;
  const startYm = shiftYm(asOfYm, -totalClosedMonths);
  const { year: startYear } = parseYm(startYm);
  const exportedAt = `${asOfDate}T12:00:00.000Z`;

  // Exactamente (years * 12) meses cerrados + 1 mes actual abierto = (years * 12 + 1) meses
  const allMonths = rangeYm(startYm, asOfYm);
  const L = allMonths.length;
  const lastClosedIdx = L - 2;
  const prevAsOfYm = allMonths[lastClosedIdx];
  const goldLastValIdx = L - 3;
  const goldLastValYm = allMonths[goldLastValIdx];

  const span = L - 3;
  const idxAt = (frac, minIdx = 1, maxIdx = span) =>
    clamp(Math.floor(span * frac), minIdx, maxIdx);

  const ymAtIdx = (idx) => allMonths[clamp(idx, 0, L - 1)];
  const randInt = (min, max) => min + Math.floor(rng() * (max - min + 1));

  // Hitos escalonados proporcionales al horizonte elegido
  const fiscalStartIdx = idxAt(0.05, 1, Math.max(1, span - 6));
  const techStartIdx = idxAt(0.08, 1, Math.max(1, span - 6));
  const cashStartIdx = idxAt(0.1, 1, Math.max(1, span - 5));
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

  const biotechStartIdx = idxAt(
    0.6,
    degiroStartIdx + 1,
    Math.max(degiroStartIdx + 1, span - 3),
  );
  const goldStartIdx = idxAt(
    0.7,
    degiroStartIdx + 1,
    Math.max(degiroStartIdx + 1, goldLastValIdx - 1),
  );
  const promoArchiveIdx = idxAt(0.78, promoStartIdx + 2, span);
  const biotechArchiveIdx = idxAt(0.84, biotechStartIdx + 2, span);
  const inactiveStartIdx = idxAt(0.8, 5, Math.max(5, lastClosedIdx - 2));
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

  const techExtraBuy1Idx = clamp(
    techStartIdx + 1,
    techStartIdx + 1,
    techArchiveIdx - 1,
  );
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
    inditexStartIdx +
      Math.max(1, Math.floor((lastClosedIdx - inditexStartIdx) / 3)),
    inditexStartIdx + 1,
    lastClosedIdx - 2,
  );
  const inditexSellIdx = clamp(
    inditexStartIdx +
      Math.max(2, Math.floor(((lastClosedIdx - inditexStartIdx) * 2) / 3)),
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

  return {
    asOfDate,
    years,
    asOfYm,
    asOfYear,
    startYm,
    startYear,
    exportedAt,
    allMonths,
    L,
    lastClosedIdx,
    prevAsOfYm,
    goldLastValIdx,
    goldLastValYm,
    span,
    ymAtIdx,
    randInt,
    fiscalStartIdx,
    techStartIdx,
    cashStartIdx,
    monetaryStartIdx,
    degiroStartIdx,
    jointStartIdx,
    inditexStartIdx,
    techArchiveIdx,
    fiscalArchiveIdx,
    promoStartIdx,
    bondStartIdx,
    biotechStartIdx,
    goldStartIdx,
    promoArchiveIdx,
    biotechArchiveIdx,
    inactiveStartIdx,
    inactiveTransitIdx,
    iberdrolaStartIdx,
    revolutStartIdx,
    emergingStartIdx,
    techExtraBuy1Idx,
    techExtraBuy2Idx,
    switchDipIdx,
    monetarySellIdx,
    inditexBuy2Idx,
    inditexSellIdx,
    goldBuy2Idx,
    jointDipIdx,
    jointRecoveryIdx,
    microTransferIdx,
    bearYear,
    cashOmittedFlowMonths,
    fiscalArchiveYm: ymAtIdx(fiscalArchiveIdx),
    promoArchiveYm: ymAtIdx(promoArchiveIdx),
    techArchiveYm: ymAtIdx(techArchiveIdx),
    biotechArchiveYm: ymAtIdx(biotechArchiveIdx),
  };
}
