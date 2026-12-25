import { useState } from "react";
import { toast } from "sonner";
import type { AccountDto } from "@/shared/contracts/accounts.contract";
import {
  useArchiveAccount,
  useDeleteAccount,
  useUnarchiveAccount,
} from "@/ui/api/accounts.api";

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.length > 0) {
    return error.message;
  }
  return fallback;
}

export function useAccountCatalogActions() {
  const archiveMutation = useArchiveAccount();
  const unarchiveMutation = useUnarchiveAccount();
  const deleteMutation = useDeleteAccount();

  const [archiveTarget, setArchiveTarget] = useState<AccountDto | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AccountDto | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  async function handleConfirmArchive() {
    if (archiveTarget === null) {
      return;
    }
    setActionError(null);
    try {
      await archiveMutation.mutateAsync(archiveTarget.id);
      toast.success(`Cuenta «${archiveTarget.name}» archivada correctamente.`);
      setArchiveTarget(null);
    } catch (err) {
      const message = getErrorMessage(
        err,
        "No se pudo archivar la cuenta. Comprueba que el saldo actual sea 0,00 €.",
      );
      setArchiveTarget(null);
      setActionError(message);
      toast.error(message);
    }
  }

  async function handleUnarchive(account: AccountDto) {
    setActionError(null);
    try {
      await unarchiveMutation.mutateAsync(account.id);
      toast.success(`Cuenta «${account.name}» reactivada correctamente.`);
    } catch (err) {
      const message = getErrorMessage(err, "No se pudo reactivar la cuenta.");
      setActionError(message);
      toast.error(message);
    }
  }

  async function handleConfirmDelete() {
    if (deleteTarget === null) {
      return;
    }
    setActionError(null);
    try {
      await deleteMutation.mutateAsync(deleteTarget.id);
      toast.success(`Cuenta «${deleteTarget.name}» eliminada correctamente.`);
      setDeleteTarget(null);
    } catch (err) {
      const message = getErrorMessage(err, "No se pudo eliminar la cuenta.");
      setDeleteTarget(null);
      setActionError(message);
      toast.error(message);
    }
  }

  return {
    archiveTarget,
    setArchiveTarget,
    deleteTarget,
    setDeleteTarget,
    actionError,
    clearActionError: () => setActionError(null),
    isArchiving: archiveMutation.isPending,
    isUnarchiving: unarchiveMutation.isPending,
    isDeleting: deleteMutation.isPending,
    handleConfirmArchive,
    handleUnarchive,
    handleConfirmDelete,
  };
}
