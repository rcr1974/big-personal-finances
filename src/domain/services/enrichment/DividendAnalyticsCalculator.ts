import { ValidationError } from "@/domain/errors/DomainError";
import type {
  AnnualDividendRowDto,
  DividendEvent,
  DividendSummaryKpisDto,
  SplitEvent,
} from "@/shared/contracts/dividends.contract";
import { trimTrailingChar } from "@/shared/formatters";

const MICRO_DECIMALS = 6;
const MICRO_SCALE = 1_000_000n;
const BPS_SCALE = 10_000n;
const MIN_RETURN_BPS = -10_000;
const MAX_RETURN_BPS = 1_000_000;
const MAX_CAGR_SPAN_YEARS = 5;
const DECIMAL_TEXT_REGEX = /^(\d{1,15})(?:\.(\d{1,6}))?$/;

export interface CalculateDividendAnalyticsParams {
  readonly dividends: readonly DividendEvent[];
  readonly splits: readonly SplitEvent[];
  readonly currentYear: number;
}

export interface DividendAnalyticsResult {
  readonly summary: DividendSummaryKpisDto;
  readonly annualRows: AnnualDividendRowDto[];
  readonly splits: SplitEvent[];
}

interface YearAccumulator {
  readonly year: number;
  totalMicro: bigint;
  readonly payments: DividendEvent[];
}

function parseAmountToMicroBigInt(raw: string): bigint {
  const trimmed = raw.trim();
  const match = DECIMAL_TEXT_REGEX.exec(trimmed);
  if (match === null || match[1] === undefined) {
    throw new ValidationError("Importe de dividendo no válido.", {
      amount: raw,
    });
  }
  const intPart = BigInt(match[1]);
  const fracPart = (match[2] ?? "").padEnd(MICRO_DECIMALS, "0");
  return intPart * MICRO_SCALE + BigInt(fracPart);
}

function formatMicroBigIntToText(value: bigint): string {
  const intPart = value / MICRO_SCALE;
  const fracRaw = (value % MICRO_SCALE)
    .toString()
    .padStart(MICRO_DECIMALS, "0");
  const trimmedFrac = trimTrailingChar(fracRaw, "0");
  const formattedFrac =
    trimmedFrac.length < 2 ? trimmedFrac.padEnd(2, "0") : trimmedFrac;
  return `${intPart.toString()}.${formattedFrac}`;
}

function clampReturnBps(value: number): number {
  if (value < MIN_RETURN_BPS) {
    return MIN_RETURN_BPS;
  }
  if (value > MAX_RETURN_BPS) {
    return MAX_RETURN_BPS;
  }
  return value;
}

function computeYoYBps(currentMicro: bigint, previousMicro: bigint): number {
  const diff = currentMicro - previousMicro;
  const isNegative = diff < 0n;
  const absDiff = isNegative ? -diff : diff;
  const absBps = (absDiff * BPS_SCALE + previousMicro / 2n) / previousMicro;
  const signed = isNegative ? -Number(absBps) : Number(absBps);
  return clampReturnBps(signed);
}

function computeFullYearCagr(
  fullYearsAsc: readonly { readonly year: number; readonly totalMicro: bigint }[],
): {
  readonly cagr5yBps: number | null;
  readonly cagrFromYear: number | null;
  readonly cagrToYear: number | null;
} {
  if (fullYearsAsc.length < 2) {
    return { cagr5yBps: null, cagrFromYear: null, cagrToYear: null };
  }

  const endEntry = fullYearsAsc[fullYearsAsc.length - 1];
  if (endEntry === undefined || endEntry.totalMicro <= 0n) {
    return { cagr5yBps: null, cagrFromYear: null, cagrToYear: null };
  }

  const targetStartYear = endEntry.year - MAX_CAGR_SPAN_YEARS;
  const startEntry = fullYearsAsc.find(
    (entry) =>
      entry.year >= targetStartYear &&
      entry.year < endEntry.year &&
      entry.totalMicro > 0n,
  );
  if (startEntry === undefined) {
    return { cagr5yBps: null, cagrFromYear: null, cagrToYear: null };
  }

  const span = endEntry.year - startEntry.year;
  if (span < 1) {
    return { cagr5yBps: null, cagrFromYear: null, cagrToYear: null };
  }

  const ratio = Number(endEntry.totalMicro) / Number(startEntry.totalMicro);
  if (!Number.isFinite(ratio) || ratio <= 0) {
    return { cagr5yBps: null, cagrFromYear: null, cagrToYear: null };
  }

  const cagr = Math.pow(ratio, 1 / span) - 1;
  if (!Number.isFinite(cagr)) {
    return { cagr5yBps: null, cagrFromYear: null, cagrToYear: null };
  }

  return {
    cagr5yBps: clampReturnBps(Math.round(cagr * 10_000)),
    cagrFromYear: startEntry.year,
    cagrToYear: endEntry.year,
  };
}

