import { ArrowRight, Landmark } from "lucide-react";
import { Link } from "react-router-dom";
import type { ListCatalogOptionsResponseDto } from "@/shared/contracts/catalog-options.contract";
import type { DashboardAccountSummaryDto } from "@/shared/contracts/dashboard.contract";
import { formatCentsToEur, getAccountTypeLabel } from "@/shared/formatters";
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
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import { cn } from "@/ui/lib/utils";

export interface AccountsSummaryCardProps {
  accounts: readonly DashboardAccountSummaryDto[];
  catalogOptions?: ListCatalogOptionsResponseDto | undefined;
  isLoading: boolean;
}

export function AccountsSummaryCard({
  accounts,
  catalogOptions,
  isLoading,
}: AccountsSummaryCardProps) {
  return (
    <DataTableCard
      title="Cuentas activas"
      headerRight={
        <Link
          to="/accounts"
          className="inline-flex items-center gap-1 font-medium text-action transition-colors hover:text-brand"
        >
          <span>Ver flujo</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      }
      isLoading={isLoading}
      skeletonRows={4}
      skeletonColumns={3}
      isEmpty={!isLoading && accounts.length === 0}
      emptyState={
        <section className="flex flex-col items-center justify-center rounded-card border border-border bg-surface p-6 shadow-card">
          <EmptyState
            icon={<Landmark className="h-5 w-5" />}
            title="Sin cuentas activas todavía"
            description="Añade tus cuentas bancarias o de efectivo para controlar tu liquidez y flujo mensual."
            className="w-full border-0 py-8 shadow-none"
          />
          <Button variant="secondary" size="sm" asChild className="-mt-4 mb-2">
            <Link to="/accounts">Gestionar cuentas</Link>
          </Button>
        </section>
      }
    >
      <DataTable>
        <DataTableHeader>
          <DataTableRow hoverable={false}>
            <DataTableHead>Cuenta / Entidad</DataTableHead>
            <DataTableHead>Estado</DataTableHead>
            <DataTableHead align="right">Saldo actual</DataTableHead>
          </DataTableRow>
        </DataTableHeader>
        <DataTableBody>
          {accounts.map((account) => (
            <DataTableRow key={account.accountId}>
              <DataTableCell>
                <div className="min-w-0">
                  <p className="truncate font-medium text-ink-primary">
                    {account.name}
                  </p>
                  <p className="truncate text-xs text-ink-muted">
                    {account.institution} ·{" "}
                    {getAccountTypeLabel(account.type, catalogOptions)}
                  </p>
                </div>
              </DataTableCell>
              <DataTableCell>
                <Badge variant={account.isClosed ? "positive" : "warning"}>
                  {account.isClosed ? "Cerrado" : "Pendiente"}
                </Badge>
              </DataTableCell>
              <DataTableCell
                align="right"
                className={cn(
                  "whitespace-nowrap font-semibold tabular-nums",
                  account.closingBalanceCents < 0
                    ? "text-negative"
                    : "text-ink-primary",
                )}
              >
                {formatCentsToEur(account.closingBalanceCents)}
              </DataTableCell>
            </DataTableRow>
          ))}
        </DataTableBody>
      </DataTable>
    </DataTableCard>
  );
}
