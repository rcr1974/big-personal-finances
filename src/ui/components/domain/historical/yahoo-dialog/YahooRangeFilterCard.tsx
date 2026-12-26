import { CloudDownload } from "lucide-react";
import { useId } from "react";
import type { YahooRangeImportController } from "@/ui/components/domain/historical/yahoo-dialog/useYahooRangeImport";
import { YahooTickerSearchPopover } from "@/ui/components/domain/market-data/YahooTickerSearchPopover";
import { Button } from "@/ui/components/ui/button";
import { Input } from "@/ui/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/components/ui/select";
import { cn } from "@/ui/lib/utils";

export interface YahooRangeFilterCardProps {
  readonly controller: YahooRangeImportController;
  readonly isBusy: boolean;
  readonly isCatalogLoading: boolean;
}

function RangeCatalogSelectsRow({
  controller,
  isBusy,
  isCatalogLoading,
}: YahooRangeFilterCardProps) {
  const scopeSelectId = useId();
  const instrumentSelectId = useId();
  const tickerInputId = useId();
  const saveTickerCheckboxId = useId();
  const selectedEntry = controller.rangeScopeEntries.find(
    (entry) => entry.id === controller.rangeInstrumentId,
  );

  return (
    <div className="grid grid-cols-1 gap-3.5 md:grid-cols-12">
      <div className="space-y-1.5 md:col-span-3">
        <label
          htmlFor={scopeSelectId}
          className="block text-xs font-medium text-ink-secondary"
        >
          Ámbito
        </label>
        <Select
          value={controller.rangeScope}
          onValueChange={controller.handleRangeScopeChange}
          disabled={isBusy}
        >
          <SelectTrigger id={scopeSelectId}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="analysis">Análisis (Cartera)</SelectItem>
            <SelectItem value="watchlist">Watchlist</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-1.5 md:col-span-4">
        <label
          htmlFor={instrumentSelectId}
          className="block text-xs font-medium text-ink-secondary"
        >
          Instrumento
        </label>
        <Select
          value={controller.rangeInstrumentId}
          onValueChange={controller.handleRangeInstrumentChange}
          disabled={
            isBusy ||
            isCatalogLoading ||
            controller.rangeScopeEntries.length === 0
          }
        >
          <SelectTrigger
            id={instrumentSelectId}
            className="min-w-0 [&>span]:truncate"
          >
            <SelectValue
              placeholder={
                isCatalogLoading
                  ? "Cargando instrumentos..."
                  : "Selecciona un instrumento"
              }
            />
          </SelectTrigger>
          <SelectContent>
            {controller.rangeScopeEntries.map((entry) => (
              <SelectItem key={entry.id} value={entry.id}>
                {entry.name}
                {entry.isin !== null ? ` · ${entry.isin}` : ""}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-1.5 md:col-span-5">
        <label
          htmlFor={tickerInputId}
          className="block text-xs font-medium text-ink-secondary"
        >
          Ticker Yahoo Finance
        </label>
        <YahooTickerSearchPopover
          isin={selectedEntry?.isin}
          name={selectedEntry?.name}
          onSelectTicker={controller.handleRangeTickerChange}
          disabled={isBusy}
          panelMode="popover"
        >
          <Input
            id={tickerInputId}
            value={controller.rangeTicker}
            onChange={(event) =>
              controller.handleRangeTickerChange(event.target.value)
            }
            placeholder="Ej. VWCE.DE"
            maxLength={24}
            disabled={isBusy}
            className="font-mono uppercase"
            aria-invalid={
              controller.rangeFieldErrors.yahooTicker !== undefined
                ? "true"
                : undefined
            }
            aria-describedby={
              controller.rangeFieldErrors.yahooTicker !== undefined
                ? `${tickerInputId}-error`
                : undefined
            }
          />
        </YahooTickerSearchPopover>
        {controller.rangeFieldErrors.yahooTicker !== undefined && (
          <p
            id={`${tickerInputId}-error`}
            role="alert"
            className="text-xs text-negative"
          >
            {controller.rangeFieldErrors.yahooTicker}
          </p>
        )}
        <label
          htmlFor={saveTickerCheckboxId}
          className="flex cursor-pointer items-center gap-2 pt-0.5 text-xs text-ink-secondary select-none"
        >
          <input
            id={saveTickerCheckboxId}
            type="checkbox"
            checked={controller.saveRangeTicker}
            onChange={(event) =>
              controller.setSaveRangeTicker(event.target.checked)
            }
            disabled={isBusy}
            className="h-3.5 w-3.5 rounded-xs border-border-strong accent-brand"
          />
          <span>Guardar ticker en la ficha del instrumento</span>
        </label>
      </div>
    </div>
  );
}

export function YahooRangeFilterCard({
  controller,
  isBusy,
  isCatalogLoading,
}: YahooRangeFilterCardProps) {
  const fromInputId = useId();
  const toInputId = useId();
  const isMonthly = controller.granularity === "monthly";

  return (
    <div className="shrink-0 space-y-4 rounded-card border border-border bg-surface-subtle/40 p-4">
      <RangeCatalogSelectsRow
        controller={controller}
        isBusy={isBusy}
        isCatalogLoading={isCatalogLoading}
      />

      <div className="flex flex-wrap items-end justify-between gap-3 border-t border-border/70 pt-3">
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-ink-secondary">
              Granularidad
            </span>
            <div
              role="group"
              aria-label="Granularidad de consulta"
              className="inline-flex items-center gap-0.5 rounded-control border border-border bg-surface p-0.5"
            >
              <button
                type="button"
                aria-pressed={isMonthly}
                disabled={isBusy}
                onClick={() => controller.handleGranularityChange("monthly")}
                className={cn(
                  "cursor-pointer rounded-[6px] px-3.5 py-1.5 text-xs font-medium transition-colors duration-150",
                  isMonthly
                    ? "bg-brand-soft text-brand"
                    : "text-ink-secondary hover:text-ink-primary",
                )}
              >
                Mensual
              </button>
              <button
                type="button"
                aria-pressed={!isMonthly}
                disabled={isBusy}
                onClick={() => controller.handleGranularityChange("annual")}
                className={cn(
                  "cursor-pointer rounded-[6px] px-3.5 py-1.5 text-xs font-medium transition-colors duration-150",
                  !isMonthly
                    ? "bg-brand-soft text-brand"
                    : "text-ink-secondary hover:text-ink-primary",
                )}
              >
                Anual
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor={fromInputId}
              className="block text-xs font-medium text-ink-secondary"
            >
              Desde
            </label>
            <Input
              id={fromInputId}
              type="text"
              inputMode="numeric"
              value={isMonthly ? controller.fromMonth : controller.fromYear}
              onChange={(event) =>
                controller.handleRangeDateChange("from", event.target.value)
              }
              placeholder={isMonthly ? "2025-07" : "2020"}
              maxLength={isMonthly ? 7 : 4}
              disabled={isBusy}
              className="w-28 tabular-nums"
              aria-invalid={
                controller.rangeFieldErrors.from !== undefined
                  ? "true"
                  : undefined
              }
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor={toInputId}
              className="block text-xs font-medium text-ink-secondary"
            >
              Hasta
            </label>
            <Input
              id={toInputId}
              type="text"
              inputMode="numeric"
              value={isMonthly ? controller.toMonth : controller.toYear}
              onChange={(event) =>
                controller.handleRangeDateChange("to", event.target.value)
              }
              placeholder={isMonthly ? "2026-01" : "2025"}
              maxLength={isMonthly ? 7 : 4}
              disabled={isBusy}
              className="w-28 tabular-nums"
              aria-invalid={
                controller.rangeFieldErrors.to !== undefined
                  ? "true"
                  : undefined
              }
            />
          </div>
        </div>

        <Button
          type="button"
          disabled={isBusy || controller.rangeInstrumentId.length === 0}
          onClick={() => {
            void controller.handlePreviewRange();
          }}
        >
          <CloudDownload className="h-4 w-4" />
          {controller.isPreviewPending ? "Consultando..." : "Consultar Yahoo"}
        </Button>
      </div>

      {(controller.rangeFieldErrors.from !== undefined ||
        controller.rangeFieldErrors.to !== undefined ||
        controller.rangeFieldErrors.general !== undefined) && (
        <p role="alert" className="text-xs text-negative">
          {controller.rangeFieldErrors.from ??
            controller.rangeFieldErrors.to ??
            controller.rangeFieldErrors.general}
        </p>
      )}
    </div>
  );
}
