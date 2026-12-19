import {
  ArrowLeft,
  ArrowRight,
  CalendarCheck2,
  CheckCircle2,
  Save,
} from "lucide-react";
import { useCallback, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import {
  MonthlyCloseFlowInputSchema,
  type MonthlyClosePayloadInput,
  MonthlyClosePayloadSchema,
  MonthlyCloseValuationInputSchema,
  type PreviewMonthlyCloseResponseDto,
} from "@/shared/contracts/monthly-close.contract";
import { formatYearMonthLong } from "@/shared/formatters";
import {
  useCloseEmptyMonth,
  useExecuteMonthlyClose,
  useMonthlyCloseDraft,
  usePinMonthlyCloseDraftCache,
  usePreviewMonthlyClose,
  useSaveMonthlyCloseDraft,
} from "@/ui/api/monthly-close.api";
import { EmptyState } from "@/ui/components/EmptyState";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { MonthNavigator } from "@/ui/components/MonthNavigator";
import { TableSkeleton } from "@/ui/components/TableSkeleton";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import { MonthlyCloseStepper } from "@/ui/features/monthly-close/MonthlyCloseStepper";
import { Step1Transactions } from "@/ui/features/monthly-close/Step1Transactions";
import {
  type EditableFlowDraft,
  Step2AccountFlows,
} from "@/ui/features/monthly-close/Step2AccountFlows";
import {
  type EditableValuationDraft,
  Step3Valuations,
} from "@/ui/features/monthly-close/Step3Valuations";
import { Step4ReviewAndClose } from "@/ui/features/monthly-close/Step4ReviewAndClose";
import {
  formatTimeHHmm,
  getErrorMessage,
  WIZARD_STEPS,
  type WizardStep,
} from "@/ui/features/monthly-close/utils";

export function MonthlyClosePage() {
  const navigate = useNavigate();

  const [selectedYearMonth, setSelectedYearMonth] = useState<
    string | undefined
  >(undefined);
  const [currentStep, setCurrentStep] = useState<WizardStep>(1);
  const [maxVisitedStep, setMaxVisitedStep] = useState<WizardStep>(1);

  const [flowOverrides, setFlowOverrides] = useState<
    Record<string, EditableFlowDraft>
  >({});
  const [valuationOverrides, setValuationOverrides] = useState<
    Record<string, EditableValuationDraft>
  >({});

  const [previewData, setPreviewData] =
    useState<PreviewMonthlyCloseResponseDto | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [executeError, setExecuteError] = useState<string | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [closedMonthLabel, setClosedMonthLabel] = useState<string | null>(null);

  const draftQuery = useMonthlyCloseDraft(selectedYearMonth);
  const pinDraftCache = usePinMonthlyCloseDraftCache();
  const previewMutation = usePreviewMonthlyClose();
  const saveDraftMutation = useSaveMonthlyCloseDraft();
  const executeMutation = useExecuteMonthlyClose();
  const closeEmptyMutation = useCloseEmptyMonth();

  const draft = draftQuery.data;

  const pinActiveDraftMonth = useCallback(() => {
    if (selectedYearMonth === undefined && draft !== undefined) {
      pinDraftCache(draft);
      setSelectedYearMonth(draft.yearMonth);
    }
  }, [draft, pinDraftCache, selectedYearMonth]);
  const activeYearMonth = selectedYearMonth ?? draft?.yearMonth ?? "";
  const activeMonthLabel =
    activeYearMonth.length > 0 ? formatYearMonthLong(activeYearMonth) : "";

  const isBusy =
    saveDraftMutation.isPending ||
    executeMutation.isPending ||
    closeEmptyMutation.isPending;

  const buildPayload = useCallback((): MonthlyClosePayloadInput | null => {
    if (draft === undefined) {
      return null;
    }

    return {
      yearMonth: draft.yearMonth,
      flows: draft.accountFlows.map((row) => {
        const override = flowOverrides[row.accountId];
        return {
          accountId: row.accountId,
          incomeCents: override?.incomeCents ?? row.incomeCents,
          expenseCents: override?.expenseCents ?? row.expenseCents,
          adjustmentCents: override?.adjustmentCents ?? row.adjustmentCents,
        };
      }),
      valuations: draft.vehicleValuations
        .filter((row) => !row.isArchived)
        .map((row) => {
          const override = valuationOverrides[row.vehicleId];
          return {
            vehicleId: row.vehicleId,
            totalValueCents: override?.totalValueCents ?? row.totalValueCents,
            infoUnits: override?.infoUnits ?? row.infoUnits,
            infoUnitPriceCents:
              override?.infoUnitPriceCents ?? row.infoUnitPriceCents,
          };
        }),
    };
  }, [draft, flowOverrides, valuationOverrides]);

  const validateCurrentStep = useCallback(
    (step: WizardStep): string | null => {
      if (draft === undefined) {
        return "El borrador del mes todavía no está disponible.";
      }

      if (step === 2) {
        for (const row of draft.accountFlows) {
          const override = flowOverrides[row.accountId];
          const parsed = MonthlyCloseFlowInputSchema.safeParse({
            accountId: row.accountId,
            incomeCents: override?.incomeCents ?? row.incomeCents,
            expenseCents: override?.expenseCents ?? row.expenseCents,
            adjustmentCents: override?.adjustmentCents ?? row.adjustmentCents,
          });
          if (!parsed.success) {
            return `Revisa los importes de «${row.accountName}»: los ingresos y gastos deben ser mayores o iguales a 0,00 €.`;
          }
        }
      }

      if (step === 3) {
        for (const row of draft.vehicleValuations) {
          if (row.isArchived) {
            continue;
          }
          const override = valuationOverrides[row.vehicleId];
          const parsed = MonthlyCloseValuationInputSchema.safeParse({
            vehicleId: row.vehicleId,
            totalValueCents: override?.totalValueCents ?? row.totalValueCents,
            infoUnits: override?.infoUnits ?? row.infoUnits,
            infoUnitPriceCents:
              override?.infoUnitPriceCents ?? row.infoUnitPriceCents,
          });
          if (!parsed.success) {
            return `Revisa la valoración de «${row.vehicleName}»: debe ser un importe válido mayor o igual a 0,00 €.`;
          }
        }
      }

      return null;
    },
    [draft, flowOverrides, valuationOverrides],
  );

  const triggerPreview = useCallback(
    async (payload: MonthlyClosePayloadInput) => {
      const parsed = MonthlyClosePayloadSchema.safeParse(payload);
      if (!parsed.success) {
        setPreviewError(
          "Los importes del borrador no son válidos. Revisa los pasos anteriores antes de continuar.",
        );
        return;
      }

      setPreviewError(null);
      setExecuteError(null);
      try {
        const result = await previewMutation.mutateAsync(parsed.data);
        setPreviewData(result);
      } catch (err) {
        setPreviewData(null);
        setPreviewError(
          getErrorMessage(
            err,
            "No se pudo calcular la previsualización del cierre mensual.",
          ),
        );
      }
    },
    [previewMutation],
  );

  function resetWizardStateForMonth(nextYearMonth: string) {
    setSelectedYearMonth(nextYearMonth);
    setCurrentStep(1);
    setMaxVisitedStep(1);
    setFlowOverrides({});
    setValuationOverrides({});
    setPreviewData(null);
    setPreviewError(null);
    setValidationError(null);
    setActionError(null);
    setExecuteError(null);
    setLastSavedAt(null);
    setClosedMonthLabel(null);
  }

  function goToStep(nextStep: WizardStep) {
    if (nextStep > currentStep) {
      const stepError = validateCurrentStep(currentStep);
      if (stepError !== null) {
        setValidationError(stepError);
        return;
      }
    }

    setValidationError(null);
    setActionError(null);
    setCurrentStep(nextStep);
    setMaxVisitedStep((prev) => (nextStep > prev ? nextStep : prev));

    if (nextStep === 4) {
      const payload = buildPayload();
      if (payload !== null) {
        void triggerPreview(payload);
      }
    }
  }

  function handleNextStep() {
    if (currentStep < 4) {
      goToStep((currentStep + 1) as WizardStep);
    }
  }

  function handlePreviousStep() {
    if (currentStep > 1) {
      setValidationError(null);
      setCurrentStep((currentStep - 1) as WizardStep);
    }
  }

  function handleUpdateFlow(accountId: string, next: EditableFlowDraft) {
    setValidationError(null);
    setActionError(null);
    setExecuteError(null);
    setClosedMonthLabel(null);
    setFlowOverrides((prev) => ({
      ...prev,
      [accountId]: next,
    }));
  }

  function handleUpdateValuation(
    vehicleId: string,
    next: EditableValuationDraft,
  ) {
    setValidationError(null);
    setActionError(null);
    setExecuteError(null);
    setClosedMonthLabel(null);
    setValuationOverrides((prev) => ({
      ...prev,
      [vehicleId]: next,
    }));
  }

  async function handleSaveDraft() {
    const payload = buildPayload();
    if (payload === null) {
      return;
    }

    const parsed = MonthlyClosePayloadSchema.safeParse(payload);
    if (!parsed.success) {
      setValidationError(
        "Revisa los importes introducidos antes de guardar el borrador.",
      );
      return;
    }

    setValidationError(null);
    setActionError(null);
    pinActiveDraftMonth();

    try {
      await saveDraftMutation.mutateAsync(parsed.data);
      const savedTime = formatTimeHHmm(new Date());
      setLastSavedAt(savedTime);
      toast.success("Borrador guardado correctamente.");
    } catch (err) {
      const message = getErrorMessage(
        err,
        "No se pudo guardar el borrador. Inténtalo de nuevo.",
      );
      setActionError(message);
      toast.error(message);
    }
  }

  async function handleCloseEmptyMonth(skippedYm: string) {
    if (closeEmptyMutation.isPending) {
      return;
    }

    setActionError(null);
    pinActiveDraftMonth();
    try {
      await closeEmptyMutation.mutateAsync({ yearMonth: skippedYm });
      toast.success(
        `${formatYearMonthLong(skippedYm)} cerrado sin actividad correctamente.`,
      );
    } catch (err) {
      const message = getErrorMessage(
        err,
        `No se pudo cerrar ${formatYearMonthLong(skippedYm)} sin actividad.`,
      );
      setActionError(message);
      toast.error(message);
    }
  }

  async function handleConfirmClose() {
    const payload = buildPayload();
    if (payload === null) {
      return;
    }

    const parsed = MonthlyClosePayloadSchema.safeParse(payload);
    if (!parsed.success) {
      setExecuteError(
        "Los datos del cierre no superaron la validación. Revisa los pasos anteriores.",
      );
      return;
    }

    setExecuteError(null);
    setActionError(null);
    pinActiveDraftMonth();

    try {
      const result = await executeMutation.mutateAsync(parsed.data);
      setSelectedYearMonth(result.yearMonth);
      setFlowOverrides({});
      setValuationOverrides({});
      setPreviewData(result.summary);
      setClosedMonthLabel(formatYearMonthLong(result.yearMonth));
      setLastSavedAt(null);
      toast.success(
        `Mes ${formatYearMonthLong(result.yearMonth)} cerrado correctamente.`,
      );
    } catch (err) {
      const message = getErrorMessage(
        err,
        "No se pudo confirmar el cierre mensual. Tus cambios siguen intactos.",
      );
      setExecuteError(message);
      toast.error(message);
    }
  }

  const activeStepMeta = WIZARD_STEPS[currentStep - 1] ?? WIZARD_STEPS[0];
  const isCompletelyEmpty =
    draft !== undefined &&
    draft.accountFlows.length === 0 &&
    draft.vehicleValuations.length === 0;

  const firstSkippedMonth = draft?.skippedMonths[0];
  const skippedMonthsFormatted = (draft?.skippedMonths ?? [])
    .map(formatYearMonthLong)
    .join(", ");

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-ink-primary">
            {activeMonthLabel.length > 0
              ? `Cierre Mensual — ${activeMonthLabel}`
              : "Cierre Mensual"}
          </h1>
          <p className="text-[13px] text-ink-secondary">
            {activeStepMeta !== undefined
              ? `Paso ${activeStepMeta.step} de 4 · ${activeStepMeta.subtitle}`
              : "Flujo guiado para consolidar movimientos, saldos bancarios y valoraciones de cartera."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {activeYearMonth.length > 0 && (
            <MonthNavigator
              value={activeYearMonth}
              disabled={isBusy}
              onChange={resetWizardStateForMonth}
            />
          )}

          {draft !== undefined && (
            <Badge
              variant={
                draft.isMonthClosed || closedMonthLabel !== null
                  ? "positive"
                  : "neutral"
              }
            >
              {draft.isMonthClosed || closedMonthLabel !== null
                ? "Cerrado"
                : "Abierto"}
            </Badge>
          )}

          {lastSavedAt !== null && (
            <Badge variant="warning" className="tabular-nums">
              Borrador guardado · {lastSavedAt}
            </Badge>
          )}
        </div>
      </header>

      {draftQuery.isLoading ? (
        <TableSkeleton rows={5} columns={6} />
      ) : draftQuery.isError ? (
        <InlineBanner
          variant="error"
          title="No se pudo cargar el borrador del cierre mensual"
          message={getErrorMessage(
            draftQuery.error,
            "No se pudo conectar con el servidor local.",
          )}
          onRetry={() => {
            void draftQuery.refetch();
          }}
        />
      ) : draft === undefined ? null : isCompletelyEmpty ? (
        <EmptyState
          icon={<CalendarCheck2 className="h-5 w-5" />}
          title="Aún no tienes cuentas ni vehículos activos"
          description="Da de alta al menos una cuenta bancaria o un vehículo de inversión para realizar tu primer cierre mensual."
          action={{
            label: "Ir a Cuentas y Flujo",
            onClick: () => {
              void navigate("/accounts");
            },
          }}
        />
      ) : (
        <>
          {draft.skippedMonths.length > 0 &&
            firstSkippedMonth !== undefined && (
              <InlineBanner
                variant="warning"
                title={
                  draft.skippedMonths.length === 1
                    ? "Hay un mes anterior pendiente de cierre"
                    : `Hay ${draft.skippedMonths.length} meses anteriores pendientes de cierre`
                }
                message={`Meses sin cerrar antes de ${activeMonthLabel}: ${skippedMonthsFormatted}. Puedes cerrarlos rápidamente sin actividad manteniendo los saldos y valoraciones arrastrados.`}
                action={
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={closeEmptyMutation.isPending}
                    onClick={() => {
                      void handleCloseEmptyMonth(firstSkippedMonth);
                    }}
                  >
                    {closeEmptyMutation.isPending
                      ? "Cerrando..."
                      : `Cerrar ${formatYearMonthLong(firstSkippedMonth)} sin actividad`}
                  </Button>
                }
              />
            )}

          {closedMonthLabel !== null && (
            <div
              role="status"
              className="flex flex-wrap items-center justify-between gap-4 rounded-card border border-positive/30 bg-positive-soft px-4 py-3 text-sm text-positive-ink"
            >
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-positive" />
                <p className="text-[13px] font-medium">
                  Mes cerrado correctamente ({closedMonthLabel}). Los saldos y
                  valoraciones ya están reflejados en el resto de la aplicación.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Link
                  to="/accounts"
                  className="text-xs font-semibold text-positive-ink underline underline-offset-4 hover:opacity-80"
                >
                  Ver Cuentas y Flujo
                </Link>
                <span aria-hidden="true">·</span>
                <Link
                  to="/portfolio"
                  className="text-xs font-semibold text-positive-ink underline underline-offset-4 hover:opacity-80"
                >
                  Ver Cartera
                </Link>
              </div>
            </div>
          )}

          {validationError !== null && (
            <InlineBanner
              variant="error"
              title="Revisa los datos antes de continuar"
              message={validationError}
            />
          )}

          {actionError !== null && (
            <InlineBanner
              variant="error"
              title="No se pudo completar la operación"
              message={actionError}
            />
          )}

          <MonthlyCloseStepper
            currentStep={currentStep}
            maxVisitedStep={maxVisitedStep}
            disabled={isBusy}
            onStepSelect={goToStep}
          />

          {currentStep === 1 && (
            <Step1Transactions
              yearMonth={draft.yearMonth}
              transactions={draft.transactions}
              disabled={isBusy}
              onTransactionRecorded={() => {
                setPreviewData(null);
              }}
            />
          )}

          {currentStep === 2 && (
            <Step2AccountFlows
              rows={draft.accountFlows}
              draftsByAccountId={flowOverrides}
              disabled={isBusy}
              onUpdateFlow={handleUpdateFlow}
            />
          )}

          {currentStep === 3 && (
            <Step3Valuations
              valuations={draft.vehicleValuations}
              draftsByVehicleId={valuationOverrides}
              disabled={isBusy}
              onUpdateValuation={handleUpdateValuation}
            />
          )}

          {currentStep === 4 && (
            <Step4ReviewAndClose
              yearMonth={draft.yearMonth}
              isMonthClosed={draft.isMonthClosed || closedMonthLabel !== null}
              preview={previewData}
              isLoading={previewMutation.isPending}
              previewError={previewError}
              executeError={executeError}
              isExecuting={executeMutation.isPending}
              onRetryPreview={() => {
                const payload = buildPayload();
                if (payload !== null) {
                  void triggerPreview(payload);
                }
              }}
              onConfirmClose={handleConfirmClose}
            />
          )}

          <footer className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-border bg-surface px-5 py-3.5 shadow-card">
            <div>
              {currentStep > 1 && (
                <Button
                  type="button"
                  variant="secondary"
                  disabled={isBusy}
                  onClick={handlePreviousStep}
                >
                  <ArrowLeft className="h-4 w-4" />
                  Atrás
                </Button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Button
                type="button"
                variant="ghost"
                disabled={isBusy}
                onClick={() => {
                  void handleSaveDraft();
                }}
                className="text-brand hover:bg-brand-soft/50 hover:text-brand"
              >
                <Save className="h-4 w-4" />
                {saveDraftMutation.isPending
                  ? "Guardando borrador..."
                  : "Guardar borrador"}
              </Button>

              {currentStep < 4 && activeStepMeta?.nextLabel !== undefined && (
                <Button
                  type="button"
                  disabled={isBusy}
                  onClick={handleNextStep}
                  className="bg-brand text-white hover:bg-brand-hover"
                >
                  <span>{activeStepMeta.nextLabel}</span>
                  <ArrowRight className="h-4 w-4" />
                </Button>
              )}
            </div>
          </footer>
        </>
      )}
    </section>
  );
}
