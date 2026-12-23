import {
  ChevronDown,
  ChevronUp,
  ClipboardPaste,
  Download,
  FileSpreadsheet,
  HelpCircle,
  Upload,
} from "lucide-react";
import {
  type ChangeEvent,
  type DragEvent,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import type {
  CsvConflictPolicy,
  CsvGranularity,
} from "@/shared/contracts/enums.contract";
import type {
  CsvImportApplyInput,
  CsvImportApplyResponseDto,
  CsvImportPreviewInput,
  CsvImportPreviewResponseDto,
  CsvPreviewRowDto,
} from "@/shared/contracts/instruments.contract";
import { formatBpsToPercent, formatDecimalPrice } from "@/shared/formatters";
import {
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableHead,
  DataTableHeader,
  DataTableRow,
} from "@/ui/components/DataTableCard";
import { InlineBanner } from "@/ui/components/InlineBanner";
import {
  buildAnnualCsvTemplate,
  buildMonthlyCsvTemplate,
  CSV_CONFLICT_POLICY_OPTIONS,
  CSV_DETECTED_FORMAT_LABELS,
  formatFileSizeEs,
  formatMonthYearLabel,
  getInstrumentIdentifierText,
  getReturnToneClass,
  type HistoricalInstrumentLike,
  triggerCsvDownload,
} from "@/ui/components/domain/historical/historical-utils";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/ui/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/components/ui/select";
import { Skeleton } from "@/ui/components/ui/skeleton";
import { Textarea } from "@/ui/components/ui/textarea";
import { cn } from "@/ui/lib/utils";

const MAX_CSV_BYTES = 900_000;

async function readCsvFileText(file: File): Promise<string> {
  if (typeof file.text === "function") {
    return file.text();
  }
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      resolve(typeof reader.result === "string" ? reader.result : "");
    };
    reader.onerror = () => {
      reject(new Error("No se pudo leer el archivo CSV."));
    };
    reader.readAsText(file, "utf-8");
  });
}

function resolveDefaultInstrumentId(
  instruments: readonly HistoricalInstrumentLike[],
  defaultInstrumentId?: string | null,
): string {
  if (
    defaultInstrumentId !== undefined &&
    defaultInstrumentId !== null &&
    instruments.some((item) => item.id === defaultInstrumentId)
  ) {
    return defaultInstrumentId;
  }
  const firstNonBenchmark = instruments.find((item) => !item.isBenchmark);
  return firstNonBenchmark?.id ?? instruments[0]?.id ?? "";
}

function getPreviewSummaryText(preview: CsvImportPreviewResponseDto): string {
  const isAnnual = preview.detectedGranularity === "annual";
  const unitLabel = isAnnual
    ? preview.validCount === 1
      ? "año válido"
      : "años válidos"
    : preview.validCount === 1
      ? "mes válido"
      : "meses válidos";

  const parts = [`${preview.validCount} ${unitLabel}`];

  if (preview.ignoredEmptyCount > 0) {
    parts.push(
      `${preview.ignoredEmptyCount} ${preview.ignoredEmptyCount === 1 ? "N/D ignorado" : "N/D ignorados"}`,
    );
  }
  if (preview.errorCount > 0) {
    parts.push(
      `${preview.errorCount} ${preview.errorCount === 1 ? "error" : "errores"}`,
    );
  }

  return parts.join(" · ");
}

function renderStatusBadge(row: CsvPreviewRowDto) {
  switch (row.status) {
    case "new":
      return <Badge variant="positive">Nuevo</Badge>;
    case "overwrite":
      return (
        <Badge variant="warning">
          {row.existingSource === "manual"
            ? "Actualiza manual"
            : row.existingSource === "csv"
              ? "Actualiza CSV"
              : "Actualiza existente"}
        </Badge>
      );
    case "skipped":
      return <Badge variant="neutral">Omitido</Badge>;
    case "ignored_empty":
      return <Badge variant="neutral">N/D ignorado</Badge>;
    case "error":
      return <Badge variant="negative">Error</Badge>;
  }
}

export interface CsvImportCallbackParams<TInput> {
  readonly instrumentId: string;
  readonly input: TInput;
}

