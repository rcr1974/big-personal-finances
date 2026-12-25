import { z } from "zod";
import {
  ClosePriceTextSchema,
  type InstrumentDetailYearRowDto,
  ReturnBpsSchema,
  type UpsertMonthlyReturnsInput,
  UpsertMonthlyReturnsInputSchema,
} from "@/shared/contracts/instruments.contract";
import {
  formatBpsToInput,
  formatDecimalPrice,
  parseDecimalPriceInput,
  parsePercentInputToBps,
} from "@/shared/formatters";
import type { AnnualReturnEntry } from "@/ui/components/domain/historical/AnnualReturnsEditorForm";
import { MONTHS_DESC_ORDER } from "@/ui/components/domain/historical/historical-utils";

export interface MonthlyRowFormValue {
  month: number;
  yearMonth: string;
  closePriceInput: string;
  returnInput: string;
}

export interface MonthlyFormValues {
  rows: MonthlyRowFormValue[];
}

function validateMonthlyRow(
  row: MonthlyRowFormValue,
  index: number,
  ctx: z.RefinementCtx,
): boolean {
  const priceTrimmed = row.closePriceInput.trim();
  const returnTrimmed = row.returnInput.trim();
  let rowHasError = false;

  if (priceTrimmed.length > 0) {
    const parsedPrice = parseDecimalPriceInput(priceTrimmed);
    if (
      parsedPrice === null ||
      !ClosePriceTextSchema.safeParse(parsedPrice).success
    ) {
      rowHasError = true;
      ctx.addIssue({
        code: "custom",
        path: ["rows", index, "closePriceInput"],
        message: "Precio positivo inválido (máx. 6 decimales)",
      });
    }
  }

  if (returnTrimmed.length > 0) {
    const parsedBps = parsePercentInputToBps(returnTrimmed);
    if (parsedBps === null || !ReturnBpsSchema.safeParse(parsedBps).success) {
      rowHasError = true;
      ctx.addIssue({
        code: "custom",
        path: ["rows", index, "returnInput"],
        message: "Porcentaje válido entre -100,00% y +10.000,00%",
      });
    }
  }

  return rowHasError;
}

export function createMonthlySchema(initialExistingMonths: ReadonlySet<string>) {
  return z
    .object({
      rows: z.array(
        z.object({
          month: z.number().int().min(1).max(12),
          yearMonth: z.string(),
          closePriceInput: z.string(),
          returnInput: z.string(),
        }),
      ),
    })
    .superRefine((data, ctx) => {
      let validEntryCount = 0;
      let deletionCount = 0;

      data.rows.forEach((row, index) => {
        const isEmpty =
          row.closePriceInput.trim().length === 0 &&
          row.returnInput.trim().length === 0;
        if (isEmpty) {
          if (initialExistingMonths.has(row.yearMonth)) {
            deletionCount += 1;
          }
          return;
        }
        if (!validateMonthlyRow(row, index, ctx)) {
          validEntryCount += 1;
        }
      });

      if (validEntryCount === 0 && deletionCount === 0) {
        ctx.addIssue({
          code: "custom",
          path: ["rows"],
          message:
            "Introduce al menos un mes con dato o vacía un mes existente para guardar.",
        });
      }
    });
}

export function extractExplicitAnnualEntries(
  yearRows: readonly InstrumentDetailYearRowDto[],
): AnnualReturnEntry[] {
  return yearRows
    .filter(
      (
        row,
      ): row is InstrumentDetailYearRowDto & {
        explicitAnnualReturnBps: number;
      } => row.explicitAnnualReturnBps !== null,
    )
    .map((row) => ({
      year: row.year,
      returnBps: row.explicitAnnualReturnBps,
    }))
    .sort((a, b) => b.year - a.year);
}

export function buildInitialMonthlyRows(
  year: number,
  yearRows: readonly InstrumentDetailYearRowDto[],
): {
  rows: MonthlyRowFormValue[];
  initialExistingMonths: Set<string>;
} {
  const targetYearRow = yearRows.find((row) => row.year === year);
  const cellByMonth = new Map(
    (targetYearRow?.months ?? []).map((cell) => [cell.month, cell]),
  );

  const initialExistingMonths = new Set<string>();
  const rows: MonthlyRowFormValue[] = MONTHS_DESC_ORDER.map((month) => {
    const yearMonth = `${year}-${String(month).padStart(2, "0")}`;
    const cell = cellByMonth.get(month);
    const hasExisting =
      cell !== undefined &&
      (cell.closePrice !== null || cell.storedReturnBps !== null);

    if (hasExisting) {
      initialExistingMonths.add(yearMonth);
    }

    return {
      month,
      yearMonth,
      closePriceInput:
        cell?.closePrice !== null && cell?.closePrice !== undefined
          ? formatDecimalPrice(cell.closePrice)
          : "",
      returnInput:
        cell?.storedReturnBps !== null && cell?.storedReturnBps !== undefined
          ? formatBpsToInput(cell.storedReturnBps)
          : "",
    };
  });

  return { rows, initialExistingMonths };
}

export function buildSelectableMonthlyYears(params: {
  yearRows: readonly InstrumentDetailYearRowDto[];
  currentCalendarYear: number;
  selectedYear: number;
  initialYear: number | null;
  customYears: readonly number[];
}): number[] {
  const yearSet = new Set<number>([
    params.currentCalendarYear,
    params.selectedYear,
  ]);
  if (params.initialYear !== null) {
    yearSet.add(params.initialYear);
  }
  for (const row of params.yearRows) {
    yearSet.add(row.year);
  }
  for (const customYear of params.customYears) {
    yearSet.add(customYear);
  }
  const existingYears = params.yearRows.map((row) => row.year);
  if (existingYears.length > 0) {
    const maxExisting = Math.max(...existingYears);
    const minExisting = Math.min(...existingYears);
    if (maxExisting < 2100) {
      yearSet.add(maxExisting + 1);
    }
    if (minExisting > 1900) {
      yearSet.add(minExisting - 1);
    }
  }
  return Array.from(yearSet).sort((a, b) => b - a);
}

export function buildUpsertMonthlyPayload(
  values: MonthlyFormValues,
  initialExistingMonths: ReadonlySet<string>,
): UpsertMonthlyReturnsInput {
  const entries: Array<{
    yearMonth: string;
    closePrice: string | null;
    returnBps: number | null;
  }> = [];
  const deletions: string[] = [];

  for (const row of values.rows) {
    const priceTrimmed = row.closePriceInput.trim();
    const returnTrimmed = row.returnInput.trim();

    if (priceTrimmed.length === 0 && returnTrimmed.length === 0) {
      if (initialExistingMonths.has(row.yearMonth)) {
        deletions.push(row.yearMonth);
      }
      continue;
    }

    const closePrice =
      priceTrimmed.length > 0 ? parseDecimalPriceInput(priceTrimmed) : null;
    const returnBps =
      returnTrimmed.length > 0 ? parsePercentInputToBps(returnTrimmed) : null;

    if (closePrice !== null || returnBps !== null) {
      entries.push({ yearMonth: row.yearMonth, closePrice, returnBps });
    }
  }

  return UpsertMonthlyReturnsInputSchema.parse({ entries, deletions });
}
