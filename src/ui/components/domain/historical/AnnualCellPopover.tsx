import { type FormEvent, useId, useState } from "react";
import { z } from "zod";
import {
  type InstrumentAnnualCellDto,
  ReturnBpsSchema,
} from "@/shared/contracts/instruments.contract";
import {
  formatBpsToInput,
  formatBpsToPercent,
  parsePercentInputToBps,
} from "@/shared/formatters";
import {
  getReturnSourceLabel,
  getReturnToneClass,
} from "@/ui/components/domain/historical/historical-utils";
import { Button } from "@/ui/components/ui/button";
import { Input } from "@/ui/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/ui/components/ui/popover";
import { cn } from "@/ui/lib/utils";

const AnnualCellValueSchema = z
  .string()
  .trim()
  .min(1, "Introduce una rentabilidad en porcentaje")
  .transform((raw) => parsePercentInputToBps(raw))
  .refine((bps): bps is number => bps !== null, {
    message: "Introduce un porcentaje válido entre -100,00% y +10.000,00%",
  })
  .pipe(ReturnBpsSchema);

export interface AnnualCellPopoverProps {
  instrumentId: string;
  instrumentName: string;
  year: number;
  cell: InstrumentAnnualCellDto;
  onSave: (
    instrumentId: string,
    year: number,
    returnBps: number,
  ) => Promise<void> | void;
  onDelete: (instrumentId: string, year: number) => Promise<void> | void;
}

export function AnnualCellPopover({
  instrumentId,
  instrumentName,
  year,
  cell,
  onSave,
  onDelete,
}: AnnualCellPopoverProps) {
  const inputId = useId();
  const errorId = useId();
  const [open, setOpen] = useState(false);
  const [rawValue, setRawValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const isBusy = isSaving || isDeleting;
  const hasExplicitAnnualData = cell.origin === "explicit";
  const originDisplayLabel =
    cell.origin === "computed_monthly"
      ? "Compuesto 12m"
      : getReturnSourceLabel(cell.source);

  function handleOpenChange(nextOpen: boolean) {
    if (isBusy && !nextOpen) {
      return;
    }
    setOpen(nextOpen);
    if (nextOpen) {
      setRawValue(formatBpsToInput(cell.returnBps));
      setError(null);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = AnnualCellValueSchema.safeParse(rawValue);
    if (!parsed.success) {
      setError(
        parsed.error.issues[0]?.message ?? "Formato de porcentaje no válido",
      );
      return;
    }

    setError(null);
    setIsSaving(true);
    try {
      await onSave(instrumentId, year, parsed.data);
      setOpen(false);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "No se pudo guardar la rentabilidad anual.",
      );
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDelete() {
    setError(null);
    setIsDeleting(true);
    try {
      await onDelete(instrumentId, year);
      setOpen(false);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "No se pudo eliminar la rentabilidad anual.",
      );
    } finally {
      setIsDeleting(false);
    }
  }

  const formattedCell = formatBpsToPercent(cell.returnBps, { showSign: true });

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`Editar rentabilidad de ${instrumentName} en ${year}`}
          className={cn(
            "w-full cursor-pointer rounded-sm px-2 py-1.5 text-right text-[13px] font-medium tabular-nums transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action",
            getReturnToneClass(cell.returnBps),
            open
              ? "bg-action-soft/25 ring-2 ring-action"
              : "hover:bg-surface-subtle/80",
          )}
        >
          {formattedCell}
        </button>
      </PopoverTrigger>

      <PopoverContent align="center" className="w-72 p-4">
        <form
          noValidate
          onSubmit={(event) => {
            void handleSubmit(event);
          }}
          className="space-y-3"
        >
          <div className="space-y-0.5">
            <h3 className="font-display text-sm font-semibold text-ink-primary tabular-nums">
              {instrumentName} · {year}
            </h3>
          </div>

          <div className="space-y-1.5">
            <label htmlFor={inputId} className="sr-only">
              Rentabilidad anual (%)
            </label>
            <div className="relative">
              <Input
                id={inputId}
                type="text"
                inputMode="decimal"
                value={rawValue}
                onChange={(event) => {
                  setRawValue(event.target.value);
                  if (error !== null) {
                    setError(null);
                  }
                }}
                placeholder="Ej. +6,62"
                autoFocus
                disabled={isBusy}
                aria-invalid={error !== null ? "true" : undefined}
                aria-describedby={error !== null ? errorId : undefined}
                className="pr-8 tabular-nums"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-ink-muted"
              >
                %
              </span>
            </div>
            {error !== null && (
              <p id={errorId} role="alert" className="text-xs text-negative">
                {error}
              </p>
            )}
          </div>

          <p className="text-xs text-ink-muted">
            {`Origen actual: ${originDisplayLabel}`}
          </p>

          <div className="flex items-center justify-between gap-2 border-t border-border pt-3">
            {hasExplicitAnnualData ? (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => {
                  void handleDelete();
                }}
                className="cursor-pointer text-xs font-medium text-negative transition-colors hover:text-negative-ink disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isDeleting ? "Eliminando..." : "Eliminar dato"}
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={isBusy}
                onClick={() => handleOpenChange(false)}
              >
                Cancelar
              </Button>
              <Button type="submit" size="sm" disabled={isBusy}>
                {isSaving ? "Guardando..." : "Guardar"}
              </Button>
            </div>
          </div>
        </form>
      </PopoverContent>
    </Popover>
  );
}
