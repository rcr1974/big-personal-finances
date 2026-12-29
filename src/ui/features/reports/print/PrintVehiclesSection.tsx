import type { ListCatalogOptionsResponseDto } from "@/shared/contracts/catalog-options.contract";
import type {
  ExecutiveVehiclesSectionDto,
  LiquidatedVehicleNoteDto,
} from "@/shared/contracts/reports.contract";
import {
  formatCentsToEur,
  formatRatioToPercent,
  formatYearMonthLong,
  getVehicleTypeShortLabel,
} from "@/shared/formatters";
import { cn } from "@/ui/lib/utils";

export interface PrintVehiclesSectionProps {
  readonly vehicles: ExecutiveVehiclesSectionDto;
  readonly catalogOptions?: ListCatalogOptionsResponseDto | undefined;
}

function getGainToneClass(cents: number): string {
  if (cents > 0) {
    return "text-positive-text";
  }
  if (cents < 0) {
    return "text-negative";
  }
  return "text-ink-secondary";
}

function formatRatioOrNd(ratio: number | null): string {
  if (ratio === null) {
    return "N/D";
  }
  return formatRatioToPercent(ratio, { showSign: true, decimals: 2 });
}

function PrintVehiclesTable({
  vehicles,
  catalogOptions,
}: PrintVehiclesSectionProps) {
  if (vehicles.positions.length === 0) {
    return (
      <p className="rounded-control border border-border bg-surface p-3.5 text-xs text-ink-muted">
        No hay vehículos activos o con posición valorada al cierre del periodo.
      </p>
    );
  }

  const totalWeightText =
    vehicles.totals.currentValueCents > 0 ? "100,0%" : "—";
  const totalToneClass = getGainToneClass(vehicles.totals.gainLossCents);

  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-xs">
        <thead>
          <tr className="border-b border-border text-[10px] font-semibold uppercase tracking-wide text-ink-muted">
            <th className="py-1.5 pr-2 text-left">Vehículo / ISIN</th>
            <th className="py-1.5 px-1.5 text-left">Tipo</th>
            <th className="py-1.5 px-1.5 text-left">Entidad</th>
            <th className="py-1.5 px-1.5 text-right">Aportado</th>
            <th className="py-1.5 px-1.5 text-right">Cierre</th>
            <th className="py-1.5 px-1.5 text-right">Plusvalía €</th>
            <th className="py-1.5 px-1.5 text-right">Plusv. %</th>
            <th className="py-1.5 pl-1.5 text-right">Peso</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border/60">
          {vehicles.positions.map((pos) => {
            const rowTone = getGainToneClass(pos.gainLossCents);
            return (
              <tr key={pos.vehicle.id}>
                <td className="py-2 pr-2">
                  <p className="font-medium text-ink-primary">
                    {pos.vehicle.name}
                    {pos.isEstimated && (
                      <span className="ml-1 text-[10px] font-normal text-warning-text">
                        (Est.)
                      </span>
                    )}
                  </p>
                  {pos.vehicle.isinOrTicker !== null && (
                    <p className="text-[10px] text-ink-muted tabular-nums">
                      {pos.vehicle.isinOrTicker}
                    </p>
                  )}
                </td>
                <td className="py-2 px-1.5 text-ink-secondary">
                  {getVehicleTypeShortLabel(pos.vehicle.type, catalogOptions)}
                </td>
                <td className="py-2 px-1.5 text-ink-secondary">
                  {pos.vehicle.institution}
                </td>
                <td className="py-2 px-1.5 text-right text-ink-secondary tabular-nums">
                  {formatCentsToEur(pos.netContributedCents)}
                </td>
                <td className="py-2 px-1.5 text-right font-semibold text-ink-primary tabular-nums">
                  {formatCentsToEur(pos.currentValueCents)}
                </td>
                <td
                  className={cn(
                    "py-2 px-1.5 text-right font-medium tabular-nums",
                    rowTone,
                  )}
                >
                  {formatCentsToEur(pos.gainLossCents, { showSign: true })}
                </td>
                <td
                  className={cn(
                    "py-2 px-1.5 text-right font-medium tabular-nums",
                    rowTone,
                  )}
                >
                  {formatRatioOrNd(pos.gainLossRatio)}
                </td>
                <td className="py-2 pl-1.5 text-right text-ink-secondary tabular-nums">
                  {pos.weightRatio !== null
                    ? formatRatioToPercent(pos.weightRatio, { decimals: 1 })
                    : "—"}
                </td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr className="border-t border-border-strong font-semibold text-ink-primary">
            <td colSpan={3} className="py-2 pr-2">
              Total cartera invertida
            </td>
            <td className="py-2 px-1.5 text-right tabular-nums">
              {formatCentsToEur(vehicles.totals.netContributedCents)}
            </td>
            <td className="py-2 px-1.5 text-right tabular-nums">
              {formatCentsToEur(vehicles.totals.currentValueCents)}
            </td>
            <td
              className={cn(
                "py-2 px-1.5 text-right tabular-nums",
                totalToneClass,
              )}
            >
              {formatCentsToEur(vehicles.totals.gainLossCents, {
                showSign: true,
              })}
            </td>
            <td
              className={cn(
                "py-2 px-1.5 text-right tabular-nums",
                totalToneClass,
              )}
            >
              {formatRatioOrNd(vehicles.totals.gainLossRatio)}
            </td>
            <td className="py-2 pl-1.5 text-right tabular-nums">
              {totalWeightText}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

function PrintLiquidatedVehiclesNotes({
  items,
}: {
  readonly items: readonly LiquidatedVehicleNoteDto[];
}) {
  if (items.length === 0) {
    return null;
  }

  return (
    <div className="space-y-1">
      {items.map((item) => (
        <p
          key={`${item.vehicleId}-${item.liquidationMonth}`}
          className="text-[11px] italic text-ink-muted tabular-nums"
        >
          Vehículo liquidado en el periodo: «{item.name}» en{" "}
          {formatYearMonthLong(item.liquidationMonth).toLowerCase()} (reembolso:{" "}
          {formatCentsToEur(item.totalReimbursedCents)}, resultado acumulado
          registrado:{" "}
          {formatCentsToEur(item.registeredNetResultCents, { showSign: true })}
          ).
        </p>
      ))}
    </div>
  );
}

export function PrintVehiclesSection({
  vehicles,
  catalogOptions,
}: PrintVehiclesSectionProps) {
  return (
    <section className="space-y-2.5 break-inside-avoid">
      <h2 className="font-display text-sm font-semibold text-ink-primary">
        Resumen de vehículos en cartera
      </h2>
      <PrintVehiclesTable vehicles={vehicles} catalogOptions={catalogOptions} />
      <PrintLiquidatedVehiclesNotes items={vehicles.liquidatedInPeriod} />
    </section>
  );
}
