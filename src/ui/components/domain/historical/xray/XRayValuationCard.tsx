import type { XRayValuationMetricsDto } from "@/shared/contracts/xray.contract";
import { formatHundredthsRatio } from "@/shared/formatters";

export interface XRayValuationCardProps {
  readonly valuation: XRayValuationMetricsDto;
}

interface ValuationMetricTileProps {
  readonly label: string;
  readonly valueHundredths: number | null;
  readonly categoryHundredths: number | null;
}

function ValuationMetricTile({
  label,
  valueHundredths,
  categoryHundredths,
}: ValuationMetricTileProps) {
  return (
    <div className="rounded-control border border-border bg-canvas/50 p-4">
      <p className="text-xs font-medium text-ink-secondary">{label}</p>
      <p className="mt-2 font-display text-2xl font-bold tracking-tight text-ink-primary tabular-nums">
        {formatHundredthsRatio(valueHundredths)}
      </p>
      <p className="mt-1 text-xs text-ink-muted tabular-nums">
        {categoryHundredths !== null
          ? `Categoría: ${formatHundredthsRatio(categoryHundredths)}`
          : "Sin referencia de categoría"}
      </p>
    </div>
  );
}

export function XRayValuationCard({ valuation }: XRayValuationCardProps) {
  const hasAnyValuation =
    valuation.peHundredths !== null || valuation.pbHundredths !== null;

  return (
    <section className="rounded-card border border-border bg-surface p-6 shadow-card">
      <h2 className="mb-5 font-display text-lg font-semibold tracking-tight text-ink-primary">
        Valoración agregada
      </h2>

      {!hasAnyValuation ? (
        <p className="rounded-control border border-border bg-surface-subtle/50 px-4 py-5 text-[13px] text-ink-secondary">
          Yahoo Finance no reporta ratios agregados de valoración (PER ni P/B)
          para este instrumento.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <ValuationMetricTile
            label="PER (Precio / Beneficio)"
            valueHundredths={valuation.peHundredths}
            categoryHundredths={valuation.peCategoryHundredths}
          />
          <ValuationMetricTile
            label="P/B (Precio / Valor contable)"
            valueHundredths={valuation.pbHundredths}
            categoryHundredths={valuation.pbCategoryHundredths}
          />
        </div>
      )}
    </section>
  );
}
