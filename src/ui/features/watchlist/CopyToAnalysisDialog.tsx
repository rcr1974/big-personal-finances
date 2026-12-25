import { Check, Info } from "lucide-react";
import type { CsvConflictPolicy } from "@/shared/contracts/enums.contract";
import type { VehicleDto } from "@/shared/contracts/vehicles.contract";
import type {
  CopyWatchlistToAnalysisResponseDto,
  WatchlistInstrumentDto,
} from "@/shared/contracts/watchlist.contract";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { Button } from "@/ui/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/ui/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/components/ui/select";
import { Skeleton } from "@/ui/components/ui/skeleton";
import { useCopyToAnalysisDialog } from "@/ui/features/watchlist/useCopyToAnalysisDialog";
import { cn } from "@/ui/lib/utils";

interface ConflictPolicyCardOption {
  readonly value: CsvConflictPolicy;
  readonly title: string;
  readonly description: string;
}

const CONFLICT_POLICY_CARDS: readonly ConflictPolicyCardOption[] = [
  {
    value: "overwrite_conflicts",
    title: "Sobrescribir datos existentes",
    description: "Actualiza años/meses coincidentes y añade los nuevos.",
  },
  {
    value: "skip_conflicts",
    title: "Omitir existentes",
    description: "Conserva los datos ya guardados en Análisis.",
  },
  {
    value: "replace_all",
    title: "Reemplazar serie completa",
    description: "Sustituye todo el histórico anual y mensual.",
  },
];

function formatRecordsSummary(instrument: WatchlistInstrumentDto): string {
  const annualText =
    instrument.annualYearsCount === 1
      ? "1 registro anual"
      : `${instrument.annualYearsCount} registros anuales`;
  const monthlyText =
    instrument.monthlyRecordsCount === 1
      ? "1 registro mensual"
      : `${instrument.monthlyRecordsCount} registros mensuales`;
  return `Se copiarán ${annualText} y ${monthlyText}. El instrumento permanecerá en tu Watchlist hasta que decidas eliminarlo manualmente.`;
}

