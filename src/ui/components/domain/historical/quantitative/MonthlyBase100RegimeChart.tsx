import { LineChart as LineChartIcon } from "lucide-react";
import { type ReactNode, useId, useState } from "react";
import type {
  InstrumentQuantitativeRowDto,
  RegimeBandDto,
} from "@/shared/contracts/quantitative-analytics.contract";
import { ChartCard } from "@/ui/components/ChartCard";
import { EmptyState } from "@/ui/components/EmptyState";
import { HistoricalSeriesChip } from "@/ui/components/domain/historical/AnnualChartSeriesControls";
import { formatMonthYearLabel } from "@/ui/components/domain/historical/historical-utils";
import { MonthlyBase100ChartCanvas } from "@/ui/components/domain/historical/quantitative/MonthlyBase100ChartCanvas";
import { QuantitativeSeriesPickerPopover } from "@/ui/components/domain/historical/quantitative/QuantitativeSeriesPickerPopover";
import { Switch } from "@/ui/components/ui/switch";

function RegimeBandsHeaderControls({
  checked,
  disabled,
  onCheckedChange,
}: {
  readonly checked: boolean;
  readonly disabled: boolean;
  readonly onCheckedChange: (checked: boolean) => void;
}) {
  const switchId = useId();
  return (
    <div className="flex flex-wrap items-center gap-4 text-xs text-ink-secondary">
      <div className="flex items-center gap-2">
        <Switch
          id={switchId}
          checked={checked}
          disabled={disabled}
          onCheckedChange={onCheckedChange}
        />
        <label
          htmlFor={switchId}
          className="cursor-pointer select-none font-medium text-ink-primary"
        >
          Mostrar bandas de regímenes
        </label>
      </div>
      <div className="hidden items-center gap-3 sm:flex">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full border border-negative/30 bg-negative-soft" />
          Crisis
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full border border-warning/30 bg-warning-soft" />
          Recuperación
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full border border-border bg-surface" />
          Crecimiento
        </span>
      </div>
    </div>
  );
}

function Base100SeriesChipsRow({
  eligibleRows,
  selectedRows,
  selectedSet,
  benchmarkInstrumentId,
  colorByInstrumentId,
  onToggleSeries,
  onRemoveSeries,
}: {
  readonly eligibleRows: readonly InstrumentQuantitativeRowDto[];
  readonly selectedRows: readonly InstrumentQuantitativeRowDto[];
  readonly selectedSet: ReadonlySet<string>;
  readonly benchmarkInstrumentId: string | null;
  readonly colorByInstrumentId: ReadonlyMap<string, string>;
  readonly onToggleSeries?: ((instrumentId: string) => void) | undefined;
  readonly onRemoveSeries?: ((instrumentId: string) => void) | undefined;
}) {
  return (
    <div
      className="flex flex-wrap items-center gap-2"
      aria-label="Series visibles en analítica mensual"
    >
      {selectedRows.map((row) => {
        const isBm = row.instrument.id === benchmarkInstrumentId;
        return (
          <HistoricalSeriesChip
            key={row.instrument.id}
            name={row.instrument.name}
            isBenchmark={isBm}
            color={
              colorByInstrumentId.get(row.instrument.id) ??
              "var(--color-series-1)"
            }
            benchmarkSuffix="(Benchmark)"
            indicatorVariant={isBm ? "line" : "dot"}
            removeActionLabel={`Quitar ${row.instrument.name}`}
            onRemove={() => onRemoveSeries?.(row.instrument.id)}
          />
        );
      })}

      <QuantitativeSeriesPickerPopover
        eligibleRows={eligibleRows}
        selectedSet={selectedSet}
        selectedCount={selectedRows.length}
        benchmarkInstrumentId={benchmarkInstrumentId}
        colorByInstrumentId={colorByInstrumentId}
        onToggle={(id) => onToggleSeries?.(id)}
      />
    </div>
  );
}

