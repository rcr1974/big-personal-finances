import { useMemo, useState } from "react";
import { toast } from "sonner";
import type {
  CreateGoalInput,
  GoalDto,
} from "@/shared/contracts/goals.contract";
import { useAccounts } from "@/ui/api/accounts.api";
import { useCatalogOptions } from "@/ui/api/catalog-options.api";
import {
  useAnnualGoals,
  useCreateGoal,
  useDeleteGoal,
  useUpdateGoal,
} from "@/ui/api/goals.api";
import { useVehicles } from "@/ui/api/vehicles.api";
import { ConfirmDialog } from "@/ui/components/ConfirmDialog";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { GoalModal } from "@/ui/features/goals/GoalModal";
import { GoalsHeader } from "@/ui/features/goals/GoalsHeader";
import { GoalsListContent } from "@/ui/features/goals/GoalsListContent";
import {
  getCurrentYear,
  getGoalErrorMessage,
  GOAL_TYPE_SECTIONS,
} from "@/ui/features/goals/utils";

export function GoalsPage() {
  const [selectedYear, setSelectedYear] = useState<number>(() =>
    getCurrentYear(),
  );
  const [modalOpen, setModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<GoalDto | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<GoalDto | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const goalsQuery = useAnnualGoals(selectedYear);
  const accountsQuery = useAccounts(true);
  const vehiclesQuery = useVehicles({ includeArchived: true });
  const catalogQuery = useCatalogOptions();

  const createMutation = useCreateGoal();
  const updateMutation = useUpdateGoal();
  const deleteMutation = useDeleteGoal();

  const data = goalsQuery.data;

  const groupedSections = useMemo(() => {
    const goals = data?.goals ?? [];
    return GOAL_TYPE_SECTIONS.map((section) => ({
      ...section,
      goals: goals.filter((goal) => goal.type === section.type),
    })).filter((section) => section.goals.length > 0);
  }, [data?.goals]);

  function openCreateModal() {
    setEditingGoal(null);
    setModalError(null);
    setModalOpen(true);
  }

  function openEditModal(goal: GoalDto) {
    setEditingGoal(goal);
    setModalError(null);
    setModalOpen(true);
  }

  async function handleModalSubmit(values: CreateGoalInput) {
    setModalError(null);
    try {
      if (editingGoal !== null) {
        await updateMutation.mutateAsync({
          id: editingGoal.id,
          input: values,
        });
        toast.success("Objetivo actualizado correctamente.");
      } else {
        await createMutation.mutateAsync(values);
        toast.success("Objetivo creado correctamente.");
      }

      if (values.year !== selectedYear) {
        setSelectedYear(values.year);
      }

      setModalOpen(false);
      setEditingGoal(null);
    } catch (error) {
      setModalError(
        getGoalErrorMessage(error, "No se pudo guardar el objetivo."),
      );
    }
  }

  async function handleConfirmDelete() {
    if (deleteTarget === null) {
      return;
    }

    setActionError(null);
    try {
      await deleteMutation.mutateAsync(deleteTarget.id);
      toast.success("Objetivo eliminado.");
      setDeleteTarget(null);
    } catch (error) {
      setActionError(
        getGoalErrorMessage(error, "No se pudo eliminar el objetivo."),
      );
      setDeleteTarget(null);
    }
  }

  const goalsErrorMessage = goalsQuery.isError
    ? getGoalErrorMessage(
        goalsQuery.error,
        "No se pudieron cargar los objetivos anuales.",
      )
    : null;

  return (
    <section className="space-y-6">
      <GoalsHeader
        selectedYear={selectedYear}
        onSelectYear={setSelectedYear}
        isLoading={goalsQuery.isLoading}
        monthsElapsed={data?.monthsElapsed}
        expectedPaceRatio={data?.expectedPaceRatio}
        onOpenCreate={openCreateModal}
      />

      {actionError !== null && (
        <InlineBanner variant="error" message={actionError} />
      )}

      <GoalsListContent
        selectedYear={selectedYear}
        isLoading={goalsQuery.isLoading}
        errorMessage={goalsErrorMessage}
        onRetry={() => {
          void goalsQuery.refetch();
        }}
        data={data}
        groupedSections={groupedSections}
        onOpenCreate={openCreateModal}
        onEditGoal={openEditModal}
        onRequestDeleteGoal={(target) => {
          setActionError(null);
          setDeleteTarget(target);
        }}
      />

      <GoalModal
        open={modalOpen}
        onOpenChange={(nextOpen) => {
          setModalOpen(nextOpen);
          if (!nextOpen) {
            setEditingGoal(null);
            setModalError(null);
          }
        }}
        defaultYear={selectedYear}
        goal={editingGoal}
        accounts={accountsQuery.data?.accounts ?? []}
        vehicles={vehiclesQuery.data?.vehicles ?? []}
        vehicleTypes={catalogQuery.data?.vehicleTypes}
        accountsError={
          accountsQuery.isError
            ? getGoalErrorMessage(
                accountsQuery.error,
                "No se pudo cargar el catálogo de cuentas.",
              )
            : null
        }
        vehiclesError={
          vehiclesQuery.isError
            ? getGoalErrorMessage(
                vehiclesQuery.error,
                "No se pudo cargar el catálogo de vehículos.",
              )
            : null
        }
        onRetryAccounts={() => {
          void accountsQuery.refetch();
        }}
        onRetryVehicles={() => {
          void vehiclesQuery.refetch();
        }}
        onSubmit={handleModalSubmit}
        isSubmitting={createMutation.isPending || updateMutation.isPending}
        submitError={modalError}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            setDeleteTarget(null);
          }
        }}
        title="Eliminar objetivo"
        description={
          deleteTarget !== null
            ? `¿Seguro que quieres eliminar "${deleteTarget.name}"? Esta acción no afecta a tus cuentas ni movimientos.`
            : ""
        }
        confirmLabel="Eliminar objetivo"
        variant="destructive"
        isLoading={deleteMutation.isPending}
        onConfirm={handleConfirmDelete}
      />
    </section>
  );
}
