import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useMemo } from "react";
import {
  type UseFormRegister,
  useFieldArray,
  useForm,
} from "react-hook-form";
import { z } from "zod";
import type { ListCatalogOptionsResponseDto } from "@/shared/contracts/catalog-options.contract";
import {
  type UpsertAnnualReturnsByYearInput,
  UpsertAnnualReturnsByYearInputSchema,
} from "@/shared/contracts/instruments.contract";
import { parsePercentInputToBps } from "@/shared/formatters";
import { DrawerShell } from "@/ui/components/DrawerShell";
import { InlineBanner } from "@/ui/components/InlineBanner";
import {
  getInstrumentBadgeLabel,
  getInstrumentIdentifierText,
  type HistoricalInstrumentLike,
  parseYearInput,
} from "@/ui/components/domain/historical/historical-utils";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import { Input } from "@/ui/components/ui/input";

const FORM_ID = "add-year-batch-form";

const AddYearBatchFormSchema = z
  .object({
    yearInput: z.string(),
    rows: z.array(
      z.object({
        instrumentId: z.string().uuid(),
        returnInput: z.string(),
      }),
    ),
  })
  .superRefine((data, ctx) => {
    const year = parseYearInput(data.yearInput);
    if (year === null) {
      ctx.addIssue({
        code: "custom",
        path: ["yearInput"],
        message: "Introduce un año válido entre 1900 y 2100",
      });
    }

    let filledCount = 0;
    data.rows.forEach((row, index) => {
      if (row.returnInput.trim().length === 0) {
        return;
      }
      filledCount += 1;
      const bps = parsePercentInputToBps(row.returnInput);
      if (bps === null) {
        ctx.addIssue({
          code: "custom",
          path: ["rows", index, "returnInput"],
          message: "Porcentaje inválido (-100,00% a +10.000,00%)",
        });
      }
    });

    if (filledCount === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["rows"],
        message: "Introduce al menos una rentabilidad para guardar el año.",
      });
    }
  });

type AddYearBatchFormValues = z.infer<typeof AddYearBatchFormSchema>;

function buildAddYearBatchPayload(
  values: AddYearBatchFormValues,
): UpsertAnnualReturnsByYearInput | null {
  const year = parseYearInput(values.yearInput);
  if (year === null) {
    return null;
  }

  const entries: Array<{ instrumentId: string; returnBps: number }> = [];
  for (const row of values.rows) {
    if (row.returnInput.trim().length === 0) {
      continue;
    }
    const returnBps = parsePercentInputToBps(row.returnInput);
    if (returnBps !== null) {
      entries.push({ instrumentId: row.instrumentId, returnBps });
    }
  }

  return UpsertAnnualReturnsByYearInputSchema.parse({ year, entries });
}

interface AddYearBatchInstrumentRowProps {
  instrument: HistoricalInstrumentLike;
  catalogOptions?: ListCatalogOptionsResponseDto | undefined;
  index: number;
  rowError: string | undefined;
  register: UseFormRegister<AddYearBatchFormValues>;
}

function AddYearBatchInstrumentRow({
  instrument,
  catalogOptions,
  index,
  rowError,
  register,
}: AddYearBatchInstrumentRowProps) {
  const identifierText = getInstrumentIdentifierText(instrument);

  return (
    <div className="space-y-1.5 rounded-control border border-border bg-surface p-3">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex items-center gap-2">
            <p className="truncate text-[13px] font-medium text-ink-primary">
              {instrument.name}
            </p>
            <Badge
              variant={instrument.isBenchmark ? "brand" : "neutral"}
              className="shrink-0"
            >
              {getInstrumentBadgeLabel(instrument, catalogOptions)}
            </Badge>
          </div>
          {identifierText !== null && (
            <p className="truncate text-[11px] text-ink-muted">
              {identifierText}
            </p>
          )}
        </div>

        <div className="relative w-28 shrink-0">
          <Input
            type="text"
            inputMode="decimal"
            placeholder="Ej. +8,50"
            aria-label={`Rentabilidad de ${instrument.name}`}
            aria-invalid={rowError !== undefined ? "true" : undefined}
            className="h-8 pr-7 text-right tabular-nums"
            {...register(`rows.${index}.returnInput`)}
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-ink-muted"
          >
            %
          </span>
        </div>
      </div>

      {rowError !== undefined && (
        <p role="alert" className="text-xs text-negative">
          {rowError}
        </p>
      )}
    </div>
  );
}

