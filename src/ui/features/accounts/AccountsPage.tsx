import { useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import type {
  AccountDto,
  CreateAccountInput,
} from "@/shared/contracts/accounts.contract";
import { formatCentsToEur } from "@/shared/formatters";
import {
  useAccounts,
  useCreateAccount,
  useUpdateAccount,
} from "@/ui/api/accounts.api";
import { useCatalogOptions } from "@/ui/api/catalog-options.api";
import { monthlyFlowsKeys } from "@/ui/api/monthly-flows.api";
import { SectionHelpLink } from "@/ui/components/SectionHelpLink";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import { Switch } from "@/ui/components/ui/switch";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/ui/components/ui/tabs";
import { AccountDrawer } from "@/ui/features/accounts/AccountDrawer";
import { AccountsCatalogTab } from "@/ui/features/accounts/AccountsCatalogTab";
import { MonthlyFlowTab } from "@/ui/features/accounts/MonthlyFlowTab";
import { cn } from "@/ui/lib/utils";

type AccountsTabValue = "catalog" | "flow";

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.length > 0) {
    return error.message;
  }
  return fallback;
}

export function AccountsPage() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<AccountsTabValue>("flow");
  const [includeArchived, setIncludeArchived] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<AccountDto | null>(null);
  const [drawerError, setDrawerError] = useState<string | null>(null);

  const accountsQuery = useAccounts(includeArchived);
  const catalogQuery = useCatalogOptions();
  const createMutation = useCreateAccount();
  const updateMutation = useUpdateAccount();

  function handleOpenCreate() {
    setEditingAccount(null);
    setDrawerError(null);
    setDrawerOpen(true);
  }

  function handleOpenEdit(account: AccountDto) {
    setEditingAccount(account);
    setDrawerError(null);
    setDrawerOpen(true);
  }

  function handleDrawerOpenChange(nextOpen: boolean) {
    setDrawerOpen(nextOpen);
    if (!nextOpen) {
      setEditingAccount(null);
      setDrawerError(null);
    }
  }

  async function handleDrawerSubmit(values: CreateAccountInput) {
    setDrawerError(null);
    try {
      if (editingAccount !== null) {
        await updateMutation.mutateAsync({
          id: editingAccount.id,
          input: values,
        });
        toast.success(`Cuenta «${values.name}» actualizada correctamente.`);
      } else {
        await createMutation.mutateAsync(values);
        toast.success(`Cuenta «${values.name}» creada correctamente.`);
      }
      await queryClient.invalidateQueries({ queryKey: monthlyFlowsKeys.all });
      handleDrawerOpenChange(false);
    } catch (err) {
      const message = getErrorMessage(
        err,
        "No se pudo guardar la cuenta. Inténtalo de nuevo.",
      );
      setDrawerError(message);
      toast.error(message);
    }
  }

  const totalActiveBalanceCents =
    accountsQuery.data?.totalActiveBalanceCents ?? 0;
  const isSubmitting = createMutation.isPending || updateMutation.isPending;

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-2xl font-semibold tracking-tight text-ink-primary">
              Cuentas y Flujo
            </h1>
            <SectionHelpLink sectionId="accounts" />
          </div>
          <p className="text-[13px] text-ink-secondary">
            Registra el flujo mensual por cuenta y gestiona tu catálogo de cuentas bancarias.
          </p>
        </div>
        <Button type="button" onClick={handleOpenCreate}>
          <Plus className="h-4 w-4" />
          Nueva cuenta
        </Button>
      </header>

      <Tabs
        value={activeTab}
        onValueChange={(value) => {
          if (value === "catalog" || value === "flow") {
            setActiveTab(value);
          }
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border">
          <TabsList>
            <TabsTrigger value="flow">Flujo Mensual</TabsTrigger>
            <TabsTrigger value="catalog">Catálogo de Cuentas</TabsTrigger>
          </TabsList>

          {activeTab === "catalog" && (
            <div className="flex flex-wrap items-center gap-4 pb-2.5">
              {accountsQuery.data !== undefined && (
                <Badge
                  variant="brand"
                  className="gap-1.5 px-2.5 py-1 text-xs font-medium"
                >
                  <span className="text-ink-secondary font-normal">
                    Liquidez activa:
                  </span>
                  <span
                    className={cn(
                      "font-semibold tabular-nums",
                      totalActiveBalanceCents < 0
                        ? "text-negative"
                        : "text-brand",
                    )}
                  >
                    {formatCentsToEur(totalActiveBalanceCents)}
                  </span>
                </Badge>
              )}

              <div className="flex items-center gap-2.5">
                <Switch
                  id="show-archived-accounts"
                  checked={includeArchived}
                  onCheckedChange={setIncludeArchived}
                  aria-label="Mostrar archivadas"
                />
                <label
                  htmlFor="show-archived-accounts"
                  className="cursor-pointer select-none text-[13px] text-ink-secondary"
                >
                  Mostrar archivadas
                </label>
              </div>
            </div>
          )}
        </div>

        <TabsContent value="catalog">
          <AccountsCatalogTab
            accounts={accountsQuery.data?.accounts ?? []}
            catalogOptions={catalogQuery.data}
            totalActiveBalanceCents={totalActiveBalanceCents}
            includeArchived={includeArchived}
            isLoading={accountsQuery.isLoading}
            isError={accountsQuery.isError}
            error={accountsQuery.error}
            onRetry={() => {
              void accountsQuery.refetch();
            }}
            onCreateAccount={handleOpenCreate}
            onEditAccount={handleOpenEdit}
          />
        </TabsContent>

        <TabsContent value="flow">
          <MonthlyFlowTab
            catalogOptions={catalogQuery.data}
            onGoToCatalog={() => {
              setActiveTab("catalog");
            }}
          />
        </TabsContent>
      </Tabs>

      <AccountDrawer
        open={drawerOpen}
        onOpenChange={handleDrawerOpenChange}
        account={editingAccount}
        catalogOptions={catalogQuery.data}
        onSubmit={handleDrawerSubmit}
        isSubmitting={isSubmitting}
        submitError={drawerError}
      />
    </section>
  );
}
