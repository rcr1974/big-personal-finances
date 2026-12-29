import { Link } from "react-router-dom";
import type { ListCatalogOptionsResponseDto } from "@/shared/contracts/catalog-options.contract";
import type { InstrumentAnnualCellDto } from "@/shared/contracts/instruments.contract";
import { formatBpsToPercent, formatRatioToPercent } from "@/shared/formatters";
import { DataTableCell, DataTableRow } from "@/ui/components/DataTableCard";
import { AnnualCellPopover } from "@/ui/components/domain/historical/AnnualCellPopover";
import { ComparisonRowActionsMenu } from "@/ui/components/domain/historical/ComparisonRowActionsMenu";
import {
  getInstrumentBadgeLabel,
  getInstrumentIdentifierText,
  getReturnToneClass,
  type HistoricalComparisonRowLike,
  type HistoricalInstrumentLike,
} from "@/ui/components/domain/historical/historical-utils";
import { Badge } from "@/ui/components/ui/badge";
import { cn } from "@/ui/lib/utils";

const MAX_VISIBLE_ROW_TAGS = 4;

function getCellForYear<TInstrument extends HistoricalInstrumentLike>(
  row: HistoricalComparisonRowLike<TInstrument>,
  year: number,
): InstrumentAnnualCellDto {
  return (
    row.cellsByYear[String(year)] ?? {
      year,
      returnBps: null,
      origin: "missing",
      source: null,
    }
  );
}

function ComparisonInstrumentMetaBadges({
  instrument,
  onSelectTag,
}: {
  instrument: HistoricalInstrumentLike;
  onSelectTag?: ((tag: string) => void) | undefined;
}) {
  const hasTer = instrument.terBps !== undefined && instrument.terBps !== null;
  const tags = instrument.tags ?? [];
  const visibleTags = tags.slice(0, MAX_VISIBLE_ROW_TAGS);
  const hiddenTagsCount = Math.max(0, tags.length - visibleTags.length);

  if (instrument.inPortfolio !== true && !hasTer && visibleTags.length === 0) {
    return null;
  }

  const portfolioTitle =
    instrument.matchedVehicleName !== undefined &&
    instrument.matchedVehicleName !== null
      ? `En cartera: ${instrument.matchedVehicleName}`
      : "Presente en tu Cartera";

  return (
    <div className="flex flex-wrap items-center gap-1">
      {instrument.inPortfolio === true && (
        <Badge variant="positive" title={portfolioTitle} className="text-[10px]">
          En cartera
        </Badge>
      )}
      {hasTer && (
        <Badge variant="neutral" className="text-[10px] tabular-nums">
          TER{" "}
          {formatBpsToPercent(instrument.terBps ?? null, { showSign: false })}
        </Badge>
      )}
      {visibleTags.map((tag) =>
        onSelectTag !== undefined ? (
          <button
            key={tag}
            type="button"
            onClick={() => onSelectTag(tag)}
            className="inline-flex cursor-pointer items-center rounded-sm bg-surface-subtle px-1.5 py-0.5 text-[10px] font-medium text-ink-secondary transition-colors hover:bg-brand-soft hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40"
          >
            #{tag}
          </button>
        ) : (
          <span
            key={tag}
            className="inline-flex items-center rounded-sm bg-surface-subtle px-1.5 py-0.5 text-[10px] font-medium text-ink-secondary"
          >
            #{tag}
          </span>
        ),
      )}
      {hiddenTagsCount > 0 && (
        <span className="inline-flex items-center rounded-sm bg-surface-subtle px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-ink-muted">
          +{hiddenTagsCount}
        </span>
      )}
    </div>
  );
}

function buildInstrumentSubtitle(
  instrument: HistoricalInstrumentLike,
): string | null {
  const parts: string[] = [];
  const identifierText = getInstrumentIdentifierText(instrument);
  if (identifierText !== null) {
    parts.push(identifierText);
  }
  if (
    instrument.linkedVehicleName !== undefined &&
    instrument.linkedVehicleName !== null
  ) {
    parts.push(`Cartera: ${instrument.linkedVehicleName}`);
  }
  return parts.length > 0 ? parts.join(" · ") : null;
}

function ComparisonInstrumentCell({
  instrument,
  catalogOptions,
  detailPath,
  onSelectTag,
}: {
  instrument: HistoricalInstrumentLike;
  catalogOptions?: ListCatalogOptionsResponseDto | undefined;
  detailPath: string | null;
  onSelectTag?: ((tag: string) => void) | undefined;
}) {
  const subtitle = buildInstrumentSubtitle(instrument);

  return (
    <DataTableCell className="sticky left-0 z-10 min-w-[260px] max-w-[300px] bg-surface py-3.5 shadow-[1px_0_0_var(--color-border)] transition-colors duration-150 group-hover:bg-surface-hover">
      <div className="space-y-1.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 space-y-0.5">
            {detailPath !== null ? (
              <Link
                to={detailPath}
                className={cn(
                  "block rounded-xs text-[13px] font-semibold leading-5 transition-colors hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40",
                  instrument.isBenchmark
                    ? "text-brand"
                    : "text-ink-primary hover:text-brand",
                )}
              >
                {instrument.name}
              </Link>
            ) : (
              <span
                className={cn(
                  "block text-[13px] font-semibold leading-5",
                  instrument.isBenchmark ? "text-brand" : "text-ink-primary",
                )}
              >
                {instrument.name}
              </span>
            )}
            {subtitle !== null && (
              <p className="truncate text-[11px] text-ink-muted">{subtitle}</p>
            )}
          </div>
          <Badge
            variant={instrument.isBenchmark ? "brand" : "neutral"}
            className="mt-0.5 shrink-0"
          >
            {getInstrumentBadgeLabel(instrument, catalogOptions)}
          </Badge>
        </div>

        <ComparisonInstrumentMetaBadges
          instrument={instrument}
          onSelectTag={onSelectTag}
        />
      </div>
    </DataTableCell>
  );
}

