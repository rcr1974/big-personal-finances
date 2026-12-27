import { PieChart, Sparkles } from "lucide-react";
import { useState } from "react";
import type {
  DraftVehicleValuationDto,
  SuggestedMonthlyCloseValuationDto,
} from "@/shared/contracts/monthly-close.contract";
import { formatCentsToEur, formatDecimalPrice } from "@/shared/formatters";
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
import { InlineMoneyCell } from "@/ui/components/InlineMoneyCell";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import {
  formatIsoDateShortEs,
  sumDraftCents,
} from "@/ui/features/monthly-close/utils";
import { MonthlyCloseYahooSuggestDialog } from "@/ui/features/monthly-close/yahoo-suggest/MonthlyCloseYahooSuggestDialog";
import { cn } from "@/ui/lib/utils";

export interface YahooValuationSuggestionMeta {
  readonly yahooTicker: string;
  readonly closePrice: string;
  readonly lastTradingDate: string;
  readonly infoUnits: string;
}

export interface EditableValuationDraft {
  totalValueCents: number;
  infoUnits: string | null;
  infoUnitPriceCents: number | null;
  yahooSuggestionMeta?: YahooValuationSuggestionMeta | null;
}

export interface Step3ValuationsProps {
  yearMonth: string;
  valuations: readonly DraftVehicleValuationDto[];
  draftsByVehicleId: Readonly<Record<string, EditableValuationDraft>>;
  disabled?: boolean;
  onUpdateValuation: (vehicleId: string, next: EditableValuationDraft) => void;
  onApplyYahooSuggestions: (
    suggestions: readonly SuggestedMonthlyCloseValuationDto[],
  ) => void;
}

function Step3ValuationRow({
  row,
  override,
  disabled,
  onUpdateValuation,
}: {
  readonly row: DraftVehicleValuationDto;
  readonly override: EditableValuationDraft | undefined;
  readonly disabled: boolean;
  readonly onUpdateValuation: (
    vehicleId: string,
    next: EditableValuationDraft,
  ) => void;
}) {
  const isLocallyEdited = override !== undefined;
  const yahooMeta = override?.yahooSuggestionMeta ?? null;
  const totalValueCents = override?.totalValueCents ?? row.totalValueCents;

  return (
    <DataTableRow className={cn(row.isArchived && "bg-surface-subtle/20")}>
      <DataTableCell>
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <p className="font-medium text-ink-primary">{row.vehicleName}</p>
            {row.isArchived && <Badge variant="neutral">Archivado</Badge>}
          </div>
          <p className="text-xs text-ink-muted">
            {row.isinOrTicker !== null
              ? `${row.isinOrTicker} · ${row.institution}`
              : row.institution}
          </p>
          {yahooMeta !== null && (
            <p className="text-xs text-brand tabular-nums">
              {formatDecimalPrice(yahooMeta.infoUnits)} part. ×{" "}
              {formatDecimalPrice(yahooMeta.closePrice)} € · cierre{" "}
              {formatIsoDateShortEs(yahooMeta.lastTradingDate)}
            </p>
          )}
        </div>
      </DataTableCell>

      <DataTableCell
        align="right"
        className="whitespace-nowrap text-ink-secondary tabular-nums"
      >
        {formatCentsToEur(row.previousValueCents)}
      </DataTableCell>

      <DataTableCell
        align="right"
        className={cn(
          "whitespace-nowrap tabular-nums",
          row.netVehicleFlowsInMonthCents > 0
            ? "font-medium text-positive-text"
            : row.netVehicleFlowsInMonthCents < 0
              ? "font-medium text-negative"
              : "text-ink-muted",
        )}
      >
        {formatCentsToEur(row.netVehicleFlowsInMonthCents, {
          showSign: true,
        })}
      </DataTableCell>

      <DataTableCell>
        {yahooMeta !== null ? (
          <Badge variant="brand">Sugerencia Yahoo</Badge>
        ) : isLocallyEdited ? (
          <Badge variant="brand">Editado</Badge>
        ) : row.hasExplicitValuation ? (
          <Badge variant="positive">Valoración registrada</Badge>
        ) : (
          <Badge variant="warning">Sugerido (arrastre)</Badge>
        )}
      </DataTableCell>

      <DataTableCell align="right" className="whitespace-nowrap">
        <InlineMoneyCell
          valueCents={totalValueCents}
          allowNegative={false}
          disabled={disabled || row.isArchived}
          ariaLabel={`Valoración de ${row.vehicleName}`}
          onSave={(nextTotalValueCents) => {
            if (row.isArchived) {
              return;
            }
            onUpdateValuation(row.vehicleId, {
              totalValueCents: nextTotalValueCents,
              infoUnits: row.infoUnits,
              infoUnitPriceCents: row.infoUnitPriceCents,
              yahooSuggestionMeta: null,
            });
          }}
        />
      </DataTableCell>
    </DataTableRow>
  );
}

