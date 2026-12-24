import {
  Archive,
  ArchiveRestore,
  Landmark,
  MoreHorizontal,
  Pencil,
  Trash2,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import type { AccountDto } from "@/shared/contracts/accounts.contract";
import {
  formatCentsToEur,
  formatYearMonthShort,
} from "@/shared/formatters";
import {
  useArchiveAccount,
  useDeleteAccount,
  useUnarchiveAccount,
} from "@/ui/api/accounts.api";
import { ConfirmDialog } from "@/ui/components/ConfirmDialog";
import {
  DataTable,
  DataTableBody,
  DataTableCard,
  DataTableCell,
  DataTableHead,
  DataTableHeader,
  DataTableRow,
} from "@/ui/components/DataTableCard";
import { EmptyState } from "@/ui/components/EmptyState";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/ui/components/ui/dropdown-menu";
import { ACCOUNT_TYPE_LABELS } from "@/ui/features/accounts/account-labels";
import { cn } from "@/ui/lib/utils";

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.length > 0) {
    return error.message;
  }
  return fallback;
}

export interface AccountsCatalogTabProps {
  accounts: readonly AccountDto[];
  totalActiveBalanceCents: number;
  includeArchived: boolean;
  isLoading: boolean;
  isError: boolean;
  error: Error | null;
  onRetry: () => void;
  onCreateAccount: () => void;
  onEditAccount: (account: AccountDto) => void;
}

