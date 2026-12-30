import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import {
  type CashFlowEventDto,
  MAX_RETIREMENT_EVENTS_PER_SCENARIO,
} from "@/shared/contracts/retirement.contract";
import { Button } from "@/ui/components/ui/button";
import { RetirementAccordionCard } from "@/ui/features/retirement/RetirementAccordionCard";
import { CashFlowEventDialog } from "@/ui/features/retirement/events/CashFlowEventDialog";
import {
  QUICK_EVENT_TEMPLATES,
  formatEventIndexingBadge,
  formatEventSummaryLine,
  formatEventTypeBadge,
} from "@/ui/features/retirement/events/event-templates";
import { cn } from "@/ui/lib/utils";

export interface BridgeEventsAccordionProps {
  readonly events: readonly CashFlowEventDto[];
  readonly targetRetirementAge: number;
  readonly publicPensionStartAge: number;
  readonly horizonAge: number;
  readonly referenceInflationBps: number;
  readonly onChangeEvents: (nextEvents: CashFlowEventDto[]) => void;
}

function EventRowCard({
  event,
  referenceInflationBps,
  onEdit,
  onDelete,
}: {
  readonly event: CashFlowEventDto;
  readonly referenceInflationBps: number;
  readonly onEdit: () => void;
  readonly onDelete: () => void;
}) {
  const isIncome = event.kind === "income";

  return (
    <li className="rounded-control border border-border bg-surface-subtle/30 p-3.5 space-y-2">
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={cn(
              "rounded-full px-2 py-0.5 text-[11px] font-semibold",
              isIncome
                ? "bg-positive-soft text-positive-ink"
                : "bg-negative-soft text-negative-ink",
            )}
          >
            {formatEventTypeBadge(event.kind, event.frequency)}
          </span>
          <span
            className={cn(
              "rounded-full px-2 py-0.5 text-[11px] font-medium tabular-nums",
              event.isInflationIndexed
                ? "bg-surface-subtle text-ink-secondary"
                : "bg-warning-soft text-warning-ink",
            )}
          >
            {formatEventIndexingBadge(
              event.isInflationIndexed,
              referenceInflationBps,
            )}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            aria-label={`Editar evento ${event.name}`}
            onClick={onEdit}
            className="rounded-sm p-1.5 text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink-primary cursor-pointer"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            aria-label={`Eliminar evento ${event.name}`}
            onClick={onDelete}
            className="rounded-sm p-1.5 text-ink-muted transition-colors hover:bg-negative-soft hover:text-negative cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="space-y-0.5">
        <p className="text-[13px] font-semibold text-ink-primary">
          {event.name}
        </p>
        <p
          className={cn(
            "text-xs font-medium tabular-nums",
            isIncome ? "text-positive-text" : "text-negative-ink",
          )}
        >
          {formatEventSummaryLine(event)}
        </p>
      </div>
    </li>
  );
}

export function BridgeEventsAccordion({
  events,
  targetRetirementAge,
  publicPensionStartAge,
  horizonAge,
  referenceInflationBps,
  onChangeEvents,
}: BridgeEventsAccordionProps) {
  const [open, setOpen] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<CashFlowEventDto | null>(
    null,
  );

  const atLimit = events.length >= MAX_RETIREMENT_EVENTS_PER_SCENARIO;
  const activeBadge = `${events.length} ${events.length === 1 ? "activo" : "activos"}`;

  function handleAddQuickTemplate(
    build: (ctx: {
      readonly targetRetirementAge: number;
      readonly publicPensionStartAge: number;
      readonly horizonAge: number;
    }) => CashFlowEventDto,
  ) {
    if (atLimit) return;
    const created = build({
      targetRetirementAge,
      publicPensionStartAge,
      horizonAge,
    });
    onChangeEvents([...events, created]);
  }

  function handleSaveEvent(saved: CashFlowEventDto) {
    const exists = events.some((item) => item.id === saved.id);
    const next = exists
      ? events.map((item) => (item.id === saved.id ? saved : item))
      : [...events, saved];
    onChangeEvents(next);
  }

  function handleDeleteEvent(id: string) {
    onChangeEvents(events.filter((item) => item.id !== id));
  }

  return (
    <>
      <RetirementAccordionCard
        title="Eventos puente y flujos especiales"
        badge={activeBadge}
        open={open}
        onToggle={() => setOpen((prev) => !prev)}
      >
        <div className="space-y-4">
          <div className="space-y-2">
            <p className="text-xs font-medium text-ink-secondary">
              Plantillas rápidas de 1 clic:
            </p>
            <div className="flex flex-wrap gap-2">
              {QUICK_EVENT_TEMPLATES.map((template) => (
                <button
                  key={template.key}
                  type="button"
                  disabled={atLimit}
                  onClick={() => handleAddQuickTemplate(template.build)}
                  className="rounded-control border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-ink-primary transition-colors hover:border-brand/40 hover:bg-brand-soft/60 hover:text-brand disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                >
                  {template.buttonLabel}
                </button>
              ))}
            </div>
          </div>

          {events.length === 0 ? (
            <p className="rounded-control border border-dashed border-border bg-surface-subtle/30 px-3.5 py-3 text-xs text-ink-secondary">
              Sin eventos puente configurados. Usa una plantilla rápida o añade
              un evento personalizado.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {events.map((event) => (
                <EventRowCard
                  key={event.id}
                  event={event}
                  referenceInflationBps={referenceInflationBps}
                  onEdit={() => {
                    setEditingEvent(event);
                    setDialogOpen(true);
                  }}
                  onDelete={() => handleDeleteEvent(event.id)}
                />
              ))}
            </ul>
          )}

          <div className="flex items-center justify-between gap-2 pt-1">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={atLimit}
              onClick={() => {
                setEditingEvent(null);
                setDialogOpen(true);
              }}
            >
              <Plus className="h-3.5 w-3.5" />
              + Añadir evento personalizado
            </Button>
            {atLimit && (
              <span className="text-xs text-warning-text">
                Máximo {MAX_RETIREMENT_EVENTS_PER_SCENARIO} eventos
              </span>
            )}
          </div>
        </div>
      </RetirementAccordionCard>

      <CashFlowEventDialog
        open={dialogOpen}
        editingEvent={editingEvent}
        defaultStartAge={targetRetirementAge}
        defaultEndAge={Math.max(targetRetirementAge, publicPensionStartAge)}
        horizonAge={horizonAge}
        referenceInflationBps={referenceInflationBps}
        onOpenChange={setDialogOpen}
        onSave={handleSaveEvent}
      />
    </>
  );
}
