import {
  Archive,
  ArchiveRestore,
  MoreHorizontal,
  Pencil,
  Trash2,
} from "lucide-react";
import type { AccountDto } from "@/shared/contracts/accounts.contract";
import type { ListCatalogOptionsResponseDto } from "@/shared/contracts/catalog-options.contract";
import {
  formatCentsToEur,
  formatYearMonthShort,
  getAccountTypeLabel,
} from "@/shared/formatters";
import { DataTableCell, DataTableRow } from "@/ui/components/DataTableCard";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/ui/components/ui/dropdown-menu";
import { cn } from "@/ui/lib/utils";

export interface AccountCatalogRowProps {
  account: AccountDto;
  catalogOptions?: ListCatalogOptionsResponseDto | undefined;
  isUnarchiving: boolean;
  onEdit: (account: AccountDto) => void;
  onRequestArchive: (account: AccountDto) => void;
  onUnarchive: (account: AccountDto) => void;
  onRequestDelete: (account: AccountDto) => void;
}

export function AccountCatalogRow({
  account,
  catalogOptions,
  isUnarchiving,
  onEdit,
  onRequestArchive,
  onUnarchive,
  onRequestDelete,
}: AccountCatalogRowProps) {
  const isArchived = account.archivedAt !== null;
  const isNegative = account.currentBalanceCents < 0;

  return (
    <DataTableRow className={cn(isArchived && "bg-surface-subtle/20")}>
      <DataTableCell>
        <div
          className={cn("flex items-center gap-2", isArchived && "opacity-60")}
        >
          <span className="font-medium text-ink-primary">{account.name}</span>
          {isArchived && <Badge variant="neutral">Archivada</Badge>}
        </div>
      </DataTableCell>
      <DataTableCell>
        <span className={cn("text-ink-secondary", isArchived && "opacity-60")}>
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
            {getAccountTypeLabel(account.type, catalogOptions)}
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
            "tabular-nums text-ink-muted",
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
            <DropdownMenuItem onSelect={() => onEdit(account)}>
              <Pencil className="h-3.5 w-3.5 text-ink-muted" />
              Editar
            </DropdownMenuItem>

            {isArchived ? (
              <DropdownMenuItem
                disabled={isUnarchiving}
                onSelect={() => onUnarchive(account)}
              >
                <ArchiveRestore className="h-3.5 w-3.5 text-ink-muted" />
                Reactivar
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem onSelect={() => onRequestArchive(account)}>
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
                if (!account.hasHistory) {
                  onRequestDelete(account);
                }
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
}