function resolveFirstEventYear(
  dividends: readonly DividendEvent[],
  splits: readonly SplitEvent[],
): number | null {
  let minYear: number | null = null;
  for (const event of dividends) {
    const year = Number(event.date.slice(0, 4));
    if (minYear === null || year < minYear) {
      minYear = year;
    }
  }
  for (const split of splits) {
    const year = Number(split.date.slice(0, 4));
    if (minYear === null || year < minYear) {
      minYear = year;
    }
  }
  return minYear;
}

export class DividendAnalyticsCalculator {
  static calculate(
    params: CalculateDividendAnalyticsParams,
  ): DividendAnalyticsResult {
    const { dividends, splits, currentYear } = params;
    const byYear = new Map<number, YearAccumulator>();

    for (const event of dividends) {
      const year = Number(event.date.slice(0, 4));
      const amountMicro = parseAmountToMicroBigInt(event.amount);
      let acc = byYear.get(year);
      if (acc === undefined) {
        acc = { year, totalMicro: 0n, payments: [] };
        byYear.set(year, acc);
      }
      acc.totalMicro += amountMicro;
      acc.payments.push(event);
    }

    const sortedYearsDesc = Array.from(byYear.values()).sort(
      (a, b) => b.year - a.year,
    );

    const annualRows: AnnualDividendRowDto[] = sortedYearsDesc.map((acc) => {
      const prevYear = byYear.get(acc.year - 1);
      const yoyChangeBps =
        prevYear !== undefined && prevYear.totalMicro > 0n
          ? computeYoYBps(acc.totalMicro, prevYear.totalMicro)
          : null;

      return {
        year: acc.year,
        isCurrentPartialYear: acc.year === currentYear,
        paymentsCount: acc.payments.length,
        totalAmountText: formatMicroBigIntToText(acc.totalMicro),
        yoyChangeBps,
        payments: [...acc.payments].sort((a, b) =>
          b.date.localeCompare(a.date),
        ),
      };
    });

    const fullYearsAsc = Array.from(byYear.values())
      .filter((acc) => acc.year < currentYear && acc.totalMicro > 0n)
      .sort((a, b) => a.year - b.year);

    const lastFullAcc = fullYearsAsc[fullYearsAsc.length - 1];
    const lastFullRow =
      lastFullAcc !== undefined
        ? annualRows.find((row) => row.year === lastFullAcc.year)
        : undefined;

    const { cagr5yBps, cagrFromYear, cagrToYear } =
      computeFullYearCagr(fullYearsAsc);

    const sortedSplits = [...splits].sort((a, b) =>
      b.date.localeCompare(a.date),
    );

    return {
      summary: {
        lastFullYear:
          lastFullRow !== undefined
            ? {
                year: lastFullRow.year,
                totalAmountText: lastFullRow.totalAmountText,
                paymentsCount: lastFullRow.paymentsCount,
                yoyChangeBps: lastFullRow.yoyChangeBps,
              }
            : null,
        cagr5yBps,
        cagrFromYear,
        cagrToYear,
        totalPaymentsCount: dividends.length,
        splitsCount: sortedSplits.length,
        firstEventYear: resolveFirstEventYear(dividends, sortedSplits),
      },
      annualRows,
      splits: sortedSplits,
    };
  }
}
