import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, Trash2 } from "lucide-react";
import { useEffect, useMemo } from "react";
import { useFieldArray, useForm } from "react-hook-form";
import { z } from "zod";
import {
  type UpsertAnnualReturnsInput,
  UpsertAnnualReturnsInputSchema,
} from "@/shared/contracts/instruments.contract";
import { formatBpsToInput, parsePercentInputToBps } from "@/shared/formatters";
import { parseYearInput } from "@/ui/components/domain/historical/historical-utils";
import { Button } from "@/ui/components/ui/button";
import { Input } from "@/ui/components/ui/input";
import { Skeleton } from "@/ui/components/ui/skeleton";

export interface AnnualReturnEntry {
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

export interface AnnualReturnsEditorFormProps {
  formId: string;
  open: boolean;
  existingEntries: readonly AnnualReturnEntry[];
  isLoadingHistory?: boolean;
  isSubmitting?: boolean;
  helperText?: string;
  emptyText?: string;
  onSubmit: (input: UpsertAnnualReturnsInput) => Promise<void> | void;
}

export function AnnualReturnsEditorForm({
  formId,
  open,
  existingEntries,
  isLoadingHistory = false,
  isSubmitting = false,
  helperText = "Las filas eliminadas se borrarán al guardar los cambios.",
  emptyText = "No hay años registrados todavía. Pulsa «Añadir año» para comenzar.",
  onSubmit,
}: AnnualReturnsEditorFormProps) {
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
    if (open && !isLoadingHistory) {
      reset(defaultValues);
    }
  }, [open, isLoadingHistory, defaultValues, reset]);

  const watchedRows = watch("rows");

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

    const deletions = Array.from(initialYears)
      .filter((year) => !submittedYears.has(year))
      .sort((a, b) => a - b);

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

  return (
    <form
      id={formId}
      noValidate
      onSubmit={(event) => {
        void handleSubmit(handleFormSubmit)(event);
      }}
      className="space-y-4"
    >
      {rowsRootError !== undefined && (
        <p role="alert" className="text-xs text-negative">
          {rowsRootError}
        </p>
      )}

      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-ink-secondary">{helperText}</p>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={isSubmitting || isLoadingHistory}
          onClick={handleAddRow}
        >
          <Plus className="h-3.5 w-3.5" />
          Añadir año
        </Button>
      </div>

      {isLoadingHistory ? (
        <div className="space-y-2.5" aria-label="Cargando histórico anual">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      ) : fields.length === 0 ? (
        <div className="rounded-card border border-dashed border-border bg-surface-subtle/40 px-4 py-6 text-center text-xs text-ink-secondary">
          {emptyText}
        </div>
      ) : (
        <div className="space-y-2.5">
          {fields.map((field, index) => {
            const rowYear = watchedRows[index]?.yearInput ?? "";
            const yearError = errors.rows?.[index]?.yearInput?.message;
            const returnError = errors.rows?.[index]?.returnInput?.message;

            return (
              <div
                key={field.id}
                className="space-y-2 rounded-control border border-border bg-surface p-3"
              >
                <div className="grid grid-cols-[96px_1fr_auto] items-start gap-2.5">
                  <div className="space-y-1">
                    <label
                      htmlFor={`${formId}-year-${field.id}`}
                      className="block text-[11px] font-medium text-ink-muted"
                    >
                      Año
                    </label>
                    <Input
                      id={`${formId}-year-${field.id}`}
                      type="text"
                      inputMode="numeric"
                      maxLength={4}
                      placeholder="2025"
                      aria-label="Año"
                      aria-invalid={
                        yearError !== undefined ? "true" : undefined
                      }
                      className="h-8 tabular-nums"
                      {...register(`rows.${index}.yearInput`)}
                    />
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor={`${formId}-return-${field.id}`}
                      className="block text-[11px] font-medium text-ink-muted"
                    >
                      Rentabilidad (%)
                    </label>
                    <div className="relative">
                      <Input
                        id={`${formId}-return-${field.id}`}
                        type="text"
                        inputMode="decimal"
                        placeholder="Ej. +6,62"
                        aria-label={
                          rowYear.trim().length === 4
                            ? `Rentabilidad del año ${rowYear.trim()}`
                            : "Rentabilidad (%)"
                        }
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
                  </div>

                  <div className="pt-5">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-ink-muted hover:text-negative"
                      aria-label={`Eliminar fila del año ${rowYear.trim() || String(index + 1)}`}
                      onClick={() => remove(index)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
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
  );
}
