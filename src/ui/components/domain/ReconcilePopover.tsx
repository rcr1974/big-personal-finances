import { Scale } from "lucide-react";
import { type FormEvent, useId, useState } from "react";
import { formatCentsToEur } from "@/shared/formatters";
import { MoneyInput } from "@/ui/components/MoneyInput";
import { Button } from "@/ui/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/ui/components/ui/popover";
import { cn } from "@/ui/lib/utils";

export interface ReconcilePopoverProps {
  accountName: string;
  baseBalanceCents: number;
  currentAdjustmentCents: number;
  isPending?: boolean;
  triggerLabel?: string;
  onReconcile: (nextAdjustmentCents: number) => Promise<void> | void;
}

export function ReconcilePopover({
  accountName,
  baseBalanceCents,
  currentAdjustmentCents,
  isPending = false,
  triggerLabel,
  onReconcile,
}: ReconcilePopoverProps) {
  const inputId = useId();
  const [open, setOpen] = useState(false);
  const [realBalanceCents, setRealBalanceCents] = useState<number | null>(
    baseBalanceCents + currentAdjustmentCents,
  );
  const [error, setError] = useState<string | null>(null);

  function handleOpenChange(nextOpen: boolean) {
    setOpen(nextOpen);
    if (nextOpen) {
      setRealBalanceCents(baseBalanceCents + currentAdjustmentCents);
      setError(null);
    }
  }

  const nextAdjustmentCents =
    realBalanceCents !== null ? realBalanceCents - baseBalanceCents : null;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (realBalanceCents === null || nextAdjustmentCents === null) {
      setError("Introduce un importe válido para el saldo real.");
      return;
    }

    setError(null);
    await onReconcile(nextAdjustmentCents);
    setOpen(false);
  }

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        {triggerLabel !== undefined ? (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            aria-label={`Cuadrar saldo de ${accountName}`}
            title="Cuadrar saldo"
            className="h-8 gap-1.5 border-action/20 bg-brand-soft/60 text-xs font-medium text-brand hover:bg-brand-soft"
          >
            <Scale className="h-3.5 w-3.5" />
            <span>{triggerLabel}</span>
          </Button>
        ) : (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={`Cuadrar saldo de ${accountName}`}
            title="Cuadrar saldo"
            className="h-7 w-7 text-ink-muted hover:text-brand"
          >
            <Scale className="h-3.5 w-3.5" />
          </Button>
        )}
      </PopoverTrigger>

      <PopoverContent align="end" className="w-80">
        <form
          onSubmit={(event) => void handleSubmit(event)}
          className="space-y-4"
        >
          <div className="space-y-0.5">
            <h3 className="font-display text-sm font-semibold text-ink-primary">
              Cuadrar saldo
            </h3>
            <p className="text-xs text-ink-secondary">{accountName}</p>
          </div>

          <div className="flex items-center justify-between rounded-control bg-surface-subtle/60 px-3 py-2 text-xs">
            <span className="text-ink-secondary">
              Saldo calculado sin ajuste
            </span>
            <span className="font-semibold text-ink-primary tabular-nums">
              {formatCentsToEur(baseBalanceCents)}
            </span>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor={inputId}
              className="block text-[13px] font-medium text-ink-primary"
            >
              Saldo real en el banco
            </label>
            <MoneyInput
              id={inputId}
              valueCents={realBalanceCents}
              onChangeCents={(next) => {
                setRealBalanceCents(next);
                if (error !== null) {
                  setError(null);
                }
              }}
              allowNegative={true}
              autoFocus
              onFocus={(event) => {
                event.currentTarget.select();
              }}
              {...(error !== null ? { error } : {})}
            />
          </div>

          <div className="flex items-center justify-between border-t border-border pt-3 text-xs">
            <span className="text-ink-secondary">Ajuste resultante</span>
            <span
              className={cn(
                "font-semibold tabular-nums",
                nextAdjustmentCents === null || nextAdjustmentCents === 0
                  ? "text-ink-muted"
                  : "text-warning-text",
              )}
            >
              {nextAdjustmentCents === null
                ? "—"
                : formatCentsToEur(nextAdjustmentCents, { showSign: true })}
            </span>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={isPending}
              onClick={() => {
                setOpen(false);
              }}
            >
              Cancelar
            </Button>
            <Button type="submit" size="sm" disabled={isPending}>
              {isPending ? "Aplicando..." : "Aplicar cuadre"}
            </Button>
          </div>
        </form>
      </PopoverContent>
    </Popover>
  );
}
