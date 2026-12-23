import { zodResolver } from "@hookform/resolvers/zod";
import { Plus } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import {
  ClosePriceTextSchema,
  type InstrumentDetailYearRowDto,
  ReturnBpsSchema,
  type UpsertAnnualReturnsInput,
  type UpsertMonthlyReturnsInput,
  UpsertMonthlyReturnsInputSchema,
} from "@/shared/contracts/instruments.contract";
import {
  formatBpsToInput,
  formatDecimalPrice,
  parseDecimalPriceInput,
  parsePercentInputToBps,
} from "@/shared/formatters";
import { DrawerShell } from "@/ui/components/DrawerShell";
import { InlineBanner } from "@/ui/components/InlineBanner";
import {
  type AnnualReturnEntry,
  AnnualReturnsEditorForm,
} from "@/ui/components/domain/historical/AnnualReturnsEditorForm";
import {
  getInstrumentIdentifierText,
  type HistoricalInstrumentLike,
  MONTH_SHORT_LABELS,
  MONTHS_DESC_ORDER,
  parseYearInput,
} from "@/ui/components/domain/historical/historical-utils";
import { Button } from "@/ui/components/ui/button";
import { Input } from "@/ui/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/components/ui/select";
import { Skeleton } from "@/ui/components/ui/skeleton";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/ui/components/ui/tabs";

export type ManualReturnsDrawerTab = "annual" | "monthly";

const FORM_ID_ANNUAL = "manual-returns-annual-form";
const FORM_ID_MONTHLY = "manual-returns-monthly-form";

interface MonthlyRowFormValue {
  month: number;
  yearMonth: string;
  closePriceInput: string;
  returnInput: string;
}

interface MonthlyFormValues {
  rows: MonthlyRowFormValue[];
}

function createMonthlySchema(initialExistingMonths: ReadonlySet<string>) {
  return z
    .object({
      rows: z.array(
        z.object({
          month: z.number().int().min(1).max(12),
          yearMonth: z.string(),
          closePriceInput: z.string(),
          returnInput: z.string(),
        }),
      ),
    })
    .superRefine((data, ctx) => {
      let validEntryCount = 0;
      let deletionCount = 0;

      data.rows.forEach((row, index) => {
        const priceTrimmed = row.closePriceInput.trim();
        const returnTrimmed = row.returnInput.trim();

        if (priceTrimmed.length === 0 && returnTrimmed.length === 0) {
          if (initialExistingMonths.has(row.yearMonth)) {
            deletionCount += 1;
          }
          return;
        }

        let rowHasError = false;

        if (priceTrimmed.length > 0) {
          const parsedPrice = parseDecimalPriceInput(priceTrimmed);
          if (
            parsedPrice === null ||
            !ClosePriceTextSchema.safeParse(parsedPrice).success
          ) {
            rowHasError = true;
            ctx.addIssue({
              code: "custom",
              path: ["rows", index, "closePriceInput"],
              message: "Precio positivo inválido (máx. 6 decimales)",
            });
          }
        }

        if (returnTrimmed.length > 0) {
          const parsedBps = parsePercentInputToBps(returnTrimmed);
          if (
            parsedBps === null ||
            !ReturnBpsSchema.safeParse(parsedBps).success
          ) {
            rowHasError = true;
            ctx.addIssue({
              code: "custom",
              path: ["rows", index, "returnInput"],
              message: "Porcentaje válido entre -100,00% y +10.000,00%",
            });
          }
        }

        if (!rowHasError) {
          validEntryCount += 1;
        }
      });

      if (validEntryCount === 0 && deletionCount === 0) {
        ctx.addIssue({
          code: "custom",
          path: ["rows"],
          message:
            "Introduce al menos un mes con dato o vacía un mes existente para guardar.",
        });
      }
    });
}

function extractExplicitAnnualEntries(
  yearRows: readonly InstrumentDetailYearRowDto[],
): AnnualReturnEntry[] {
  return yearRows
    .filter(
      (
        row,
      ): row is InstrumentDetailYearRowDto & {
        explicitAnnualReturnBps: number;
      } => row.explicitAnnualReturnBps !== null,
    )
    .map((row) => ({
      year: row.year,
      returnBps: row.explicitAnnualReturnBps,
    }))
    .sort((a, b) => b.year - a.year);
}

