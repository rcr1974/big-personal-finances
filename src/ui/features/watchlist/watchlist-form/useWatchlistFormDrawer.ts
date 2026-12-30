import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useMemo, useRef, useState } from "react";
import { useForm, type UseFormReturn } from "react-hook-form";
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
  readonly defaultInstrumentType?: string;
  readonly onSubmit: (
    values: CreateWatchlistInstrumentInput,
  ) => Promise<void> | void;
}

function useWatchlistFormLifecycle(params: {
  readonly open: boolean;
  readonly instrument: WatchlistInstrumentDto | null;
  readonly defaultBenchmarkId: string | null;
  readonly defaultInstrumentType: string;
  readonly isIndexType: boolean;
  readonly form: UseFormReturn<WatchlistFormValues>;
  readonly onResetDialogs: () => void;
}) {
  const {
    open,
    instrument,
    defaultBenchmarkId,
    defaultInstrumentType,
    isIndexType,
    form,
    onResetDialogs,
  } = params;
  const { reset, getValues, setValue, formState } = form;

  const defaultBenchmarkIdRef = useRef<string | null>(defaultBenchmarkId);
  defaultBenchmarkIdRef.current = defaultBenchmarkId;

  useEffect(() => {
    if (open) {
      reset(
        getWatchlistFormDefaults(
          instrument,
          defaultBenchmarkIdRef.current,
          defaultInstrumentType,
        ),
      );
      onResetDialogs();
    }
  }, [open, instrument, defaultInstrumentType, reset, onResetDialogs]);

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

  useEffect(() => {
    if (isIndexType) {
      setValue("linkedVehicleId", NO_SELECTION, { shouldValidate: false });
    }
  }, [isIndexType, setValue]);
}

function applyProfilePatchToForm(
  setValue: UseFormReturn<WatchlistFormValues>["setValue"],
  selectedKeys: ReadonlySet<ProfileEnrichFieldKey>,
  proposedPatch: WatchlistProfileProposedPatchDto,
): void {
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

export function useWatchlistFormDrawer({
  open,
  instrument,
  benchmarkOptions,
  defaultInstrumentType = "fund",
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
    defaultValues: getWatchlistFormDefaults(
      instrument,
      defaultBenchmarkId,
      defaultInstrumentType,
    ),
  });

  const isIndexType = form.watch("type") === "index";
  const closeYahooProfile = useMemo(() => () => setYahooProfileOpen(false), []);

  useWatchlistFormLifecycle({
    open,
    instrument,
    defaultBenchmarkId,
    defaultInstrumentType,
    isIndexType,
    form,
    onResetDialogs: closeYahooProfile,
  });

  async function handleFormSubmit(values: WatchlistFormValues) {
    const payload = buildWatchlistInstrumentPayload(values);
    if (payload !== null) {
      await onSubmit(payload);
    }
  }

  return {
    form,
    isIndexType,
    selectableBenchmarks,
    vehicles: vehiclesQuery.data?.vehicles ?? [],
    yahooProfileOpen,
    setYahooProfileOpen,
    getCurrentProfileValues: () =>
      extractCurrentProfileValuesFromForm(form.getValues()),
    handleFormSubmit,
    handleApplyYahooProfile: (
      selectedKeys: ReadonlySet<ProfileEnrichFieldKey>,
      proposedPatch: WatchlistProfileProposedPatchDto,
    ) => applyProfilePatchToForm(form.setValue, selectedKeys, proposedPatch),
  };
}
