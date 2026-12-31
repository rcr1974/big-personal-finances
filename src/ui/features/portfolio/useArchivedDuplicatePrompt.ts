import { useState } from "react";
import {
  VEHICLE_DUPLICATE_ARCHIVED_CODE,
  type CreateVehicleInput,
} from "@/shared/contracts/vehicles.contract";
import { ApiClientError } from "@/ui/api/http-client";

export interface ArchivedDuplicatePromptState {
  readonly message: string;
  readonly isEditing: boolean;
  readonly payload: CreateVehicleInput;
}

export function isArchivedDuplicateError(
  error: unknown,
): error is ApiClientError {
  return (
    error instanceof ApiClientError &&
    error.code === VEHICLE_DUPLICATE_ARCHIVED_CODE
  );
}

export function useArchivedDuplicatePrompt(
  onConfirmPayload: (payload: CreateVehicleInput) => Promise<void>,
) {
  const [prompt, setPrompt] = useState<ArchivedDuplicatePromptState | null>(
    null,
  );

  function openPrompt(nextPrompt: ArchivedDuplicatePromptState) {
    setPrompt(nextPrompt);
  }

  function clearPrompt() {
    setPrompt(null);
  }

  async function handleConfirm() {
    if (prompt === null) {
      return;
    }
    const confirmedPayload: CreateVehicleInput = {
      ...prompt.payload,
      allowArchivedDuplicate: true,
    };
    setPrompt(null);
    await onConfirmPayload(confirmedPayload);
  }

  return {
    archivedDuplicatePrompt: prompt,
    openArchivedDuplicatePrompt: openPrompt,
    clearArchivedDuplicatePrompt: clearPrompt,
    handleConfirmArchivedDuplicate: handleConfirm,
  };
}
