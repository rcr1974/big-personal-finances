import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Plus,
  Target,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import type {
  CreateGoalInput,
  GoalDto,
} from "@/shared/contracts/goals.contract";
import { formatRatioToPercent } from "@/shared/formatters";
import { useAccounts } from "@/ui/api/accounts.api";
import {
  useAnnualGoals,
  useCreateGoal,
  useDeleteGoal,
  useUpdateGoal,
} from "@/ui/api/goals.api";
import { useVehicles } from "@/ui/api/vehicles.api";
import { ConfirmDialog } from "@/ui/components/ConfirmDialog";
import { EmptyState } from "@/ui/components/EmptyState";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { Button } from "@/ui/components/ui/button";
import { Skeleton } from "@/ui/components/ui/skeleton";
import { GoalCard } from "@/ui/features/goals/GoalCard";
import { GoalModal } from "@/ui/features/goals/GoalModal";
import {
  getCurrentYear,
  getGoalErrorMessage,
  GOAL_TYPE_SECTIONS,
} from "@/ui/features/goals/utils";
import { cn } from "@/ui/lib/utils";

const MIN_YEAR = 2000;
const MAX_YEAR = 2100;

function GoalsLoadingSkeleton() {
  return (
    <div
      role="status"
      aria-label="Cargando objetivos anuales"
      className="space-y-6"
    >
      <div className="rounded-card border border-border bg-surface px-4 py-3 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-4">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-4 w-36" />
            <Skeleton className="h-4 w-32" />
          </div>
          <Skeleton className="h-4 w-52" />
        </div>
      </div>

      <div className="space-y-3">
        <Skeleton className="h-5 w-64" />
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {Array.from({ length: 4 }).map((_, index) => (
            <div
              key={`goal-skeleton-${index}`}
              className="space-y-4 rounded-card border border-border bg-surface p-5 shadow-card"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-2">
                  <Skeleton className="h-5 w-48" />
                  <Skeleton className="h-4 w-24" />
                </div>
                <Skeleton className="h-5 w-20" />
              </div>
              <Skeleton className="h-6 w-44" />
              <Skeleton className="h-2.5 w-full rounded-full" />
              <div className="flex items-center justify-between gap-4">
                <Skeleton className="h-3.5 w-32" />
                <Skeleton className="h-3.5 w-36" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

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

  const createMutation = useCreateGoal();
  const updateMutation = useUpdateGoal();
  const deleteMutation = useDeleteGoal();

  const accounts = accountsQuery.data?.accounts ?? [];
  const vehicles = vehiclesQuery.data?.vehicles ?? [];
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

  const isMutatingGoal = createMutation.isPending || updateMutation.isPending;

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-ink-primary">
            Objetivos y Previsiones
          </h1>

          <div className="inline-flex items-center gap-1 rounded-control border border-border bg-surface p-1 shadow-card">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Año anterior"
              disabled={selectedYear <= MIN_YEAR}
              onClick={() =>
                setSelectedYear((prev) => Math.max(MIN_YEAR, prev - 1))
              }
              className="h-7 w-7 text-ink-secondary hover:text-ink-primary"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>

            <span className="min-w-[52px] select-none px-1.5 text-center text-[13px] font-semibold text-ink-primary tabular-nums">
              {selectedYear}
            </span>

            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Año siguiente"
              disabled={selectedYear >= MAX_YEAR}
              onClick={() =>
                setSelectedYear((prev) => Math.min(MAX_YEAR, prev + 1))
              }
              className="h-7 w-7 text-ink-secondary hover:text-ink-primary"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>

          {goalsQuery.isLoading ? (
            <Skeleton className="h-7 w-56 rounded-full" />
          ) : (
            data !== undefined && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-soft px-3 py-1 text-xs font-medium text-brand tabular-nums">
                <Clock className="h-3.5 w-3.5 shrink-0" />
                Mes {data.monthsElapsed} de 12 ·{" "}
                {formatRatioToPercent(data.expectedPaceRatio)} del año
                transcurrido
              </span>
            )
          )}
        </div>

        <Button type="button" onClick={openCreateModal}>
          <Plus className="h-4 w-4" />
          Nuevo objetivo
        </Button>
      </header>

      {actionError !== null && (
        <InlineBanner variant="error" message={actionError} />
      )}

      {goalsQuery.isLoading ? (
        <GoalsLoadingSkeleton />
      ) : goalsQuery.isError ? (
        <InlineBanner
          variant="error"
          title="Error al cargar objetivos"
          message={getGoalErrorMessage(
            goalsQuery.error,
            "No se pudieron cargar los objetivos anuales.",
          )}
          onRetry={() => {
            void goalsQuery.refetch();
          }}
        />
      ) : data === undefined || data.goals.length === 0 ? (
        <EmptyState
          icon={<Target className="h-5 w-5" />}
          title={`Aún no has definido objetivos para ${selectedYear}`}
          description="Define metas de ahorro, patrimonio o techos de gasto para medir tu ritmo real durante el año."
          action={{
            label: "+ Crear primer objetivo",
            onClick: openCreateModal,
          }}
        />
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-border bg-surface px-4 py-3 text-xs shadow-card tabular-nums">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
              <span className="font-semibold text-ink-primary tabular-nums">
                {data.summary.totalCount}{" "}
                {data.summary.totalCount === 1 ? "objetivo" : "objetivos"}
              </span>
              <span className="text-positive-text tabular-nums">
                {data.summary.onTrackOrCompletedCount}{" "}
                {data.summary.onTrackOrCompletedCount === 1
                  ? "en ritmo o completado"
                  : "en ritmo o completados"}
              </span>
              <span
                className={cn(
                  "tabular-nums",
                  data.summary.attentionNeededCount > 0
                    ? "font-medium text-warning-text"
                    : "text-ink-muted",
                )}
              >
                {data.summary.attentionNeededCount}{" "}
                {data.summary.attentionNeededCount === 1
                  ? "requiere atención"
                  : "requieren atención"}
              </span>
            </div>

            {data.expectedPaceRatio > 0 && (
              <span className="text-ink-muted tabular-nums">
                La marca vertical señala el{" "}
                {formatRatioToPercent(data.expectedPaceRatio)} esperado
              </span>
            )}
          </div>

          {groupedSections.map((section) => (
            <div key={section.type} className="space-y-3">
              <h2 className="font-display text-base font-semibold tracking-tight text-ink-primary">
                {section.title}
              </h2>
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                {section.goals.map((goal) => (
                  <GoalCard
                    key={goal.id}
                    goal={goal}
                    onEdit={openEditModal}
                    onDelete={(target) => {
                      setActionError(null);
                      setDeleteTarget(target);
                    }}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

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
        accounts={accounts}
        vehicles={vehicles}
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
        isSubmitting={isMutatingGoal}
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
