import {
  ArrowUpRight,
  CloudDownload,
  MoreHorizontal,
  SlidersHorizontal,
  Trash2,
  Upload,
} from "lucide-react";
import { Link } from "react-router-dom";
import type { ListCatalogOptionsResponseDto } from "@/shared/contracts/catalog-options.contract";
import type { AnalysisInstrumentDto } from "@/shared/contracts/instruments.contract";
import { getInstrumentBadgeLabel } from "@/ui/components/domain/historical/historical-utils";
import { SectionHelpLink } from "@/ui/components/SectionHelpLink";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/ui/components/ui/dropdown-menu";
import { Skeleton } from "@/ui/components/ui/skeleton";

export interface InstrumentDetailHeaderProps {
  instrument: AnalysisInstrumentDto | null;
  catalogOptions?: ListCatalogOptionsResponseDto | undefined;
  isInitialLoading: boolean;
  onEditAnnual: () => void;
  onEditMonthly: () => void;
  onImportCsv: () => void;
  onImportYahoo: () => void;
  onEditMetadata: () => void;
  onRequestDelete: () => void;
}

export function InstrumentDetailHeader({
  instrument,
  catalogOptions,
  isInitialLoading,
  onEditAnnual,
  onEditMonthly,
  onImportCsv,
  onImportYahoo,
  onEditMetadata,
  onRequestDelete,
}: InstrumentDetailHeaderProps) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-4">
      {isInitialLoading || instrument === null ? (
        <div className="space-y-2">
          <Skeleton className="h-8 w-80" />
          <Skeleton className="h-4 w-64" />
        </div>
      ) : (
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-2xl font-semibold tracking-tight text-ink-primary">
              {instrument.name}
            </h1>
            <SectionHelpLink sectionId="analysis" />
            <Badge variant={instrument.isBenchmark ? "brand" : "neutral"}>
              {getInstrumentBadgeLabel(instrument, catalogOptions)}
            </Badge>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 text-[13px] text-ink-secondary">
            <span>
              {instrument.isinOrTicker !== null
                ? `${instrument.isinOrTicker} · `
                : ""}
              EUR (Acumulación)
            </span>

            {instrument.yahooTicker !== null && (
              <span className="rounded-sm bg-surface-subtle px-1.5 py-0.5 font-mono text-xs text-ink-secondary">
                Yahoo: {instrument.yahooTicker}
              </span>
            )}

            {instrument.linkedVehicleId !== null && (
              <Link
                to={`/portfolio/${instrument.linkedVehicleId}`}
                className="inline-flex items-center gap-1 rounded-full bg-brand-soft px-2.5 py-0.5 text-xs font-medium text-brand transition-colors hover:bg-action-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40"
              >
                <span>Vinculado en Cartera</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            )}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="secondary"
          disabled={instrument === null}
          onClick={onEditAnnual}
        >
          Editar anuales
        </Button>
        <Button
          type="button"
          variant="secondary"
          disabled={instrument === null}
          onClick={onEditMonthly}
        >
          Editar mensuales
        </Button>
        <Button
          type="button"
          variant="secondary"
          disabled={instrument === null}
          onClick={onImportCsv}
        >
          <Upload className="h-4 w-4" />
          Importar CSV
        </Button>
        <Button
          type="button"
          disabled={instrument === null}
          onClick={onImportYahoo}
        >
          <CloudDownload className="h-4 w-4" />
          Importar Yahoo
        </Button>

        {instrument !== null && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="secondary"
                size="icon"
                aria-label={`Más acciones para ${instrument.name}`}
              >
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={onEditMetadata}>
                <SlidersHorizontal className="h-3.5 w-3.5" />
                Editar metadatos
              </DropdownMenuItem>
              {!instrument.isBenchmark && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    variant="destructive"
                    onSelect={onRequestDelete}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Eliminar instrumento
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </header>
  );
}