export function Step3Valuations({
  yearMonth,
  valuations,
  draftsByVehicleId,
  disabled = false,
  onUpdateValuation,
  onApplyYahooSuggestions,
}: Step3ValuationsProps) {
  const [suggestDialogOpen, setSuggestDialogOpen] = useState(false);

  const totalPortfolioCents = sumDraftCents(
    valuations.map(
      (item) =>
        draftsByVehicleId[item.vehicleId]?.totalValueCents ??
        item.totalValueCents,
    ),
  );
  const hasYahooTickerVehicle = valuations.some(
    (item) => !item.isArchived && item.yahooTicker !== null,
  );

  return (
    <>
      <DataTableCard
        title="Valoración de cartera e inversiones"
        badge={
          <Badge variant="neutral" className="tabular-nums">
            {valuations.length}{" "}
            {valuations.length === 1 ? "vehículo" : "vehículos"}
          </Badge>
        }
        headerRight={
          <div className="flex flex-wrap items-center gap-3">
            {valuations.length > 0 && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={disabled || !hasYahooTickerVehicle}
                title={
                  hasYahooTickerVehicle
                    ? "Consultar cierres reales en EUR desde Yahoo Finance como borrador editable"
                    : "Asigna un ticker de Yahoo Finance a algún vehículo activo en Cartera para sugerir valoraciones"
                }
                onClick={() => setSuggestDialogOpen(true)}
              >
                <Sparkles className="h-3.5 w-3.5" />
                Sugerir valoraciones desde Yahoo
              </Button>
            )}
            <div className="flex items-center gap-2 text-right">
              <span className="text-xs text-ink-muted">Total cartera:</span>
              <span className="font-display text-base font-bold text-ink-primary tabular-nums">
                {formatCentsToEur(totalPortfolioCents)}
              </span>
            </div>
          </div>
        }
        isEmpty={valuations.length === 0}
        emptyState={
          <EmptyState
            icon={<PieChart className="h-5 w-5" />}
            title="Sin vehículos visibles en este mes"
            description="No tienes vehículos de inversión activos para este periodo. Puedes pasar directamente al Paso 4 para revisar y cerrar el mes."
          />
        }
        footer={
          <p className="text-xs text-ink-muted">
            Los vehículos sin valoración explícita muestran el valor arrastrado
            del mes anterior. Haz clic sobre el valor de cierre para
            actualizarlo.
          </p>
        }
      >
        <DataTable>
          <DataTableHeader>
            <DataTableRow hoverable={false}>
              <DataTableHead>Vehículo</DataTableHead>
              <DataTableHead align="right">Valor anterior</DataTableHead>
              <DataTableHead align="right">Flujos del mes</DataTableHead>
              <DataTableHead>Estado</DataTableHead>
              <DataTableHead align="right">Valor de cierre (€)</DataTableHead>
            </DataTableRow>
          </DataTableHeader>

          <DataTableBody>
            {valuations.map((row) => (
              <Step3ValuationRow
                key={row.vehicleId}
                row={row}
                override={draftsByVehicleId[row.vehicleId]}
                disabled={disabled}
                onUpdateValuation={onUpdateValuation}
              />
            ))}
          </DataTableBody>
        </DataTable>
      </DataTableCard>

      <MonthlyCloseYahooSuggestDialog
        open={suggestDialogOpen}
        onOpenChange={setSuggestDialogOpen}
        yearMonth={yearMonth}
        onApplySuggestions={onApplyYahooSuggestions}
      />
    </>
  );
}
