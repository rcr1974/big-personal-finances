import writeXlsxFile, {
  type Cell,
  type CellObject,
  type FileContent,
  type Row,
  type Sheet,
} from "write-excel-file/node";
import type {
  SpreadsheetCell,
  SpreadsheetColumn,
  SpreadsheetGenerator,
  SpreadsheetRow,
  SpreadsheetRowKind,
  SpreadsheetSheet,
  SpreadsheetWorkbook,
} from "@/domain/ports/SpreadsheetGenerator";
import {
  sanitizeSheetName,
  sanitizeSpreadsheetText,
} from "./spreadsheet-sanitizer";

const CURRENCY_EUR_FORMAT = '#,##0.00" €"';
const PERCENT_FORMAT = "0.00%";
const INTEGER_FORMAT = "#,##0";
const KID_FORMAT = "0.00";
const DECIMAL_DEFAULT_FORMAT = "#,##0.####";
const DATE_FORMAT = "dd/mm/yyyy";

const ISO_DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

interface ExcelRowStyle {
  readonly fontWeight?: "bold";
  readonly textColor?: string;
  readonly backgroundColor?: string;
  readonly topBorderStyle?: "thin";
  readonly topBorderColor?: string;
  readonly bottomBorderStyle?: "thin";
  readonly bottomBorderColor?: string;
}

const HEADER_STYLE: ExcelRowStyle = {
  fontWeight: "bold",
  backgroundColor: "#F1F5F9",
  bottomBorderStyle: "thin",
  bottomBorderColor: "#CBD5E1",
};

const SECTION_STYLE: ExcelRowStyle = {
  fontWeight: "bold",
  textColor: "#1E3A8A",
};

const TOTAL_STYLE: ExcelRowStyle = {
  fontWeight: "bold",
  topBorderStyle: "thin",
  topBorderColor: "#CBD5E1",
};

function parseIsoDateToUtc(isoDate: string): Date | null {
  const match = ISO_DATE_REGEX.exec(isoDate.trim());
  if (match === null) {
    return null;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utc = new Date(Date.UTC(year, month - 1, day));
  if (
    utc.getUTCFullYear() !== year ||
    utc.getUTCMonth() !== month - 1 ||
    utc.getUTCDate() !== day
  ) {
    return null;
  }
  return utc;
}

function getRowStyle(
  kind: SpreadsheetRowKind | undefined,
): ExcelRowStyle | null {
  switch (kind) {
    case "header":
      return HEADER_STYLE;
    case "section":
      return SECTION_STYLE;
    case "total":
      return TOTAL_STYLE;
    default:
      return null;
  }
}

function applyRowStyle(
  cell: CellObject | null,
  style: ExcelRowStyle | null,
): Cell {
  if (style === null) {
    return cell;
  }
  if (cell === null) {
    return { type: String, value: "", ...style };
  }
  return { ...cell, ...style };
}

function convertDecimalTextCell(
  value: string | null,
  format: string | undefined,
): CellObject | null {
  if (value === null) {
    return null;
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return null;
  }
  const parsed = Number(trimmed);
  if (Number.isFinite(parsed)) {
    return {
      type: Number,
      value: parsed,
      format: format ?? DECIMAL_DEFAULT_FORMAT,
    };
  }
  return {
    type: String,
    value: sanitizeSpreadsheetText(trimmed),
  };
}

function buildNumberCell(
  value: number | null,
  format: string,
  divisor = 1,
): CellObject | null {
  if (value === null) {
    return null;
  }
  return {
    type: Number,
    value: divisor === 1 ? value : value / divisor,
    format,
  };
}

function convertDateCell(isoDate: string | null): CellObject | null {
  if (isoDate === null) {
    return null;
  }
  const utcDate = parseIsoDateToUtc(isoDate);
  return utcDate === null
    ? null
    : { type: Date, value: utcDate, format: DATE_FORMAT };
}

function convertDataCell(cell: SpreadsheetCell): CellObject | null {
  switch (cell.kind) {
    case "string":
      return cell.value === null
        ? null
        : { type: String, value: sanitizeSpreadsheetText(cell.value) };
    case "currency_cents":
      return buildNumberCell(cell.cents, CURRENCY_EUR_FORMAT, 100);
    case "bps_percent":
      return buildNumberCell(cell.bps, PERCENT_FORMAT, 10_000);
    case "ratio_percent":
      return buildNumberCell(cell.ratio, PERCENT_FORMAT);
    case "integer":
      return buildNumberCell(cell.value, INTEGER_FORMAT);
    case "kid_hundredths":
      return buildNumberCell(cell.hundredths, KID_FORMAT, 100);
    case "decimal_text":
      return convertDecimalTextCell(cell.value, cell.format);
    case "date_iso":
      return convertDateCell(cell.isoDate);
    case "boolean_es":
      return { type: String, value: cell.value ? "Sí" : "No" };
  }
}

function buildHeaderRow(columns: readonly SpreadsheetColumn[]): Row {
  return columns.map(
    (col): CellObject => ({
      type: String,
      value: sanitizeSpreadsheetText(col.header),
      ...HEADER_STYLE,
    }),
  );
}

function convertRow(row: SpreadsheetRow): Row {
  const style = getRowStyle(row.kind);
  return row.cells.map((cell) => applyRowStyle(convertDataCell(cell), style));
}

function buildExcelSheet(sheet: SpreadsheetSheet): Sheet<FileContent> {
  const rows: Row[] = [
    buildHeaderRow(sheet.columns),
    ...sheet.rows.map(convertRow),
  ];

  return {
    sheet: sanitizeSheetName(sheet.name),
    data: rows,
    columns: sheet.columns.map((col) => ({ width: col.width })),
    stickyRowsCount: sheet.stickyRowsCount ?? 1,
    dateFormat: DATE_FORMAT,
  };
}

export class WriteExcelSpreadsheetGenerator implements SpreadsheetGenerator {
  async generate(workbook: SpreadsheetWorkbook): Promise<Uint8Array> {
    const excelSheets = workbook.sheets.map(buildExcelSheet);
    const buffer = await writeXlsxFile(excelSheets, {
      fontFamily: "Calibri",
      fontSize: 11,
    }).toBuffer();

    return new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  }
}
