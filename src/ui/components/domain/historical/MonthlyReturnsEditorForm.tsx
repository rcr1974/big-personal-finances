import { zodResolver } from "@hookform/resolvers/zod";
import { Plus } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { type UseFormRegister, useForm } from "react-hook-form";
import { toast } from "sonner";
import type {
  InstrumentDetailYearRowDto,
  UpsertMonthlyReturnsInput,
} from "@/shared/contracts/instruments.contract";
import {
  MONTH_SHORT_LABELS,
  MONTHS_DESC_ORDER,
  parseYearInput,
} from "@/ui/components/domain/historical/historical-utils";
import {
  buildInitialMonthlyRows,
  buildUpsertMonthlyPayload,
  createMonthlySchema,
  type MonthlyFormValues,
} from "@/ui/components/domain/historical/manual-returns.helpers";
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

interface MonthlyReturnRowInputProps {
  selectedYear: number;
  month: number;
  index: number;
  priceError: string | undefined;
  returnError: string | undefined;
  register: UseFormRegister<MonthlyFormValues>;
}

function MonthlyReturnRowInput({
  selectedYear,
  month,
  index,
  priceError,
  returnError,
  register,
}: MonthlyReturnRowInputProps) {
  const monthShort = MONTH_SHORT_LABELS[month - 1] ?? "";

  return (
    <div className="space-y-1">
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
          aria-invalid={priceError !== undefined ? "true" : undefined}
          className="h-8 text-right text-xs tabular-nums"
          {...register(`rows.${index}.closePriceInput`)}
        />

        <Input
          type="text"
          inputMode="decimal"
          placeholder="N/D"
          aria-label={`% var. de ${monthShort} ${selectedYear}`}
          aria-invalid={returnError !== undefined ? "true" : undefined}
          className="h-8 text-right text-xs tabular-nums"
          {...register(`rows.${index}.returnInput`)}
        />
      </div>

      {(priceError !== undefined || returnError !== undefined) && (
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
}

export interface MonthlyReturnsEditorFormProps {
  formId: string;
  open: boolean;
  selectedYear: number;
  selectableYears: readonly number[];
  yearRows: readonly InstrumentDetailYearRowDto[];
  isLoadingHistory?: boolean;
  onSelectYear: (year: number) => void;
  onAddCustomYear: (year: number) => void;
  onSubmit: (input: UpsertMonthlyReturnsInput) => Promise<void> | void;
}

export function MonthlyReturnsEditorForm({
  formId,
  open,
  selectedYear,
  selectableYears,
  yearRows,
  isLoadingHistory = false,
  onSelectYear,
  onAddCustomYear,
  onSubmit,
}: MonthlyReturnsEditorFormProps) {
  const [addingYearOpen, setAddingYearOpen] = useState(false);
  const [newYearDraft, setNewYearDraft] = useState("");
  const [newYearError, setNewYearError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setAddingYearOpen(false);
      setNewYearDraft("");
      setNewYearError(null);
    }
  }, [open]);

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

  function handleAddCustomMonthlyYear() {
    const parsed = parseYearInput(newYearDraft);
    if (parsed === null) {
      setNewYearError("Introduce un año válido entre 1900 y 2100.");
      return;
    }
    onAddCustomYear(parsed);
    setAddingYearOpen(false);
    setNewYearDraft("");
    setNewYearError(null);
  }

  function handleYearChange(value: string) {
    const parsed = parseYearInput(value);
    if (parsed !== null && parsed !== selectedYear) {
      if (monthlyForm.formState.isDirty) {
        toast.info(
          `Se han descartado los cambios sin guardar de ${selectedYear}.`,
        );
      }
      onSelectYear(parsed);
    }
  }

  async function handleSubmitMonthlyForm(values: MonthlyFormValues) {
    await onSubmit(buildUpsertMonthlyPayload(values, initialExistingMonths));
  }

  const monthlyRootError =
    monthlyForm.formState.errors.rows?.root?.message ??
    (typeof monthlyForm.formState.errors.rows?.message === "string"
      ? monthlyForm.formState.errors.rows.message
      : undefined);

  return (
    <form
      id={formId}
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
              onValueChange={handleYearChange}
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
        Introduce Último, % var. o ambos. Deja vacíos los meses sin dato (se
        mostrarán como N/D).
      </p>

      {monthlyRootError !== undefined && (
        <p role="alert" className="text-xs text-negative">
          {monthlyRootError}
        </p>
      )}

      {isLoadingHistory ? (
        <div className="space-y-2" aria-label="Cargando histórico mensual">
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

          {MONTHS_DESC_ORDER.map((month, index) => (
            <MonthlyReturnRowInput
              key={`${selectedYear}-${month}`}
              selectedYear={selectedYear}
              month={month}
              index={index}
              priceError={
                monthlyForm.formState.errors.rows?.[index]?.closePriceInput
                  ?.message
              }
              returnError={
                monthlyForm.formState.errors.rows?.[index]?.returnInput?.message
              }
              register={monthlyForm.register}
            />
          ))}
        </div>
      )}
    </form>
  );
}
