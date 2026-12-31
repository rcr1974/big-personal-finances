import { useSettings } from "@/ui/api/settings.api";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { SectionHelpLink } from "@/ui/components/SectionHelpLink";
import { Skeleton } from "@/ui/components/ui/skeleton";
import { BackupCard } from "@/ui/features/settings/BackupCard";
import { CatalogOptionsCard } from "@/ui/features/settings/CatalogOptionsCard";
import { DangerZoneCard } from "@/ui/features/settings/DangerZoneCard";
import { PreferencesCard } from "@/ui/features/settings/PreferencesCard";
import { getSettingsErrorMessage } from "@/ui/features/settings/utils";

function SettingsLoadingSkeleton() {
  return (
    <div
      role="status"
      aria-label="Cargando ajustes"
      className="space-y-6"
    >
      <div className="space-y-4 rounded-card border border-border bg-surface p-6 shadow-card">
        <Skeleton className="h-5 w-64" />
        <Skeleton className="h-4 w-96 max-w-full" />
        <div className="grid grid-cols-1 gap-4 pt-2 sm:grid-cols-2">
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
        </div>
        <Skeleton className="h-12 w-full" />
      </div>

      <div className="space-y-4 rounded-card border border-border bg-surface p-6 shadow-card">
        <Skeleton className="h-5 w-72" />
        <Skeleton className="h-4 w-80 max-w-full" />
        <div className="flex gap-3 pt-1">
          <Skeleton className="h-9 w-44" />
          <Skeleton className="h-9 w-44" />
        </div>
        <Skeleton className="h-14 w-full" />
      </div>

      <div className="space-y-4 rounded-card border border-border bg-surface p-6 shadow-card">
        <Skeleton className="h-5 w-72" />
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-16 w-full" />
      </div>
    </div>
  );
}

export function SettingsPage() {
  const settingsQuery = useSettings();

  return (
    <section className="max-w-4xl space-y-6">
      <header className="space-y-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-ink-primary">
            Ajustes y Portabilidad
          </h1>
          <SectionHelpLink sectionId="settings" />
        </div>
        <p className="text-[13px] text-ink-secondary">
          Tus datos se almacenan localmente en tu equipo.
        </p>
      </header>

      {settingsQuery.isPending && <SettingsLoadingSkeleton />}

      {settingsQuery.isError && (
        <InlineBanner
          variant="error"
          title="No se pudieron cargar los ajustes"
          message={getSettingsErrorMessage(
            settingsQuery.error,
            "No se pudo conectar con la API local de ajustes.",
          )}
          onRetry={() => {
            void settingsQuery.refetch();
          }}
        />
      )}

      {settingsQuery.isSuccess && (
        <div className="space-y-6">
          <PreferencesCard settings={settingsQuery.data} />
          <CatalogOptionsCard />
          <BackupCard lastBackupAt={settingsQuery.data.lastBackupAt} />
          <DangerZoneCard />
        </div>
      )}
    </section>
  );
}
