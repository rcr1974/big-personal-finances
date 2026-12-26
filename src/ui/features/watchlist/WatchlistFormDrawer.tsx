import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useMemo, useRef } from "react";
import { useForm } from "react-hook-form";
import type {
  CreateWatchlistInstrumentInput,
  WatchlistInstrumentDto,
} from "@/shared/contracts/watchlist.contract";
import { useVehicles } from "@/ui/api/vehicles.api";
import { DrawerShell } from "@/ui/components/DrawerShell";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { Button } from "@/ui/components/ui/button";
import {
  buildWatchlistInstrumentPayload,
  getWatchlistFormDefaults,
  NO_SELECTION,
  WATCHLIST_FORM_ID,
  WatchlistFormSchema,
  type WatchlistFormValues,
} from "@/ui/features/watchlist/watchlist-form/watchlist-form.schema";
import { WatchlistIdentityFields } from "@/ui/features/watchlist/watchlist-form/WatchlistIdentityFields";
import { WatchlistLinksEditor } from "@/ui/features/watchlist/watchlist-form/WatchlistLinksEditor";
import { WatchlistMetadataFields } from "@/ui/features/watchlist/watchlist-form/WatchlistMetadataFields";
import { WatchlistTagsEditor } from "@/ui/features/watchlist/watchlist-form/WatchlistTagsEditor";

export interface WatchlistFormDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  instrument?: WatchlistInstrumentDto | null;
  benchmarkOptions: readonly WatchlistInstrumentDto[];
  availableTags?: readonly string[];
  onSubmit: (values: CreateWatchlistInstrumentInput) => Promise<void> | void;
  isSubmitting?: boolean;
  submitError?: string | null;
}

export function WatchlistFormDrawer({
  open,
  onOpenChange,
  instrument = null,
  benchmarkOptions,
  availableTags = [],
  onSubmit,
  isSubmitting = false,
  submitError = null,
}: WatchlistFormDrawerProps) {
  const isEditing = instrument !== null;
  const isSystemBenchmark = instrument?.isBenchmark === true;

  const vehiclesQuery = useVehicles(
    { includeArchived: true },
    { enabled: open },
  );

  const selectableBenchmarks = useMemo(
    () =>
      benchmarkOptions.filter(
        (candidate) =>
          candidate.type === "index" && candidate.id !== instrument?.id,
      ),
    [benchmarkOptions, instrument?.id],
  );

  const defaultBenchmarkId = useMemo(() => {
    const msci = selectableBenchmarks.find((b) => b.isBenchmark);
    return msci?.id ?? null;
  }, [selectableBenchmarks]);

  const {
    register,
    control,
    handleSubmit,
    reset,
    watch,
    getValues,
    setValue,
    formState: { errors, dirtyFields },
  } = useForm<WatchlistFormValues>({
    resolver: zodResolver(WatchlistFormSchema),
    defaultValues: getWatchlistFormDefaults(instrument, defaultBenchmarkId),
  });

  const defaultBenchmarkIdRef = useRef<string | null>(defaultBenchmarkId);
  defaultBenchmarkIdRef.current = defaultBenchmarkId;

  useEffect(() => {
    if (open) {
      reset(
        getWatchlistFormDefaults(instrument, defaultBenchmarkIdRef.current),
      );
    }
  }, [open, instrument, reset]);

  useEffect(() => {
    if (
      open &&
      instrument === null &&
      defaultBenchmarkId !== null &&
      getValues("benchmarkInstrumentId") === NO_SELECTION &&
      !dirtyFields.benchmarkInstrumentId
    ) {
      setValue("benchmarkInstrumentId", defaultBenchmarkId, {
        shouldValidate: false,
        shouldDirty: false,
      });
    }
  }, [
    open,
    instrument,
    defaultBenchmarkId,
    getValues,
    setValue,
    dirtyFields.benchmarkInstrumentId,
  ]);

  const watchedType = watch("type");
  const watchedTags = watch("tags");
  const watchedLinks = watch("links");
  const isIndexType = watchedType === "index";

  useEffect(() => {
    if (isIndexType) {
      setValue("linkedVehicleId", NO_SELECTION, { shouldValidate: false });
    }
  }, [isIndexType, setValue]);

  function handleOpenChange(nextOpen: boolean) {
    if (isSubmitting && !nextOpen) {
      return;
    }
    onOpenChange(nextOpen);
  }

  async function handleFormSubmit(values: WatchlistFormValues) {
    const payload = buildWatchlistInstrumentPayload(values);
    if (payload !== null) {
      await onSubmit(payload);
    }
  }

  const vehicles = vehiclesQuery.data?.vehicles ?? [];

  return (
    <DrawerShell
      open={open}
      onOpenChange={handleOpenChange}
      contentClassName="sm:max-w-[540px]"
      title={
        isEditing
          ? "Editar instrumento en Watchlist"
          : "Nuevo instrumento en Watchlist"
      }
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
          <Button type="submit" form={WATCHLIST_FORM_ID} disabled={isSubmitting}>
            {isSubmitting
              ? "Guardando..."
              : isEditing
                ? "Guardar instrumento"
                : "Crear instrumento"}
          </Button>
        </>
      }
    >
      <form
        id={WATCHLIST_FORM_ID}
        noValidate
        onSubmit={(event) => {
          void handleSubmit(handleFormSubmit)(event);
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
          isIndexType={isIndexType}
          vehicles={vehicles}
          onSelectYahooTicker={(symbol) =>
            setValue("yahooTicker", symbol, {
              shouldValidate: true,
              shouldDirty: true,
            })
          }
        />

        <WatchlistMetadataFields
          register={register}
          control={control}
          errors={errors}
          selectableBenchmarks={selectableBenchmarks}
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
  );
}
