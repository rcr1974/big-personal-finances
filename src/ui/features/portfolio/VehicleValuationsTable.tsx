import { CalendarPlus, Pencil, Trash2 } from "lucide-react";
import type { ValuationDto } from "@/shared/contracts/portfolio.contract";
import {
  formatCentsToEur,
  formatRatioToPercent,
  formatYearMonthLong,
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
import { PercentBadge } from "@/ui/components/PercentBadge";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import {
  formatInformativePosition,
  getGainBadgeVariant,
} from "@/ui/features/portfolio/utils";
import { cn } from "@/ui/lib/utils";

function getChangeToneClass(changeCents: number | null): string {
  if (changeCents === null) {
    return "text-ink-muted";
  }
  if (changeCents > 0) {
    return "text-positive-text";
  }
  if (changeCents < 0) {
    return "text-negative";
  }
  return "text-ink-primary";
}

export interface VehicleValuationsTableProps {
  valuations: readonly ValuationDto[];
  isArchived: boolean;
  isLoading: boolean;
  onCreateValuation: () => void;
  onEditValuation: (valuation: ValuationDto) => void;
  onRequestDeleteValuation: (valuation: ValuationDto) => void;
}

export function VehicleValuationsTable({
  valuations,
  isArchived,
  isLoading,
  onCreateValuation,
  onEditValuation,
  onRequestDeleteValuation,
}: VehicleValuationsTableProps) {
  return (
    <DataTableCard
      title="Historial de valoraciones"
      badge={
        <Badge variant="neutral" className="tabular-nums">
          {valuations.length}{" "}
          {valuations.length === 1 ? "registro" : "registros"}
        </Badge>
      }
      headerRight="Los meses sin valoración se calculan por arrastre automático"
      isLoading={isLoading}
      skeletonRows={3}
      skeletonColumns={5}
      isEmpty={!isLoading && valuations.length === 0}
      emptyState={
        <EmptyState
          icon={<CalendarPlus className="h-5 w-5" />}
          title="Aún no hay valoraciones registradas"
          description="Registra el valor mensual de este vehículo para seguir su evolución histórica."
          {...(!isArchived
            ? {
                action: {
                  label: "+ Registrar primera valoración",
                  onClick: onCreateValuation,
                },
              }
            : {})}
        />
      }
    >
      <DataTable>
        <DataTableHeader>
          <DataTableRow hoverable={false}>
            <DataTableHead>Mes</DataTableHead>
            <DataTableHead align="right">Valor total</DataTableHead>
            <DataTableHead align="right">Variación mensual</DataTableHead>
            <DataTableHead align="right">Posición informativa</DataTableHead>
            <DataTableHead align="right">Acciones</DataTableHead>
          </DataTableRow>
        </DataTableHeader>
        <DataTableBody>
          {valuations.map((valuation) => {
            const monthLabel = formatYearMonthLong(valuation.yearMonth);
            const changeCents = valuation.monthlyChangeCents;
            const informativeLabel = formatInformativePosition(
              valuation.infoUnits,
              valuation.infoUnitPriceCents,
            );

            return (
              <DataTableRow key={valuation.id}>
                <DataTableCell>
                  <span className="font-medium text-ink-primary">
                    {monthLabel}
                  </span>
                </DataTableCell>

                <DataTableCell align="right">
                  <span className="font-semibold tabular-nums text-ink-primary">
                    {formatCentsToEur(valuation.totalValueCents)}
                  </span>
                </DataTableCell>

                <DataTableCell align="right">
                  {changeCents !== null ? (
                    <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                      <span
                        className={cn(
                          "font-medium tabular-nums",
                          getChangeToneClass(changeCents),
                        )}
                      >
                        {formatCentsToEur(changeCents, { showSign: true })}
                      </span>
                      {valuation.monthlyChangeRatio !== null && (
                        <PercentBadge
                          variant={getGainBadgeVariant(changeCents)}
                        >
                          {formatRatioToPercent(valuation.monthlyChangeRatio, {
                            showSign: true,
                          })}
                        </PercentBadge>
                      )}
                    </div>
                  ) : (
                    <span className="text-xs text-ink-muted">—</span>
                  )}
                </DataTableCell>

                <DataTableCell align="right">
                  <span className="text-xs tabular-nums text-ink-muted">
                    {informativeLabel ?? "—"}
                  </span>
                </DataTableCell>

                <DataTableCell align="right">
                  <div className="inline-flex items-center justify-end gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      disabled={isArchived}
                      title={
                        isArchived
                          ? "Reactiva el vehículo para editar valoraciones"
                          : undefined
                      }
                      aria-label={`Editar valoración de ${monthLabel}`}
                      onClick={() => onEditValuation(valuation)}
                    >
                      <Pencil className="h-4 w-4 text-ink-secondary" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-negative hover:bg-negative-soft hover:text-negative"
                      disabled={isArchived}
                      title={
                        isArchived
                          ? "Reactiva el vehículo para eliminar valoraciones"
                          : undefined
                      }
                      aria-label={`Eliminar valoración de ${monthLabel}`}
                      onClick={() => onRequestDeleteValuation(valuation)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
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
