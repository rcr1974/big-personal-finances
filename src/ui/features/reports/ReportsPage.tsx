import { FileText } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useReportsMetadata } from "@/ui/api/reports.api";
import { EmptyState } from "@/ui/components/EmptyState";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { SectionHelpLink } from "@/ui/components/SectionHelpLink";
import { Skeleton } from "@/ui/components/ui/skeleton";
import { ExecutiveReportCard } from "@/ui/features/reports/ExecutiveReportCard";
import { LedgerExportCard } from "@/ui/features/reports/LedgerExportCard";

function ReportsLoadingSkeleton() {
  return (
    <div
      role="status"
      aria-label="Cargando informes"
      className="grid grid-cols-1 gap-6 lg:grid-cols-12"
    >
      <div className="space-y-5 rounded-card border border-border bg-surface p-6 shadow-card lg:col-span-7">
        <Skeleton className="h-6 w-64" />
        <Skeleton className="h-9 w-80" />
        <Skeleton className="h-8 w-56" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
        <div className="flex justify-end pt-2">
          <Skeleton className="h-9 w-56" />
        </div>
      </div>

      <div className="space-y-5 rounded-card border border-border bg-surface p-6 shadow-card lg:col-span-5">
        <Skeleton className="h-6 w-52" />
        <Skeleton className="h-9 w-full" />
        <div className="grid grid-cols-2 gap-2">
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
        </div>
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-9 w-full" />
      </div>
    </div>
  );
}

export function ReportsPage() {
  const navigate = useNavigate();
  const { data, isLoading, isError, error, refetch } = useReportsMetadata();

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-ink-primary">
            Informes y exportación
          </h1>
          <SectionHelpLink sectionId="reports" />
        </div>
        <p className="text-[13px] text-ink-secondary">
          Genera un dossier imprimible en PDF o descarga tu libro patrimonial
          completo en Excel.
        </p>
      </header>

      {isLoading ? (
        <ReportsLoadingSkeleton />
      ) : isError || data === undefined ? (
        <InlineBanner
          variant="error"
          title="No se pudieron cargar los informes"
          message={
            error instanceof Error && error.message.length > 0
              ? error.message
              : "Error al obtener los metadatos de informes del servidor local."
          }
          onRetry={() => void refetch()}
        />
      ) : !data.hasData ? (
        <EmptyState
          icon={<FileText className="h-5 w-5" />}
          title="Todavía no hay datos para generar informes"
          description="Crea al menos una cuenta o vehículo de inversión para generar tu dossier imprimible PDF y tu libro contable en Excel."
          action={{
            label: "Ir a Cuentas y Flujo",
            onClick: () => navigate("/accounts"),
          }}
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="flex lg:col-span-7">
            <ExecutiveReportCard
              metadata={data}
              onOpenPrintPreview={(url) => navigate(url)}
            />
          </div>
          <div className="flex lg:col-span-5">
            <LedgerExportCard metadata={data} />
          </div>
        </div>
      )}
    </div>
  );
}
