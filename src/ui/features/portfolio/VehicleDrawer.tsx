import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useMemo, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import type { ListCatalogOptionsResponseDto } from "@/shared/contracts/catalog-options.contract";
import type {
  CreateVehicleInput,
  VehicleDto,
} from "@/shared/contracts/vehicles.contract";
import { getSelectableCatalogOptions } from "@/shared/formatters";
import { DrawerShell } from "@/ui/components/DrawerShell";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { Button } from "@/ui/components/ui/button";
import { InformativePositionSection } from "@/ui/features/portfolio/InformativePositionSection";
import { computeInformativeTotalCents } from "@/ui/features/portfolio/utils";
import {
  buildCreateVehiclePayload,
  getVehicleFormDefaults,
  VehicleFormSchema,
  type VehicleFormValues,
} from "@/ui/features/portfolio/vehicle-form.helpers";
import { VehicleClassificationSection } from "@/ui/features/portfolio/VehicleClassificationSection";
import { VehicleIdentityFields } from "@/ui/features/portfolio/VehicleIdentityFields";
import { useVehicleDrawerXRay } from "@/ui/features/portfolio/xray/useVehicleDrawerXRay";
import { VehicleXRaySection } from "@/ui/features/portfolio/xray/VehicleXRaySection";

const FORM_ID = "vehicle-drawer-form";

export interface VehicleDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  vehicle?: VehicleDto | null;
  catalogOptions?: ListCatalogOptionsResponseDto | undefined;
  onSubmit: (values: CreateVehicleInput) => Promise<void> | void;
  isSubmitting?: boolean;
  submitError?: string | null;
}

export function VehicleDrawer({
  open,
  onOpenChange,
  vehicle = null,
  catalogOptions,
  onSubmit,
  isSubmitting = false,
  submitError = null,
}: VehicleDrawerProps) {
  const isEditing = vehicle !== null;
  const [infoSectionOpen, setInfoSectionOpen] = useState(true);

  const vehicleTypeOptions = useMemo(
    () =>
      getSelectableCatalogOptions(
        "vehicle_type",
        catalogOptions?.vehicleTypes,
        vehicle?.type,
      ),
    [catalogOptions?.vehicleTypes, vehicle?.type],
  );
  const defaultVehicleType = vehicleTypeOptions[0]?.value ?? "fund";

  const {
    register,
    control,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors },
  } = useForm<VehicleFormValues>({
    resolver: zodResolver(VehicleFormSchema),
    defaultValues: getVehicleFormDefaults(vehicle, defaultVehicleType),
  });

  useEffect(() => {
    if (open) {
      reset(getVehicleFormDefaults(vehicle, defaultVehicleType));
      setInfoSectionOpen(true);
    }
  }, [open, vehicle, defaultVehicleType, reset]);

  const computedInformativeCents = computeInformativeTotalCents(
    watch("infoUnitsInput"),
    watch("infoUnitPriceCents"),
  );
  const watchedName = watch("name");
  const watchedType = watch("type");
  const watchedYahooTicker = watch("yahooTicker");

  const xrayController = useVehicleDrawerXRay({
    open,
    vehicleId: vehicle?.id ?? null,
    vehicleName: watchedName,
    yahooTicker: watchedYahooTicker,
  });

  function handleOpenChange(nextOpen: boolean) {
    if (isSubmitting && !nextOpen) {
      return;
    }
    onOpenChange(nextOpen);
  }

  function handleApplyInformativeTotal() {
    if (computedInformativeCents === null) {
      return;
    }
    setValue("initialValueCents", computedInformativeCents, {
      shouldValidate: true,
      shouldDirty: true,
    });
  }

  async function handleFormSubmit(values: VehicleFormValues) {
    const xrayValidation = xrayController.validateForSubmit();
    if (!xrayValidation.ok) {
      return;
    }
    await onSubmit(buildCreateVehiclePayload(values, xrayValidation.payload));
  }

  return (
    <DrawerShell
      open={open}
      onOpenChange={handleOpenChange}
      contentClassName="w-full sm:max-w-[540px]"
      title={isEditing ? "Editar vehículo" : "Nuevo vehículo"}
      description={
        isEditing
          ? "Actualiza los datos del fondo, ETF, acción o plan de pensiones."
          : "Añade un nuevo vehículo de inversión a tu cartera consolidada."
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
                : "Crear vehículo"}
          </Button>
        </>
      }
    >
      <form
        id={FORM_ID}
        noValidate
        onSubmit={(event) => {
          void handleSubmit(handleFormSubmit)(event);
        }}
        className="space-y-5"
      >
        {submitError !== null && submitError.length > 0 && (
          <InlineBanner variant="error" message={submitError} />
        )}

        <VehicleIdentityFields
          register={register}
          control={control}
          errors={errors}
          vehicleTypeOptions={vehicleTypeOptions}
          onSelectYahooTicker={(symbol) =>
            setValue("yahooTicker", symbol, {
              shouldValidate: true,
              shouldDirty: true,
            })
          }
        />

        <VehicleClassificationSection
          control={control}
          errors={errors}
          isSubmitting={isSubmitting}
        />

        <VehicleXRaySection
          controller={xrayController}
          yahooTicker={watchedYahooTicker}
          vehicleName={watchedName}
          vehicleType={watchedType}
          isSubmitting={isSubmitting}
        />

        <Controller
          name="infoUnitPriceCents"
          control={control}
          render={({ field }) => (
            <InformativePositionSection
              idPrefix="vehicle"
              title="Datos informativos (opcionales)"
              unitsLabel="Unidades / participaciones"
              priceLabel="Precio unitario"
              applyButtonLabel="Usar Uds × Precio"
              isOpen={infoSectionOpen}
              onToggle={() => setInfoSectionOpen((prev) => !prev)}
              unitsRegisterProps={register("infoUnitsInput")}
              unitsError={errors.infoUnitsInput?.message}
              unitPriceValue={field.value}
              onUnitPriceChange={(cents) => field.onChange(cents)}
              onUnitPriceBlur={field.onBlur}
              unitPriceError={errors.infoUnitPriceCents?.message}
              canApply={computedInformativeCents !== null}
              isSubmitting={isSubmitting}
              onApply={handleApplyInformativeTotal}
            />
          )}
        />
      </form>
    </DrawerShell>
  );
}
