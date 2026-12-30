import { Check, Pencil, RefreshCw, X } from "lucide-react";
import { useState } from "react";
import type { GetRetirementDefaultsResponseDto } from "@/shared/contracts/retirement.contract";
import { formatCentsToEur, formatYearMonthShort } from "@/shared/formatters";
import { MoneyInput } from "@/ui/components/MoneyInput";
import { Button } from "@/ui/components/ui/button";
import { cn } from "@/ui/lib/utils";

export interface PreloadedSnapshotCardProps {
  readonly defaults: GetRetirementDefaultsResponseDto;
  readonly overrideInitialCapitalCents: number | null;
  readonly isReloading: boolean;
  readonly onChangeInitialCapital: (cents: number | null) => void;
  readonly onReload: () => void;
}

export function PreloadedSnapshotCard({
  defaults,
  overrideInitialCapitalCents,
  isReloading,
  onChangeInitialCapital,
  onReload,
}: PreloadedSnapshotCardProps) {
  const [editingCapital, setEditingCapital] = useState(false);
  const [capitalDraft, setCapitalDraft] = useState<number | null>(null);

  const displayedCapitalCents =
    overrideInitialCapitalCents ?? defaults.initialLiquidCapitalCents;
  const isOverridden = overrideInitialCapitalCents !== null;
  const monthLabel = formatYearMonthShort(defaults.asOfMonth);
  const sampleLabel =
    defaults.closedMonthsSampleCount > 0
      ? `Media ${defaults.closedMonthsSampleCount}m cerrados`
      : "Sin meses cerrados";

  function openEdit() {
    setCapitalDraft(displayedCapitalCents);
    setEditingCapital(true);
  }

  function confirmEdit() {
    if (capitalDraft !== null && capitalDraft >= 0) {
      onChangeInitialCapital(capitalDraft);
    }
    setEditingCapital(false);
  }

  return (
    <section className="rounded-card border border-border bg-surface p-5 shadow-card space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1.5">
          <h2 className="font-display text-base font-semibold text-ink-primary">
            Datos precargados de tu patrimonio
          </h2>
          <p className="inline-flex items-center rounded-full bg-surface-subtle px-2.5 py-0.5 text-[11px] font-medium text-ink-secondary tabular-nums">
            Datos reales · {monthLabel} · {sampleLabel}
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={isReloading}
          onClick={onReload}
          className="shrink-0"
        >
          <RefreshCw
            className={cn("h-3.5 w-3.5", isReloading && "animate-spin")}
          />
          Recargar
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-control border border-border bg-canvas/70 p-3 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-ink-secondary">
              Patrimonio líquido inicial
            </span>
            {isOverridden && !editingCapital && (
              <span className="rounded-full bg-brand-soft px-1.5 py-0.5 text-[10px] font-semibold text-brand">
                Editado
              </span>
            )}
          </div>
          {editingCapital ? (
            <div className="flex items-center gap-1.5 pt-0.5">
              <MoneyInput
                aria-label="Patrimonio líquido inicial"
                valueCents={capitalDraft}
                onChangeCents={setCapitalDraft}
                className="h-8 text-sm"
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Confirmar patrimonio líquido inicial"
                onClick={confirmEdit}
                className="h-8 w-8 shrink-0 text-positive-text"
              >
                <Check className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Cancelar edición"
                onClick={() => setEditingCapital(false)}
                className="h-8 w-8 shrink-0 text-ink-muted"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2">
              <p className="font-display text-lg font-bold text-ink-primary tabular-nums">
                {formatCentsToEur(displayedCapitalCents)}
              </p>
              <button
                type="button"
                aria-label="Editar patrimonio líquido inicial"
                onClick={openEdit}
                className="rounded-sm p-1 text-action hover:bg-action-soft/60 cursor-pointer"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>

        <div className="rounded-control border border-border bg-canvas/70 p-3 space-y-1">
          <p className="text-xs text-ink-secondary">Cubo 1 (Liquidez)</p>
          <p className="font-display text-lg font-bold text-ink-primary tabular-nums">
            {formatCentsToEur(defaults.safetyBucketCents)}
          </p>
        </div>

        <div className="rounded-control border border-border bg-canvas/70 p-3 space-y-1">
          <p className="text-xs text-ink-secondary">Ahorro medio real</p>
          <p
            className={cn(
              "font-display text-lg font-bold tabular-nums",
              defaults.averageClosedMonthlySavingsCents >= 0
                ? "text-positive-text"
                : "text-negative",
            )}
          >
            {formatCentsToEur(defaults.averageClosedMonthlySavingsCents)}/mes
          </p>
        </div>

        <div className="rounded-control border border-border bg-canvas/70 p-3 space-y-1">
          <p className="text-xs text-ink-secondary">Gasto medio real</p>
          <p className="font-display text-lg font-bold text-ink-primary tabular-nums">
            {formatCentsToEur(defaults.averageClosedMonthlyExpenseCents)}/mes
          </p>
        </div>
      </div>

      {defaults.pensionPlansInLiquidCents > 0 && (
        <p className="text-xs text-ink-muted tabular-nums">
          Nota: incluye {formatCentsToEur(defaults.pensionPlansInLiquidCents)}{" "}
          en planes de pensiones clasificados en cubos líquidos.
        </p>
      )}
    </section>
  );
}
