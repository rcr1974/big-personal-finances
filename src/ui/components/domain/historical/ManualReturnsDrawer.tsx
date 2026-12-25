import { useEffect, useMemo, useRef, useState } from "react";
import type {
  InstrumentDetailYearRowDto,
  UpsertAnnualReturnsInput,
  UpsertMonthlyReturnsInput,
} from "@/shared/contracts/instruments.contract";
import { DrawerShell } from "@/ui/components/DrawerShell";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { AnnualReturnsEditorForm } from "@/ui/components/domain/historical/AnnualReturnsEditorForm";
import {
  getInstrumentIdentifierText,
  type HistoricalInstrumentLike,
} from "@/ui/components/domain/historical/historical-utils";
import {
  buildSelectableMonthlyYears,
  extractExplicitAnnualEntries,
} from "@/ui/components/domain/historical/manual-returns.helpers";
import { MonthlyReturnsEditorForm } from "@/ui/components/domain/historical/MonthlyReturnsEditorForm";
import { Button } from "@/ui/components/ui/button";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/ui/components/ui/tabs";

export type ManualReturnsDrawerTab = "annual" | "monthly";

const FORM_ID_ANNUAL = "manual-returns-annual-form";
const FORM_ID_MONTHLY = "manual-returns-monthly-form";

export interface ManualReturnsDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  instrument: HistoricalInstrumentLike | null;
  initialTab?: ManualReturnsDrawerTab;
  initialYear?: number | null;
  yearRows: readonly InstrumentDetailYearRowDto[];
  isLoadingHistory?: boolean;
  historyError?: string | null;
  onRetryHistory?: () => void;
  onSubmitAnnual: (input: UpsertAnnualReturnsInput) => Promise<void> | void;
  onSubmitMonthly: (input: UpsertMonthlyReturnsInput) => Promise<void> | void;
  isSubmitting?: boolean;
  submitError?: string | null;
}

function useManualReturnsDrawerState(params: {
  open: boolean;
  instrumentId: string | null;
  initialTab: ManualReturnsDrawerTab;
  initialYear: number | null;
  yearRows: readonly InstrumentDetailYearRowDto[];
  isLoadingHistory: boolean;
}) {
  const {
    open,
    instrumentId,
    initialTab,
    initialYear,
    yearRows,
    isLoadingHistory,
  } = params;
  const currentCalendarYear = new Date().getFullYear();
  const wasOpenRef = useRef(false);
  const lastInstrumentIdRef = useRef<string | null>(instrumentId);
  const didSyncInitialYearRef = useRef(false);

  const [activeTab, setActiveTab] = useState<ManualReturnsDrawerTab>(initialTab);
  const [selectedYear, setSelectedYear] = useState<number>(
    initialYear ?? yearRows[0]?.year ?? currentCalendarYear,
  );
  const [customYears, setCustomYears] = useState<number[]>([]);

  useEffect(() => {
    const justOpened = open && !wasOpenRef.current;
    const instrumentChanged = instrumentId !== lastInstrumentIdRef.current;
    wasOpenRef.current = open;
    lastInstrumentIdRef.current = instrumentId;

    if (!open || instrumentChanged) {
      setCustomYears([]);
    }
    if (justOpened || (open && instrumentChanged)) {
      setActiveTab(initialTab);
      setSelectedYear(initialYear ?? yearRows[0]?.year ?? currentCalendarYear);
      didSyncInitialYearRef.current =
        initialYear !== null || yearRows.length > 0;
    }
  }, [
    open,
    instrumentId,
    initialTab,
    initialYear,
    yearRows,
    currentCalendarYear,
  ]);

  useEffect(() => {
    const shouldSyncLatest =
      open &&
      !isLoadingHistory &&
      !didSyncInitialYearRef.current &&
      initialYear === null &&
      yearRows.length > 0;
    if (!shouldSyncLatest) {
      return;
    }
    const latestYear = yearRows[0]?.year;
    if (latestYear !== undefined) {
      setSelectedYear(latestYear);
    }
    didSyncInitialYearRef.current = true;
  }, [open, isLoadingHistory, initialYear, yearRows]);

  const selectableYears = useMemo(
    () =>
      buildSelectableMonthlyYears({
        yearRows,
        currentCalendarYear,
        selectedYear,
        initialYear,
        customYears,
      }),
    [yearRows, currentCalendarYear, selectedYear, initialYear, customYears],
  );

  function addCustomYear(year: number) {
    setCustomYears((prev) => (prev.includes(year) ? prev : [...prev, year]));
    setSelectedYear(year);
  }

  return {
    activeTab,
    setActiveTab,
    selectedYear,
    setSelectedYear,
    selectableYears,
    addCustomYear,
  };
}

