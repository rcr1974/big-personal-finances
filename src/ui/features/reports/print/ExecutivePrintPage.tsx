import { ArrowLeft, FileText, Printer } from "lucide-react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import type { ListCatalogOptionsResponseDto } from "@/shared/contracts/catalog-options.contract";
import type {
  ExecutiveReportBlockKey,
  ExecutiveReportResponseDto,
} from "@/shared/contracts/reports.contract";
import { useCatalogOptions } from "@/ui/api/catalog-options.api";
import { useExecutiveReport } from "@/ui/api/reports.api";
import { EmptyState } from "@/ui/components/EmptyState";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { Button } from "@/ui/components/ui/button";
import { Skeleton } from "@/ui/components/ui/skeleton";
import { PrintAccountsSavingsSection } from "@/ui/features/reports/print/PrintAccountsSavingsSection";
import { PrintBucketsSection } from "@/ui/features/reports/print/PrintBucketsSection";
import { PrintDistributionSection } from "@/ui/features/reports/print/PrintDistributionSection";
import { PrintDocumentHeader } from "@/ui/features/reports/print/PrintDocumentHeader";
import { PrintGoalsSection } from "@/ui/features/reports/print/PrintGoalsSection";
import { PrintKpiGrid } from "@/ui/features/reports/print/PrintKpiGrid";
import { PrintNetWorthChart } from "@/ui/features/reports/print/PrintNetWorthChart";
import { PrintVehiclesSection } from "@/ui/features/reports/print/PrintVehiclesSection";
import {
  buildAccountBucketLabelMap,
  formatPeriodRangeLong,
} from "@/ui/features/reports/print/print-formatters.helpers";
import { parseExecutivePrintSearchParams } from "@/ui/features/reports/reports-period.helpers";

function PrintLoadingSkeleton() {
  return (
    <div
      role="status"
      aria-label="Cargando vista previa del dossier"
      className="mx-auto my-6 w-[794px] max-w-full space-y-6 rounded-card border border-border bg-surface px-10 py-9 shadow-overlay"
    >
      <div className="flex items-start justify-between gap-6 border-b border-border pb-5">
        <Skeleton className="h-12 w-72" />
        <Skeleton className="h-10 w-44" />
      </div>
      <div className="grid grid-cols-4 gap-3">
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-20 w-full" />
      </div>
      <Skeleton className="h-56 w-full" />
      <div className="grid grid-cols-2 gap-3">
        <Skeleton className="h-36 w-full" />
        <Skeleton className="h-36 w-full" />
      </div>
    </div>
  );
}

interface PrintDocumentSheetProps {
  readonly data: ExecutiveReportResponseDto;
  readonly blocks: readonly ExecutiveReportBlockKey[];
  readonly catalogOptions?: ListCatalogOptionsResponseDto | undefined;
}

function PrintDocumentSheet({
  data,
  blocks,
  catalogOptions,
}: PrintDocumentSheetProps) {
  const activeBlocks = new Set(blocks);
  const accountBucketLabels = buildAccountBucketLabelMap(data.buckets);
  const periodLabel = formatPeriodRangeLong(
    data.period.fromMonth,
    data.period.toMonth,
  );

  return (
    <article className="mx-auto my-6 w-[794px] max-w-full space-y-6 rounded-card border border-border bg-surface px-10 py-9 shadow-overlay print:my-0 print:w-full print:max-w-none print:rounded-none print:border-0 print:p-0 print:shadow-none">
      <PrintDocumentHeader period={data.period} />
      <PrintKpiGrid kpis={data.kpis} />
      <PrintNetWorthChart
        series={data.netWorthSeries}
        fromMonth={data.period.fromMonth}
        toMonth={data.period.toMonth}
      />
      <PrintDistributionSection
        distribution={data.distribution}
        toMonth={data.period.toMonth}
      />
      {activeBlocks.has("buckets") && (
        <PrintBucketsSection buckets={data.buckets} />
      )}
      {activeBlocks.has("accounts_savings") && (
        <PrintAccountsSavingsSection
          accounts={data.accounts}
          savingsSeries={data.savingsSeries}
          accountBucketLabels={accountBucketLabels}
          catalogOptions={catalogOptions}
        />
      )}
      {activeBlocks.has("vehicles") && (
        <PrintVehiclesSection
          vehicles={data.vehicles}
          catalogOptions={catalogOptions}
        />
      )}
      {activeBlocks.has("goals") && <PrintGoalsSection goals={data.goals} />}

      <footer className="flex items-center justify-between border-t border-border pt-3 text-[11px] text-ink-muted break-inside-avoid">
        <span>FinTrack · Informe generado localmente · Valores en EUR</span>
        <span>{periodLabel}</span>
      </footer>
    </article>
  );
}

