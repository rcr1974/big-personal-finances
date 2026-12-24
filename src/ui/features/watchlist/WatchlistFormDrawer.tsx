import { zodResolver } from "@hookform/resolvers/zod";
import { ExternalLink, Plus, Trash2, X } from "lucide-react";
import { type KeyboardEvent, useEffect, useMemo, useRef, useState } from "react";
import { Controller, useFieldArray, useForm } from "react-hook-form";
import { z } from "zod";
import { OptionalYahooTickerInputSchema } from "@/shared/contracts/common.contract";
import {
  InstrumentTypeSchema,
  type WatchlistLinkProvider,
  WatchlistLinkProviderSchema,
} from "@/shared/contracts/enums.contract";
import {
  type CreateWatchlistInstrumentInput,
  CreateWatchlistInstrumentInputSchema,
  isSafeHttpsUrl,
  SafeHttpsUrlSchema,
  TerBpsSchema,
  type WatchlistInstrumentDto,
  WatchlistTagInputSchema,
} from "@/shared/contracts/watchlist.contract";
import { formatBpsToPercent, parsePercentInputToBps } from "@/shared/formatters";
import { useVehicles } from "@/ui/api/vehicles.api";
import { DrawerShell } from "@/ui/components/DrawerShell";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { INSTRUMENT_TYPE_OPTIONS } from "@/ui/components/domain/historical/historical-utils";
import { Button } from "@/ui/components/ui/button";
import { Input } from "@/ui/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/components/ui/select";
import { Textarea } from "@/ui/components/ui/textarea";

const FORM_ID = "watchlist-instrument-form";
const NO_SELECTION = "__none__";
const MAX_TAGS = 15;
const MAX_LINKS = 10;

const WATCHLIST_LINK_PROVIDER_OPTIONS: readonly {
  readonly value: WatchlistLinkProvider;
  readonly label: string;
}[] = [
  { value: "morningstar", label: "Morningstar" },
  { value: "finect", label: "Finect" },
  { value: "justetf", label: "JustETF" },
  { value: "prospectus", label: "Folleto / KID" },
  { value: "other", label: "Otro" },
];

function parseTerInputToBps(raw: string): number | null {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return null;
  }
  const bps = parsePercentInputToBps(trimmed);
  if (bps === null) {
    return Number.NaN;
  }
  const validated = TerBpsSchema.safeParse(bps);
  return validated.success ? validated.data : Number.NaN;
}

function formatTerBpsToInput(terBps: number | null): string {
  if (terBps === null) {
    return "";
  }
  return formatBpsToPercent(terBps, { showSign: false, decimals: 2 }).replace(
    /%$/,
    "",
  );
}

const WatchlistFormSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "El nombre es obligatorio")
      .max(120, "Máximo 120 caracteres"),
    type: InstrumentTypeSchema,
    assetManager: z.string().trim().max(100, "Máximo 100 caracteres"),
    isin: z.string().trim().max(20, "Máximo 20 caracteres"),
    ticker: z.string().trim().max(24, "Máximo 24 caracteres"),
    yahooTicker: z.string().superRefine((raw, ctx) => {
      const parsed = OptionalYahooTickerInputSchema.safeParse(raw);
      if (!parsed.success) {
        ctx.addIssue({
          code: "custom",
          message:
            parsed.error.issues[0]?.message ??
            "Formato de ticker Yahoo no válido (ej. VWCE.DE o 0P00000RQC.F)",
        });
      }
    }),
    morningstarId: z.string().trim().max(32, "Máximo 32 caracteres"),
    terInput: z.string(),
    linkedVehicleId: z.string(),
    benchmarkInstrumentId: z.string(),
    benchmarkLabel: z.string().trim().max(120, "Máximo 120 caracteres"),
    description: z.string().trim().max(2000, "Máximo 2000 caracteres"),
    notes: z.string().trim().max(2000, "Máximo 2000 caracteres"),
    tags: z.array(WatchlistTagInputSchema).max(MAX_TAGS, "Máximo 15 etiquetas"),
    links: z
      .array(
        z.object({
          provider: WatchlistLinkProviderSchema,
          label: z
            .string()
            .trim()
            .min(1, "La etiqueta es obligatoria")
            .max(60, "Máximo 60 caracteres"),
          url: SafeHttpsUrlSchema,
        }),
      )
      .max(MAX_LINKS, "Máximo 10 enlaces"),
  })
  .superRefine((data, ctx) => {
    const parsedTer = parseTerInputToBps(data.terInput);
    if (parsedTer !== null && Number.isNaN(parsedTer)) {
      ctx.addIssue({
        code: "custom",
        path: ["terInput"],
        message: "Introduce un TER válido entre 0,00% y 100,00%",
      });
    }
  });