export function AccountsCatalogTab({
  accounts,
  totalActiveBalanceCents,
  includeArchived,
  isLoading,
  isError,
  error,
  onRetry,
  onCreateAccount,
  onEditAccount,
}: AccountsCatalogTabProps) {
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
      const message = getErrorMessage(
        err,
        "No se pudo reactivar la cuenta.",
      );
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
      const message = getErrorMessage(
        err,
        "No se pudo eliminar la cuenta.",
      );
      setDeleteTarget(null);
      setActionError(message);
      toast.error(message);
    }
  }

  if (isError) {
    return (
      <InlineBanner
        variant="error"
        title="No se pudieron cargar las cuentas"
        message={getErrorMessage(
          error,
          "No se pudo conectar con el servidor local.",
        )}
        onRetry={onRetry}
      />
    );
  }

  const activeCount = accounts.filter((item) => item.archivedAt === null).length;

  return (
    <div className="space-y-4">
      {actionError !== null && (
        <InlineBanner
          variant="error"
          title="Acción no permitida"
          message={actionError}
        />
      )}

      <DataTableCard
        title="Catálogo de cuentas"
        badge={
          <Badge variant="neutral" className="tabular-nums">
            {includeArchived
              ? `${accounts.length} ${accounts.length === 1 ? "cuenta" : "cuentas"}`
              : `${activeCount} ${activeCount === 1 ? "activa" : "activas"}`}
          </Badge>
        }
        headerRight="Saldos calculados según el historial registrado"
        isLoading={isLoading}
        skeletonRows={4}
        skeletonColumns={6}
        isEmpty={!isLoading && accounts.length === 0}
        emptyState={
          <EmptyState
            icon={<Landmark className="h-5 w-5" />}
            title="Aún no has añadido ninguna cuenta"
            description={
              includeArchived
                ? "No existen cuentas activas ni archivadas registradas en tu catálogo."
                : "Crea tu primera cuenta bancaria o de efectivo para empezar a controlar tu liquidez."
            }
            action={{
              label: "+ Añadir primera cuenta",
              onClick: onCreateAccount,
            }}
          />
        }
        footer={
          <div className="flex flex-wrap items-center justify-between gap-4">
            <span className="text-[13px] font-semibold text-ink-primary">
              Liquidez total activa
            </span>
            <div className="flex items-center gap-6">
              <span
                className={cn(
                  "text-sm font-semibold tabular-nums",
                  totalActiveBalanceCents < 0
                    ? "text-negative"
                    : "text-ink-primary",
                )}
              >
                {formatCentsToEur(totalActiveBalanceCents)}
              </span>
              <span className="text-xs text-ink-muted tabular-nums">
                {accounts.length}{" "}
                {accounts.length === 1 ? "cuenta" : "cuentas"}
              </span>
            </div>
          </div>
        }
      >
        <DataTable>
          <DataTableHeader>
            <DataTableRow hoverable={false}>
              <DataTableHead>Cuenta</DataTableHead>
              <DataTableHead>Entidad</DataTableHead>
              <DataTableHead>Tipo</DataTableHead>
              <DataTableHead>Mes inicio</DataTableHead>
              <DataTableHead align="right">Saldo actual</DataTableHead>
              <DataTableHead align="right">Acciones</DataTableHead>
            </DataTableRow>
          </DataTableHeader>
          <DataTableBody>
            {accounts.map((account) => {
              const isArchived = account.archivedAt !== null;
              const isNegative = account.currentBalanceCents < 0;

              return (
                <DataTableRow
                  key={account.id}
                  className={cn(isArchived && "bg-surface-subtle/20")}
                >
                  <DataTableCell>
                    <div
                      className={cn(
                        "flex items-center gap-2",
                        isArchived && "opacity-60",
                      )}
                    >
                      <span className="font-medium text-ink-primary">
                        {account.name}
                      </span>
                      {isArchived && (
                        <Badge variant="neutral">Archivada</Badge>
                      )}
                    </div>
                  </DataTableCell>
                  <DataTableCell>
                    <span
                      className={cn(
                        "text-ink-secondary",
                        isArchived && "opacity-60",
                      )}
                    >
                      {account.institution}
                    </span>
                  </DataTableCell>
                  <DataTableCell>
                    <div
                      className={cn(
                        "flex flex-wrap items-center gap-1.5",
                        isArchived && "opacity-60",
                      )}
                    >
                      <Badge variant="neutral">
                        {ACCOUNT_TYPE_LABELS[account.type]}
                      </Badge>
                      {account.kidRiskLevel !== null && (
                        <Badge variant="brand" className="tabular-nums">
                          KID {account.kidRiskLevel}
                        </Badge>
                      )}
                    </div>
                  </DataTableCell>
                  <DataTableCell>
                    <span
                      className={cn(
                        "text-ink-muted tabular-nums",
                        isArchived && "opacity-60",
                      )}
                    >
                      {formatYearMonthShort(account.startMonth)}
                    </span>
                  </DataTableCell>
                  <DataTableCell align="right">
                    <span
                      className={cn(
                        "font-semibold tabular-nums",
                        isNegative ? "text-negative" : "text-ink-primary",
                        isArchived && "opacity-60",
                      )}
                    >
                      {formatCentsToEur(account.currentBalanceCents)}
                    </span>
                  </DataTableCell>
                  <DataTableCell align="right">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Acciones de ${account.name}`}
                          className="h-8 w-8"
                        >
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem
                          onSelect={() => {
                            setActionError(null);
                            onEditAccount(account);
                          }}
                        >
                          <Pencil className="h-3.5 w-3.5 text-ink-muted" />
                          Editar
                        </DropdownMenuItem>

                        {isArchived ? (
                          <DropdownMenuItem
                            disabled={unarchiveMutation.isPending}
                            onSelect={() => {
                              void handleUnarchive(account);
                            }}
                          >
                            <ArchiveRestore className="h-3.5 w-3.5 text-ink-muted" />
                            Reactivar
                          </DropdownMenuItem>
                        ) : (
                          <DropdownMenuItem
                            onSelect={() => {
                              setActionError(null);
                              setArchiveTarget(account);
                            }}
                          >
                            <Archive className="h-3.5 w-3.5 text-ink-muted" />
                            Archivar
                          </DropdownMenuItem>
                        )}

                        <DropdownMenuSeparator />

                        <DropdownMenuItem
                          variant="destructive"
                          disabled={account.hasHistory}
                          title={
                            account.hasHistory
                              ? "No se puede eliminar una cuenta con historial. Llévala a 0,00 € y archívala."
                              : undefined
                          }
                          onSelect={() => {
                            if (account.hasHistory) {
                              return;
                            }
                            setActionError(null);
                            setDeleteTarget(account);
                          }}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <div className="flex flex-col">
                            <span>Eliminar</span>
                            {account.hasHistory && (
                              <span className="text-[11px] font-normal text-ink-muted">
                                Con historial — archívala a 0,00 €
                              </span>
                            )}
                          </div>
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </DataTableCell>
                </DataTableRow>
              );
            })}
          </DataTableBody>
        </DataTable>
      </DataTableCard>

      <ConfirmDialog
        open={archiveTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setArchiveTarget(null);
          }
        }}
        title={
          archiveTarget !== null
            ? `¿Archivar «${archiveTarget.name}»?`
            : "Archivar cuenta"
        }
        description="La cuenta dejará de mostrarse en el catálogo activo y podrás reactivarla más adelante. Para archivarla su saldo actual debe ser 0,00 €."
        confirmLabel="Archivar cuenta"
        isLoading={archiveMutation.isPending}
        onConfirm={handleConfirmArchive}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteTarget(null);
          }
        }}
        title={
          deleteTarget !== null
            ? `¿Eliminar «${deleteTarget.name}»?`
            : "Eliminar cuenta"
        }
        description="Esta acción eliminará la cuenta de forma permanente y no se puede deshacer."
        confirmLabel="Eliminar cuenta"
        variant="destructive"
        isLoading={deleteMutation.isPending}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
