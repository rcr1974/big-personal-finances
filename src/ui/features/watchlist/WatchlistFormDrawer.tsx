import { useMemo } from "react";
import type { ListCatalogOptionsResponseDto } from "@/shared/contracts/catalog-options.contract";
import type {
  CreateWatchlistInstrumentInput,
  WatchlistInstrumentDto,
} from "@/shared/contracts/watchlist.contract";
import {
  buildInstrumentTypeOptions,
  type CatalogSelectOption,
  INDEX_INSTRUMENT_OPTION,
} from "@/shared/formatters";
import { DrawerShell } from "@/ui/components/DrawerShell";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { Button } from "@/ui/components/ui/button";
import { useWatchlistFormDrawer } from "@/ui/features/watchlist/watchlist-form/useWatchlistFormDrawer";
import { WATCHLIST_FORM_ID } from "@/ui/features/watchlist/watchlist-form/watchlist-form.schema";
import { WatchlistIdentityFields } from "@/ui/features/watchlist/watchlist-form/WatchlistIdentityFields";
import { WatchlistLinksEditor } from "@/ui/features/watchlist/watchlist-form/WatchlistLinksEditor";
import { WatchlistMetadataFields } from "@/ui/features/watchlist/watchlist-form/WatchlistMetadataFields";
import { WatchlistTagsEditor } from "@/ui/features/watchlist/watchlist-form/WatchlistTagsEditor";
import { WatchlistYahooProfileDialog } from "@/ui/features/watchlist/yahoo-profile/WatchlistYahooProfileDialog";

export interface WatchlistFormDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  instrument?: WatchlistInstrumentDto | null;
  benchmarkOptions: readonly WatchlistInstrumentDto[];
  availableTags?: readonly string[];
  catalogOptions?: ListCatalogOptionsResponseDto | undefined;
  onSubmit: (values: CreateWatchlistInstrumentInput) => Promise<void> | void;
  isSubmitting?: boolean;
  submitError?: string | null;
}

function resolveDefaultWatchlistType(
  options: readonly CatalogSelectOption[],
): string {
  const firstVehicleType = options.find(
    (option) => option.value !== INDEX_INSTRUMENT_OPTION.value,
  );
  return firstVehicleType?.value ?? "fund";
}

function getWatchlistDrawerCopy(isEditing: boolean, isSubmitting: boolean) {
  return {
    title: isEditing
      ? "Editar instrumento en Watchlist"
      : "Nuevo instrumento en Watchlist",
    submitLabel: isSubmitting
      ? "Guardando..."
      : isEditing
        ? "Guardar instrumento"
        : "Crear instrumento",
  };
}

export function WatchlistFormDrawer({
  open,
  onOpenChange,
  instrument = null,
  benchmarkOptions,
  availableTags = [],
  catalogOptions,
  onSubmit,
  isSubmitting = false,
  submitError = null,
}: WatchlistFormDrawerProps) {
  const isEditing = instrument !== null;
  const isSystemBenchmark = instrument?.isBenchmark === true;
  const copy = getWatchlistDrawerCopy(isEditing, isSubmitting);

  const instrumentTypeOptions = useMemo(
    () =>
      buildInstrumentTypeOptions(catalogOptions?.vehicleTypes, instrument?.type),
    [catalogOptions?.vehicleTypes, instrument?.type],
  );
  const defaultInstrumentType = resolveDefaultWatchlistType(
    instrumentTypeOptions,
  );

  const controller = useWatchlistFormDrawer({
    open,
    instrument,
    benchmarkOptions,
    defaultInstrumentType,
    onSubmit,
  });

  const {
    register,
    control,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = controller.form;

  const watchedTags = watch("tags");
  const watchedLinks = watch("links");
  const watchedName = watch("name");
  const watchedYahooTicker = watch("yahooTicker");

  function handleOpenChange(nextOpen: boolean) {
    if (isSubmitting && !nextOpen) {
      return;
    }
    onOpenChange(nextOpen);
  }

  return (
    <>
      <DrawerShell
        open={open}
        onOpenChange={handleOpenChange}
        contentClassName="sm:max-w-[540px]"
        title={copy.title}
        description="Ficha descriptiva y referencias externas · Moneda EUR (acumulación)"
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
            <Button
              type="submit"
              form={WATCHLIST_FORM_ID}
              disabled={isSubmitting}
            >
              {copy.submitLabel}
            </Button>
          </>
        }
      >
        <form
          id={WATCHLIST_FORM_ID}
          noValidate
          onSubmit={(event) => {
            void handleSubmit(controller.handleFormSubmit)(event);
          }}
          className="space-y-6"
        >
          {submitError !== null && submitError.length > 0 && (
            <InlineBanner variant="error" message={submitError} />
          )}

          <WatchlistIdentityFields
            register={register}
            control={control}
            errors={errors}
            isSystemBenchmark={isSystemBenchmark}
            isIndexType={controller.isIndexType}
            vehicles={controller.vehicles}
            instrumentTypeOptions={instrumentTypeOptions}
            onSelectYahooTicker={(symbol) =>
              setValue("yahooTicker", symbol, {
                shouldValidate: true,
                shouldDirty: true,
              })
            }
            onOpenYahooProfile={() => controller.setYahooProfileOpen(true)}
          />

          <WatchlistMetadataFields
            register={register}
            control={control}
            errors={errors}
            selectableBenchmarks={controller.selectableBenchmarks}
          >
            <WatchlistTagsEditor
              open={open}
              instrumentId={instrument?.id ?? null}
              tags={watchedTags}
              availableTags={availableTags}
              onChangeTags={(nextTags) =>
                setValue("tags", nextTags, { shouldValidate: true })
              }
            />
          </WatchlistMetadataFields>

          <WatchlistLinksEditor
            control={control}
            register={register}
            errors={errors}
            watchedLinks={watchedLinks}
          />
        </form>
      </DrawerShell>

      <WatchlistYahooProfileDialog
        open={controller.yahooProfileOpen}
        onOpenChange={controller.setYahooProfileOpen}
        yahooTicker={watchedYahooTicker}
        instrumentName={watchedName || instrument?.name || watchedYahooTicker}
        instrumentId={instrument?.id}
        currentValues={
          controller.yahooProfileOpen
            ? controller.getCurrentProfileValues()
            : undefined
        }
        onApplySelected={controller.handleApplyYahooProfile}
      />
    </>
  );
}
