import {
  ArrowRightLeft,
  CalendarRange,
  CloudDownload,
  ExternalLink,
  MoreHorizontal,
  Pencil,
  SlidersHorizontal,
  Trash2,
  Upload,
} from "lucide-react";
import { Link } from "react-router-dom";
import type { HistoricalInstrumentLike } from "@/ui/components/domain/historical/historical-utils";
import { Button } from "@/ui/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/ui/components/ui/dropdown-menu";

export interface ComparisonRowActionsMenuProps<
  TInstrument extends HistoricalInstrumentLike,
> {
  instrument: TInstrument;
  detailPath: string | null;
  viewDetailLabel: string;
  editMetadataLabel: string;
  deleteLabel: string;
  canCopy: boolean;
  onViewDetail?: ((instrument: TInstrument) => void) | undefined;
  onCopyToAnalysis?: ((instrument: TInstrument) => void) | undefined;
  onEditMetadata: (instrument: TInstrument) => void;
  onEditAnnualReturns: (instrument: TInstrument) => void;
  onEditMonthlyReturns?: ((instrument: TInstrument) => void) | undefined;
  onImportCsv?: ((instrument: TInstrument) => void) | undefined;
  onImportYahoo?: ((instrument: TInstrument) => void) | undefined;
  onDeleteInstrument: (instrument: TInstrument) => void;
}

export function ComparisonRowActionsMenu<
  TInstrument extends HistoricalInstrumentLike,
>({
  instrument,
  detailPath,
  viewDetailLabel,
  editMetadataLabel,
  deleteLabel,
  canCopy,
  onViewDetail,
  onCopyToAnalysis,
  onEditMetadata,
  onEditAnnualReturns,
  onEditMonthlyReturns,
  onImportCsv,
  onImportYahoo,
  onDeleteInstrument,
}: ComparisonRowActionsMenuProps<TInstrument>) {
  return (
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
            <DropdownMenuItem onSelect={() => onViewDetail(instrument)}>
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
          {onCopyToAnalysis !== undefined && canCopy && (
            <DropdownMenuItem onSelect={() => onCopyToAnalysis(instrument)}>
              <ArrowRightLeft className="h-3.5 w-3.5" />
              Copiar histórico a Análisis
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onSelect={() => onEditMetadata(instrument)}>
            <SlidersHorizontal className="h-3.5 w-3.5" />
            {editMetadataLabel}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => onEditAnnualReturns(instrument)}>
            <Pencil className="h-3.5 w-3.5" />
            Editar anuales
          </DropdownMenuItem>
          {onEditMonthlyReturns !== undefined && (
            <DropdownMenuItem onSelect={() => onEditMonthlyReturns(instrument)}>
              <CalendarRange className="h-3.5 w-3.5" />
              Editar mensuales
            </DropdownMenuItem>
          )}
          {onImportCsv !== undefined && (
            <DropdownMenuItem onSelect={() => onImportCsv(instrument)}>
              <Upload className="h-3.5 w-3.5" />
              Importar CSV
            </DropdownMenuItem>
          )}
          {onImportYahoo !== undefined && (
            <DropdownMenuItem onSelect={() => onImportYahoo(instrument)}>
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
  );
}
