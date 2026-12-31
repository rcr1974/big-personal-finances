import { ConfirmDialog } from "@/ui/components/ConfirmDialog";
import type { ArchivedDuplicatePromptState } from "@/ui/features/portfolio/useArchivedDuplicatePrompt";

export interface ArchivedDuplicateConfirmDialogProps {
  readonly prompt: ArchivedDuplicatePromptState | null;
  readonly isLoading: boolean;
  readonly onCancel: () => void;
  readonly onConfirm: () => Promise<void> | void;
}

export function ArchivedDuplicateConfirmDialog({
  prompt,
  isLoading,
  onCancel,
  onConfirm,
}: ArchivedDuplicateConfirmDialogProps) {
  return (
    <ConfirmDialog
      open={prompt !== null}
      onOpenChange={(open) => {
        if (!open) {
          onCancel();
        }
      }}
      title="Vehículo archivado con el mismo identificador"
      description={prompt?.message ?? ""}
      confirmLabel={
        prompt?.isEditing === true ? "Guardar igualmente" : "Crear igualmente"
      }
      cancelLabel="Cancelar"
      isLoading={isLoading}
      onConfirm={onConfirm}
    />
  );
}