export function ExecutivePrintPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const parsed = parseExecutivePrintSearchParams(searchParams);

  const queryInput =
    parsed !== null
      ? { fromMonth: parsed.fromMonth, toMonth: parsed.toMonth }
      : null;
  const { data, isLoading, isError, error, refetch } =
    useExecutiveReport(queryInput);
  const catalogQuery = useCatalogOptions({ enabled: parsed !== null });

  const periodLabel =
    parsed !== null
      ? formatPeriodRangeLong(parsed.fromMonth, parsed.toMonth)
      : null;
  const canPrint = parsed !== null && data !== undefined && data.hasData;

  return (
    <div className="min-h-screen bg-surface-subtle text-ink-primary print:bg-white">
      <header className="sticky top-0 z-20 border-b border-border bg-surface/95 backdrop-blur print:hidden">
        <div className="mx-auto flex h-14 max-w-[1040px] items-center justify-between gap-4 px-4 sm:px-6">
          <Button asChild variant="ghost" size="sm">
            <Link to="/reports">
              <ArrowLeft className="h-4 w-4" />
              Volver a Informes
            </Link>
          </Button>
          <p className="hidden truncate text-xs font-medium text-ink-secondary sm:block">
            {periodLabel !== null
              ? `Vista previa A4 · Dossier ${periodLabel}`
              : "Vista previa A4 · Dossier patrimonial"}
          </p>
          <Button
            type="button"
            size="sm"
            disabled={!canPrint}
            onClick={() => window.print()}
          >
            <Printer className="h-4 w-4" />
            Imprimir / Guardar como PDF
          </Button>
        </div>
      </header>

      <main className="px-4 py-2 print:p-0">
        {parsed === null ? (
          <div className="mx-auto my-8 max-w-[794px] space-y-4">
            <InlineBanner
              variant="error"
              title="Parámetros del informe no válidos"
              message="El rango de meses indicado en la URL no es válido o está incompleto. Configura de nuevo el periodo desde Informes."
            />
            <Button
              type="button"
              variant="secondary"
              onClick={() => navigate("/reports")}
            >
              Volver a Informes
            </Button>
          </div>
        ) : isLoading ? (
          <PrintLoadingSkeleton />
        ) : isError || data === undefined ? (
          <div className="mx-auto my-8 max-w-[794px]">
            <InlineBanner
              variant="error"
              title="No se pudo generar el dossier"
              message={
                error instanceof Error && error.message.length > 0
                  ? error.message
                  : "Error al obtener los datos del dossier ejecutivo."
              }
              onRetry={() => void refetch()}
            />
          </div>
        ) : !data.hasData ? (
          <div className="mx-auto my-8 max-w-[794px]">
            <EmptyState
              icon={<FileText className="h-5 w-5" />}
              title="No hay datos patrimoniales en este periodo"
              description="Crea al menos una cuenta o vehículo de inversión para generar el dossier imprimible."
              action={{
                label: "Volver a Informes",
                onClick: () => navigate("/reports"),
              }}
            />
          </div>
        ) : (
          <PrintDocumentSheet
            data={data}
            blocks={parsed.blocks}
            catalogOptions={catalogQuery.data}
          />
        )}
      </main>
    </div>
  );
}
