import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  CsvConflictPolicy,
  CsvGranularity,
} from "@/shared/contracts/enums.contract";
import type {
  CsvImportApplyInput,
  CsvImportApplyResponseDto,
  CsvImportPreviewInput,
  CsvImportPreviewResponseDto,
} from "@/shared/contracts/instruments.contract";
import {
  computeCsvImportDerivedState,
  downloadCsvTemplate,
  isCsvConflictPolicy,
  isCsvGranularity,
  resolveDefaultInstrumentId,
} from "@/ui/components/domain/historical/csv-dialog/csv-dialog.helpers";
import { useCsvSourceInput } from "@/ui/components/domain/historical/csv-dialog/useCsvSourceInput";
import type { HistoricalInstrumentLike } from "@/ui/components/domain/historical/historical-utils";

export interface CsvImportCallbackParams<TInput> {
  readonly instrumentId: string;
  readonly input: TInput;
}

export interface UseCsvImportDialogParams {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly instruments: readonly HistoricalInstrumentLike[];
  readonly defaultInstrumentId?: string | null | undefined;
  readonly onPreviewCsv: (
    params: CsvImportCallbackParams<CsvImportPreviewInput>,
  ) => Promise<CsvImportPreviewResponseDto>;
  readonly onApplyCsv: (
    params: CsvImportCallbackParams<CsvImportApplyInput>,
  ) => Promise<CsvImportApplyResponseDto>;
  readonly onImported?:
    | ((result: CsvImportApplyResponseDto, instrumentId: string) => void)
    | undefined;
}