export interface ComparisonExcelRowProps<
  TInstrument extends HistoricalInstrumentLike,
> {
  row: HistoricalComparisonRowLike<TInstrument>;
  catalogOptions?: ListCatalogOptionsResponseDto | undefined;
  yearsDescending: readonly number[];
  detailPath: string | null;
  viewDetailLabel: string;
  editMetadataLabel: string;
  deleteLabel: string;
  canCopy: boolean;
  onSaveCell: (
    instrumentId: string,
    year: number,
    returnBps: number,
  ) => Promise<void> | void;
  onDeleteCell: (instrumentId: string, year: number) => Promise<void> | void;
  onEditAnnualReturns: (instrument: TInstrument) => void;
  onEditMonthlyReturns?: ((instrument: TInstrument) => void) | undefined;
  onImportCsv?: ((instrument: TInstrument) => void) | undefined;
  onImportYahoo?: ((instrument: TInstrument) => void) | undefined;
  onViewDetail?: ((instrument: TInstrument) => void) | undefined;
  onCopyToAnalysis?: ((instrument: TInstrument) => void) | undefined;
  onEditMetadata: (instrument: TInstrument) => void;
  onDeleteInstrument: (instrument: TInstrument) => void;
  onSelectTag?: ((tag: string) => void) | undefined;
}

export function ComparisonExcelRow<
  TInstrument extends HistoricalInstrumentLike,
>({
  row,
  catalogOptions,
  yearsDescending,
  detailPath,
  viewDetailLabel,
  editMetadataLabel,
  deleteLabel,
  canCopy,
  onSaveCell,
  onDeleteCell,
  onEditAnnualReturns,
  onEditMonthlyReturns,
  onImportCsv,
  onImportYahoo,
  onViewDetail,
  onCopyToAnalysis,
  onEditMetadata,
  onDeleteInstrument,
  onSelectTag,
}: ComparisonExcelRowProps<TInstrument>) {
  const { instrument, summary } = row;
  const positiveYearsText =
    summary.positiveYearsRatio !== null
      ? formatRatioToPercent(summary.positiveYearsRatio, { decimals: 1 })
      : "N/D";

  return (
    <DataTableRow className="group">
      <ComparisonInstrumentCell
        instrument={instrument}
        catalogOptions={catalogOptions}
        detailPath={detailPath}
        onSelectTag={onSelectTag}
      />

      {yearsDescending.map((year) => (
        <DataTableCell
          key={year}
          align="right"
          className="whitespace-nowrap px-1.5 py-2"
        >
          <AnnualCellPopover
            instrumentId={instrument.id}
            instrumentName={instrument.name}
            year={year}
            cell={getCellForYear(row, year)}
            onSave={onSaveCell}
            onDelete={onDeleteCell}
          />
        </DataTableCell>
      ))}

      <DataTableCell
        align="right"
        className={cn(
          "whitespace-nowrap border-l border-border bg-surface-subtle/20 px-3 py-3.5 text-[13px] font-semibold tabular-nums",
          getReturnToneClass(summary.cagrBps),
        )}
      >
        {formatBpsToPercent(summary.cagrBps, { showSign: true })}
      </DataTableCell>

      <DataTableCell
        align="right"
        title={
          summary.bestYear !== null
            ? `Mejor año: ${summary.bestYear.year}`
            : undefined
        }
        className={cn(
          "whitespace-nowrap bg-surface-subtle/20 px-3 py-3.5 text-[13px] font-medium tabular-nums",
          getReturnToneClass(summary.bestYear?.returnBps ?? null),
        )}
      >
        {formatBpsToPercent(summary.bestYear?.returnBps ?? null, {
          showSign: true,
        })}
      </DataTableCell>

      <DataTableCell
        align="right"
        title={
          summary.worstYear !== null
            ? `Peor año: ${summary.worstYear.year}`
            : undefined
        }
        className={cn(
          "whitespace-nowrap bg-surface-subtle/20 px-3 py-3.5 text-[13px] font-medium tabular-nums",
          getReturnToneClass(summary.worstYear?.returnBps ?? null),
        )}
      >
        {formatBpsToPercent(summary.worstYear?.returnBps ?? null, {
          showSign: true,
        })}
      </DataTableCell>

      <DataTableCell
        align="right"
        className={cn(
          "whitespace-nowrap bg-surface-subtle/20 px-3 py-3.5 text-[13px] font-semibold tabular-nums",
          summary.positiveYearsRatio === null
            ? "text-ink-muted"
            : "text-ink-primary",
        )}
      >
        {positiveYearsText}
      </DataTableCell>

      <DataTableCell align="right" className="whitespace-nowrap px-3 py-2">
        <ComparisonRowActionsMenu
          instrument={instrument}
          detailPath={detailPath}
          viewDetailLabel={viewDetailLabel}
          editMetadataLabel={editMetadataLabel}
          deleteLabel={deleteLabel}
          canCopy={canCopy}
          onViewDetail={onViewDetail}
          onCopyToAnalysis={onCopyToAnalysis}
          onEditMetadata={onEditMetadata}
          onEditAnnualReturns={onEditAnnualReturns}
          onEditMonthlyReturns={onEditMonthlyReturns}
          onImportCsv={onImportCsv}
          onImportYahoo={onImportYahoo}
          onDeleteInstrument={onDeleteInstrument}
        />
      </DataTableCell>
    </DataTableRow>
  );
}
