import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, Trash2 } from "lucide-react";
import { useEffect, useMemo } from "react";
import { useFieldArray, useForm } from "react-hook-form";
import { z } from "zod";
import {
  type UpsertAnnualReturnsInput,
  UpsertAnnualReturnsInputSchema,
} from "@/shared/contracts/instruments.contract";
import type { WatchlistInstrumentDto } from "@/shared/contracts/watchlist.contract";
import { formatBpsToInput, parsePercentInputToBps } from "@/shared/formatters";
import { DrawerShell } from "@/ui/components/DrawerShell";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { parseYearInput } from "@/ui/components/domain/historical/historical-utils";
import { Button } from "@/ui/components/ui/button";
import { Input } from "@/ui/components/ui/input";
import { Skeleton } from "@/ui/components/ui/skeleton";

const FORM_ID = "watchlist-annual-returns-form";

export interface WatchlistAnnualReturnEntry {
  readonly year: number;
  readonly returnBps: number;
}

interface AnnualRowFormValue {
  yearInput: string;
  returnInput: string;
}

interface AnnualFormValues {
  rows: AnnualRowFormValue[];
}

function createAnnualSchema(initialYears: ReadonlySet<number>) {
  return z
    .object({
      rows: z.array(
        z.object({
          yearInput: z.string(),
          returnInput: z.string(),
        }),
      ),
    })
    .superRefine((data, ctx) => {
      const seenYears = new Set<number>();

      data.rows.forEach((row, index) => {
        const year = parseYearInput(row.yearInput);
        if (year === null) {
          ctx.addIssue({
            code: "custom",
            path: ["rows", index, "yearInput"],
            message: "Año inválido (1900–2100)",
          });
        } else if (seenYears.has(year)) {
          ctx.addIssue({
            code: "custom",
            path: ["rows", index, "yearInput"],
            message: `El año ${year} está duplicado`,
          });
        } else {
          seenYears.add(year);
        }

        const bps = parsePercentInputToBps(row.returnInput);
        if (bps === null) {
          ctx.addIssue({
            code: "custom",
            path: ["rows", index, "returnInput"],
            message: "Porcentaje válido entre -100,00% y +10.000,00%",
          });
        }
      });

      const hasDeletions = Array.from(initialYears).some(
        (year) => !seenYears.has(year),
      );
      if (data.rows.length === 0 && !hasDeletions) {
        ctx.addIssue({
          code: "custom",
          path: ["rows"],
          message: "Añade al menos un año con rentabilidad para guardar.",
        });
      }
    });
}

export interface WatchlistAnnualReturnsDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  instrument: WatchlistInstrumentDto | null;
  existingEntries: readonly WatchlistAnnualReturnEntry[];
  isLoadingHistory?: boolean;
  historyError?: string | null;
  onRetryHistory?: () => void;
  onSubmit: (input: UpsertAnnualReturnsInput) => Promise<void> | void;
  isSubmitting?: boolean;
  submitError?: string | null;
}

