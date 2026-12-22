import {
  CalendarRange,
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
import type {
  AnalysisInstrumentDto,
  InstrumentAnnualCellDto,
  InstrumentComparisonRowDto,
} from "@/shared/contracts/instruments.contract";
import {
  formatBpsToPercent,
  formatRatioToPercent,
} from "@/shared/formatters";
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
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/ui/components/ui/dropdown-menu";
import { AnnualCellPopover } from "@/ui/features/analysis/AnnualCellPopover";
import {
  getInstrumentBadgeLabel,
  getReturnToneClass,
} from "@/ui/features/analysis/utils";
import { cn } from "@/ui/lib/utils";

export interface ComparisonExcelTableProps {
  years: readonly number[];
  rows: readonly InstrumentComparisonRowDto[];
  isLoading: boolean;
  searchQuery?: string;
  onClearSearch?: () => void;
  onAddYear: () => void;
  onSaveCell: (
    instrumentId: string,
    year: number,
    returnBps: number,
  ) => Promise<void> | void;
  onDeleteCell: (instrumentId: string, year: number) => Promise<void> | void;
  onEditAnnualReturns: (instrument: AnalysisInstrumentDto) => void;
  onEditMonthlyReturns: (instrument: AnalysisInstrumentDto) => void;
  onImportCsv: (instrument: AnalysisInstrumentDto) => void;
  onViewDetail?: (instrument: AnalysisInstrumentDto) => void;
  onEditMetadata: (instrument: AnalysisInstrumentDto) => void;
  onDeleteInstrument: (instrument: AnalysisInstrumentDto) => void;
}

function getCellForYear(
  row: InstrumentComparisonRowDto,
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

export function ComparisonExcelTable({
  years,
  rows,
  isLoading,
  searchQuery = "",
  onClearSearch,
  onAddYear,
  onSaveCell,
  onDeleteCell,
  onEditAnnualReturns,
  onEditMonthlyReturns,
  onImportCsv,
  onViewDetail,
  onEditMetadata,
  onDeleteInstrument,
}: ComparisonExcelTableProps) {
  const yearsDescending = useMemo(() => [...years].reverse(), [years]);
  const hasSearchFilter = searchQuery.trim().length > 0;

  return (
    <DataTableCard
      title="Rentabilidades anuales por instrumento"
      subtitle="Haz clic en cualquier celda de año para editar · Clic en el nombre para ver el detalle mensual"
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
      isEmpty={!isLoading && rows.length === 0 && hasSearchFilter}
      emptyState={
        <EmptyState
          icon={<SearchX className="h-5 w-5" />}
          title={`Sin coincidencias para «${searchQuery.trim()}»`}
          description="Prueba con otro nombre, ISIN o ticker, o limpia el buscador para ver todos los instrumentos."
          {...(onClearSearch !== undefined
            ? {
                action: {
                  label: "Limpiar búsqueda",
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
            <DataTableHead className="sticky left-0 z-20 min-w-[240px] bg-surface-subtle shadow-[1px_0_0_var(--color-border)]">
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
            <DataTableHead align="right" className="w-[84px] px-3">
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

            return (
              <DataTableRow key={instrument.id} className="group">
                <DataTableCell className="sticky left-0 z-10 min-w-[240px] max-w-[280px] bg-surface py-3.5 shadow-[1px_0_0_var(--color-border)] transition-colors duration-150 group-hover:bg-surface-hover">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-0.5">
                      <Link
                        to={`/analysis/${instrument.id}`}
                        className={cn(
                          "block text-[13px] font-semibold leading-5 transition-colors hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40 rounded-xs",
                          instrument.isBenchmark
                            ? "text-brand"
                            : "text-ink-primary hover:text-brand",
                        )}
                      >
                        {instrument.name}
                      </Link>
                      {(instrument.isinOrTicker !== null ||
                        instrument.linkedVehicleName !== null) && (
                        <p className="truncate text-[11px] text-ink-muted">
                          {instrument.isinOrTicker}
                          {instrument.isinOrTicker !== null &&
                          instrument.linkedVehicleName !== null
                            ? " · "
                            : ""}
                          {instrument.linkedVehicleName !== null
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

                <DataTableCell align="right" className="whitespace-nowrap px-3 py-2">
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
                            Ver detalle mensual
                          </DropdownMenuItem>
                        ) : (
                          <DropdownMenuItem asChild>
                            <Link to={`/analysis/${instrument.id}`}>
                              <ExternalLink className="h-3.5 w-3.5" />
                              Ver detalle mensual
                            </Link>
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuItem
                          onSelect={() => onEditAnnualReturns(instrument)}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Editar anuales
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onSelect={() => onEditMonthlyReturns(instrument)}
                        >
                          <CalendarRange className="h-3.5 w-3.5" />
                          Editar mensuales
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onSelect={() => onImportCsv(instrument)}
                        >
                          <Upload className="h-3.5 w-3.5" />
                          Importar CSV
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          onSelect={() => onEditMetadata(instrument)}
                        >
                          <SlidersHorizontal className="h-3.5 w-3.5" />
                          Editar metadatos
                        </DropdownMenuItem>
                        {!instrument.isBenchmark && (
                          <>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              variant="destructive"
                              onSelect={() => onDeleteInstrument(instrument)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Eliminar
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