export interface CsvImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  instruments: readonly HistoricalInstrumentLike[];
  defaultInstrumentId?: string | null;
  onPreviewCsv: (
    params: CsvImportCallbackParams<CsvImportPreviewInput>,
  ) => Promise<CsvImportPreviewResponseDto>;
  onApplyCsv: (
    params: CsvImportCallbackParams<CsvImportApplyInput>,
  ) => Promise<CsvImportApplyResponseDto>;
  onImported?: (
    result: CsvImportApplyResponseDto,
    instrumentId: string,
  ) => void;
}

export function CsvImportDialog({
  open,
  onOpenChange,
  instruments,
  defaultInstrumentId = null,
  onPreviewCsv,
  onApplyCsv,
  onImported,
}: CsvImportDialogProps) {
  const fileInputId = useId();
  const pasteTextareaId = useId();
  const helpContentId = useId();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const requestSeqRef = useRef(0);
  const wasOpenRef = useRef(false);
  const onPreviewCsvRef = useRef(onPreviewCsv);
  onPreviewCsvRef.current = onPreviewCsv;
  const onApplyCsvRef = useRef(onApplyCsv);
  onApplyCsvRef.current = onApplyCsv;

  const [instrumentId, setInstrumentId] = useState<string>(() =>
    resolveDefaultInstrumentId(instruments, defaultInstrumentId),
  );
  const [inputMode, setInputMode] = useState<"file" | "paste">("file");
  const [helpOpen, setHelpOpen] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const [fileName, setFileName] = useState<string | null>(null);
  const [fileSizeBytes, setFileSizeBytes] = useState<number | null>(null);
  const [csvContent, setCsvContent] = useState("");
  const [pasteDraft, setPasteDraft] = useState("");

  const [granularity, setGranularity] = useState<CsvGranularity>("auto");
  const [conflictPolicy, setConflictPolicy] =
    useState<CsvConflictPolicy>("overwrite_conflicts");

  const [isPreviewPending, setIsPreviewPending] = useState(false);
  const [isApplyPending, setIsApplyPending] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const [preview, setPreview] = useState<CsvImportPreviewResponseDto | null>(
    null,
  );

  const resetDialogState = useCallback((nextInstrumentId: string) => {
    requestSeqRef.current += 1;
    setInstrumentId(nextInstrumentId);
    setInputMode("file");
    setHelpOpen(false);
    setIsDragging(false);
    setFileName(null);
    setFileSizeBytes(null);
    setCsvContent("");
    setPasteDraft("");
    setGranularity("auto");
    setConflictPolicy("overwrite_conflicts");
    setIsPreviewPending(false);
    setIsApplyPending(false);
    setLocalError(null);
    setApiError(null);
    setPreview(null);
  }, []);

  useEffect(() => {
    const justOpened = open && !wasOpenRef.current;
    wasOpenRef.current = open;
    if (justOpened) {
      resetDialogState(
        resolveDefaultInstrumentId(instruments, defaultInstrumentId),
      );
    }
  }, [open, instruments, defaultInstrumentId, resetDialogState]);

  useEffect(() => {
    if (!open || instruments.length === 0) {
      return;
    }
    const isCurrentValid =
      instrumentId.length > 0 &&
      instruments.some((item) => item.id === instrumentId);
    if (!isCurrentValid) {
      setInstrumentId(
        resolveDefaultInstrumentId(instruments, defaultInstrumentId),
      );
    }
  }, [open, instruments, defaultInstrumentId, instrumentId]);

  const runPreview = useCallback(
    async (
      targetInstrumentId: string,
      content: string,
      nextGranularity: CsvGranularity,
      nextConflictPolicy: CsvConflictPolicy,
    ) => {
      if (targetInstrumentId.length === 0 || content.trim().length === 0) {
        return;
      }

      const seq = requestSeqRef.current + 1;
      requestSeqRef.current = seq;
      setApiError(null);
      setLocalError(null);
      setIsPreviewPending(true);

      try {
        const result = await onPreviewCsvRef.current({
          instrumentId: targetInstrumentId,
          input: {
            granularity: nextGranularity,
            conflictPolicy: nextConflictPolicy,
            csvContent: content,
          },
        });
        if (requestSeqRef.current === seq) {
          setPreview(result);
        }
      } catch (err) {
        if (requestSeqRef.current === seq) {
          setPreview(null);
          setApiError(
            err instanceof Error
              ? err.message
              : "No se pudo validar el archivo CSV en el servidor.",
          );
        }
      } finally {
        if (requestSeqRef.current === seq) {
          setIsPreviewPending(false);
        }
      }
    },
    [],
  );

  async function processFile(file: File) {
    setLocalError(null);
    setApiError(null);
    setPreview(null);

    if (file.size > MAX_CSV_BYTES) {
      setFileName(null);
      setFileSizeBytes(null);
      setCsvContent("");
      setPasteDraft("");
      setLocalError(
        "El archivo CSV supera el tamaño máximo permitido (900 KB).",
      );
      return;
    }

    let text: string;
    try {
      text = await readCsvFileText(file);
    } catch (err) {
      setFileName(null);
      setFileSizeBytes(null);
      setCsvContent("");
      setPasteDraft("");
      setLocalError(
        err instanceof Error
          ? err.message
          : "No se pudo leer el archivo seleccionado.",
      );
      return;
    }

    if (text.trim().length === 0) {
      setFileName(null);
      setFileSizeBytes(null);
      setCsvContent("");
      setPasteDraft("");
      setLocalError("El archivo CSV seleccionado está vacío.");
      return;
    }

    setFileName(file.name);
    setFileSizeBytes(file.size);
    setCsvContent(text);
    setPasteDraft(text);

    await runPreview(instrumentId, text, granularity, conflictPolicy);
  }

  async function handleFileInputChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file === undefined) {
      return;
    }
    await processFile(file);
  }

  function handleDragOver(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragging(true);
  }

  function handleDragLeave(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragging(false);
  }

  async function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file !== undefined) {
      await processFile(file);
    }
  }

  async function handlePreviewPastedText() {
    const trimmed = pasteDraft.trim();
    if (trimmed.length === 0) {
      setLocalError("Pega el contenido CSV antes de previsualizar.");
      return;
    }
    if (new Blob([pasteDraft]).size > MAX_CSV_BYTES) {
      setLocalError("El texto CSV supera el tamaño máximo permitido (900 KB).");
      return;
    }

    setFileName("Texto CSV pegado");
    setFileSizeBytes(new Blob([pasteDraft]).size);
    setCsvContent(pasteDraft);
    await runPreview(instrumentId, pasteDraft, granularity, conflictPolicy);
  }

  function handleInstrumentChange(nextId: string) {
    setInstrumentId(nextId);
    if (csvContent.trim().length > 0) {
      void runPreview(nextId, csvContent, granularity, conflictPolicy);
    }
  }

  function handleGranularityChange(nextGranularity: string) {
    if (
      nextGranularity !== "auto" &&
      nextGranularity !== "monthly" &&
      nextGranularity !== "annual"
    ) {
      return;
    }
    setGranularity(nextGranularity);
    if (csvContent.trim().length > 0) {
      void runPreview(instrumentId, csvContent, nextGranularity, conflictPolicy);
    }
  }

  function handleConflictPolicyChange(nextPolicy: string) {
    if (
      nextPolicy !== "overwrite_conflicts" &&
      nextPolicy !== "skip_conflicts" &&
      nextPolicy !== "replace_all"
    ) {
      return;
    }
    setConflictPolicy(nextPolicy);
    if (csvContent.trim().length > 0) {
      void runPreview(instrumentId, csvContent, granularity, nextPolicy);
    }
  }

  function handleDownloadTemplate() {
    const useAnnual =
      granularity === "annual" ||
      (granularity === "auto" && preview?.detectedGranularity === "annual");
    if (useAnnual) {
      triggerCsvDownload(
        buildAnnualCsvTemplate(),
        "plantilla_anual_cierre.csv",
      );
      return;
    }
    triggerCsvDownload(
      buildMonthlyCsvTemplate(),
      "plantilla_mensual_investing_cierre.csv",
    );
  }

  async function handleApplyImport() {
    if (
      preview === null ||
      !preview.isValid ||
      preview.detectedGranularity === null ||
      instrumentId.length === 0
    ) {
      return;
    }

    setApiError(null);
    setIsApplyPending(true);
    try {
      const result = await onApplyCsvRef.current({
        instrumentId,
        input: {
          granularity: preview.detectedGranularity,
          conflictPolicy,
          csvContent,
        },
      });
      onImported?.(result, instrumentId);
      onOpenChange(false);
    } catch (err) {
      setApiError(
        err instanceof Error
          ? err.message
          : "No se pudo completar la importación del CSV.",
      );
    } finally {
      setIsApplyPending(false);
    }
  }

  const isBusy = isPreviewPending || isApplyPending;
  const recordsToImport = useMemo(() => {
    if (preview === null) {
      return 0;
    }
    return preview.newCount + preview.overwriteCount;
  }, [preview]);

  const canImport =
    !isBusy &&
    preview !== null &&
    preview.isValid &&
    preview.detectedGranularity !== null &&
    recordsToImport > 0 &&
    instrumentId.length > 0;

  const autoOptionLabel =
    preview?.detectedFormat !== null && preview?.detectedFormat !== undefined
      ? CSV_DETECTED_FORMAT_LABELS[preview.detectedFormat]
      : "Detección automática";

  const isMonthlyPreview = preview?.detectedGranularity !== "annual";

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (isApplyPending && !nextOpen) {
          return;
        }
        onOpenChange(nextOpen);
      }}
    >
      <DialogContent className="flex max-h-[90vh] max-w-2xl flex-col gap-0 overflow-hidden p-0">
        <DialogHeader className="border-b border-border px-6 py-5">
          <DialogTitle>Importar históricos desde CSV</DialogTitle>
          <DialogDescription>
            Carga rentabilidades mensuales o precios de cierre sin alterar tu
            patrimonio personal
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {/* Selector de instrumento de destino */}
          <div className="space-y-1.5">
            <label
              htmlFor="csv-target-instrument"
              className="block text-[13px] font-medium text-ink-primary"
            >
              Instrumento de destino
            </label>
            <Select
              value={instrumentId}
              onValueChange={handleInstrumentChange}
              disabled={isBusy || instruments.length === 0}
            >
              <SelectTrigger id="csv-target-instrument">
                <SelectValue placeholder="Selecciona un instrumento" />
              </SelectTrigger>
              <SelectContent>
                {instruments.map((inst) => {
                  const identifier = getInstrumentIdentifierText(inst);
                  return (
                    <SelectItem key={inst.id} value={inst.id}>
                      {inst.name}
                      {identifier !== null ? ` (${identifier})` : ""}
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
          </div>

          {/* Bloque de ayuda desplegable obligatorio */}
          <div className="rounded-card border border-border bg-surface-subtle/50">
            <button
              type="button"
              aria-expanded={helpOpen}
              aria-controls={helpContentId}
              onClick={() => setHelpOpen((prev) => !prev)}
              className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-card px-4 py-3 text-left text-[13px] font-medium text-brand transition-colors hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40"
            >
              <span className="inline-flex items-center gap-2">
                <HelpCircle className="h-4 w-4 shrink-0" />
                <span>¿Cómo debe ser el formato del CSV?</span>
              </span>
              {helpOpen ? (
                <ChevronUp className="h-4 w-4 shrink-0 text-ink-muted" />
              ) : (
                <ChevronDown className="h-4 w-4 shrink-0 text-ink-muted" />
              )}
            </button>

            {helpOpen && (
              <div
                id={helpContentId}
                className="space-y-3 border-t border-border px-4 py-3.5 text-xs leading-5 text-ink-secondary"
              >
                <div className="space-y-1.5">
                  <p className="font-semibold text-ink-primary">
                    1. Formato mensual (Investing.com, Yahoo Finance o genérico)
                  </p>
                  <p>
                    Incluye una columna de fecha (<code>Fecha</code>,{" "}
                    <code>Date</code>, <code>Mes</code> o <code>yearMonth</code>
                    ) y al menos <code>Último</code> / <code>Adj Close</code>{" "}
                    (precio de cierre) o <code>% var.</code>. En descargas de{" "}
                    <strong>Yahoo Finance</strong>, si coexisten{" "}
                    <code>Close</code> y <code>Adj Close</code> (o{" "}
                    <code>Cierre ajustado</code>), se prioriza automáticamente{" "}
                    <code>Adj Close</code> para reflejar dividendos y splits.
                    Las columnas sobrantes como <code>Apertura</code>,{" "}
                    <code>Máximo</code>, <code>Mínimo</code> y <code>Vol.</code>{" "}
                    se ignoran automáticamente.
                  </p>
                  <p>
                    Fechas aceptadas: <code>Dic 2026</code>,{" "}
                    <code>Ene 2026</code>, <code>Dec 2026</code>,{" "}
                    <code>2026-12</code>, <code>12/2026</code>,{" "}
                    <code>01.12.2026</code>, <code>01/12/2026</code> o{" "}
                    <code>2026-12-01</code>. Separador <code>,</code> o{" "}
                    <code>;</code> y decimales con coma o punto.
                  </p>
                  <pre className="overflow-x-auto rounded-control border border-border bg-surface p-2.5 font-mono text-[11px] leading-4 text-ink-primary">
{`Fecha,"Último","Apertura","Máximo","Mínimo","% var."
Dic 2026,"217,572","224,260","225,100","216,000","-2,98%"
Nov 2026,"224,260","224,967","226,500","223,100","-0,31%"`}
                  </pre>
                  <pre className="overflow-x-auto rounded-control border border-border bg-surface p-2.5 font-mono text-[11px] leading-4 text-ink-primary">
{`Date,Open,High,Low,Close,Adj Close,Volume
2025-12-01,105.00,108.10,104.20,107.50,107.50,0
2025-11-01,102.00,105.50,101.80,105.00,105.00,0`}
                  </pre>
                </div>

                <div className="space-y-1.5">
                  <p className="font-semibold text-ink-primary">
                    2. Formato anual
                  </p>
                  <p>
                    Columnas <code>Año</code> (<code>YYYY</code>) y{" "}
                    <code>% var.</code> o <code>Rentabilidad</code>:
                  </p>
                  <pre className="overflow-x-auto rounded-control border border-border bg-surface p-2.5 font-mono text-[11px] leading-4 text-ink-primary">
{`Año,% var.
2025,"+10,15%"
2024,"+33,20%"`}
                  </pre>
                </div>

                <p className="text-[11px] text-ink-muted">
                  Las filas con fecha válida pero <code>Último</code> /{" "}
                  <code>Adj Close</code> y <code>% var.</code> vacíos,{" "}
                  <code>-</code> o <code>N/D</code> se ignoran automáticamente
                  sin inventar ceros. El dato anual explícito prevalece siempre
                  sobre el compuesto de 12 meses.
                </p>
              </div>
            )}
          </div>

          {/* Zona de archivo / pegado */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] font-medium text-ink-primary">
                Archivo CSV
              </span>
              <button
                type="button"
                onClick={() => {
                  setInputMode((prev) => (prev === "file" ? "paste" : "file"));
                  setLocalError(null);
                }}
                className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-action hover:underline"
              >
                {inputMode === "file" ? (
                  <>
                    <ClipboardPaste className="h-3.5 w-3.5" />
                    <span>Pegar texto CSV</span>
                  </>
                ) : (
                  <>
                    <Upload className="h-3.5 w-3.5" />
                    <span>Subir archivo .csv</span>
                  </>
                )}
              </button>
            </div>

            <input
              ref={fileInputRef}
              id={fileInputId}
              type="file"
              accept=".csv,text/csv"
              aria-label="Seleccionar archivo CSV"
              className="sr-only"
              disabled={isBusy}
              onChange={(event) => {
                void handleFileInputChange(event);
              }}
            />

            {inputMode === "file" ? (
              fileName !== null && csvContent.length > 0 ? (
                <div
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={(event) => {
                    void handleDrop(event);
                  }}
                  className={cn(
                    "flex flex-wrap items-center justify-between gap-3 rounded-card border border-dashed px-4 py-3.5 transition-colors",
                    isDragging
                      ? "border-action bg-action-soft/30"
                      : "border-border-strong bg-surface-subtle/30",
                  )}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-brand-soft text-brand">
                      <FileSpreadsheet className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-semibold text-ink-primary">
                        {fileName}
                      </p>
                      <p className="text-xs text-ink-muted tabular-nums">
                        {fileSizeBytes !== null
                          ? formatFileSizeEs(fileSizeBytes)
                          : ""}
                        {preview !== null
                          ? ` · ${preview.totalDataRows} ${preview.totalDataRows === 1 ? "fila detectada" : "filas detectadas"}`
                          : isPreviewPending
                            ? " · Analizando filas..."
                            : ""}
                      </p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={isBusy}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    Cambiar archivo
                  </Button>
                </div>
              ) : (
                <div
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={(event) => {
                    void handleDrop(event);
                  }}
                  className={cn(
                    "flex flex-col items-center justify-center gap-2 rounded-card border border-dashed px-6 py-7 text-center transition-colors",
                    isDragging
                      ? "border-action bg-action-soft/30"
                      : "border-border-strong bg-surface-subtle/30",
                  )}
                >
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-surface text-ink-secondary shadow-card">
                    <Upload className="h-4 w-4" />
                  </span>
                  <div className="space-y-0.5">
                    <p className="text-[13px] font-medium text-ink-primary">
                      Arrastra tu archivo .csv aquí o selecciónalo desde tu
                      equipo
                    </p>
                    <p className="text-xs text-ink-muted">
                      Compatible con Investing.com, Yahoo Finance (Adj Close),
                      mensual genérico o anual (máx. 5.000 filas)
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={isBusy}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    Seleccionar archivo
                  </Button>
                </div>
              )
            ) : (
              <div className="space-y-2.5">
                <label htmlFor={pasteTextareaId} className="sr-only">
                  Contenido CSV
                </label>
                <Textarea
                  id={pasteTextareaId}
                  rows={5}
                  value={pasteDraft}
                  onChange={(event) => {
                    const nextValue = event.target.value;
                    setPasteDraft(nextValue);
                    if (preview !== null) {
                      setPreview(null);
                    }
                    if (csvContent.length > 0 && nextValue !== csvContent) {
                      setCsvContent("");
                    }
                    if (localError !== null) {
                      setLocalError(null);
                    }
                    if (apiError !== null) {
                      setApiError(null);
                    }
                  }}
                  placeholder={
                    'Fecha,"Último","Apertura","Máximo","Mínimo","% var."\nDic 2026,"217,572","224,260","225,100","216,000","-2,98%"'
                  }
                  className="font-mono text-xs"
                  disabled={isBusy}
                />
                <div className="flex justify-end">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={isBusy || pasteDraft.trim().length === 0}
                    onClick={() => {
                      void handlePreviewPastedText();
                    }}
                  >
                    Previsualizar CSV
                  </Button>
                </div>
              </div>
            )}
          </div>

          {/* Selectores Formato detectado y Política de conflictos */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="csv-granularity-select"
                className="block text-[13px] font-medium text-ink-primary"
              >
                Formato detectado
              </label>
              <Select
                value={granularity}
                onValueChange={handleGranularityChange}
                disabled={isBusy}
              >
                <SelectTrigger id="csv-granularity-select">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="auto">{autoOptionLabel}</SelectItem>
                  <SelectItem value="monthly">
                    Mensual (Investing.com / Yahoo / Genérico)
                  </SelectItem>
                  <SelectItem value="annual">Anual (Año, % var.)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="csv-conflict-policy-select"
                className="block text-[13px] font-medium text-ink-primary"
              >
                Si el periodo ya existe
              </label>
              <Select
                value={conflictPolicy}
                onValueChange={handleConflictPolicyChange}
                disabled={isBusy}
              >
                <SelectTrigger id="csv-conflict-policy-select">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CSV_CONFLICT_POLICY_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Aviso destructivo para política replace_all */}
          {conflictPolicy === "replace_all" && (
            <InlineBanner
              variant="warning"
              title="Reemplazo completo de la serie"
              message="Esta opción eliminará todos los registros previos de la granularidad seleccionada (incluidos los periodos que no aparezcan en el CSV) antes de importar los nuevos."
            />
          )}

          {/* Errores locales o de API */}
          {localError !== null && (
            <InlineBanner variant="error" message={localError} />
          )}

          {apiError !== null && (
            <InlineBanner
              variant="error"
              title="No se pudo procesar el CSV"
              message={apiError}
            />
          )}

          {/* Skeleton mientras valida */}
          {isPreviewPending && (
            <div
              role="status"
              aria-label="Validando archivo CSV"
              className="space-y-2 rounded-card border border-border p-4"
            >
              <Skeleton className="h-4 w-48" />
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-8 w-full" />
            </div>
          )}

          {/* Vista previa de validación */}
          {!isPreviewPending && preview !== null && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-[13px] font-semibold text-ink-primary">
                  Vista previa de validación
                </h3>
                <span
                  className={cn(
                    "text-xs font-medium tabular-nums",
                    preview.isValid
                      ? "text-positive-text"
                      : "text-negative",
                  )}
                >
                  {getPreviewSummaryText(preview)}
                </span>
              </div>

              {preview.errors.length > 0 && (
                <div className="space-y-2">
                  <InlineBanner
                    variant="error"
                    title="Se han detectado errores bloqueantes en el CSV"
                    message="Corrige las filas señaladas antes de importar:"
                  />
                  <ul className="max-h-28 list-disc space-y-1 overflow-y-auto rounded-card border border-negative/25 bg-negative-soft/50 py-2.5 pl-7 pr-3 text-xs text-negative-ink">
                    {preview.errors.map((errMsg, index) => (
                      <li key={`csv-err-${index}`}>{errMsg}</li>
                    ))}
                  </ul>
                </div>
              )}

              {preview.rows.length > 0 && (
                <div className="max-h-56 overflow-auto rounded-card border border-border bg-surface">
                  <DataTable aria-label="Vista previa de validación CSV">
                    <DataTableHeader className="sticky top-0 z-10">
                      <tr>
                        <DataTableHead className="px-3 py-2.5 text-[11px]">
                          {isMonthlyPreview ? "Mes" : "Año"}
                        </DataTableHead>
                        {isMonthlyPreview && (
                          <DataTableHead
                            align="right"
                            className="px-3 py-2.5 text-[11px]"
                          >
                            Precio cierre
                          </DataTableHead>
                        )}
                        <DataTableHead
                          align="right"
                          className="px-3 py-2.5 text-[11px]"
                        >
                          Variación (%)
                        </DataTableHead>
                        <DataTableHead
                          align="right"
                          className="px-3 py-2.5 text-[11px]"
                        >
                          Estado
                        </DataTableHead>
                      </tr>
                    </DataTableHeader>
                    <DataTableBody>
                      {preview.rows.map((row) => (
                        <DataTableRow key={`${row.lineNumber}-${row.period}`}>
                          <DataTableCell className="px-3 py-2 text-xs font-medium text-ink-primary tabular-nums">
                            <div>
                              {isMonthlyPreview
                                ? formatMonthYearLabel(row.period || "—")
                                : row.period || "—"}
                            </div>
                            {row.errorMessage !== null && (
                              <p className="mt-0.5 text-[11px] font-normal text-negative">
                                Línea {row.lineNumber}: {row.errorMessage}
                              </p>
                            )}
                          </DataTableCell>
                          {isMonthlyPreview && (
                            <DataTableCell
                              align="right"
                              className="px-3 py-2 text-xs tabular-nums text-ink-primary"
                            >
                              {formatDecimalPrice(row.closePrice)}
                            </DataTableCell>
                          )}
                          <DataTableCell
                            align="right"
                            className={cn(
                              "px-3 py-2 text-xs font-medium tabular-nums",
                              getReturnToneClass(row.returnBps),
                            )}
                          >
                            {formatBpsToPercent(row.returnBps, {
                              showSign: true,
                            })}
                          </DataTableCell>
                          <DataTableCell align="right" className="px-3 py-2">
                            {renderStatusBadge(row)}
                          </DataTableCell>
                        </DataTableRow>
                      ))}
                    </DataTableBody>
                  </DataTable>
                </div>
              )}
            </div>
          )}
        </div>

        <DialogFooter className="items-center justify-between border-t border-border bg-surface px-6 py-4 sm:justify-between">
          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-sm text-xs font-medium text-action transition-colors hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Descargar plantilla CSV</span>
          </button>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              disabled={isApplyPending}
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              className="tabular-nums"
              disabled={!canImport}
              onClick={() => {
                void handleApplyImport();
              }}
            >
              {isApplyPending
                ? "Importando..."
                : `Importar ${recordsToImport} ${recordsToImport === 1 ? "registro" : "registros"}`}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
