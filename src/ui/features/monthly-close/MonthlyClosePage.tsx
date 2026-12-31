import {
  ArrowLeft,
  ArrowRight,
  CalendarCheck2,
  CheckCircle2,
  Save,
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import type { GetMonthlyCloseDraftResponseDto } from "@/shared/contracts/monthly-close.contract";
import { formatYearMonthLong } from "@/shared/formatters";
import { useCatalogOptions } from "@/ui/api/catalog-options.api";
import { EmptyState } from "@/ui/components/EmptyState";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { MonthNavigator } from "@/ui/components/MonthNavigator";
import { SectionHelpLink } from "@/ui/components/SectionHelpLink";
import { TableSkeleton } from "@/ui/components/TableSkeleton";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import { MonthlyCloseStepper } from "@/ui/features/monthly-close/MonthlyCloseStepper";
import { Step1Transactions } from "@/ui/features/monthly-close/Step1Transactions";
import { Step2AccountFlows } from "@/ui/features/monthly-close/Step2AccountFlows";
import { Step3Valuations } from "@/ui/features/monthly-close/Step3Valuations";
import { Step4ReviewAndClose } from "@/ui/features/monthly-close/Step4ReviewAndClose";
import { useMonthlyCloseWizard } from "@/ui/features/monthly-close/useMonthlyCloseWizard";
import {
  getErrorMessage,
  type WizardStep,
  type WizardStepMeta,
} from "@/ui/features/monthly-close/utils";

function MonthlyCloseHeader({
  activeYearMonth,
  activeMonthLabel,
  activeStepMeta,
  isMonthClosed,
  hasDraft,
  lastSavedAt,
  isBusy,
  onSelectMonth,
}: {
  activeYearMonth: string;
  activeMonthLabel: string;
  activeStepMeta: WizardStepMeta | undefined;
  isMonthClosed: boolean;
  hasDraft: boolean;
  lastSavedAt: string | null;
  isBusy: boolean;
  onSelectMonth: (nextYearMonth: string) => void;
}) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-ink-primary">
            {activeMonthLabel.length > 0
              ? `Cierre Mensual — ${activeMonthLabel}`
              : "Cierre Mensual"}
          </h1>
          <SectionHelpLink sectionId="monthly-close" />
        </div>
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
            onChange={onSelectMonth}
          />
        )}

        {hasDraft && (
          <Badge variant={isMonthClosed ? "positive" : "neutral"}>
            {isMonthClosed ? "Cerrado" : "Abierto"}
          </Badge>
        )}

        {lastSavedAt !== null && (
          <Badge variant="warning" className="tabular-nums">
            Borrador guardado · {lastSavedAt}
          </Badge>
        )}
      </div>
    </header>
  );
}

