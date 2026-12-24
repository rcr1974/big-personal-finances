import {
  ArrowRightLeft,
  CalendarRange,
  CloudDownload,
  ExternalLink,
  MoreHorizontal,
  Pencil,
  Plus,
  SearchX,
  SlidersHorizontal,
  Trash2,
  Upload,
} from "lucide-react";
import { useMemo } from "react";
import { Link } from "react-router-dom";
import type { InstrumentAnnualCellDto } from "@/shared/contracts/instruments.contract";
import { formatBpsToPercent, formatRatioToPercent } from "@/shared/formatters";
import {
  DataTable,
  DataTableBody,
  DataTableCard,
  DataTableCell,
  DataTableHead,
  DataTableHeader,
  DataTableRow,
} from "@/ui/components/DataTableCard";
import { EmptyState } from "@/ui/components/EmptyState";
import { AnnualCellPopover } from "@/ui/components/domain/historical/AnnualCellPopover";
import {
  getInstrumentBadgeLabel,
  getInstrumentIdentifierText,
  getReturnToneClass,
  type HistoricalComparisonRowLike,
  type HistoricalInstrumentLike,
} from "@/ui/components/domain/historical/historical-utils";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/ui/components/ui/dropdown-menu";
import { cn } from "@/ui/lib/utils";

const MAX_VISIBLE_ROW_TAGS = 4;

export interface ComparisonExcelTableProps<
  TInstrument extends HistoricalInstrumentLike = HistoricalInstrumentLike,
> {
  years: readonly number[];
  rows: readonly HistoricalComparisonRowLike<TInstrument>[];
  isLoading: boolean;
  title?: string;
  subtitle?: string;
  searchQuery?: string;
  hasActiveFilters?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyActionLabel?: string;
  onClearSearch?: () => void;
  getInstrumentDetailPath?: (instrument: TInstrument) => string | null;
  onAddYear: () => void;
  onSaveCell: (
    instrumentId: string,
    year: number,
    returnBps: number,
  ) => Promise<void> | void;
  onDeleteCell: (instrumentId: string, year: number) => Promise<void> | void;
  onEditAnnualReturns: (instrument: TInstrument) => void;
  onEditMonthlyReturns?: (instrument: TInstrument) => void;
  onImportCsv?: (instrument: TInstrument) => void;
  onImportYahoo?: (instrument: TInstrument) => void;
  onViewDetail?: (instrument: TInstrument) => void;
  viewDetailLabel?: string;
  onCopyToAnalysis?: (instrument: TInstrument) => void;
  canCopyToAnalysis?: (instrument: TInstrument) => boolean;
  onEditMetadata: (instrument: TInstrument) => void;
  editMetadataLabel?: string;
  onDeleteInstrument: (instrument: TInstrument) => void;
  deleteLabel?: string;
  onSelectTag?: (tag: string) => void;
}

function getCellForYear<TInstrument extends HistoricalInstrumentLike>(
  row: HistoricalComparisonRowLike<TInstrument>,
  year: number,
): InstrumentAnnualCellDto {
  const existing = row.cellsByYear[String(year)];
  if (existing !== undefined) {
    return existing;
  }
  return {
    year,
    returnBps: null,
    origin: "missing",
    source: null,
  };
}

export function ComparisonExcelTable<
  TInstrument extends HistoricalInstrumentLike = HistoricalInstrumentLike,
