import { Plus, SearchX } from "lucide-react";
import { useMemo } from "react";
import type { ListCatalogOptionsResponseDto } from "@/shared/contracts/catalog-options.contract";
import {
  DataTable,
  DataTableBody,
  DataTableCard,
  DataTableHead,
  DataTableHeader,
} from "@/ui/components/DataTableCard";
import { EmptyState } from "@/ui/components/EmptyState";
import { ComparisonExcelRow } from "@/ui/components/domain/historical/ComparisonExcelRow";
import type {
  HistoricalComparisonRowLike,
  HistoricalInstrumentLike,
} from "@/ui/components/domain/historical/historical-utils";
import { Button } from "@/ui/components/ui/button";

export interface ComparisonExcelTableProps<
  TInstrument extends HistoricalInstrumentLike = HistoricalInstrumentLike,
> {
  years: readonly number[];
  rows: readonly HistoricalComparisonRowLike<TInstrument>[];
  catalogOptions?: ListCatalogOptionsResponseDto | undefined;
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

export function ComparisonExcelTable<
  TInstrument extends HistoricalInstrumentLike = HistoricalInstrumentLike,
>({
  years,
  rows,
  catalogOptions,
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
          {rows.map((row) => (
            <ComparisonExcelRow
              key={row.instrument.id}
              row={row}
              catalogOptions={catalogOptions}
              yearsDescending={yearsDescending}
              detailPath={getInstrumentDetailPath?.(row.instrument) ?? null}
              viewDetailLabel={viewDetailLabel}
              editMetadataLabel={editMetadataLabel}
              deleteLabel={deleteLabel}
              canCopy={canCopyToAnalysis(row.instrument)}
              onSaveCell={onSaveCell}
              onDeleteCell={onDeleteCell}
              onEditAnnualReturns={onEditAnnualReturns}
              onEditMonthlyReturns={onEditMonthlyReturns}
              onImportCsv={onImportCsv}
              onImportYahoo={onImportYahoo}
              onViewDetail={onViewDetail}
              onCopyToAnalysis={onCopyToAnalysis}
              onEditMetadata={onEditMetadata}
              onDeleteInstrument={onDeleteInstrument}
              onSelectTag={onSelectTag}
            />
          ))}
        </DataTableBody>
      </DataTable>
    </DataTableCard>
  );
}
