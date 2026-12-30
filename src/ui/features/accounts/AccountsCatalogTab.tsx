import { Landmark } from "lucide-react";
import type { AccountDto } from "@/shared/contracts/accounts.contract";
import type { ListCatalogOptionsResponseDto } from "@/shared/contracts/catalog-options.contract";
import { formatCentsToEur } from "@/shared/formatters";
import { ConfirmDialog } from "@/ui/components/ConfirmDialog";
import {
  DataTable,
  DataTableBody,
  DataTableCard,
  DataTableHead,
  DataTableHeader,
  DataTableRow,
} from "@/ui/components/DataTableCard";
import { EmptyState } from "@/ui/components/EmptyState";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { Badge } from "@/ui/components/ui/badge";
import { AccountCatalogRow } from "@/ui/features/accounts/AccountCatalogRow";
import { useAccountCatalogActions } from "@/ui/features/accounts/useAccountCatalogActions";
import { cn } from "@/ui/lib/utils";

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.length > 0) {
    return error.message;
  }
  return fallback;
}

export interface AccountsCatalogTabProps {
  accounts: readonly AccountDto[];
  catalogOptions?: ListCatalogOptionsResponseDto | undefined;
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
  catalogOptions,
  totalActiveBalanceCents,
  includeArchived,
  isLoading,
  isError,
  error,
  onRetry,
  onCreateAccount,
  onEditAccount,
}: AccountsCatalogTabProps) {
  const actions = useAccountCatalogActions();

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
      {actions.actionError !== null && (
        <InlineBanner
          variant="error"
          title="Acción no permitida"
          message={actions.actionError}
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
              <span className="text-xs tabular-nums text-ink-muted">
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
            {accounts.map((account) => (
              <AccountCatalogRow
                key={account.id}
                account={account}
                catalogOptions={catalogOptions}
                isUnarchiving={actions.isUnarchiving}
                onEdit={(target) => {
                  actions.clearActionError();
                  onEditAccount(target);
                }}
                onRequestArchive={(target) => {
                  actions.clearActionError();
                  actions.setArchiveTarget(target);
                }}
                onUnarchive={(target) => {
                  void actions.handleUnarchive(target);
                }}
                onRequestDelete={(target) => {
                  actions.clearActionError();
                  actions.setDeleteTarget(target);
                }}
              />
            ))}
          </DataTableBody>
        </DataTable>
      </DataTableCard>

      <ConfirmDialog
        open={actions.archiveTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            actions.setArchiveTarget(null);
          }
        }}
        title={
          actions.archiveTarget !== null
            ? `¿Archivar «${actions.archiveTarget.name}»?`
            : "Archivar cuenta"
        }
        description="La cuenta dejará de mostrarse en el catálogo activo y podrás reactivarla más adelante. Para archivarla su saldo actual debe ser 0,00 €."
        confirmLabel="Archivar cuenta"
        isLoading={actions.isArchiving}
        onConfirm={actions.handleConfirmArchive}
      />

      <ConfirmDialog
        open={actions.deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            actions.setDeleteTarget(null);
          }
        }}
        title={
          actions.deleteTarget !== null
            ? `¿Eliminar «${actions.deleteTarget.name}»?`
            : "Eliminar cuenta"
        }
        description="Esta acción eliminará la cuenta de forma permanente y no se puede deshacer."
        confirmLabel="Eliminar cuenta"
        variant="destructive"
        isLoading={actions.isDeleting}
        onConfirm={actions.handleConfirmDelete}
      />
    </div>
  );
}