function buildInitialMonthlyRows(
  year: number,
  yearRows: readonly InstrumentDetailYearRowDto[],
): {
  rows: MonthlyRowFormValue[];
  initialExistingMonths: Set<string>;
} {
  const targetYearRow = yearRows.find((row) => row.year === year);
  const cellByMonth = new Map(
    (targetYearRow?.months ?? []).map((cell) => [cell.month, cell]),
  );

  const initialExistingMonths = new Set<string>();
  const rows: MonthlyRowFormValue[] = MONTHS_DESC_ORDER.map((month) => {
    const yearMonth = `${year}-${String(month).padStart(2, "0")}`;
    const cell = cellByMonth.get(month);
    const hasExisting =
      cell !== undefined &&
      (cell.closePrice !== null || cell.storedReturnBps !== null);

    if (hasExisting) {
      initialExistingMonths.add(yearMonth);
    }

    return {
      month,
      yearMonth,
      closePriceInput:
        cell?.closePrice !== null && cell?.closePrice !== undefined
          ? formatDecimalPrice(cell.closePrice)
          : "",
      returnInput:
        cell?.storedReturnBps !== null && cell?.storedReturnBps !== undefined
          ? formatBpsToInput(cell.storedReturnBps)
          : "",
    };
  });

  return { rows, initialExistingMonths };
}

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
  const currentCalendarYear = new Date().getFullYear();
  const wasOpenRef = useRef(false);
  const lastInstrumentIdRef = useRef<string | null>(instrument?.id ?? null);
  const didSyncInitialYearRef = useRef(false);

  const [activeTab, setActiveTab] = useState<ManualReturnsDrawerTab>(initialTab);
  const [selectedYear, setSelectedYear] = useState<number>(
    initialYear ?? yearRows[0]?.year ?? currentCalendarYear,
  );
  const [customYears, setCustomYears] = useState<number[]>([]);
  const [addingYearOpen, setAddingYearOpen] = useState(false);
  const [newYearDraft, setNewYearDraft] = useState("");
  const [newYearError, setNewYearError] = useState<string | null>(null);

  useEffect(() => {
    const currentId = instrument?.id ?? null;
    const justOpened = open && !wasOpenRef.current;
    const instrumentChanged = currentId !== lastInstrumentIdRef.current;
    wasOpenRef.current = open;
    lastInstrumentIdRef.current = currentId;

    if (!open || instrumentChanged) {
      setCustomYears([]);
    }

    if (justOpened || (open && instrumentChanged)) {
      setActiveTab(initialTab);
      const fallbackYear =
        initialYear ?? yearRows[0]?.year ?? currentCalendarYear;
      setSelectedYear(fallbackYear);
      didSyncInitialYearRef.current =
        initialYear !== null || yearRows.length > 0;
      setAddingYearOpen(false);
      setNewYearDraft("");
      setNewYearError(null);
    }
  }, [open, instrument?.id, initialTab, initialYear, yearRows, currentCalendarYear]);

  useEffect(() => {
    if (
      open &&
      !isLoadingHistory &&
      !didSyncInitialYearRef.current &&
      initialYear === null &&
      yearRows.length > 0
    ) {
      const latestYear = yearRows[0]?.year;
      if (latestYear !== undefined) {
        setSelectedYear(latestYear);
      }
      didSyncInitialYearRef.current = true;
    }
  }, [open, isLoadingHistory, initialYear, yearRows]);

  const selectableYears = useMemo(() => {
    const yearSet = new Set<number>([currentCalendarYear, selectedYear]);
    if (initialYear !== null) {
      yearSet.add(initialYear);
    }
    for (const row of yearRows) {
      yearSet.add(row.year);
    }
    for (const customYear of customYears) {
      yearSet.add(customYear);
    }
    const existingYears = yearRows.map((row) => row.year);
    if (existingYears.length > 0) {
      const maxExisting = Math.max(...existingYears);
      const minExisting = Math.min(...existingYears);
      if (maxExisting < 2100) {
        yearSet.add(maxExisting + 1);
      }
      if (minExisting > 1900) {
        yearSet.add(minExisting - 1);
      }
    }
    return Array.from(yearSet).sort((a, b) => b - a);
  }, [yearRows, currentCalendarYear, selectedYear, initialYear, customYears]);

  // Entradas anuales explícitas para el formulario compartido
  const explicitAnnualEntries = useMemo(
    () => extractExplicitAnnualEntries(yearRows),
    [yearRows],
  );

  // Formulario pestaña Mensuales
  const { rows: defaultMonthlyRows, initialExistingMonths } = useMemo(
    () => buildInitialMonthlyRows(selectedYear, yearRows),
    [selectedYear, yearRows],
  );
  const monthlySchema = useMemo(
    () => createMonthlySchema(initialExistingMonths),
    [initialExistingMonths],
  );

  const monthlyForm = useForm<MonthlyFormValues>({
    resolver: zodResolver(monthlySchema),
    defaultValues: { rows: defaultMonthlyRows },
  });

  useEffect(() => {
    if (open && !isLoadingHistory) {
      monthlyForm.reset({ rows: defaultMonthlyRows });
    }
  }, [open, isLoadingHistory, defaultMonthlyRows, monthlyForm]);

  function handleOpenChange(nextOpen: boolean) {
    if (isSubmitting && !nextOpen) {
      return;
    }
    onOpenChange(nextOpen);
  }

  function handleAddCustomMonthlyYear() {
    const parsed = parseYearInput(newYearDraft);
    if (parsed === null) {
      setNewYearError("Introduce un año válido entre 1900 y 2100.");
      return;
    }
    setCustomYears((prev) => (prev.includes(parsed) ? prev : [...prev, parsed]));
    setSelectedYear(parsed);
    setAddingYearOpen(false);
    setNewYearDraft("");
    setNewYearError(null);
  }

  async function handleSubmitMonthlyForm(values: MonthlyFormValues) {
    const entries: Array<{
      yearMonth: string;
      closePrice: string | null;
      returnBps: number | null;
    }> = [];
    const deletions: string[] = [];

    for (const row of values.rows) {
      const priceTrimmed = row.closePriceInput.trim();
      const returnTrimmed = row.returnInput.trim();

      if (priceTrimmed.length === 0 && returnTrimmed.length === 0) {
        if (initialExistingMonths.has(row.yearMonth)) {
          deletions.push(row.yearMonth);
        }
        continue;
      }

      const closePrice =
        priceTrimmed.length > 0 ? parseDecimalPriceInput(priceTrimmed) : null;
      const returnBps =
        returnTrimmed.length > 0 ? parsePercentInputToBps(returnTrimmed) : null;

      if (closePrice !== null || returnBps !== null) {
        entries.push({
          yearMonth: row.yearMonth,
          closePrice,
          returnBps,
        });
      }
    }

    const payload = UpsertMonthlyReturnsInputSchema.parse({
      entries,
      deletions,
    });

    await onSubmitMonthly(payload);
  }

  const monthlyRootError =
    monthlyForm.formState.errors.rows?.root?.message ??
    (typeof monthlyForm.formState.errors.rows?.message === "string"
      ? monthlyForm.formState.errors.rows.message
      : undefined);

  const activeFormId =
    activeTab === "annual" ? FORM_ID_ANNUAL : FORM_ID_MONTHLY;
  const hasHistoryError =
    historyError !== null && historyError.trim().length > 0;
  const instrumentIdentifier =
    instrument !== null ? getInstrumentIdentifierText(instrument) : null;

  return (
    <DrawerShell
      open={open}
      onOpenChange={handleOpenChange}
      title="Editar históricos manuales"
      description={
        instrument !== null
          ? `${instrument.name}${instrumentIdentifier !== null ? ` · ${instrumentIdentifier}` : ""}`
          : "Introduce rentabilidades anuales o mensuales en EUR (acumulación)."
      }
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
          value={activeTab}
          onValueChange={(value) => {
            if (value === "annual" || value === "monthly") {
              setActiveTab(value);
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
            <form
              id={FORM_ID_MONTHLY}
              noValidate
              onSubmit={(event) => {
                void monthlyForm.handleSubmit(handleSubmitMonthlyForm)(event);
              }}
              className="space-y-4"
            >
              <div className="flex items-center justify-between gap-3">
                <label
                  htmlFor="manual-monthly-year-select"
                  className="text-xs font-medium text-ink-primary"
                >
                  Año
                </label>

                <div className="flex items-center gap-2">
                  <div className="w-28">
                    <Select
                      value={String(selectedYear)}
                      onValueChange={(value) => {
                        const parsed = parseYearInput(value);
                        if (parsed !== null && parsed !== selectedYear) {
                          if (monthlyForm.formState.isDirty) {
                            toast.info(
                              `Se han descartado los cambios sin guardar de ${selectedYear}.`,
                            );
                          }
                          setSelectedYear(parsed);
                        }
                      }}
                    >
                      <SelectTrigger
                        id="manual-monthly-year-select"
                        aria-label="Año mensual"
                        className="h-8 tabular-nums"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {selectableYears.map((year) => (
                          <SelectItem
                            key={year}
                            value={String(year)}
                            className="tabular-nums"
                          >
                            {year}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="h-8 px-2.5 text-xs"
                    onClick={() => {
                      setAddingYearOpen((prev) => !prev);
                      setNewYearError(null);
                    }}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Otro año
                  </Button>
                </div>
              </div>

              {addingYearOpen && (
                <div className="space-y-2 rounded-control border border-border bg-surface-subtle/50 p-3">
                  <div className="flex items-center gap-2">
                    <Input
                      type="text"
                      inputMode="numeric"
                      maxLength={4}
                      placeholder="Ej. 2020"
                      aria-label="Nuevo año mensual"
                      value={newYearDraft}
                      onChange={(event) => {
                        setNewYearDraft(event.target.value);
                        if (newYearError !== null) {
                          setNewYearError(null);
                        }
                      }}
                      className="h-8 tabular-nums"
                    />
                    <Button
                      type="button"
                      size="sm"
                      onClick={handleAddCustomMonthlyYear}
                    >
                      Seleccionar
                    </Button>
                  </div>
                  {newYearError !== null && (
                    <p role="alert" className="text-xs text-negative">
                      {newYearError}
                    </p>
                  )}
                </div>
              )}

              <p className="text-xs leading-5 text-ink-secondary">
                Introduce Último, % var. o ambos. Deja vacíos los meses sin dato
                (se mostrarán como N/D).
              </p>

              {monthlyRootError !== undefined && (
                <p role="alert" className="text-xs text-negative">
                  {monthlyRootError}
                </p>
              )}

              {isLoadingHistory ? (
                <div
                  className="space-y-2"
                  aria-label="Cargando histórico mensual"
                >
                  <Skeleton className="h-8 w-full" />
                  <Skeleton className="h-8 w-full" />
                  <Skeleton className="h-8 w-full" />
                  <Skeleton className="h-8 w-full" />
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="grid grid-cols-[44px_1fr_1fr] items-center gap-2 border-b border-border pb-1.5 text-[11px] font-semibold text-ink-muted">
                    <span>Mes</span>
                    <span className="text-right">Último</span>
                    <span className="text-right">% var.</span>
                  </div>

                  {MONTHS_DESC_ORDER.map((month, index) => {
                    const monthShort = MONTH_SHORT_LABELS[month - 1] ?? "";
                    const priceError =
                      monthlyForm.formState.errors.rows?.[index]
                        ?.closePriceInput?.message;
                    const returnError =
                      monthlyForm.formState.errors.rows?.[index]?.returnInput
                        ?.message;

                    return (
                      <div key={`${selectedYear}-${month}`} className="space-y-1">
                        <div className="grid grid-cols-[44px_1fr_1fr] items-center gap-2">
                          <span
                            data-testid="monthly-drawer-row-label"
                            className="text-xs font-medium text-ink-primary"
                          >
                            {monthShort}
                          </span>

                          <Input
                            type="text"
                            inputMode="decimal"
                            placeholder="N/D"
                            aria-label={`Último de ${monthShort} ${selectedYear}`}
                            aria-invalid={
                              priceError !== undefined ? "true" : undefined
                            }
                            className="h-8 text-right text-xs tabular-nums"
                            {...monthlyForm.register(
                              `rows.${index}.closePriceInput`,
                            )}
                          />

                          <Input
                            type="text"
                            inputMode="decimal"
                            placeholder="N/D"
                            aria-label={`% var. de ${monthShort} ${selectedYear}`}
                            aria-invalid={
                              returnError !== undefined ? "true" : undefined
                            }
                            className="h-8 text-right text-xs tabular-nums"
                            {...monthlyForm.register(
                              `rows.${index}.returnInput`,
                            )}
                          />
                        </div>

                        {(priceError !== undefined ||
                          returnError !== undefined) && (
                          <div className="space-y-0.5 pl-[52px]">
                            {priceError !== undefined && (
                              <p role="alert" className="text-[11px] text-negative">
                                {priceError}
                              </p>
                            )}
                            {returnError !== undefined && (
                              <p role="alert" className="text-[11px] text-negative">
                                {returnError}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </form>
          </TabsContent>
        </Tabs>
      </div>
    </DrawerShell>
  );
}