type WatchlistFormValues = z.infer<typeof WatchlistFormSchema>;

function getDefaultValues(
  instrument: WatchlistInstrumentDto | null | undefined,
  defaultBenchmarkId: string | null,
): WatchlistFormValues {
  if (instrument !== null && instrument !== undefined) {
    return {
      name: instrument.name,
      type: instrument.type,
      assetManager: instrument.assetManager ?? "",
      isin: instrument.isin ?? "",
      ticker: instrument.ticker ?? "",
      yahooTicker: instrument.yahooTicker ?? "",
      morningstarId: instrument.morningstarId ?? "",
      terInput: formatTerBpsToInput(instrument.terBps),
      linkedVehicleId:
        instrument.type === "index"
          ? NO_SELECTION
          : (instrument.linkedVehicleId ?? NO_SELECTION),
      benchmarkInstrumentId: instrument.benchmarkInstrumentId ?? NO_SELECTION,
      benchmarkLabel: instrument.benchmarkLabel ?? "",
      description: instrument.description ?? "",
      notes: instrument.notes ?? "",
      tags: [...instrument.tags],
      links: instrument.links.map((link) => ({
        provider: link.provider,
        label: link.label,
        url: link.url,
      })),
    };
  }

  return {
    name: "",
    type: "fund",
    assetManager: "",
    isin: "",
    ticker: "",
    yahooTicker: "",
    morningstarId: "",
    terInput: "",
    linkedVehicleId: NO_SELECTION,
    benchmarkInstrumentId: defaultBenchmarkId ?? NO_SELECTION,
    benchmarkLabel: "",
    description: "",
    notes: "",
    tags: [],
    links: [],
  };
}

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

  const [tagDraft, setTagDraft] = useState("");
  const [tagError, setTagError] = useState<string | null>(null);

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
    defaultValues: getDefaultValues(instrument, defaultBenchmarkId),
  });

  const {
    fields: linkFields,
    append: appendLink,
    remove: removeLink,
  } = useFieldArray({
    control,
    name: "links",
  });

  const defaultBenchmarkIdRef = useRef<string | null>(defaultBenchmarkId);
  defaultBenchmarkIdRef.current = defaultBenchmarkId;

  useEffect(() => {
    if (open) {
      reset(getDefaultValues(instrument, defaultBenchmarkIdRef.current));
      setTagDraft("");
      setTagError(null);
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

  const suggestedTags = useMemo(() => {
    const existingNormalized = new Set(
      watchedTags.map((t) => t.toLocaleLowerCase("es-ES")),
    );
    return availableTags.filter(
      (tag) => !existingNormalized.has(tag.toLocaleLowerCase("es-ES")),
    );
  }, [availableTags, watchedTags]);

  function handleOpenChange(nextOpen: boolean) {
    if (isSubmitting && !nextOpen) {
      return;
    }
    onOpenChange(nextOpen);
  }

  function handleAddTag(rawTag?: string) {
    const source = rawTag ?? tagDraft;
    const parsed = WatchlistTagInputSchema.safeParse(source);
    if (!parsed.success) {
      setTagError(parsed.error.issues[0]?.message ?? "Etiqueta no válida");
      return;
    }

    if (watchedTags.length >= MAX_TAGS) {
      setTagError("Máximo 15 etiquetas por instrumento.");
      return;
    }

    const normalizedNew = parsed.data.toLocaleLowerCase("es-ES");
    const alreadyExists = watchedTags.some(
      (existing) => existing.toLocaleLowerCase("es-ES") === normalizedNew,
    );
    if (alreadyExists) {
      setTagError(`La etiqueta «${parsed.data}» ya está añadida.`);
      return;
    }

    setValue("tags", [...watchedTags, parsed.data], { shouldValidate: true });
    setTagDraft("");
    setTagError(null);
  }

  function handleTagKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      event.preventDefault();
      handleAddTag();
    }
  }

  function handleRemoveTag(tagToRemove: string) {
    setValue(
      "tags",
      watchedTags.filter((tag) => tag !== tagToRemove),
      { shouldValidate: true },
    );
    setTagError(null);
  }

  function handleAddLink() {
    if (linkFields.length >= MAX_LINKS) {
      return;
    }
    appendLink({
      provider: "morningstar",
      label: "",
      url: "",
    });
  }

  async function handleFormSubmit(values: WatchlistFormValues) {
    const parsedTer = parseTerInputToBps(values.terInput);
    if (parsedTer !== null && Number.isNaN(parsedTer)) {
      return;
    }

    const payload = CreateWatchlistInstrumentInputSchema.parse({
      name: values.name,
      isin: values.isin.length > 0 ? values.isin : null,
      ticker: values.ticker.length > 0 ? values.ticker : null,
      yahooTicker: values.yahooTicker,
      morningstarId:
        values.morningstarId.length > 0 ? values.morningstarId : null,
      type: values.type,
      assetManager: values.assetManager.length > 0 ? values.assetManager : null,
      terBps: parsedTer,
      benchmarkInstrumentId:
        values.benchmarkInstrumentId === NO_SELECTION
          ? null
          : values.benchmarkInstrumentId,
      benchmarkLabel:
        values.benchmarkLabel.length > 0 ? values.benchmarkLabel : null,
      linkedVehicleId:
        values.type === "index" || values.linkedVehicleId === NO_SELECTION
          ? null
          : values.linkedVehicleId,
      description: values.description.length > 0 ? values.description : null,
      notes: values.notes.length > 0 ? values.notes : null,
      links: values.links,
      tags: values.tags,
    });

    await onSubmit(payload);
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
          <Button type="submit" form={FORM_ID} disabled={isSubmitting}>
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
        id={FORM_ID}
        noValidate
        onSubmit={(event) => {
          void handleSubmit(handleFormSubmit)(event);
        }}
        className="space-y-6"
      >
        {submitError !== null && submitError.length > 0 && (
          <InlineBanner variant="error" message={submitError} />
        )}

        {/* Bloque 1: Identificación */}
        <section className="space-y-4">
          <h3 className="text-[13px] font-semibold text-ink-primary">
            Identificación
          </h3>

          <div className="space-y-1.5">
            <label
              htmlFor="watchlist-name"
              className="block text-[13px] font-medium text-ink-primary"
            >
              Nombre del instrumento *
            </label>
            <Input
              id="watchlist-name"
              placeholder="Ej. Fidelity MSCI World Index Fund"
              maxLength={120}
              aria-invalid={errors.name !== undefined ? "true" : undefined}
              aria-describedby={
                errors.name !== undefined ? "watchlist-name-error" : undefined
              }
              {...register("name")}
            />
            {errors.name?.message !== undefined && (
              <p
                id="watchlist-name-error"
                role="alert"
                className="text-xs text-negative"
              >
                {errors.name.message}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="watchlist-type"
                className="block text-[13px] font-medium text-ink-primary"
              >
                Tipo de instrumento *
              </label>
              <Controller
                name="type"
                control={control}
                render={({ field }) => (
                  <Select
                    value={field.value}
                    onValueChange={field.onChange}
                    disabled={isSystemBenchmark}
                  >
                    <SelectTrigger
                      id="watchlist-type"
                      aria-invalid={
                        errors.type !== undefined ? "true" : undefined
                      }
                    >
                      <SelectValue placeholder="Selecciona un tipo" />
                    </SelectTrigger>
                    <SelectContent>
                      {INSTRUMENT_TYPE_OPTIONS.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="watchlist-asset-manager"
                className="block text-[13px] font-medium text-ink-primary"
              >
                Gestora / Emisor
              </label>
              <Input
                id="watchlist-asset-manager"
                placeholder="Ej. Fidelity International"
                maxLength={100}
                aria-invalid={
                  errors.assetManager !== undefined ? "true" : undefined
                }
                {...register("assetManager")}
              />
              {errors.assetManager?.message !== undefined && (
                <p role="alert" className="text-xs text-negative">
                  {errors.assetManager.message}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="watchlist-isin"
                className="block text-[13px] font-medium text-ink-primary"
              >
                ISIN
              </label>
              <Input
                id="watchlist-isin"
                placeholder="IE00BYX5NX33"
                maxLength={20}
                className="font-mono uppercase"
                aria-invalid={errors.isin !== undefined ? "true" : undefined}
                {...register("isin")}
              />
              {errors.isin?.message !== undefined && (
                <p role="alert" className="text-xs text-negative">
                  {errors.isin.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="watchlist-yahoo-ticker"
                className="block text-[13px] font-medium text-ink-primary"
              >
                Ticker Yahoo Finance
              </label>
              <Input
                id="watchlist-yahoo-ticker"
                placeholder="Ej. VWCE.DE o 0P00000RQC.F"
                maxLength={24}
                className="font-mono uppercase"
                aria-invalid={
                  errors.yahooTicker !== undefined ? "true" : undefined
                }
                aria-describedby={
                  errors.yahooTicker !== undefined
                    ? "watchlist-yahoo-ticker-error"
                    : undefined
                }
                {...register("yahooTicker")}
              />
              {errors.yahooTicker?.message !== undefined && (
                <p
                  id="watchlist-yahoo-ticker-error"
                  role="alert"
                  className="text-xs text-negative"
                >
                  {errors.yahooTicker.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="watchlist-ticker"
                className="block text-[13px] font-medium text-ink-primary"
              >
                Ticker
              </label>
              <Input
                id="watchlist-ticker"
                placeholder="Ej. VUAA"
                maxLength={24}
                className="font-mono uppercase"
                aria-invalid={errors.ticker !== undefined ? "true" : undefined}
                {...register("ticker")}
              />
              {errors.ticker?.message !== undefined && (
                <p role="alert" className="text-xs text-negative">
                  {errors.ticker.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="watchlist-morningstar-id"
                className="block text-[13px] font-medium text-ink-primary"
              >
                ID de Morningstar
              </label>
              <Input
                id="watchlist-morningstar-id"
                placeholder="F00000X06T"
                maxLength={32}
                className="font-mono uppercase"
                aria-invalid={
                  errors.morningstarId !== undefined ? "true" : undefined
                }
                {...register("morningstarId")}
              />
              {errors.morningstarId?.message !== undefined && (
                <p role="alert" className="text-xs text-negative">
                  {errors.morningstarId.message}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="watchlist-ter"
                className="block text-[13px] font-medium text-ink-primary"
              >
                TER anual (%)
              </label>
              <div className="relative">
                <Input
                  id="watchlist-ter"
                  type="text"
                  inputMode="decimal"
                  placeholder="Ej. 0,12"
                  aria-invalid={
                    errors.terInput !== undefined ? "true" : undefined
                  }
                  aria-describedby={
                    errors.terInput !== undefined
                      ? "watchlist-ter-error"
                      : undefined
                  }
                  className="pr-8 text-right tabular-nums"
                  {...register("terInput")}
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-ink-muted"
                >
                  %
                </span>
              </div>
              {errors.terInput?.message !== undefined && (
                <p
                  id="watchlist-ter-error"
                  role="alert"
                  className="text-xs text-negative"
                >
                  {errors.terInput.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="watchlist-linked-vehicle"
                className="block text-[13px] font-medium text-ink-primary"
              >
                Vínculo informativo con Cartera
              </label>
              <Controller
                name="linkedVehicleId"
                control={control}
                render={({ field }) => (
                  <Select
                    value={field.value}
                    onValueChange={field.onChange}
                    disabled={isIndexType}
                  >
                    <SelectTrigger
                      id="watchlist-linked-vehicle"
                      className="min-w-0 [&>span]:truncate"
                    >
                      <SelectValue placeholder="Sin vincular (solo seguimiento)" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NO_SELECTION}>
                        Sin vincular (solo seguimiento)
                      </SelectItem>
                      {vehicles.map((vehicle) => (
                        <SelectItem key={vehicle.id} value={vehicle.id}>
                          {vehicle.name} · {vehicle.institution}
                          {vehicle.archivedAt !== null ? " (Archivado)" : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </div>
          </div>
        </section>

        {/* Bloque 2: Benchmark de referencia */}
        <section className="space-y-4 border-t border-border pt-5">
          <h3 className="text-[13px] font-semibold text-ink-primary">
            Benchmark de referencia
          </h3>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="min-w-0 space-y-1.5">
              <label
                htmlFor="watchlist-benchmark-id"
                className="block text-[13px] font-medium text-ink-primary"
              >
                Índice de referencia
              </label>
              <Controller
                name="benchmarkInstrumentId"
                control={control}
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger
                      id="watchlist-benchmark-id"
                      className="min-w-0 [&>span]:truncate"
                    >
                      <SelectValue placeholder="Sin índice seleccionado" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NO_SELECTION}>
                        Sin índice seleccionado
                      </SelectItem>
                      {selectableBenchmarks.map((benchmark) => (
                        <SelectItem key={benchmark.id} value={benchmark.id}>
                          {benchmark.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="watchlist-benchmark-label"
                className="block text-[13px] font-medium text-ink-primary"
              >
                Benchmark alternativo (opcional)
              </label>
              <Input
                id="watchlist-benchmark-label"
                placeholder="Ej. MSCI World Small Cap Net EUR"
                maxLength={120}
                aria-invalid={
                  errors.benchmarkLabel !== undefined ? "true" : undefined
                }
                {...register("benchmarkLabel")}
              />
              {errors.benchmarkLabel?.message !== undefined && (
                <p role="alert" className="text-xs text-negative">
                  {errors.benchmarkLabel.message}
                </p>
              )}
            </div>
          </div>
        </section>

        {/* Bloque 3: Tesis, notas y etiquetas */}
        <section className="space-y-4 border-t border-border pt-5">
          <h3 className="text-[13px] font-semibold text-ink-primary">
            Tesis, notas y etiquetas
          </h3>

          <div className="space-y-1.5">
            <label
              htmlFor="watchlist-description"
              className="block text-[13px] font-medium text-ink-primary"
            >
              Descripción
            </label>
            <Textarea
              id="watchlist-description"
              placeholder="Ej. Fondo indexado de acumulación que replica renta variable de países desarrollados."
              maxLength={2000}
              rows={3}
              aria-invalid={
                errors.description !== undefined ? "true" : undefined
              }
              {...register("description")}
            />
            {errors.description?.message !== undefined && (
              <p role="alert" className="text-xs text-negative">
                {errors.description.message}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="watchlist-notes"
              className="block text-[13px] font-medium text-ink-primary"
            >
              Notas personales
            </label>
            <Textarea
              id="watchlist-notes"
              placeholder="Ej. Candidato principal por bajas comisiones y excelente réplica frente al índice."
              maxLength={2000}
              rows={3}
              aria-invalid={errors.notes !== undefined ? "true" : undefined}
              {...register("notes")}
            />
            {errors.notes?.message !== undefined && (
              <p role="alert" className="text-xs text-negative">
                {errors.notes.message}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="watchlist-tag-input"
                className="block text-[13px] font-medium text-ink-primary"
              >
                Etiquetas personales
              </label>
              <span className="text-xs text-ink-muted tabular-nums">
                {watchedTags.length}/{MAX_TAGS}
              </span>
            </div>

            {watchedTags.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {watchedTags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1 rounded-full border border-brand/20 bg-brand-soft px-2.5 py-0.5 text-xs font-medium text-brand"
                  >
                    <span>#{tag}</span>
                    <button
                      type="button"
                      aria-label={`Quitar etiqueta ${tag}`}
                      onClick={() => handleRemoveTag(tag)}
                      className="inline-flex h-4 w-4 cursor-pointer items-center justify-center rounded-full text-brand/70 transition-colors hover:bg-brand/10 hover:text-brand"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            <div className="flex items-center gap-2">
              <Input
                id="watchlist-tag-input"
                aria-label="Añadir etiqueta"
                value={tagDraft}
                onChange={(event) => {
                  setTagDraft(event.target.value);
                  if (tagError !== null) {
                    setTagError(null);
                  }
                }}
                onKeyDown={handleTagKeyDown}
                placeholder="Ej. RV Global, Bajo TER, Quality..."
                maxLength={40}
                aria-invalid={tagError !== null ? "true" : undefined}
              />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => handleAddTag()}
              >
                Añadir
              </Button>
            </div>

            {tagError !== null && (
              <p role="alert" className="text-xs text-negative">
                {tagError}
              </p>
            )}

            {suggestedTags.length > 0 && watchedTags.length < MAX_TAGS && (
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <span className="text-[11px] text-ink-muted">Sugerencias:</span>
                {suggestedTags.slice(0, 6).map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => handleAddTag(tag)}
                    className="cursor-pointer rounded-full border border-border bg-surface-subtle px-2 py-0.5 text-[11px] text-ink-secondary transition-colors hover:border-brand/30 hover:bg-brand-soft hover:text-brand"
                  >
                    + #{tag}
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Bloque 4: Enlaces externos */}
        <section className="space-y-3 border-t border-border pt-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-[13px] font-semibold text-ink-primary">
                Enlaces externos (https://)
              </h3>
              <p className="text-xs text-ink-muted">
                Fichas de Morningstar, Finect, JustETF o folleto KID.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-ink-muted tabular-nums">
                {linkFields.length}/{MAX_LINKS}
              </span>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={linkFields.length >= MAX_LINKS}
                onClick={handleAddLink}
              >
                <Plus className="h-3.5 w-3.5" />
                Añadir enlace
              </Button>
            </div>
          </div>

          {linkFields.length === 0 ? (
            <p className="rounded-control border border-dashed border-border bg-surface-subtle/40 px-3 py-3 text-xs text-ink-muted">
              Aún no has guardado enlaces externos para este instrumento.
            </p>
          ) : (
            <div className="space-y-3">
              {linkFields.map((field, index) => {
                const labelError = errors.links?.[index]?.label?.message;
                const urlError = errors.links?.[index]?.url?.message;
                const currentUrl = watchedLinks[index]?.url?.trim() ?? "";
                const canPreviewLink = isSafeHttpsUrl(currentUrl);

                return (
                  <div
                    key={field.id}
                    className="space-y-2.5 rounded-control border border-border bg-surface-subtle/30 p-3"
                  >
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-[150px_1fr_auto]">
                      <Controller
                        name={`links.${index}.provider`}
                        control={control}
                        render={({ field: providerField }) => (
                          <Select
                            value={providerField.value}
                            onValueChange={providerField.onChange}
                          >
                            <SelectTrigger
                              aria-label={`Proveedor del enlace ${index + 1}`}
                              className="h-8 text-xs"
                            >
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {WATCHLIST_LINK_PROVIDER_OPTIONS.map((option) => (
                                <SelectItem
                                  key={option.value}
                                  value={option.value}
                                >
                                  {option.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )}
                      />

                      <div>
                        <Input
                          placeholder="Ej. Ficha Morningstar"
                          maxLength={60}
                          aria-label={`Etiqueta del enlace ${index + 1}`}
                          aria-invalid={
                            labelError !== undefined ? "true" : undefined
                          }
                          className="h-8 text-xs"
                          {...register(`links.${index}.label`)}
                        />
                        {labelError !== undefined && (
                          <p role="alert" className="mt-1 text-xs text-negative">
                            {labelError}
                          </p>
                        )}
                      </div>

                      <div className="flex items-start justify-end gap-1">
                        {canPreviewLink && (
                          <a
                            href={currentUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Abrir enlace ${index + 1} en nueva pestaña`}
                            title="Abrir en nueva pestaña"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-control text-ink-muted transition-colors hover:bg-surface-hover hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        )}
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-ink-muted hover:text-negative"
                          aria-label={`Eliminar enlace ${index + 1}`}
                          onClick={() => removeLink(index)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>

                    <div>
                      <Input
                        type="url"
                        placeholder="https://www.morningstar.es/..."
                        maxLength={500}
                        aria-label={`URL del enlace ${index + 1}`}
                        aria-invalid={
                          urlError !== undefined ? "true" : undefined
                        }
                        className="h-8 font-mono text-xs"
                        {...register(`links.${index}.url`)}
                      />
                      {urlError !== undefined && (
                        <p role="alert" className="mt-1 text-xs text-negative">
                          {urlError}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </form>
    </DrawerShell>
  );
}
