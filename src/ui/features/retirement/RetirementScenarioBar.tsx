import { Copy, Plus, Save, Trash2 } from "lucide-react";
import { useId } from "react";
import {
  MAX_RETIREMENT_SCENARIOS,
  type RetirementScenarioDto,
} from "@/shared/contracts/retirement.contract";
import { Button } from "@/ui/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/components/ui/select";
import { Switch } from "@/ui/components/ui/switch";

export interface RetirementScenarioBarProps {
  readonly scenarios: readonly RetirementScenarioDto[];
  readonly selectedScenarioAId: string | null;
  readonly selectedScenarioBId: string | null;
  readonly compareEnabled: boolean;
  readonly isDirty: boolean;
  readonly isDraftValid: boolean;
  readonly isSaving: boolean;
  readonly onSelectScenarioA: (id: string) => void;
  readonly onSelectScenarioB: (id: string) => void;
  readonly onToggleCompare: (enabled: boolean) => void;
  readonly onSave: () => void;
  readonly onCreateNew: () => void;
  readonly onDuplicate: () => void;
  readonly onDelete: () => void;
}

export function RetirementScenarioBar({
  scenarios,
  selectedScenarioAId,
  selectedScenarioBId,
  compareEnabled,
  isDirty,
  isDraftValid,
  isSaving,
  onSelectScenarioA,
  onSelectScenarioB,
  onToggleCompare,
  onSave,
  onCreateNew,
  onDuplicate,
  onDelete,
}: RetirementScenarioBarProps) {
  const compareSwitchId = useId();
  const alternateScenarios = scenarios.filter(
    (item) => item.id !== selectedScenarioAId,
  );
  const canCompare = alternateScenarios.length > 0;
  const reachedLimit = scenarios.length >= MAX_RETIREMENT_SCENARIOS;

  return (
    <section
      aria-label="Gestión de escenarios"
      className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-border bg-surface px-4 py-3 shadow-card"
    >
      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-[240px]">
          <Select
            value={selectedScenarioAId ?? "__draft__"}
            onValueChange={(value) => {
              if (value !== "__draft__") {
                onSelectScenarioA(value);
              }
            }}
          >
            <SelectTrigger aria-label="Escenario A">
              <SelectValue placeholder="Escenario A: Borrador sin guardar" />
            </SelectTrigger>
            <SelectContent>
              {selectedScenarioAId === null && (
                <SelectItem value="__draft__">
                  Escenario A: Borrador sin guardar
                </SelectItem>
              )}
              {scenarios.map((scenario) => (
                <SelectItem key={scenario.id} value={scenario.id}>
                  Escenario A: {scenario.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={!isDirty || !isDraftValid || isSaving}
          onClick={onSave}
        >
          <Save className="h-3.5 w-3.5" />
          Guardar
        </Button>

        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={reachedLimit || isSaving}
          onClick={onCreateNew}
        >
          <Plus className="h-3.5 w-3.5" />
          + Nuevo
        </Button>

        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Duplicar escenario"
          title="Duplicar escenario"
          disabled={reachedLimit || !isDraftValid || isSaving}
          onClick={onDuplicate}
        >
          <Copy className="h-3.5 w-3.5" />
        </Button>

        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Eliminar escenario"
          title="Eliminar escenario"
          disabled={selectedScenarioAId === null || isSaving}
          onClick={onDelete}
          className="text-ink-secondary hover:text-negative"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2">
          <Switch
            id={compareSwitchId}
            checked={compareEnabled && canCompare}
            disabled={!canCompare}
            onCheckedChange={onToggleCompare}
          />
          <label
            htmlFor={compareSwitchId}
            className="cursor-pointer text-[13px] font-medium text-ink-primary"
          >
            Comparar con escenario B
          </label>
        </div>

        {compareEnabled && canCompare && (
          <div className="min-w-[210px]">
            <Select
              value={selectedScenarioBId ?? ""}
              onValueChange={onSelectScenarioB}
            >
              <SelectTrigger aria-label="Escenario B">
                <SelectValue placeholder="Seleccionar escenario B" />
              </SelectTrigger>
              <SelectContent>
                {alternateScenarios.map((scenario) => (
                  <SelectItem key={scenario.id} value={scenario.id}>
                    Escenario B: {scenario.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
      </div>
    </section>
  );
}
