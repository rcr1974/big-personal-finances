import { useMemo } from "react";
import type { ListCatalogOptionsResponseDto } from "@/shared/contracts/catalog-options.contract";
import type {
  AnalysisInstrumentDto,
  CreateAnalysisInstrumentInput,
} from "@/shared/contracts/instruments.contract";
import { getSelectableCatalogOptions } from "@/shared/formatters";
import { DrawerShell } from "@/ui/components/DrawerShell";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { Button } from "@/ui/components/ui/button";
import {
  buildCreateAnalysisInstrumentPayload,
  type InstrumentFormValues,
} from "@/ui/features/analysis/instrument-form/instrument-form.schema";
import {
  InstrumentLinkedVehicleField,
  InstrumentMetadataFields,
  InstrumentOriginSelector,
} from "@/ui/features/analysis/instrument-form/InstrumentFormFields";
import { useInstrumentFormDrawer } from "@/ui/features/analysis/instrument-form/useInstrumentFormDrawer";

const FORM_ID = "analysis-instrument-form";

export interface InstrumentFormDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  instrument?: AnalysisInstrumentDto | null;
  usedVehicleIds?: readonly string[];
  catalogOptions?: ListCatalogOptionsResponseDto | undefined;
  onSubmit: (values: CreateAnalysisInstrumentInput) => Promise<void> | void;
  isSubmitting?: boolean;
  submitError?: string | null;
}

export function InstrumentFormDrawer({
  open,
  onOpenChange,
  instrument = null,
  usedVehicleIds = [],
  catalogOptions,
  onSubmit,
  isSubmitting = false,
  submitError = null,
}: InstrumentFormDrawerProps) {
  const currentVehicleType =
    instrument !== null && instrument.type !== "index"
      ? instrument.type
      : undefined;
  const vehicleTypeOptions = useMemo(
    () =>
      getSelectableCatalogOptions(
        "vehicle_type",
        catalogOptions?.vehicleTypes,
        currentVehicleType,
      ),
    [catalogOptions?.vehicleTypes, currentVehicleType],
  );
  const defaultVehicleType = vehicleTypeOptions[0]?.value ?? "fund";

  const {
    form,
    isEditing,
    mode,
    isIndexMode,
    availableVehicles,
    noVehiclesAvailable,
    handleModeChange,
    handleSelectVehicle,
  } = useInstrumentFormDrawer({
    open,
    instrument,
    usedVehicleIds,
    defaultVehicleType,
  });

  function handleOpenChange(nextOpen: boolean) {
    if (isSubmitting && !nextOpen) {
      return;
    }
    onOpenChange(nextOpen);
  }

  async function handleFormSubmit(values: InstrumentFormValues) {
    await onSubmit(buildCreateAnalysisInstrumentPayload(values));
  }

  return (
    <DrawerShell
      open={open}
      onOpenChange={handleOpenChange}
      title={isEditing ? "Editar instrumento" : "Nuevo instrumento"}
      description={
        isEditing
          ? "Actualiza los metadatos del instrumento de análisis histórico."
          : "Vincula un vehículo de tu Cartera o añade un índice de referencia para comparar rentabilidades anuales en EUR."
      }
      footer={
        <>
          <Button
            type="button"
            variant="secondary"
            disabled={isSubmitting}
            onClick={() => handleOpenChange(false)}
          >
            Cancelar
          </Button>
          <Button type="submit" form={FORM_ID} disabled={isSubmitting}>
            {isSubmitting
              ? "Guardando..."
              : isEditing
                ? "Guardar cambios"
                : "Crear instrumento"}
          </Button>
        </>
      }
    >
      <form
        id={FORM_ID}
        noValidate
        onSubmit={(event) => {
          void form.handleSubmit(handleFormSubmit)(event);
        }}
        className="space-y-5"
      >
        {submitError !== null && submitError.length > 0 && (
          <InlineBanner variant="error" message={submitError} />
        )}

        {!isEditing && (
          <InstrumentOriginSelector
            mode={mode}
            onModeChange={handleModeChange}
          />
        )}

        {!isIndexMode && (
          <InstrumentLinkedVehicleField
            control={form.control}
            availableVehicles={availableVehicles}
            noVehiclesAvailable={noVehiclesAvailable}
            error={form.formState.errors.linkedVehicleId?.message}
            onSelectVehicle={handleSelectVehicle}
          />
        )}

        <InstrumentMetadataFields
          isIndexMode={isIndexMode}
          register={form.register}
          control={form.control}
          errors={form.formState.errors}
          vehicleTypeOptions={vehicleTypeOptions}
          onSelectYahooTicker={(symbol) =>
            form.setValue("yahooTicker", symbol, {
              shouldValidate: true,
              shouldDirty: true,
            })
          }
        />
      </form>
    </DrawerShell>
  );
}
