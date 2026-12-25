import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import type { CsvConflictPolicy } from "@/shared/contracts/enums.contract";
import type { VehicleDto } from "@/shared/contracts/vehicles.contract";
import type {
  CopyWatchlistToAnalysisResponseDto,
  WatchlistInstrumentDto,
} from "@/shared/contracts/watchlist.contract";
import { useVehicles } from "@/ui/api/vehicles.api";
import { useCopyWatchlistToAnalysis } from "@/ui/api/watchlist.api";

function resolvePreferredVehicleId(
  vehicles: readonly VehicleDto[],
  instrument: WatchlistInstrumentDto | null,
): string | null {
  const matchedId = instrument?.matchedVehicleId ?? null;
  if (matchedId !== null && vehicles.some((v) => v.id === matchedId)) {
    return matchedId;
  }

  const linkedId = instrument?.linkedVehicleId ?? null;
  if (linkedId !== null && vehicles.some((v) => v.id === linkedId)) {
    return linkedId;
  }

  return vehicles[0]?.id ?? null;
}

export function useCopyToAnalysisDialog(params: {
  open: boolean;
  instrument: WatchlistInstrumentDto | null;
  onOpenChange: (open: boolean) => void;
  onCopied?: ((result: CopyWatchlistToAnalysisResponseDto) => void) | undefined;
}) {
  const { open, instrument, onOpenChange, onCopied } = params;
  const vehiclesQuery = useVehicles(
    { includeArchived: true },
    { enabled: open },
  );
  const copyMutation = useCopyWatchlistToAnalysis();

  const [selectedVehicleId, setSelectedVehicleId] = useState("");
  const [conflictPolicy, setConflictPolicy] = useState<CsvConflictPolicy>(
    "overwrite_conflicts",
  );
  const [submitError, setSubmitError] = useState<string | null>(null);

  const vehicles = useMemo(
    () => vehiclesQuery.data?.vehicles ?? [],
    [vehiclesQuery.data?.vehicles],
  );

  useEffect(() => {
    if (open) {
      setConflictPolicy("overwrite_conflicts");
      setSubmitError(null);
      setSelectedVehicleId("");
    }
  }, [open, instrument?.id]);

  useEffect(() => {
    if (!open || vehicles.length === 0) {
      return;
    }
    const isCurrentValid =
      selectedVehicleId.length > 0 &&
      vehicles.some((vehicle) => vehicle.id === selectedVehicleId);
    if (isCurrentValid) {
      return;
    }
    const preferred = resolvePreferredVehicleId(vehicles, instrument);
    if (preferred !== null) {
      setSelectedVehicleId(preferred);
    }
  }, [open, vehicles, selectedVehicleId, instrument]);

  function handleOpenChange(nextOpen: boolean) {
    if (copyMutation.isPending && !nextOpen) {
      return;
    }
    onOpenChange(nextOpen);
  }

  async function handleConfirmCopy() {
    if (instrument === null || selectedVehicleId.length === 0) {
      return;
    }
    setSubmitError(null);
    try {
      const result = await copyMutation.mutateAsync({
        instrumentId: instrument.id,
        input: {
          targetVehicleId: selectedVehicleId,
          conflictPolicy,
          linkVehicle: true,
        },
      });
      toast.success(
        `Histórico copiado a Análisis (${result.annualCopiedCount} anuales, ${result.monthlyCopiedCount} mensuales). Permanece en tu Watchlist.`,
      );
      onCopied?.(result);
      onOpenChange(false);
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : "No se pudo copiar el histórico a Análisis.",
      );
    }
  }

  const isLoadingVehicles =
    vehiclesQuery.isLoading && vehiclesQuery.data === undefined;
  const hasVehiclesError = vehiclesQuery.isError;
  const hasNoVehicles =
    !isLoadingVehicles && !hasVehiclesError && vehicles.length === 0;

  return {
    vehicles,
    vehiclesError: vehiclesQuery.error,
    refetchVehicles: () => {
      void vehiclesQuery.refetch();
    },
    selectedVehicleId,
    setSelectedVehicleId,
    conflictPolicy,
    setConflictPolicy,
    submitError,
    isPending: copyMutation.isPending,
    isLoadingVehicles,
    hasVehiclesError,
    hasNoVehicles,
    isMatchedSelection:
      instrument?.matchedVehicleId !== null &&
      instrument?.matchedVehicleId !== undefined &&
      selectedVehicleId === instrument.matchedVehicleId,
    canSubmit:
      !copyMutation.isPending &&
      !isLoadingVehicles &&
      !hasVehiclesError &&
      !hasNoVehicles &&
      instrument !== null &&
      selectedVehicleId.length > 0,
    handleOpenChange,
    handleConfirmCopy,
  };
}
