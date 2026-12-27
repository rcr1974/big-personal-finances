import type {
  SpreadsheetCell,
  SpreadsheetRow,
} from "@/domain/ports/SpreadsheetGenerator";
import { BUCKET_META } from "@/domain/services/buckets/buckets-math";
import type {
  BucketRebalanceStatus,
  GoalType,
  PatrimonialBucket,
  TransactionType,
} from "@/shared/contracts/enums.contract";
import {
  ACCOUNT_TYPE_LABELS,
  GOAL_STATUS_LABELS,
  VEHICLE_TYPE_LABELS,
} from "@/shared/formatters";

const ISO_DATE_PREFIX_REGEX = /^\d{4}-\d{2}-\d{2}/;

export { ACCOUNT_TYPE_LABELS, GOAL_STATUS_LABELS, VEHICLE_TYPE_LABELS };

export const TRANSACTION_TYPE_LABELS: Readonly<
  Record<TransactionType, string>
> = {
  transfer: "Transferencia",
  buy: "Compra / Aportación",
  sell: "Venta / Reembolso",
  switch: "Traspaso",
};

export const GOAL_TYPE_LABELS: Readonly<Record<GoalType, string>> = {
  annual_savings: "Ahorro / Aportaciones anuales",
  net_worth_target: "Meta de patrimonio / colchón",
  spending_cap: "Techo de gasto",
};

export const REBALANCE_STATUS_LABELS: Readonly<
  Record<BucketRebalanceStatus, string>
> = {
  on_target: "En rango",
  rebalance_required: "Rebalancear",
};

export function formatBucketLabel(bucketKey: PatrimonialBucket | null): string {
  if (bucketKey === null) {
    return "Sin asignar";
  }
  return BUCKET_META[bucketKey].label;
}

export function extractIsoDate(isoValue: string | null): string | null {
  if (isoValue === null) {
    return null;
  }
  const trimmed = isoValue.trim();
  if (!ISO_DATE_PREFIX_REGEX.test(trimmed)) {
    return null;
  }
  return trimmed.slice(0, 10);
}

export function extractYearNumber(yearMonth: string): number {
  return Number.parseInt(yearMonth.slice(0, 4), 10);
}

export function strCell(value: string | null): SpreadsheetCell {
  return { kind: "string", value };
}

export function centsCell(cents: number | null): SpreadsheetCell {
  return { kind: "currency_cents", cents };
}

export function bpsCell(bps: number | null): SpreadsheetCell {
  return { kind: "bps_percent", bps };
}

export function ratioCell(ratio: number | null): SpreadsheetCell {
  return { kind: "ratio_percent", ratio };
}

export function intCell(value: number | null): SpreadsheetCell {
  return { kind: "integer", value };
}

export function kidCell(hundredths: number | null): SpreadsheetCell {
  return { kind: "kid_hundredths", hundredths };
}

export function decCell(
  value: string | null,
  format?: string,
): SpreadsheetCell {
  return format !== undefined
    ? { kind: "decimal_text", value, format }
    : { kind: "decimal_text", value };
}

export function dateCell(isoDate: string | null): SpreadsheetCell {
  return { kind: "date_iso", isoDate };
}

export function boolCell(value: boolean): SpreadsheetCell {
  return { kind: "boolean_es", value };
}

export function blankRow(columnCount: number): SpreadsheetRow {
  return {
    cells: Array.from({ length: columnCount }, () => strCell(null)),
  };
}
