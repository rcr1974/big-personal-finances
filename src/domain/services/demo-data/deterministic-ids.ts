import type { Clock } from "@/domain/ports/Clock";
import type { YearMonth } from "@/domain/value-objects/YearMonth";

export type SixMonthsTuple = readonly [
  YearMonth,
  YearMonth,
  YearMonth,
  YearMonth,
  YearMonth,
  YearMonth,
];

export interface DemoBuildContext {
  readonly userId: string;
  readonly nowIso: string;
  readonly currentMonth: YearMonth;
  readonly months: SixMonthsTuple;
  readonly startMonth: string;
  readonly id: (key: string) => string;
}

function fnv1a32(input: string, seed: number): number {
  let hash = seed >>> 0;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

function toHex8(value: number): string {
  return (value >>> 0).toString(16).padStart(8, "0");
}

export function deterministicUuid(userId: string, key: string): string {
  const base = `${userId}::demo::${key}`;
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

export function buildSixMonthsWindow(currentMonth: YearMonth): SixMonthsTuple {
  const m5 = currentMonth;
  const m4 = m5.previous();
  const m3 = m4.previous();
  const m2 = m3.previous();
  const m1 = m2.previous();
  const m0 = m1.previous();
  return [m0, m1, m2, m3, m4, m5];
}

export function createDemoContext(
  userId: string,
  clock: Clock,
): DemoBuildContext {
  const nowIso = clock.nowIso();
  const currentMonth = clock.currentYearMonth();
  const months = buildSixMonthsWindow(currentMonth);

  return {
    userId,
    nowIso,
    currentMonth,
    months,
    startMonth: months[0].toString(),
    id: (key: string) => deterministicUuid(userId, key),
  };
}
