import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useMemo, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import type { ProfileEnrichFieldKey } from "@/shared/contracts/enums.contract";
import type { WatchlistProfileProposedPatchDto } from "@/shared/contracts/profile-enrichment.contract";
import type {
  CreateWatchlistInstrumentInput,
  WatchlistInstrumentDto,
} from "@/shared/contracts/watchlist.contract";
import { useVehicles } from "@/ui/api/vehicles.api";
import {
  buildWatchlistInstrumentPayload,
  extractCurrentProfileValuesFromForm,
  getWatchlistFormDefaults,
  NO_SELECTION,
  WatchlistFormSchema,
  type WatchlistFormValues,
} from "@/ui/features/watchlist/watchlist-form/watchlist-form.schema";
import { buildSelectedProfileFormPatch } from "@/ui/features/watchlist/yahoo-profile/watchlist-yahoo-profile.helpers";

export interface UseWatchlistFormDrawerOptions {
  readonly open: boolean;
  readonly instrument: WatchlistInstrumentDto | null;
  readonly benchmarkOptions: readonly WatchlistInstrumentDto[];
  readonly onSubmit: (
    values: CreateWatchlistInstrumentInput,
  ) => Promise<void> | void;
}

export function useWatchlistFormDrawer({
  open,
  instrument,
  benchmarkOptions,
  onSubmit,
}: UseWatchlistFormDrawerOptions) {
  const [yahooProfileOpen, setYahooProfileOpen] = useState(false);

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

  const form = useForm<WatchlistFormValues>({
    resolver: zodResolver(WatchlistFormSchema),
    defaultValues: getWatchlistFormDefaults(instrument, defaultBenchmarkId),
  });
  const { reset, getValues, setValue, formState } = form;

  const defaultBenchmarkIdRef = useRef<string | null>(defaultBenchmarkId);
  defaultBenchmarkIdRef.current = defaultBenchmarkId;

  useEffect(() => {
    if (open) {
      reset(
        getWatchlistFormDefaults(instrument, defaultBenchmarkIdRef.current),
      );
      setYahooProfileOpen(false);
    }
  }, [open, instrument, reset]);

  useEffect(() => {
    if (
      open &&
      instrument === null &&
      defaultBenchmarkId !== null &&
      getValues("benchmarkInstrumentId") === NO_SELECTION &&
      !formState.dirtyFields.benchmarkInstrumentId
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
    formState.dirtyFields.benchmarkInstrumentId,
  ]);

  const watchedType = form.watch("type");
  const isIndexType = watchedType === "index";

  useEffect(() => {
    if (isIndexType) {
      setValue("linkedVehicleId", NO_SELECTION, { shouldValidate: false });
    }
  }, [isIndexType, setValue]);

  async function handleFormSubmit(values: WatchlistFormValues) {
    const payload = buildWatchlistInstrumentPayload(values);
    if (payload !== null) {
      await onSubmit(payload);
    }
  }

  function handleApplyYahooProfile(
    selectedKeys: ReadonlySet<ProfileEnrichFieldKey>,
    proposedPatch: WatchlistProfileProposedPatchDto,
  ) {
    const patch = buildSelectedProfileFormPatch(selectedKeys, proposedPatch);
    const entries = Object.entries(patch) as Array<
      [keyof typeof patch, string | undefined]
    >;
    for (const [key, value] of entries) {
      if (value !== undefined) {
        setValue(key, value, { shouldValidate: true, shouldDirty: true });
      }
    }
    const count = selectedKeys.size;
    toast.success(
      `${count} ${count === 1 ? "campo aplicado" : "campos aplicados"} al formulario. Revisa y guarda la ficha.`,
    );
  }

  return {
    form,
    isIndexType,
    selectableBenchmarks,
    vehicles: vehiclesQuery.data?.vehicles ?? [],
    yahooProfileOpen,
    setYahooProfileOpen,
    getCurrentProfileValues: () =>
      extractCurrentProfileValuesFromForm(getValues()),
    handleFormSubmit,
    handleApplyYahooProfile,
  };
}