function buildDrawerDescription(
  instrument: HistoricalInstrumentLike | null,
): string {
  if (instrument === null) {
    return "Introduce rentabilidades anuales o mensuales en EUR (acumulación).";
  }
  const identifier = getInstrumentIdentifierText(instrument);
  return identifier !== null
    ? `${instrument.name} · ${identifier}`
    : instrument.name;
}

export function ManualReturnsDrawer({
  open,
  onOpenChange,
  instrument,
  initialTab = "annual",
  initialYear = null,
  yearRows,
  isLoadingHistory = false,
  historyError = null,
  onRetryHistory,
  onSubmitAnnual,
  onSubmitMonthly,
  isSubmitting = false,
  submitError = null,
}: ManualReturnsDrawerProps) {
  const state = useManualReturnsDrawerState({
    open,
    instrumentId: instrument?.id ?? null,
    initialTab,
    initialYear,
    yearRows,
    isLoadingHistory,
  });

  const explicitAnnualEntries = useMemo(
    () => extractExplicitAnnualEntries(yearRows),
    [yearRows],
  );

  function handleOpenChange(nextOpen: boolean) {
    if (isSubmitting && !nextOpen) {
      return;
    }
    onOpenChange(nextOpen);
  }

  const activeFormId =
    state.activeTab === "annual" ? FORM_ID_ANNUAL : FORM_ID_MONTHLY;
  const hasHistoryError =
    historyError !== null && historyError.trim().length > 0;

  return (
    <DrawerShell
      open={open}
      onOpenChange={handleOpenChange}
      title="Editar históricos manuales"
      description={buildDrawerDescription(instrument)}
      footer={
        <>
          <Button
            type="button"
            variant="secondary"
            disabled={isSubmitting}
            onClick={() => handleOpenChange(false)}
          >
            Cancelar
          </Button>
          <Button
            type="submit"
            form={activeFormId}
            disabled={isSubmitting || isLoadingHistory || hasHistoryError}
          >
            {isSubmitting ? "Guardando..." : "Guardar cambios"}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {hasHistoryError && (
          <InlineBanner
            variant="error"
            title="No se pudo cargar el histórico"
            message={historyError}
            {...(onRetryHistory !== undefined
              ? { onRetry: onRetryHistory }
              : {})}
          />
        )}

        {submitError !== null && submitError.length > 0 && (
          <InlineBanner variant="error" message={submitError} />
        )}

        <Tabs
          value={state.activeTab}
          onValueChange={(value) => {
            if (value === "annual" || value === "monthly") {
              state.setActiveTab(value);
            }
          }}
          className="gap-4"
        >
          <TabsList className="grid w-full grid-cols-2 gap-1 rounded-control bg-surface-subtle p-1">
            <TabsTrigger
              value="annual"
              className="rounded-[6px] border-b-0 py-1.5 data-[state=active]:bg-surface data-[state=active]:text-brand data-[state=active]:shadow-card"
            >
              Anuales (%)
            </TabsTrigger>
            <TabsTrigger
              value="monthly"
              className="rounded-[6px] border-b-0 py-1.5 data-[state=active]:bg-surface data-[state=active]:text-brand data-[state=active]:shadow-card"
            >
              Mensuales
            </TabsTrigger>
          </TabsList>

          <TabsContent value="annual">
            <AnnualReturnsEditorForm
              formId={FORM_ID_ANNUAL}
              open={open}
              existingEntries={explicitAnnualEntries}
              isLoadingHistory={isLoadingHistory}
              isSubmitting={isSubmitting}
              helperText="Los datos anuales explícitos prevalecen sobre el compuesto de 12 meses."
              emptyText="No hay rentabilidades anuales explícitas. Pulsa «Añadir año» o guarda para eliminar los años quitados."
              onSubmit={onSubmitAnnual}
            />
          </TabsContent>

          <TabsContent value="monthly">
            <MonthlyReturnsEditorForm
              formId={FORM_ID_MONTHLY}
              open={open}
              selectedYear={state.selectedYear}
              selectableYears={state.selectableYears}
              yearRows={yearRows}
              isLoadingHistory={isLoadingHistory}
              onSelectYear={state.setSelectedYear}
              onAddCustomYear={state.addCustomYear}
              onSubmit={onSubmitMonthly}
            />
          </TabsContent>
        </Tabs>
      </div>
    </DrawerShell>
  );
}