function TargetVehicleSelector({
  vehicles,
  selectedVehicleId,
  isLoading,
  hasError,
  error,
  hasNoVehicles,
  isMatchedSelection,
  disabled,
  onSelect,
  onRetry,
}: {
  vehicles: readonly VehicleDto[];
  selectedVehicleId: string;
  isLoading: boolean;
  hasError: boolean;
  error: unknown;
  hasNoVehicles: boolean;
  isMatchedSelection: boolean;
  disabled: boolean;
  onSelect: (vehicleId: string) => void;
  onRetry: () => void;
}) {
  return (
    <div className="space-y-1.5">
      <label
        htmlFor="copy-target-vehicle"
        className="block text-[13px] font-medium text-ink-primary"
      >
        Vehículo de destino en Cartera
      </label>

      {isLoading ? (
        <div
          role="status"
          aria-label="Cargando vehículos de Cartera"
          className="space-y-2"
        >
          <Skeleton className="h-9 w-full" />
        </div>
      ) : hasError ? (
        <InlineBanner
          variant="error"
          title="No se pudieron cargar los vehículos de Cartera"
          message={
            error instanceof Error
              ? error.message
              : "No se pudo conectar con el servidor local."
          }
          onRetry={onRetry}
        />
      ) : hasNoVehicles ? (
        <InlineBanner
          variant="warning"
          title="No tienes vehículos en tu Cartera"
          message="Crea primero un vehículo en la sección Cartera para poder copiar este histórico a Análisis."
        />
      ) : (
        <>
          <Select
            value={selectedVehicleId}
            onValueChange={onSelect}
            disabled={disabled}
          >
            <SelectTrigger
              id="copy-target-vehicle"
              className="min-w-0 [&>span]:truncate"
            >
              <SelectValue placeholder="Selecciona un vehículo de Cartera" />
            </SelectTrigger>
            <SelectContent>
              {vehicles.map((vehicle) => (
                <SelectItem key={vehicle.id} value={vehicle.id}>
                  {vehicle.name}
                  {vehicle.isinOrTicker !== null
                    ? ` · ${vehicle.isinOrTicker}`
                    : ""}
                  {vehicle.archivedAt !== null ? " (Archivado)" : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {isMatchedSelection && (
            <p className="inline-flex items-center gap-1 text-xs font-medium text-positive-text">
              <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Coincidencia detectada con vehículo en Cartera</span>
            </p>
          )}
        </>
      )}
    </div>
  );
}

function ConflictPolicyFieldset({
  value,
  disabled,
  onChange,
}: {
  value: CsvConflictPolicy;
  disabled: boolean;
  onChange: (next: CsvConflictPolicy) => void;
}) {
  return (
    <fieldset className="space-y-2.5" disabled={disabled}>
      <legend className="text-[13px] font-medium text-ink-primary">
        Si ya existen datos históricos en Análisis
      </legend>

      <div
        role="radiogroup"
        aria-label="Política de conflictos al copiar histórico"
        className="space-y-2"
      >
        {CONFLICT_POLICY_CARDS.map((option) => {
          const isSelected = value === option.value;
          return (
            <label
              key={option.value}
              className={cn(
                "flex cursor-pointer items-start gap-3 rounded-card border px-4 py-3 transition-colors duration-150",
                isSelected
                  ? "border-brand bg-brand-soft/40"
                  : "border-border bg-surface hover:bg-surface-subtle/50",
                disabled && "cursor-not-allowed opacity-60",
              )}
            >
              <input
                type="radio"
                name="copy-conflict-policy"
                value={option.value}
                checked={isSelected}
                onChange={() => onChange(option.value)}
                className="mt-0.5 h-4 w-4 shrink-0 accent-brand"
              />
              <span className="space-y-0.5">
                <span
                  className={cn(
                    "block text-[13px] font-semibold",
                    isSelected ? "text-brand" : "text-ink-primary",
                  )}
                >
                  {option.title}
                </span>
                <span className="block text-xs text-ink-secondary">
                  {option.description}
                </span>
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

export interface CopyToAnalysisDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  instrument: WatchlistInstrumentDto | null;
  onCopied?: (result: CopyWatchlistToAnalysisResponseDto) => void;
}

export function CopyToAnalysisDialog({
  open,
  onOpenChange,
  instrument,
  onCopied,
}: CopyToAnalysisDialogProps) {
  const controller = useCopyToAnalysisDialog({
    open,
    instrument,
    onOpenChange,
    onCopied,
  });

  return (
    <Dialog open={open} onOpenChange={controller.handleOpenChange}>
      <DialogContent className="max-w-lg gap-0 overflow-hidden p-0">
        <DialogHeader className="border-b border-border px-6 py-5">
          <DialogTitle>Copiar histórico a Análisis</DialogTitle>
          <DialogDescription>
            {instrument !== null
              ? `Copia las series anuales y mensuales de «${instrument.name}» a un vehículo de tu Cartera.`
              : "Copia el histórico de Watchlist a un vehículo de tu Cartera."}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5 px-6 py-5">
          {instrument !== null && (
            <div className="flex items-start gap-2.5 rounded-card border border-brand/15 bg-brand-soft/60 px-4 py-3 text-[13px] leading-5 text-ink-primary">
              <Info
                className="mt-0.5 h-4 w-4 shrink-0 text-brand"
                aria-hidden="true"
              />
              <p className="tabular-nums">{formatRecordsSummary(instrument)}</p>
            </div>
          )}

          {controller.submitError !== null &&
            controller.submitError.length > 0 && (
              <InlineBanner variant="error" message={controller.submitError} />
            )}

          <TargetVehicleSelector
            vehicles={controller.vehicles}
            selectedVehicleId={controller.selectedVehicleId}
            isLoading={controller.isLoadingVehicles}
            hasError={controller.hasVehiclesError}
            error={controller.vehiclesError}
            hasNoVehicles={controller.hasNoVehicles}
            isMatchedSelection={controller.isMatchedSelection}
            disabled={controller.isPending}
            onSelect={controller.setSelectedVehicleId}
            onRetry={controller.refetchVehicles}
          />

          <ConflictPolicyFieldset
            value={controller.conflictPolicy}
            disabled={controller.isPending}
            onChange={controller.setConflictPolicy}
          />
        </div>

        <DialogFooter className="border-t border-border bg-surface px-6 py-4">
          <Button
            type="button"
            variant="secondary"
            disabled={controller.isPending}
            onClick={() => controller.handleOpenChange(false)}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            disabled={!controller.canSubmit}
            onClick={() => {
              void controller.handleConfirmCopy();
            }}
          >
            {controller.isPending ? "Copiando..." : "Copiar histórico"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