export interface MonthlyBase100RegimeChartProps {
  readonly title?: string | undefined;
  readonly subtitle?: string | undefined;
  readonly monthsTimeline: readonly string[];
  readonly fromMonth: string | null;
  readonly eligibleRows: readonly InstrumentQuantitativeRowDto[];
  readonly selectedRows: readonly InstrumentQuantitativeRowDto[];
  readonly selectedSet: ReadonlySet<string>;
  readonly regimeBands: readonly RegimeBandDto[];
  readonly benchmarkInstrumentId: string | null;
  readonly benchmarkHasMonthlyData: boolean;
  readonly colorByInstrumentId: ReadonlyMap<string, string>;
  readonly isLoading: boolean;
  readonly hideSeriesControls?: boolean | undefined;
  readonly dashedBenchmark?: boolean | undefined;
  readonly headerAction?: ReactNode | undefined;
  readonly onToggleSeries?: ((instrumentId: string) => void) | undefined;
  readonly onRemoveSeries?: ((instrumentId: string) => void) | undefined;
  readonly onRestoreDefaults?: (() => void) | undefined;
  readonly onImportYahoo?: (() => void) | undefined;
}

function resolveBase100Subtitle(
  customSubtitle: string | undefined,
  fromMonth: string | null,
): string {
  if (customSubtitle !== undefined) return customSubtitle;
  if (fromMonth !== null) {
    return `Rentabilidad acumulada comparada desde inicio del rango (Base 100 = ${formatMonthYearLabel(fromMonth)})`;
  }
  return "Rentabilidad acumulada comparada sobre series mensuales EUR";
}

function buildOptionalEmptyAction(
  label: string,
  handler: (() => void) | undefined,
) {
  return handler !== undefined ? { action: { label, onClick: handler } } : {};
}

export function MonthlyBase100RegimeChart({
  title,
  subtitle: customSubtitle,
  monthsTimeline,
  fromMonth,
  eligibleRows,
  selectedRows,
  selectedSet,
  regimeBands,
  benchmarkInstrumentId,
  benchmarkHasMonthlyData,
  colorByInstrumentId,
  isLoading,
  hideSeriesControls,
  dashedBenchmark,
  headerAction,
  onToggleSeries,
  onRemoveSeries,
  onRestoreDefaults,
  onImportYahoo,
}: MonthlyBase100RegimeChartProps) {
  const [showRegimeBands, setShowRegimeBands] = useState(true);
  const subtitle = resolveBase100Subtitle(customSubtitle, fromMonth);
  const isEmpty =
    !isLoading && (monthsTimeline.length === 0 || eligibleRows.length === 0);
  const canShowBands = benchmarkHasMonthlyData && regimeBands.length > 0;
  const resolvedBandsActive = showRegimeBands && canShowBands;

  return (
    <ChartCard
      title={title ?? "Evolución Base 100 mensual y regímenes de mercado"}
      subtitle={subtitle}
      heightClass={isLoading ? "h-72" : "h-auto"}
      isLoading={isLoading}
      isEmpty={isEmpty}
      emptyState={
        <EmptyState
          icon={<LineChartIcon className="h-5 w-5" />}
          title="Sin series mensuales suficientes en este rango"
          description="Importa al menos 12 meses de histórico (Yahoo Finance o CSV) para ver la curva Base 100 y los regímenes de mercado."
          {...buildOptionalEmptyAction("Importar Yahoo", onImportYahoo)}
          className="border-0 py-8 shadow-none"
        />
      }
      headerAction={
        headerAction ?? (
          <RegimeBandsHeaderControls
            checked={resolvedBandsActive}
            disabled={!canShowBands}
            onCheckedChange={setShowRegimeBands}
          />
        )
      }
    >
      <div className="space-y-4">
        {!hideSeriesControls && (
          <Base100SeriesChipsRow
            eligibleRows={eligibleRows}
            selectedRows={selectedRows}
            selectedSet={selectedSet}
            benchmarkInstrumentId={benchmarkInstrumentId}
            colorByInstrumentId={colorByInstrumentId}
            onToggleSeries={onToggleSeries}
            onRemoveSeries={onRemoveSeries}
          />
        )}

        {selectedRows.length === 0 ? (
          <EmptyState
            icon={<LineChartIcon className="h-5 w-5" />}
            title="Ninguna serie seleccionada"
            description="Selecciona al menos un instrumento con serie mensual para visualizar la evolución."
            {...buildOptionalEmptyAction(
              "Restaurar selección",
              onRestoreDefaults,
            )}
            className="border-0 py-8 shadow-none"
          />
        ) : (
          <MonthlyBase100ChartCanvas
            monthsTimeline={monthsTimeline}
            selectedRows={selectedRows}
            regimeBands={regimeBands}
            showRegimeBands={resolvedBandsActive}
            benchmarkInstrumentId={benchmarkInstrumentId}
            colorByInstrumentId={colorByInstrumentId}
            dashedBenchmark={dashedBenchmark}
          />
        )}
      </div>
    </ChartCard>
  );
}
