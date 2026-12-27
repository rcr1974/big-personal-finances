export type SpreadsheetCell =
  | { readonly kind: "string"; readonly value: string | null }
  | { readonly kind: "currency_cents"; readonly cents: number | null }
  | { readonly kind: "bps_percent"; readonly bps: number | null }
  | { readonly kind: "ratio_percent"; readonly ratio: number | null }
  | { readonly kind: "integer"; readonly value: number | null }
  | { readonly kind: "kid_hundredths"; readonly hundredths: number | null }
  | {
      readonly kind: "decimal_text";
      readonly value: string | null;
      readonly format?: string | undefined;
    }
  | { readonly kind: "date_iso"; readonly isoDate: string | null }
  | { readonly kind: "boolean_es"; readonly value: boolean };

export type SpreadsheetRowKind = "header" | "section" | "total" | "data";

export interface SpreadsheetRow {
  readonly kind?: SpreadsheetRowKind | undefined;
  readonly cells: readonly SpreadsheetCell[];
}

export interface SpreadsheetColumn {
  readonly header: string;
  readonly width: number;
}

export interface SpreadsheetSheet {
  readonly name: string;
  readonly columns: readonly SpreadsheetColumn[];
  readonly rows: readonly SpreadsheetRow[];
  readonly stickyRowsCount?: number | undefined;
}

export interface SpreadsheetWorkbook {
  readonly sheets: readonly SpreadsheetSheet[];
}

export interface SpreadsheetGenerator {
  generate(workbook: SpreadsheetWorkbook): Promise<Uint8Array>;
}
