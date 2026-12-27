import { useMutation, useQuery } from "@tanstack/react-query";
import {
  type ExecutiveReportQuery,
  type ExecutiveReportResponseDto,
  ExecutiveReportResponseSchema,
  type ReportsMetadataResponseDto,
  ReportsMetadataResponseSchema,
} from "@/shared/contracts/reports.contract";
import { apiDownloadBlob, apiFetch } from "@/ui/api/http-client";

export const reportsKeys = {
  all: ["reports"] as const,
  metadata: () => ["reports", "metadata"] as const,
  executive: (fromMonth: string, toMonth: string) =>
    ["reports", "executive", fromMonth, toMonth] as const,
};

export interface DownloadLedgerExcelInput {
  readonly asOfMonth?: string;
}

export interface DownloadLedgerExcelResult {
  readonly filename: string;
  readonly size: number;
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = filename;
  link.rel = "noopener";
  document.body.appendChild(link);
  try {
    link.click();
  } finally {
    link.remove();
    URL.revokeObjectURL(objectUrl);
  }
}

export function useReportsMetadata() {
  return useQuery<ReportsMetadataResponseDto>({
    queryKey: reportsKeys.metadata(),
    queryFn: () =>
      apiFetch("/api/reports/metadata", ReportsMetadataResponseSchema),
  });
}

export function useExecutiveReport(params: ExecutiveReportQuery | null) {
  return useQuery<ExecutiveReportResponseDto>({
    queryKey:
      params !== null
        ? reportsKeys.executive(params.fromMonth, params.toMonth)
        : (["reports", "executive", "disabled"] as const),
    enabled: params !== null,
    queryFn: () => {
      if (params === null) {
        throw new Error("El periodo del informe ejecutivo es obligatorio.");
      }
      const search = new URLSearchParams({
        fromMonth: params.fromMonth,
        toMonth: params.toMonth,
      });
      return apiFetch(
        `/api/reports/executive?${search.toString()}`,
        ExecutiveReportResponseSchema,
      );
    },
  });
}

export function useDownloadLedgerExcel() {
  return useMutation<
    DownloadLedgerExcelResult,
    Error,
    DownloadLedgerExcelInput
  >({
    mutationFn: async (input) => {
      const search = new URLSearchParams();
      if (input.asOfMonth !== undefined && input.asOfMonth.length > 0) {
        search.set("asOfMonth", input.asOfMonth);
      }
      const queryString = search.toString();
      const url =
        queryString.length > 0
          ? `/api/reports/ledger.xlsx?${queryString}`
          : "/api/reports/ledger.xlsx";

      const result = await apiDownloadBlob(url, { method: "GET" });
      const fallbackSuffix = input.asOfMonth ?? "actual";
      const resolvedFilename =
        result.filename ?? `fintrack-libro-contable-${fallbackSuffix}.xlsx`;

      triggerBlobDownload(result.blob, resolvedFilename);

      return {
        filename: resolvedFilename,
        size: result.blob.size,
      };
    },
  });
}
