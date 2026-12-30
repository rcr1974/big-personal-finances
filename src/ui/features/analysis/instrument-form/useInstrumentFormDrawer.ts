import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useMemo, useRef } from "react";
import { type UseFormReturn, useForm } from "react-hook-form";
import type { AnalysisInstrumentDto } from "@/shared/contracts/instruments.contract";
import type { VehicleDto } from "@/shared/contracts/vehicles.contract";
import { useVehicles } from "@/ui/api/vehicles.api";
import {
  getInstrumentFormDefaultValues,
  type InstrumentFormMode,
  InstrumentFormSchema,
  type InstrumentFormValues,
  NO_LINKED_VEHICLE,
} from "@/ui/features/analysis/instrument-form/instrument-form.schema";

interface AutoFilledSnapshot {
  name: string;
  isinOrTicker: string;
  yahooTicker: string;
}

function applyVehicleAutoFill(
  form: UseFormReturn<InstrumentFormValues>,
  selectedVehicle: VehicleDto,
  prevAuto: AutoFilledSnapshot | null,
): AutoFilledSnapshot {
  const currentName = form.getValues("name").trim();
  const currentIsin = form.getValues("isinOrTicker").trim();
  const currentYahoo = form.getValues("yahooTicker").trim();

  if (currentName.length === 0 || currentName === prevAuto?.name) {
    form.setValue("name", selectedVehicle.name, { shouldValidate: true });
  }
  if (currentIsin.length === 0 || currentIsin === prevAuto?.isinOrTicker) {
    form.setValue("isinOrTicker", selectedVehicle.isinOrTicker ?? "", {
      shouldValidate: false,
    });
  }
  if (currentYahoo.length === 0 || currentYahoo === prevAuto?.yahooTicker) {
    form.setValue("yahooTicker", selectedVehicle.yahooTicker ?? "", {
      shouldValidate: false,
    });
  }
  form.setValue("type", selectedVehicle.type, { shouldValidate: true });

  return {
    name: selectedVehicle.name,
    isinOrTicker: selectedVehicle.isinOrTicker ?? "",
    yahooTicker: selectedVehicle.yahooTicker ?? "",
  };
}

export function useInstrumentFormDrawer(params: {
  open: boolean;
  instrument: AnalysisInstrumentDto | null;
  usedVehicleIds: readonly string[];
  defaultVehicleType?: string;
}) {
  const { open, instrument, usedVehicleIds, defaultVehicleType = "fund" } =
    params;
  const isEditing = instrument !== null;

  const vehiclesQuery = useVehicles(
    { includeArchived: true },
    { enabled: open },
  );
  const lastAutoFilledRef = useRef<AutoFilledSnapshot | null>(null);

  const form = useForm<InstrumentFormValues>({
    resolver: zodResolver(InstrumentFormSchema),
    defaultValues: getInstrumentFormDefaultValues(
      instrument,
      defaultVehicleType,
    ),
  });

  useEffect(() => {
    if (open) {
      lastAutoFilledRef.current = null;
      form.reset(
        getInstrumentFormDefaultValues(instrument, defaultVehicleType),
      );
    }
  }, [open, instrument, defaultVehicleType, form]);

  const mode = form.watch("mode");
  const isIndexMode = mode === "index";

  const availableVehicles = useMemo(() => {
    const allVehicles = vehiclesQuery.data?.vehicles ?? [];
    const usedSet = new Set(usedVehicleIds);
    const currentVehicleId = instrument?.linkedVehicleId ?? null;
    return allVehicles.filter(
      (vehicle) => !usedSet.has(vehicle.id) || vehicle.id === currentVehicleId,
    );
  }, [vehiclesQuery.data?.vehicles, usedVehicleIds, instrument]);

  function handleModeChange(nextMode: InstrumentFormMode) {
    if (isEditing || nextMode === mode) {
      return;
    }
    form.setValue("mode", nextMode, { shouldValidate: false });
    form.clearErrors();
    form.setValue("type", nextMode === "index" ? "index" : defaultVehicleType, {
      shouldValidate: false,
    });
    form.setValue("linkedVehicleId", NO_LINKED_VEHICLE, {
      shouldValidate: false,
    });
  }

  function handleSelectVehicle(vehicleId: string) {
    form.setValue("linkedVehicleId", vehicleId, { shouldValidate: true });
    const selectedVehicle = availableVehicles.find((v) => v.id === vehicleId);
    if (selectedVehicle !== undefined && !isEditing) {
      lastAutoFilledRef.current = applyVehicleAutoFill(
        form,
        selectedVehicle,
        lastAutoFilledRef.current,
      );
    }
  }

  const noVehiclesAvailable =
    !isIndexMode &&
    !vehiclesQuery.isLoading &&
    !vehiclesQuery.isError &&
    availableVehicles.length === 0;

  return {
    form,
    isEditing,
    mode,
    isIndexMode,
    availableVehicles,
    noVehiclesAvailable,
    handleModeChange,
    handleSelectVehicle,
  };
}