export interface AddYearBatchDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  instruments: readonly HistoricalInstrumentLike[];
  catalogOptions?: ListCatalogOptionsResponseDto | undefined;
  existingYears?: readonly number[];
  defaultYear: number;
  onSubmit: (input: UpsertAnnualReturnsByYearInput) => Promise<void> | void;
  isSubmitting?: boolean;
  submitError?: string | null;
}

export function AddYearBatchDrawer({
  open,
  onOpenChange,
  instruments,
  catalogOptions,
  existingYears = [],
  defaultYear,
  onSubmit,
  isSubmitting = false,
  submitError = null,
}: AddYearBatchDrawerProps) {
  const defaultValues = useMemo<AddYearBatchFormValues>(
    () => ({
      yearInput: String(defaultYear),
      rows: instruments.map((instrument) => ({
        instrumentId: instrument.id,
        returnInput: "",
      })),
    }),
    [defaultYear, instruments],
  );

  const {
    register,
    control,
    handleSubmit,
    reset,
    watch,
    formState: { errors },
  } = useForm<AddYearBatchFormValues>({
    resolver: zodResolver(AddYearBatchFormSchema),
    defaultValues,
  });

  const { fields } = useFieldArray({ control, name: "rows" });

  useEffect(() => {
    if (open) {
      reset(defaultValues);
    }
  }, [open, defaultValues, reset]);

  const parsedWatchedYear = parseYearInput(watch("yearInput"));
  const yearAlreadyExists =
    parsedWatchedYear !== null && existingYears.includes(parsedWatchedYear);

  function handleOpenChange(nextOpen: boolean) {
    if (isSubmitting && !nextOpen) {
      return;
    }
    onOpenChange(nextOpen);
  }

  async function handleFormSubmit(values: AddYearBatchFormValues) {
    const payload = buildAddYearBatchPayload(values);
    if (payload !== null) {
      await onSubmit(payload);
    }
  }

  const instrumentById = useMemo(() => {
    const map = new Map<string, HistoricalInstrumentLike>();
    for (const instrument of instruments) {
      map.set(instrument.id, instrument);
    }
    return map;
  }, [instruments]);

  const rowsRootError =
    errors.rows?.root?.message ??
    (typeof errors.rows?.message === "string"
      ? errors.rows.message
      : undefined);

  return (
    <DrawerShell
      open={open}
      onOpenChange={handleOpenChange}
      title="Añadir año"
      description="Registra la rentabilidad anual de un ejercicio concreto para varios instrumentos a la vez."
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
            {isSubmitting ? "Guardando..." : "Guardar año"}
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

        <div className="space-y-1.5">
          <label
            htmlFor="batch-year-input"
            className="block text-[13px] font-medium text-ink-primary"
          >
            Año
          </label>
          <Input
            id="batch-year-input"
            type="text"
            inputMode="numeric"
            maxLength={4}
            placeholder="2026"
            aria-invalid={errors.yearInput !== undefined ? "true" : undefined}
            aria-describedby={
              errors.yearInput !== undefined ? "batch-year-error" : undefined
            }
            className="w-32 tabular-nums"
            {...register("yearInput")}
          />
          {errors.yearInput?.message !== undefined && (
            <p
              id="batch-year-error"
              role="alert"
              className="text-xs text-negative"
            >
              {errors.yearInput.message}
            </p>
          )}
          {yearAlreadyExists && (
            <InlineBanner
              variant="info"
              message={`El año ${parsedWatchedYear} ya tiene registros. Los campos que rellenes sobrescribirán el dato existente de esos instrumentos.`}
            />
          )}
        </div>

        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[13px] font-semibold text-ink-primary">
              Rentabilidades por instrumento
            </h3>
            <span className="text-xs text-ink-muted">
              Deja vacío para omitir
            </span>
          </div>

          {rowsRootError !== undefined && (
            <p role="alert" className="text-xs text-negative">
              {rowsRootError}
            </p>
          )}

          <div className="space-y-2.5">
            {fields.map((field, index) => {
              const instrument = instrumentById.get(field.instrumentId);
              if (instrument === undefined) {
                return null;
              }
              return (
                <AddYearBatchInstrumentRow
                  key={field.id}
                  instrument={instrument}
                  catalogOptions={catalogOptions}
                  index={index}
                  rowError={errors.rows?.[index]?.returnInput?.message}
                  register={register}
                />
              );
            })}
          </div>
        </div>
      </form>
    </DrawerShell>
  );
}