function MonthlyCloseAlerts({
  draft,
  activeMonthLabel,
  closedMonthLabel,
  validationError,
  actionError,
  isClosingEmpty,
  onCloseEmptyMonth,
}: {
  draft: GetMonthlyCloseDraftResponseDto;
  activeMonthLabel: string;
  closedMonthLabel: string | null;
  validationError: string | null;
  actionError: string | null;
  isClosingEmpty: boolean;
  onCloseEmptyMonth: (ym: string) => void;
}) {
  const firstSkippedMonth = draft.skippedMonths[0];
  const skippedMonthsFormatted = draft.skippedMonths
    .map(formatYearMonthLong)
    .join(", ");

  return (
    <>
      {draft.skippedMonths.length > 0 && firstSkippedMonth !== undefined && (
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
              disabled={isClosingEmpty}
              onClick={() => onCloseEmptyMonth(firstSkippedMonth)}
            >
              {isClosingEmpty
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
    </>
  );
}

function MonthlyCloseFooter({
  currentStep,
  nextLabel,
  isBusy,
  isSavingDraft,
  onPrevious,
  onSaveDraft,
  onNext,
}: {
  currentStep: WizardStep;
  nextLabel: string | undefined;
  isBusy: boolean;
  isSavingDraft: boolean;
  onPrevious: () => void;
  onSaveDraft: () => void;
  onNext: () => void;
}) {
  return (
    <footer className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-border bg-surface px-5 py-3.5 shadow-card">
      <div>
        {currentStep > 1 && (
          <Button
            type="button"
            variant="secondary"
            disabled={isBusy}
            onClick={onPrevious}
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
          onClick={onSaveDraft}
          className="text-brand hover:bg-brand-soft/50 hover:text-brand"
        >
          <Save className="h-4 w-4" />
          {isSavingDraft ? "Guardando borrador..." : "Guardar borrador"}
        </Button>

        {currentStep < 4 && nextLabel !== undefined && (
          <Button
            type="button"
            disabled={isBusy}
            onClick={onNext}
            className="bg-brand text-white hover:bg-brand-hover"
          >
            <span>{nextLabel}</span>
            <ArrowRight className="h-4 w-4" />
          </Button>
        )}
      </div>
    </footer>
  );
}

export function MonthlyClosePage() {
  const navigate = useNavigate();
  const catalogQuery = useCatalogOptions();
  const wizard = useMonthlyCloseWizard();
  const { draftQuery, draft } = wizard;

  const isCompletelyEmpty =
    draft !== undefined &&
    draft.accountFlows.length === 0 &&
    draft.vehicleValuations.length === 0;
  const isMonthClosed =
    (draft?.isMonthClosed ?? false) || wizard.closedMonthLabel !== null;

  return (
    <section className="space-y-6">
      <MonthlyCloseHeader
        activeYearMonth={wizard.activeYearMonth}
        activeMonthLabel={wizard.activeMonthLabel}
        activeStepMeta={wizard.activeStepMeta}
        isMonthClosed={isMonthClosed}
        hasDraft={draft !== undefined}
        lastSavedAt={wizard.lastSavedAt}
        isBusy={wizard.isBusy}
        onSelectMonth={wizard.resetWizardStateForMonth}
      />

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
          <MonthlyCloseAlerts
            draft={draft}
            activeMonthLabel={wizard.activeMonthLabel}
            closedMonthLabel={wizard.closedMonthLabel}
            validationError={wizard.validationError}
            actionError={wizard.actionError}
            isClosingEmpty={wizard.isClosingEmpty}
            onCloseEmptyMonth={(ym) => {
              void wizard.handleCloseEmptyMonth(ym);
            }}
          />

          <MonthlyCloseStepper
            currentStep={wizard.currentStep}
            maxVisitedStep={wizard.maxVisitedStep}
            disabled={wizard.isBusy}
            onStepSelect={wizard.goToStep}
          />

          {wizard.currentStep === 1 && (
            <Step1Transactions
              yearMonth={draft.yearMonth}
              transactions={draft.transactions}
              disabled={wizard.isBusy}
              onTransactionRecorded={() => wizard.setPreviewData(null)}
            />
          )}

          {wizard.currentStep === 2 && (
            <Step2AccountFlows
              rows={draft.accountFlows}
              catalogOptions={catalogQuery.data}
              draftsByAccountId={wizard.flowOverrides}
              disabled={wizard.isBusy}
              onUpdateFlow={wizard.handleUpdateFlow}
            />
          )}

          {wizard.currentStep === 3 && (
            <Step3Valuations
              yearMonth={draft.yearMonth}
              valuations={draft.vehicleValuations}
              draftsByVehicleId={wizard.valuationOverrides}
              disabled={wizard.isBusy}
              onUpdateValuation={wizard.handleUpdateValuation}
              onApplyYahooSuggestions={wizard.handleApplyYahooSuggestions}
            />
          )}

          {wizard.currentStep === 4 && (
            <Step4ReviewAndClose
              yearMonth={draft.yearMonth}
              isMonthClosed={isMonthClosed}
              preview={wizard.previewData}
              isLoading={wizard.isPreviewPending}
              previewError={wizard.previewError}
              executeError={wizard.executeError}
              isExecuting={wizard.isExecuting}
              onRetryPreview={wizard.retryPreview}
              onConfirmClose={wizard.handleConfirmClose}
            />
          )}

          <MonthlyCloseFooter
            currentStep={wizard.currentStep}
            nextLabel={wizard.activeStepMeta?.nextLabel}
            isBusy={wizard.isBusy}
            isSavingDraft={wizard.isSavingDraft}
            onPrevious={wizard.handlePreviousStep}
            onSaveDraft={() => {
              void wizard.handleSaveDraft();
            }}
            onNext={wizard.handleNextStep}
          />
        </>
      )}
    </section>
  );
}
