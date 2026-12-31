import {
  ArrowRightLeft,
  CloudDownload,
  MoreHorizontal,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { Link } from "react-router-dom";
import type { ListCatalogOptionsResponseDto } from "@/shared/contracts/catalog-options.contract";
import type { WatchlistInstrumentDto } from "@/shared/contracts/watchlist.contract";
import { getInstrumentBadgeLabel } from "@/ui/components/domain/historical/historical-utils";
import { SectionHelpLink } from "@/ui/components/SectionHelpLink";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/ui/components/ui/dropdown-menu";
import { Skeleton } from "@/ui/components/ui/skeleton";

function buildHeaderSubtitle(instrument: WatchlistInstrumentDto): string {
  const parts: string[] = [];
  if (instrument.isin !== null) {
    parts.push(instrument.isin);
  } else if (instrument.ticker !== null) {
    parts.push(instrument.ticker);
  }
  if (instrument.yahooTicker !== null) {
    parts.push(instrument.yahooTicker);
  }
  parts.push("EUR (Acumulación)");
  if (instrument.morningstarId !== null) {
    parts.push(`Morningstar: ${instrument.morningstarId}`);
  }
  return parts.join(" · ");
}

export interface WatchlistDetailHeaderProps {
  instrument: WatchlistInstrumentDto | null;
  catalogOptions?: ListCatalogOptionsResponseDto | undefined;
  isInitialLoading: boolean;
  canCopyToAnalysis: boolean;
  onCopyToAnalysis: () => void;
  onEnrichFromYahoo: () => void;
  onEditForm: () => void;
  onEditHistory: () => void;
  onImportCsv: () => void;
  onImportYahoo: () => void;
  onRequestDelete: () => void;
}

export function WatchlistDetailHeader({
  instrument,
  catalogOptions,
  isInitialLoading,
  canCopyToAnalysis,
  onCopyToAnalysis,
  onEnrichFromYahoo,
  onEditForm,
  onEditHistory,
  onImportCsv,
  onImportYahoo,
  onRequestDelete,
}: WatchlistDetailHeaderProps) {
  const canEnrichFromYahoo =
    instrument !== null && instrument.yahooTicker !== null;
  return (
    <header className="flex flex-wrap items-start justify-between gap-4">
      {isInitialLoading || instrument === null ? (
        <div className="space-y-2">
          <Skeleton className="h-8 w-80" />
          <Skeleton className="h-4 w-64" />
        </div>
      ) : (
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-2xl font-semibold tracking-tight text-ink-primary">
              {instrument.name}
            </h1>
            <SectionHelpLink sectionId="watchlist" />
            <Badge variant={instrument.isBenchmark ? "brand" : "neutral"}>
              {getInstrumentBadgeLabel(instrument, catalogOptions)}
            </Badge>
            {instrument.inPortfolio &&
              (instrument.matchedVehicleId !== null ? (
                <Link
                  to={`/portfolio/${instrument.matchedVehicleId}`}
                  title={
                    instrument.matchedVehicleName !== null
                      ? `Ver en Cartera: ${instrument.matchedVehicleName}`
                      : "Ver vehículo en Cartera"
                  }
                  className="rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40"
                >
                  <Badge variant="positive">En cartera</Badge>
                </Link>
              ) : (
                <Badge variant="positive">En cartera</Badge>
              ))}
          </div>

          <p className="text-[13px] text-ink-secondary">
            {buildHeaderSubtitle(instrument)}
          </p>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {canCopyToAnalysis && (
          <Button
            type="button"
            variant="secondary"
            onClick={onCopyToAnalysis}
          >
            <ArrowRightLeft className="h-4 w-4" />
            Copiar a Análisis
          </Button>
        )}

        <Button
          type="button"
          variant="secondary"
          disabled={!canEnrichFromYahoo}
          title={
            canEnrichFromYahoo
              ? "Completar metadatos de la ficha desde Yahoo Finance"
              : "Añade primero un ticker de Yahoo en «Editar ficha»"
          }
          onClick={onEnrichFromYahoo}
        >
          <Sparkles className="h-4 w-4" />
          Completar desde Yahoo
        </Button>

        <Button
          type="button"
          variant="secondary"
          disabled={instrument === null}
          onClick={onEditForm}
        >
          Editar ficha
        </Button>

        <Button
          type="button"
          variant="secondary"
          disabled={instrument === null}
          onClick={onEditHistory}
        >
          Editar históricos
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

        {instrument !== null && !instrument.isBenchmark && (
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
              <DropdownMenuItem
                variant="destructive"
                onSelect={onRequestDelete}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Eliminar de Watchlist
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </header>
  );
}