function useCsvPreviewRunner(
  onPreviewCsv: UseCsvImportDialogParams["onPreviewCsv"],
) {
  const requestSeqRef = useRef(0);
  const onPreviewCsvRef = useRef(onPreviewCsv);
  onPreviewCsvRef.current = onPreviewCsv;

  const [isPreviewPending, setIsPreviewPending] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [preview, setPreview] = useState<CsvImportPreviewResponseDto | null>(
    null,
  );

  const resetPreview = useCallback(() => {
    requestSeqRef.current += 1;
    setIsPreviewPending(false);
    setApiError(null);
    setPreview(null);
  }, []);

  const runPreview = useCallback(
    async (params: {
      readonly targetInstrumentId: string;
      readonly content: string;
      readonly nextGranularity: CsvGranularity;
      readonly nextConflictPolicy: CsvConflictPolicy;
    }) => {
      if (
        params.targetInstrumentId.length === 0 ||
        params.content.trim().length === 0
      ) {
        return;
      }

      const seq = requestSeqRef.current + 1;
      requestSeqRef.current = seq;
      setApiError(null);
      setIsPreviewPending(true);

      try {
        const result = await onPreviewCsvRef.current({
          instrumentId: params.targetInstrumentId,
          input: {
            granularity: params.nextGranularity,
            conflictPolicy: params.nextConflictPolicy,
            csvContent: params.content,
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

  return {
    isPreviewPending,
    apiError,
    setApiError,
    preview,
    setPreview,
    resetPreview,
    runPreview,
  };
}

function useCsvApplyAction(params: {
  readonly instrumentId: string;
  readonly conflictPolicy: CsvConflictPolicy;
  readonly csvContent: string;
  readonly preview: CsvImportPreviewResponseDto | null;
  readonly setApiError: (value: string | null) => void;
  readonly onApplyCsv: UseCsvImportDialogParams["onApplyCsv"];
  readonly onImported?: UseCsvImportDialogParams["onImported"];
  readonly onOpenChange: (open: boolean) => void;
}) {
  const {
    instrumentId,
    conflictPolicy,
    csvContent,
    preview,
    setApiError,
    onApplyCsv,
    onImported,
    onOpenChange,
  } = params;
  const onApplyCsvRef = useRef(onApplyCsv);
  onApplyCsvRef.current = onApplyCsv;
  const [isApplyPending, setIsApplyPending] = useState(false);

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

  return { isApplyPending, setIsApplyPending, handleApplyImport };
}

function useCsvConfigState(params: {
  readonly open: boolean;
  readonly instruments: readonly HistoricalInstrumentLike[];
  readonly defaultInstrumentId: string | null;
}) {
  const { open, instruments, defaultInstrumentId } = params;
  const [instrumentId, setInstrumentId] = useState<string>(() =>
    resolveDefaultInstrumentId(instruments, defaultInstrumentId),
  );
  const [granularity, setGranularity] = useState<CsvGranularity>("auto");
  const [conflictPolicy, setConflictPolicy] =
    useState<CsvConflictPolicy>("overwrite_conflicts");

  const resetConfig = useCallback(() => {
    setInstrumentId(resolveDefaultInstrumentId(instruments, defaultInstrumentId));
    setGranularity("auto");
    setConflictPolicy("overwrite_conflicts");
  }, [instruments, defaultInstrumentId]);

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

  return {
    instrumentId,
    setInstrumentId,
    granularity,
    setGranularity,
    conflictPolicy,
    setConflictPolicy,
    resetConfig,
  };
}

export function useCsvImportDialog({
  open,
  onOpenChange,
  instruments,
  defaultInstrumentId = null,
  onPreviewCsv,
  onApplyCsv,
  onImported,
}: UseCsvImportDialogParams) {
  const wasOpenRef = useRef(false);
  const config = useCsvConfigState({ open, instruments, defaultInstrumentId });
  const previewRunner = useCsvPreviewRunner(onPreviewCsv);
  const source = useCsvSourceInput({
    instrumentId: config.instrumentId,
    granularity: config.granularity,
    conflictPolicy: config.conflictPolicy,
    setApiError: previewRunner.setApiError,
    setPreview: previewRunner.setPreview,
    runPreview: previewRunner.runPreview,
  });
  const applyAction = useCsvApplyAction({
    instrumentId: config.instrumentId,
    conflictPolicy: config.conflictPolicy,
    csvContent: source.csvContent,
    preview: previewRunner.preview,
    setApiError: previewRunner.setApiError,
    onApplyCsv,
    onImported,
    onOpenChange,
  });

  const { resetConfig } = config;
  const { resetPreview } = previewRunner;
  const { resetSourceInput } = source;
  const { setIsApplyPending } = applyAction;

  useEffect(() => {
    const justOpened = open && !wasOpenRef.current;
    wasOpenRef.current = open;
    if (!justOpened) {
      return;
    }
    resetConfig();
    setIsApplyPending(false);
    resetPreview();
    resetSourceInput();
  }, [open, resetConfig, setIsApplyPending, resetPreview, resetSourceInput]);

  function triggerRevalidate(next: {
    instrumentId?: string;
    granularity?: CsvGranularity;
    conflictPolicy?: CsvConflictPolicy;
  }) {
    if (source.csvContent.trim().length === 0) {
      return;
    }
    source.setLocalError(null);
    void previewRunner.runPreview({
      targetInstrumentId: next.instrumentId ?? config.instrumentId,
      content: source.csvContent,
      nextGranularity: next.granularity ?? config.granularity,
      nextConflictPolicy: next.conflictPolicy ?? config.conflictPolicy,
    });
  }

  function handleInstrumentChange(nextId: string) {
    config.setInstrumentId(nextId);
    triggerRevalidate({ instrumentId: nextId });
  }

  function handleGranularityChange(nextGranularity: string) {
    if (!isCsvGranularity(nextGranularity)) {
      return;
    }
    config.setGranularity(nextGranularity);
    triggerRevalidate({ granularity: nextGranularity });
  }

  function handleConflictPolicyChange(nextPolicy: string) {
    if (!isCsvConflictPolicy(nextPolicy)) {
      return;
    }
    config.setConflictPolicy(nextPolicy);
    triggerRevalidate({ conflictPolicy: nextPolicy });
  }

  function handleDownloadTemplate() {
    downloadCsvTemplate(
      config.granularity,
      previewRunner.preview?.detectedGranularity,
    );
  }

  const isBusy = previewRunner.isPreviewPending || applyAction.isApplyPending;
  const derived = useMemo(
    () =>
      computeCsvImportDerivedState({
        preview: previewRunner.preview,
        isBusy,
        instrumentId: config.instrumentId,
      }),
    [previewRunner.preview, isBusy, config.instrumentId],
  );

  return {
    ...previewRunner,
    ...source,
    ...applyAction,
    ...derived,
    instrumentId: config.instrumentId,
    granularity: config.granularity,
    conflictPolicy: config.conflictPolicy,
    isBusy,
    handleInstrumentChange,
    handleGranularityChange,
    handleConflictPolicyChange,
    handleDownloadTemplate,
  };
}

export type CsvImportDialogController = ReturnType<typeof useCsvImportDialog>;
