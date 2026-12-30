import { type FormEvent, useEffect, useId, useState } from "react";
import { RetirementScenarioFieldsShape } from "@/shared/contracts/retirement.contract";
import { Button } from "@/ui/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/ui/components/ui/dialog";
import { Input } from "@/ui/components/ui/input";
import type { ScenarioDialogMode } from "@/ui/features/retirement/useRetirementController";

export interface ScenarioNameDialogProps {
  readonly mode: ScenarioDialogMode | null;
  readonly defaultName: string;
  readonly isSubmitting: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly onSubmit: (name: string, mode: ScenarioDialogMode) => Promise<void>;
}

export function ScenarioNameDialog({
  mode,
  defaultName,
  isSubmitting,
  onOpenChange,
  onSubmit,
}: ScenarioNameDialogProps) {
  const inputId = useId();
  const errorId = `${inputId}-error`;
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (mode !== null) {
      setName(mode === "duplicate" ? defaultName : "");
      setError(null);
    }
  }, [mode, defaultName]);

  const dialogCopy =
    mode === "duplicate"
      ? {
          title: "Duplicar escenario",
          description:
            "Crea una copia independiente del escenario actual para comparar alternativas.",
          submitLabel: "Duplicar escenario",
        }
      : mode === "save_draft"
        ? {
            title: "Guardar escenario",
            description:
              "Pon un nombre para guardar los parámetros actuales como un escenario persistido.",
            submitLabel: "Guardar escenario",
          }
        : {
            title: "Nuevo escenario",
            description:
              "Guarda un nuevo escenario de jubilación con los valores base sugeridos.",
            submitLabel: "Crear escenario",
          };
  const { title, description, submitLabel } = dialogCopy;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (mode === null) return;
    const parsed = RetirementScenarioFieldsShape.name.safeParse(name);
    if (!parsed.success) {
      setError(
        parsed.error.issues[0]?.message ??
          "El nombre del escenario es obligatorio",
      );
      return;
    }
    setError(null);
    void onSubmit(parsed.data, mode);
  }

  return (
    <Dialog open={mode !== null} onOpenChange={onOpenChange}>
      <DialogContent showCloseButton={!isSubmitting}>
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>

          <div className="space-y-1.5">
            <label
              htmlFor={inputId}
              className="block text-[13px] font-medium text-ink-primary"
            >
              Nombre del escenario
            </label>
            <Input
              id={inputId}
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                if (error !== null) setError(null);
              }}
              placeholder="Ej.: Retiro 60 prudente"
              maxLength={80}
              disabled={isSubmitting}
              aria-invalid={error !== null ? "true" : undefined}
              aria-describedby={error !== null ? errorId : undefined}
            />
            {error !== null && (
              <p id={errorId} role="alert" className="text-xs text-negative">
                {error}
              </p>
            )}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="secondary"
              disabled={isSubmitting}
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Guardando..." : submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