export function WatchlistAnnualReturnsDrawer({
  open,
  onOpenChange,
  instrument,
  existingEntries,
  isLoadingHistory = false,
  historyError = null,
  onRetryHistory,
  onSubmit,
  isSubmitting = false,
  submitError = null,
}: WatchlistAnnualReturnsDrawerProps) {
  const sortedEntries = useMemo(
    () => [...existingEntries].sort((a, b) => b.year - a.year),
    [existingEntries],
  );

  const initialYears = useMemo(
    () => new Set(sortedEntries.map((entry) => entry.year)),
    [sortedEntries],
  );

  const schema = useMemo(
    () => createAnnualSchema(initialYears),
    [initialYears],
  );

  const defaultValues = useMemo<AnnualFormValues>(
    () => ({
      rows: sortedEntries.map((entry) => ({
        yearInput: String(entry.year),
        returnInput: formatBpsToInput(entry.returnBps),
      })),
    }),
    [sortedEntries],
  );

  const {
    register,
    control,
    handleSubmit,
    reset,
    watch,
    formState: { errors },
  } = useForm<AnnualFormValues>({
    resolver: zodResolver(schema),
    defaultValues,
  });

  const { fields, append, remove } = useFieldArray({
    control,
    name: "rows",
  });

  useEffect(() => {
    if (open && !isLoadingHistory && historyError === null) {
      reset(defaultValues);
    }
  }, [open, isLoadingHistory, historyError, defaultValues, reset]);

  const watchedRows = watch("rows");

  function handleOpenChange(nextOpen: boolean) {
    if (isSubmitting && !nextOpen) {
      return;
    }
    onOpenChange(nextOpen);
  }

  function handleAddRow() {
    const parsedYears = watchedRows
      .map((row) => parseYearInput(row.yearInput))
      .filter((year): year is number => year !== null);
    const maxYear =
      parsedYears.length > 0
        ? Math.max(...parsedYears)
        : new Date().getFullYear() - 1;
    const nextYear = Math.min(2100, maxYear + 1);
    append({
      yearInput: String(nextYear),
      returnInput: "",
    });
  }

  async function handleFormSubmit(values: AnnualFormValues) {
    const entries: Array<{ year: number; returnBps: number }> = [];
    const submittedYears = new Set<number>();

    for (const row of values.rows) {
      const year = parseYearInput(row.yearInput);
      const returnBps = parsePercentInputToBps(row.returnInput);
      if (year !== null && returnBps !== null) {
        entries.push({ year, returnBps });
        submittedYears.add(year);
      }
    }

    const deletions = Array.from(initialYears).filter(
      (year) => !submittedYears.has(year),
    );

    const payload = UpsertAnnualReturnsInputSchema.parse({
      entries,
      deletions,
    });

    await onSubmit(payload);
  }

  const rowsRootError =
    errors.rows?.root?.message ??
    (typeof errors.rows?.message === "string"
      ? errors.rows.message
      : undefined);

  const canSubmit =
    !isSubmitting && !isLoadingHistory && historyError === null;

  return (
    <DrawerShell
      open={open}
      onOpenChange={handleOpenChange}
      title={
        instrument !== null
          ? `Rentabilidades anuales · ${instrument.name}`
          : "Rentabilidades anuales"
      }
      description="Edita, añade o elimina rentabilidades anuales explícitas en EUR (acumulación)."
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
          <Button type="submit" form={FORM_ID} disabled={!canSubmit}>
            {isSubmitting ? "Guardando..." : "Guardar cambios"}
          </Button>
        </>
      }
    >
      {isLoadingHistory ? (
        <div className="space-y-3" aria-label="Cargando histórico anual">
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
        </div>
      ) : historyError !== null ? (
        <InlineBanner
          variant="error"
          title="No se pudo cargar el histórico anual"
          message={historyError}
          {...(onRetryHistory !== undefined
            ? { onRetry: onRetryHistory }
            : {})}
        />
      ) : (
        <form
          id={FORM_ID}
          noValidate
          onSubmit={(event) => {
            void handleSubmit(handleFormSubmit)(event);
          }}
          className="space-y-4"
        >
          {submitError !== null && submitError.length > 0 && (
            <InlineBanner variant="error" message={submitError} />
          )}

          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-ink-secondary">
              Las filas eliminadas se borrarán al guardar los cambios.
            </p>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleAddRow}
            >
              <Plus className="h-3.5 w-3.5" />
              Añadir año
            </Button>
          </div>

          {rowsRootError !== undefined && (
            <p role="alert" className="text-xs text-negative">
              {rowsRootError}
            </p>
          )}

          {fields.length === 0 ? (
            <p className="rounded-control border border-dashed border-border bg-surface-subtle/40 px-4 py-6 text-center text-xs text-ink-muted">
              No hay años registrados todavía. Pulsa «Añadir año» para comenzar.
            </p>
          ) : (
            <div className="space-y-2.5">
              {fields.map((field, index) => {
                const yearVal = watchedRows[index]?.yearInput ?? "";
                const yearError = errors.rows?.[index]?.yearInput?.message;
                const returnError = errors.rows?.[index]?.returnInput?.message;

                return (
                  <div
                    key={field.id}
                    className="rounded-control border border-border bg-surface p-3 space-y-1.5"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="w-24 shrink-0">
                        <Input
                          type="text"
                          inputMode="numeric"
                          maxLength={4}
                          aria-label="Año"
                          placeholder="2025"
                          aria-invalid={
                            yearError !== undefined ? "true" : undefined
                          }
                          className="h-8 tabular-nums"
                          {...register(`rows.${index}.yearInput`)}
                        />
                      </div>

                      <div className="relative flex-1">
                        <Input
                          type="text"
                          inputMode="decimal"
                          aria-label={`Rentabilidad del año ${yearVal || index + 1}`}
                          placeholder="Ej. +6,62"
                          aria-invalid={
                            returnError !== undefined ? "true" : undefined
                          }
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

                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 shrink-0 text-ink-muted hover:text-negative"
                        aria-label={`Eliminar fila del año ${yearVal || index + 1}`}
                        onClick={() => remove(index)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>

                    {(yearError !== undefined || returnError !== undefined) && (
                      <div className="space-y-0.5">
                        {yearError !== undefined && (
                          <p role="alert" className="text-xs text-negative">
                            {yearError}
                          </p>
                        )}
                        {returnError !== undefined && (
                          <p role="alert" className="text-xs text-negative">
                            {returnError}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </form>
      )}
    </DrawerShell>
  );
}
