import { PieChart } from "lucide-react";
import type { DraftVehicleValuationDto } from "@/shared/contracts/monthly-close.contract";
import { formatCentsToEur } from "@/shared/formatters";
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
import { cn } from "@/ui/lib/utils";

export interface EditableValuationDraft {
  totalValueCents: number;
  infoUnits: string | null;
  infoUnitPriceCents: number | null;
}

export interface Step3ValuationsProps {
  valuations: readonly DraftVehicleValuationDto[];
  draftsByVehicleId: Readonly<Record<string, EditableValuationDraft>>;
  disabled?: boolean;
  onUpdateValuation: (vehicleId: string, next: EditableValuationDraft) => void;
}

export function Step3Valuations({
  valuations,
  draftsByVehicleId,
  disabled = false,
  onUpdateValuation,
}: Step3ValuationsProps) {
  const totalPortfolioCents = valuations.reduce((sum, item) => {
    const draft = draftsByVehicleId[item.vehicleId];
    return sum + (draft?.totalValueCents ?? item.totalValueCents);
  }, 0);

  return (
    <DataTableCard
      title="Valoración de cartera e inversiones"
      badge={
        <Badge variant="neutral" className="tabular-nums">
          {valuations.length}{" "}
          {valuations.length === 1 ? "vehículo" : "vehículos"}
        </Badge>
      }
      headerRight={
        <div className="flex items-center gap-2 text-right">
          <span className="text-xs text-ink-muted">Total cartera:</span>
          <span className="font-display text-base font-bold text-ink-primary tabular-nums">
            {formatCentsToEur(totalPortfolioCents)}
          </span>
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
          del mes anterior. Haz clic sobre el valor de cierre para actualizarlo.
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
          {valuations.map((row) => {
            const override = draftsByVehicleId[row.vehicleId];
            const isLocallyEdited = override !== undefined;
            const totalValueCents =
              override?.totalValueCents ?? row.totalValueCents;

            return (
              <DataTableRow key={row.vehicleId}>
                <DataTableCell>
                  <div className="space-y-0.5">
                    <p className="font-medium text-ink-primary">
                      {row.vehicleName}
                    </p>
                    <p className="text-xs text-ink-muted">
                      {row.isinOrTicker !== null
                        ? `${row.isinOrTicker} · ${row.institution}`
                        : row.institution}
                    </p>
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
                  {isLocallyEdited ? (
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
                    disabled={disabled}
                    ariaLabel={`Valoración de ${row.vehicleName}`}
                    onSave={(nextTotalValueCents) => {
                      onUpdateValuation(row.vehicleId, {
                        totalValueCents: nextTotalValueCents,
                        infoUnits: row.infoUnits,
                        infoUnitPriceCents: row.infoUnitPriceCents,
                      });
                    }}
                  />
                </DataTableCell>
              </DataTableRow>
            );
          })}
        </DataTableBody>
      </DataTable>
    </DataTableCard>
  );
}
