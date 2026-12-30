import { type FormEvent, useEffect, useState } from "react";
import type { CashFlowEventDto } from "@/shared/contracts/retirement.contract";
import { Button } from "@/ui/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/ui/components/ui/dialog";
import {
  CashFlowEventFormFields,
  type EventFormDraft,
} from "@/ui/features/retirement/events/CashFlowEventFormFields";
import {
  type CashFlowEventValidationErrors,
  generateEventUuid,
  validateCashFlowEventDraft,
} from "@/ui/features/retirement/events/event-templates";

export interface CashFlowEventDialogProps {
  readonly open: boolean;
  readonly editingEvent: CashFlowEventDto | null;
  readonly defaultStartAge: number;
  readonly defaultEndAge: number;
  readonly horizonAge: number;
  readonly referenceInflationBps: number;
  readonly onOpenChange: (open: boolean) => void;
  readonly onSave: (event: CashFlowEventDto) => void;
}

function buildInitialDraft(
  editingEvent: CashFlowEventDto | null,
  defaultStartAge: number,
  defaultEndAge: number,
): EventFormDraft {
  if (editingEvent !== null) {
    return {
      id: editingEvent.id,
      name: editingEvent.name,
      kind: editingEvent.kind,
      frequency: editingEvent.frequency,
      templateKey: editingEvent.templateKey,
      amountCents: editingEvent.amountCents,
      startAgeRaw: String(editingEvent.startAge),
      endAgeRaw: String(editingEvent.endAge ?? editingEvent.startAge),
      isInflationIndexed: editingEvent.isInflationIndexed,
    };
  }
  const safeEnd = Math.max(defaultStartAge, defaultEndAge);
  return {
    id: generateEventUuid(),
    name: "",
    kind: "expense",
    frequency: "monthly",
    templateKey: "custom",
    amountCents: null,
    startAgeRaw: String(defaultStartAge),
    endAgeRaw: String(safeEnd),
    isInflationIndexed: true,
  };
}

function buildCandidateEvent(draft: EventFormDraft): CashFlowEventDto {
  const startAge = Number.parseInt(draft.startAgeRaw, 10);
  const parsedEndAge = Number.parseInt(draft.endAgeRaw, 10);
  return {
    id: draft.id,
    name: draft.name,
    kind: draft.kind,
    frequency: draft.frequency,
    templateKey: draft.templateKey,
    amountCents: draft.amountCents ?? 0,
    startAge: Number.isNaN(startAge) ? -1 : startAge,
    endAge:
      draft.frequency === "one_time"
        ? null
        : Number.isNaN(parsedEndAge)
          ? -1
          : parsedEndAge,
    isInflationIndexed: draft.isInflationIndexed,
  };
}

export function CashFlowEventDialog({
  open,
  editingEvent,
  defaultStartAge,
  defaultEndAge,
  horizonAge,
  referenceInflationBps,
  onOpenChange,
  onSave,
}: CashFlowEventDialogProps) {
  const [draft, setDraft] = useState<EventFormDraft>(() =>
    buildInitialDraft(editingEvent, defaultStartAge, defaultEndAge),
  );
  const [errors, setErrors] = useState<CashFlowEventValidationErrors>({});

  useEffect(() => {
    if (open) {
      setDraft(buildInitialDraft(editingEvent, defaultStartAge, defaultEndAge));
      setErrors({});
    }
  }, [open, editingEvent, defaultStartAge, defaultEndAge]);

  function handlePatch(patch: Partial<EventFormDraft>) {
    setDraft((prev) => ({ ...prev, ...patch }));
    if (Object.keys(errors).length > 0) {
      setErrors({});
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = validateCashFlowEventDraft(
      buildCandidateEvent(draft),
      horizonAge,
    );
    if (result.data === null) {
      setErrors(result.errors);
      return;
    }
    onSave(result.data);
    onOpenChange(false);
  }

  const isEditing = editingEvent !== null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle>
              {isEditing ? "Editar evento puente" : "Nuevo evento puente"}
            </DialogTitle>
            <DialogDescription>
              Modela ingresos o gastos temporales en euros constantes de hoy.
            </DialogDescription>
          </DialogHeader>

          <CashFlowEventFormFields
            draft={draft}
            errors={errors}
            horizonAge={horizonAge}
            referenceInflationBps={referenceInflationBps}
            onPatch={handlePatch}
          />

          <DialogFooter>
            <Button
              type="button"
              variant="secondary"
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button type="submit">
              {isEditing ? "Guardar cambios" : "Guardar evento"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
