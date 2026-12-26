import { ArrowUpRight } from "lucide-react";
import {
  isSafeHttpsUrl,
  type WatchlistInstrumentDto,
} from "@/shared/contracts/watchlist.contract";
import { formatAumMillions, formatBpsToPercent } from "@/shared/formatters";
import { Skeleton } from "@/ui/components/ui/skeleton";

export interface WatchlistDossierCardProps {
  instrument: WatchlistInstrumentDto | null;
  isLoading?: boolean;
}

function resolveBenchmarkText(instrument: WatchlistInstrumentDto): string {
  if (
    instrument.benchmarkInstrumentName !== null &&
    instrument.benchmarkLabel !== null
  ) {
    return `${instrument.benchmarkInstrumentName} · ${instrument.benchmarkLabel}`;
  }
  return (
    instrument.benchmarkInstrumentName ?? instrument.benchmarkLabel ?? "—"
  );
}

function WatchlistDossierSkeleton() {
  return (
    <section
      role="status"
      aria-label="Cargando ficha del instrumento"
      className="space-y-5 rounded-card border border-border bg-surface p-6 shadow-card"
    >
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        {Array.from({ length: 10 }, (_, index) => (
          <div key={`meta-sk-${index}`} className="space-y-1.5">
            <Skeleton className="h-3 w-16" />
            <Skeleton className="h-4 w-24" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-5 border-t border-border pt-4 lg:grid-cols-2">
        <div className="space-y-2">
          <Skeleton className="h-3.5 w-24" />
          <Skeleton className="h-12 w-full" />
        </div>
        <div className="space-y-2">
          <Skeleton className="h-3.5 w-28" />
          <Skeleton className="h-12 w-full" />
        </div>
      </div>
      <div className="grid grid-cols-1 gap-4 border-t border-border pt-4 lg:grid-cols-2">
        <div className="flex gap-2">
          <Skeleton className="h-6 w-20 rounded-full" />
          <Skeleton className="h-6 w-16 rounded-full" />
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-6 w-24 rounded-full" />
          <Skeleton className="h-6 w-20 rounded-full" />
        </div>
      </div>
    </section>
  );
}

function WatchlistDossierMetadataGrid({
  instrument,
}: {
  readonly instrument: WatchlistInstrumentDto;
}) {
  const terDisplay =
    instrument.terBps !== null
      ? formatBpsToPercent(instrument.terBps, { showSign: false })
      : "—";
  const aumDisplay =
    instrument.aumMillions !== null
      ? formatAumMillions(instrument.aumMillions, instrument.aumCurrency)
      : "—";
  const dividendYieldDisplay =
    instrument.dividendYieldBps !== null
      ? formatBpsToPercent(instrument.dividendYieldBps, { showSign: false })
      : "—";

  return (
    <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
      <div className="min-w-0">
        <dt className="text-[11px] font-medium text-ink-muted">ISIN</dt>
        <dd className="mt-1 truncate font-mono text-[13px] font-medium text-ink-primary">
          {instrument.isin ?? "—"}
        </dd>
      </div>

      <div className="min-w-0">
        <dt className="text-[11px] font-medium text-ink-muted">Ticker Yahoo</dt>
        <dd className="mt-1 truncate font-mono text-[13px] font-medium text-ink-primary">
          {instrument.yahooTicker ?? "—"}
        </dd>
      </div>

      <div className="min-w-0">
        <dt className="text-[11px] font-medium text-ink-muted">Ticker</dt>
        <dd className="mt-1 truncate font-mono text-[13px] font-medium text-ink-primary">
          {instrument.ticker ?? "—"}
        </dd>
      </div>

      <div className="min-w-0">
        <dt className="text-[11px] font-medium text-ink-muted">
          Morningstar ID
        </dt>
        <dd className="mt-1 truncate font-mono text-[13px] font-medium text-ink-primary">
          {instrument.morningstarId ?? "—"}
        </dd>
      </div>

      <div className="min-w-0">
        <dt className="text-[11px] font-medium text-ink-muted">Gestora</dt>
        <dd className="mt-1 truncate text-[13px] font-medium text-ink-primary">
          {instrument.assetManager ?? "—"}
        </dd>
      </div>

      <div className="min-w-0">
        <dt className="text-[11px] font-medium text-ink-muted">Categoría</dt>
        <dd className="mt-1 truncate text-[13px] font-medium text-ink-primary">
          {instrument.category ?? "—"}
        </dd>
      </div>

      <div className="min-w-0">
        <dt className="text-[11px] font-medium text-ink-muted">TER anual</dt>
        <dd className="mt-1 text-[13px] font-semibold tabular-nums text-ink-primary">
          {terDisplay}
        </dd>
      </div>

      <div className="min-w-0">
        <dt className="text-[11px] font-medium text-ink-muted">
          Patrimonio (AUM)
        </dt>
        <dd className="mt-1 truncate text-[13px] font-semibold tabular-nums text-ink-primary">
          {aumDisplay}
        </dd>
      </div>

      <div className="min-w-0">
        <dt className="text-[11px] font-medium text-ink-muted">
          Rentabilidad por dividendo
        </dt>
        <dd className="mt-1 text-[13px] font-semibold tabular-nums text-ink-primary">
          {dividendYieldDisplay}
        </dd>
      </div>

      <div className="min-w-0">
        <dt className="text-[11px] font-medium text-ink-muted">Benchmark</dt>
        <dd className="mt-1 truncate text-[13px] font-medium text-ink-primary">
          {resolveBenchmarkText(instrument)}
        </dd>
      </div>
    </dl>
  );
}

export function WatchlistDossierCard({
  instrument,
  isLoading = false,
}: WatchlistDossierCardProps) {
  if (isLoading || instrument === null) {
    return <WatchlistDossierSkeleton />;
  }

  const safeLinks = instrument.links.filter((link) => isSafeHttpsUrl(link.url));

  return (
    <section
      aria-label="Ficha descriptiva del instrumento"
      className="space-y-5 rounded-card border border-border bg-surface p-6 shadow-card"
    >
      <WatchlistDossierMetadataGrid instrument={instrument} />

      <div className="grid grid-cols-1 gap-5 border-t border-border pt-4 lg:grid-cols-2">
        <div className="space-y-1.5">
          <h2 className="text-xs font-medium text-ink-muted">Descripción</h2>
          {instrument.description !== null ? (
            <p className="whitespace-pre-line text-[13px] leading-5 text-ink-primary">
              {instrument.description}
            </p>
          ) : (
            <p className="text-[13px] text-ink-muted">
              Sin descripción registrada.
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <h2 className="text-xs font-medium text-ink-muted">
            Notas personales
          </h2>
          {instrument.notes !== null ? (
            <div className="rounded-control border border-border bg-surface-subtle/50 px-3.5 py-2.5">
              <p className="whitespace-pre-line text-[13px] leading-5 text-ink-secondary">
                {instrument.notes}
              </p>
            </div>
          ) : (
            <p className="text-[13px] text-ink-muted">Sin notas personales.</p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 border-t border-border pt-4 lg:grid-cols-2">
        <div className="space-y-2">
          <h2 className="text-xs font-medium text-ink-muted">
            Etiquetas personales
          </h2>
          {instrument.tags.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {instrument.tags.map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center rounded-full border border-border bg-surface-subtle px-2.5 py-0.5 text-xs font-medium text-ink-secondary"
                >
                  #{tag}
                </span>
              ))}
            </div>
          ) : (
            <p className="text-[13px] text-ink-muted">Sin etiquetas.</p>
          )}
        </div>

        <div className="space-y-2">
          <h2 className="text-xs font-medium text-ink-muted">
            Enlaces externos
          </h2>
          {safeLinks.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {safeLinks.map((link) => (
                <a
                  key={link.id}
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-full bg-brand-soft px-3 py-1 text-xs font-medium text-brand transition-colors hover:bg-action-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40"
                >
                  <span>{link.label}</span>
                  <ArrowUpRight
                    className="h-3.5 w-3.5 shrink-0"
                    aria-hidden="true"
                  />
                </a>
              ))}
            </div>
          ) : (
            <p className="text-[13px] text-ink-muted">Sin enlaces externos.</p>
          )}
        </div>
      </div>
    </section>
  );
}
