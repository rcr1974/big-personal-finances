import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, Trash2 } from "lucide-react";
import { useEffect, useMemo } from "react";
import { useFieldArray, useForm } from "react-hook-form";
import { z } from "zod";
import {
  type AnalysisInstrumentDto,
  type InstrumentAnnualCellDto,
  type UpsertAnnualReturnsInput,
  UpsertAnnualReturnsInputSchema,
} from "@/shared/contracts/instruments.contract";
import { formatBpsToInput, parsePercentInputToBps } from "@/shared/formatters";
import { DrawerShell } from "@/ui/components/DrawerShell";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { Button } from "@/ui/components/ui/button";
import { Input } from "@/ui/components/ui/input";
import { Skeleton } from "@/ui/components/ui/skeleton";

const FORM_ID = "manual-annual-returns-form";

function parseYearString(raw: string): number | null {
  const trimmed = raw.trim();
  if (!/^\d{4}$/.test(trimmed)) {
    return null;
  }
  const year = Number(trimmed);
  if (!Number.isInteger(year) || year < 1900 || year > 2100) {
    return null;
  }
  return year;
}

function createManualAnnualReturnsSchema(initialYears: ReadonlySet<number>) {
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
        const year = parseYearString(row.yearInput);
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

type ManualAnnualReturnsFormValues = {
  rows: Array<{
    yearInput: string;
    returnInput: string;
  }>;
};

function buildInitialRows(
  cellsByYear: Record<string, InstrumentAnnualCellDto>,
): {
  rows: ManualAnnualReturnsFormValues["rows"];
  initialYears: Set<number>;
} {
  const existing = Object.values(cellsByYear)
    .filter((cell) => cell.returnBps !== null)
    .sort((a, b) => b.year - a.year);

  const initialYears = new Set<number>(existing.map((cell) => cell.year));
  const rows = existing.map((cell) => ({
    yearInput: String(cell.year),
    returnInput: formatBpsToInput(cell.returnBps),
  }));

  return { rows, initialYears };
}

export interface ManualAnnualReturnsDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  instrument: AnalysisInstrumentDto | null;
  cellsByYear: Record<string, InstrumentAnnualCellDto>;
  isLoadingHistory?: boolean;
  onSubmit: (input: UpsertAnnualReturnsInput) => Promise<void> | void;
  isSubmitting?: boolean;
  submitError?: string | null;
}

export function ManualAnnualReturnsDrawer({
  open,
  onOpenChange,
  instrument,
  cellsByYear,
  isLoadingHistory = false,
  onSubmit,
  isSubmitting = false,
  submitError = null,
}: ManualAnnualReturnsDrawerProps) {
  const { rows: defaultRows, initialYears } = useMemo(
    () => buildInitialRows(cellsByYear),
    [cellsByYear],
  );

  const schema = useMemo(
    () => createManualAnnualReturnsSchema(initialYears),
    [initialYears],
  );

  const {
    register,
    control,
    handleSubmit,
    reset,
    watch,
    formState: { errors },
  } = useForm<ManualAnnualReturnsFormValues>({
    resolver: zodResolver(schema),
    defaultValues: { rows: defaultRows },
  });

  const { fields, append, remove } = useFieldArray({
    control,
    name: "rows",
  });

  useEffect(() => {
    if (open && !isLoadingHistory) {
      reset({ rows: defaultRows });
    }
  }, [open, isLoadingHistory, defaultRows, reset]);

  const watchedRows = watch("rows");

  function handleOpenChange(nextOpen: boolean) {
    if (isSubmitting && !nextOpen) {
      return;
    }
    onOpenChange(nextOpen);
  }

  function handleAddRow() {
    const usedYears = watchedRows
      .map((row) => parseYearString(row.yearInput))
      .filter((year): year is number => year !== null);
    const maxYear =
      usedYears.length > 0 ? Math.max(...usedYears) : new Date().getFullYear() - 1;
    const suggestedYear = Math.min(2100, maxYear + 1);
    append({ yearInput: String(suggestedYear), returnInput: "" });
  }

  async function handleFormSubmit(values: ManualAnnualReturnsFormValues) {
    const entries: Array<{ year: number; returnBps: number }> = [];
    const presentYears = new Set<number>();

    for (const row of values.rows) {
      const year = parseYearString(row.yearInput);
      const returnBps = parsePercentInputToBps(row.returnInput);
      if (year !== null && returnBps !== null) {
        entries.push({ year, returnBps });
        presentYears.add(year);
      }
    }

    const deletions = Array.from(initialYears)
      .filter((year) => !presentYears.has(year))
      .sort((a, b) => a - b);

    const payload = UpsertAnnualReturnsInputSchema.parse({
      entries,
      deletions,
    });

    await onSubmit(payload);
  }

  const rootRowsError =
    errors.rows?.root?.message ??
    (typeof errors.rows?.message === "string" ? errors.rows.message : undefined);

  return (
    <DrawerShell
      open={open}
      onOpenChange={handleOpenChange}
      title={
        instrument !== null
          ? `Rentabilidades anuales · ${instrument.name}`
          : "Editar rentabilidades anuales"
      }
      description="Edita, añade o elimina años completos en EUR (acumulación). Los cambios se guardan de forma atómica."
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
            form={FORM_ID}
            disabled={isSubmitting || isLoadingHistory}
          >
            {isSubmitting ? "Guardando..." : "Guardar anuales"}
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
        className="space-y-4"
      >
        {submitError !== null && submitError.length > 0 && (
          <InlineBanner variant="error" message={submitError} />
        )}

        {rootRowsError !== undefined && (
          <p role="alert" className="text-xs text-negative">
            {rootRowsError}
          </p>
        )}

        <div className="flex items-center justify-between gap-2">
          <p className="text-xs text-ink-secondary">
            Introduce valores en % (ej. <span className="tabular-nums">+12,34</span>{" "}
            o <span className="tabular-nums">-4,50</span>).
          </p>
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
            No quedan años en la lista. Pulsa «Añadir año» o guarda para
            eliminar los años quitados.
          </div>
        ) : (
          <div className="space-y-2.5">
            {fields.map((field, index) => {
              const rowValues = watchedRows[index];
              const rowYear = rowValues?.yearInput ?? "";
              const yearError = errors.rows?.[index]?.yearInput?.message;
              const returnError = errors.rows?.[index]?.returnInput?.message;

              return (
                <div
                  key={field.id}
                  className="rounded-control border border-border bg-surface p-3 space-y-2"
                >
                  <div className="grid grid-cols-[100px_1fr_auto] items-start gap-2.5">
                    <div className="space-y-1">
                      <label
                        htmlFor={`manual-year-${field.id}`}
                        className="block text-[11px] font-medium text-ink-muted"
                      >
                        Año
                      </label>
                      <Input
                        id={`manual-year-${field.id}`}
                        type="text"
                        inputMode="numeric"
                        maxLength={4}
                        aria-label="Año"
                        aria-invalid={yearError !== undefined ? "true" : undefined}
                        className="h-8 tabular-nums"
                        {...register(`rows.${index}.yearInput`)}
                      />
                    </div>

                    <div className="space-y-1">
                      <label
                        htmlFor={`manual-return-${field.id}`}
                        className="block text-[11px] font-medium text-ink-muted"
                      >
                        Rentabilidad (%)
                      </label>
                      <div className="relative">
                        <Input
                          id={`manual-return-${field.id}`}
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
                          className="h-8 pr-7 tabular-nums"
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
    </DrawerShell>
  );
}