>({
  years,
  rows,
  isLoading,
  title = "Rentabilidades anuales por instrumento",
  subtitle = "Haz clic en cualquier celda de año para editar · Clic en el nombre para ver el detalle mensual",
  searchQuery = "",
  hasActiveFilters = false,
  emptyTitle,
  emptyDescription,
  emptyActionLabel = "Limpiar búsqueda",
  onClearSearch,
  getInstrumentDetailPath,
  onAddYear,
  onSaveCell,
  onDeleteCell,
  onEditAnnualReturns,
  onEditMonthlyReturns,
  onImportCsv,
  onImportYahoo,
  onViewDetail,
  viewDetailLabel = "Ver detalle mensual",
  onCopyToAnalysis,
  canCopyToAnalysis = (inst) => !inst.isBenchmark && inst.type !== "index",
  onEditMetadata,
  editMetadataLabel = "Editar metadatos",
  onDeleteInstrument,
  deleteLabel = "Eliminar",
  onSelectTag,
}: ComparisonExcelTableProps<TInstrument>) {
  const yearsDescending = useMemo(() => [...years].reverse(), [years]);
  const hasSearchFilter = searchQuery.trim().length > 0;
  const showEmptyFiltered =
    !isLoading && rows.length === 0 && (hasSearchFilter || hasActiveFilters);

  const resolvedEmptyTitle =
    emptyTitle ??
    (hasSearchFilter
      ? `Sin coincidencias para «${searchQuery.trim()}»`
      : "Sin instrumentos para los filtros aplicados");
  const resolvedEmptyDescription =
    emptyDescription ??
    "Prueba con otro nombre, ISIN o ticker, o limpia los filtros para ver todos los instrumentos.";

  return (
    <DataTableCard
      title={title}
      subtitle={subtitle}
      headerRight={
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={onAddYear}
        >
          <Plus className="h-3.5 w-3.5" />
          Añadir año
        </Button>
      }
      isLoading={isLoading}
      skeletonRows={5}
      skeletonColumns={7}
      isEmpty={showEmptyFiltered}
      emptyState={
        <EmptyState
          icon={<SearchX className="h-5 w-5" />}
          title={resolvedEmptyTitle}
          description={resolvedEmptyDescription}
          {...(onClearSearch !== undefined
            ? {
                action: {
                  label: emptyActionLabel,
                  onClick: onClearSearch,
                },
              }
            : {})}
        />
      }
    >
      <DataTable>
        <DataTableHeader>
          <tr>
            <DataTableHead className="sticky left-0 z-20 min-w-[260px] bg-surface-subtle shadow-[1px_0_0_var(--color-border)]">
              Instrumento
            </DataTableHead>
            {yearsDescending.map((year) => (
              <DataTableHead
                key={year}
                align="right"
                className="px-3 tabular-nums"
              >
                {year}
              </DataTableHead>
            ))}
            <DataTableHead
              align="right"
              className="border-l border-border bg-surface-subtle/70 px-3"
            >
              CAGR
            </DataTableHead>
            <DataTableHead align="right" className="bg-surface-subtle/70 px-3">
              Mejor año
            </DataTableHead>
            <DataTableHead align="right" className="bg-surface-subtle/70 px-3">
              Peor año
            </DataTableHead>
            <DataTableHead align="right" className="bg-surface-subtle/70 px-3">
              % Años +
            </DataTableHead>
            <DataTableHead align="right" className="relative w-[84px] px-3">
              <span className="sr-only">Acciones</span>
            </DataTableHead>
          </tr>
        </DataTableHeader>

        <DataTableBody>
          {rows.map((row) => {
            const { instrument, summary } = row;
            const positiveYearsText =
              summary.positiveYearsRatio !== null
                ? formatRatioToPercent(summary.positiveYearsRatio, {
                    decimals: 1,
                  })
                : "N/D";

            const detailPath = getInstrumentDetailPath?.(instrument) ?? null;
            const identifierText = getInstrumentIdentifierText(instrument);
            const hasTer =
              instrument.terBps !== undefined && instrument.terBps !== null;
            const tags = instrument.tags ?? [];
            const visibleTags = tags.slice(0, MAX_VISIBLE_ROW_TAGS);
            const hiddenTagsCount = Math.max(
              0,
              tags.length - visibleTags.length,
            );
            const showMetaBadges =
              instrument.inPortfolio === true || hasTer || visibleTags.length > 0;
            const hasLinkedVehicleSubtitle =
              instrument.linkedVehicleName !== undefined &&
              instrument.linkedVehicleName !== null;

            return (
              <DataTableRow key={instrument.id} className="group">
                <DataTableCell className="sticky left-0 z-10 min-w-[260px] max-w-[300px] bg-surface py-3.5 shadow-[1px_0_0_var(--color-border)] transition-colors duration-150 group-hover:bg-surface-hover">
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 space-y-0.5">
                        {detailPath !== null ? (
                          <Link
                            to={detailPath}
                            className={cn(
                              "block text-[13px] font-semibold leading-5 transition-colors hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40 rounded-xs",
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
                              instrument.isBenchmark
                                ? "text-brand"
                                : "text-ink-primary",
                            )}
                          >
                            {instrument.name}
                          </span>
                        )}
                        {(identifierText !== null || hasLinkedVehicleSubtitle) && (
                          <p className="truncate text-[11px] text-ink-muted">
                            {identifierText}
                            {identifierText !== null && hasLinkedVehicleSubtitle
                              ? " · "
                              : ""}
                            {hasLinkedVehicleSubtitle
                              ? `Cartera: ${instrument.linkedVehicleName}`
                              : ""}
                          </p>
                        )}
                      </div>
                      <Badge
                        variant={instrument.isBenchmark ? "brand" : "neutral"}
                        className="mt-0.5 shrink-0"
                      >
                        {getInstrumentBadgeLabel(instrument)}
                      </Badge>
                    </div>

                    {showMetaBadges && (
                      <div className="flex flex-wrap items-center gap-1">
                        {instrument.inPortfolio === true && (
                          <Badge
                            variant="positive"
                            title={
                              instrument.matchedVehicleName !== undefined &&
                              instrument.matchedVehicleName !== null
                                ? `En cartera: ${instrument.matchedVehicleName}`
                                : "Presente en tu Cartera"
                            }
                            className="text-[10px]"
                          >
                            En cartera
                          </Badge>
                        )}
                        {hasTer && (
                          <Badge
                            variant="neutral"
                            className="text-[10px] tabular-nums"
                          >
                            TER{" "}
                            {formatBpsToPercent(instrument.terBps ?? null, {
                              showSign: false,
                            })}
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
                          <span className="inline-flex items-center rounded-sm bg-surface-subtle px-1.5 py-0.5 text-[10px] font-medium text-ink-muted tabular-nums">
                            +{hiddenTagsCount}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </DataTableCell>

                {yearsDescending.map((year) => {
                  const cell = getCellForYear(row, year);
                  return (
                    <DataTableCell
                      key={year}
                      align="right"
                      className="whitespace-nowrap px-1.5 py-2"
                    >
                      <AnnualCellPopover
                        instrumentId={instrument.id}
                        instrumentName={instrument.name}
                        year={year}
                        cell={cell}
                        onSave={onSaveCell}
                        onDelete={onDeleteCell}
                      />
                    </DataTableCell>
                  );
                })}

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

                <DataTableCell
                  align="right"
                  className="whitespace-nowrap px-3 py-2"
                >
                  <div className="inline-flex items-center justify-end gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-ink-muted hover:text-ink-primary"
                      aria-label={`Editar anuales de ${instrument.name}`}
                      title="Editar anuales"
                      onClick={() => onEditAnnualReturns(instrument)}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>

                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-ink-muted hover:text-ink-primary"
                          aria-label={`Acciones para ${instrument.name}`}
                        >
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        {onViewDetail !== undefined ? (
                          <DropdownMenuItem
                            onSelect={() => onViewDetail(instrument)}
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            {viewDetailLabel}
                          </DropdownMenuItem>
                        ) : detailPath !== null ? (
                          <DropdownMenuItem asChild>
                            <Link to={detailPath}>
                              <ExternalLink className="h-3.5 w-3.5" />
                              {viewDetailLabel}
                            </Link>
                          </DropdownMenuItem>
                        ) : null}
                        {onCopyToAnalysis !== undefined &&
                          canCopyToAnalysis(instrument) && (
                            <DropdownMenuItem
                              onSelect={() => onCopyToAnalysis(instrument)}
                            >
                              <ArrowRightLeft className="h-3.5 w-3.5" />
                              Copiar histórico a Análisis
                            </DropdownMenuItem>
                          )}
                        <DropdownMenuItem
                          onSelect={() => onEditMetadata(instrument)}
                        >
                          <SlidersHorizontal className="h-3.5 w-3.5" />
                          {editMetadataLabel}
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onSelect={() => onEditAnnualReturns(instrument)}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Editar anuales
                        </DropdownMenuItem>
                        {onEditMonthlyReturns !== undefined && (
                          <DropdownMenuItem
                            onSelect={() => onEditMonthlyReturns(instrument)}
                          >
                            <CalendarRange className="h-3.5 w-3.5" />
                            Editar mensuales
                          </DropdownMenuItem>
                        )}
                        {onImportCsv !== undefined && (
                          <DropdownMenuItem
                            onSelect={() => onImportCsv(instrument)}
                          >
                            <Upload className="h-3.5 w-3.5" />
                            Importar CSV
                          </DropdownMenuItem>
                        )}
                        {onImportYahoo !== undefined && (
                          <DropdownMenuItem
                            onSelect={() => onImportYahoo(instrument)}
                          >
                            <CloudDownload className="h-3.5 w-3.5" />
                            Importar Yahoo
                          </DropdownMenuItem>
                        )}
                        {!instrument.isBenchmark && (
                          <>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              variant="destructive"
                              onSelect={() => onDeleteInstrument(instrument)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              {deleteLabel}
                            </DropdownMenuItem>
                          </>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </DataTableCell>
              </DataTableRow>
            );
          })}
        </DataTableBody>
      </DataTable>
    </DataTableCard>
  );
}
