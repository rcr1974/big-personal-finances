import { Database, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useLoadDemoData, useResetAppData } from "@/ui/api/settings.api";
import { ConfirmDialog } from "@/ui/components/ConfirmDialog";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { Button } from "@/ui/components/ui/button";
import { getSettingsErrorMessage } from "@/ui/features/settings/utils";

export function DangerZoneCard() {
  const loadDemoMutation = useLoadDemoData();
  const resetMutation = useResetAppData();

  const [demoConfirmOpen, setDemoConfirmOpen] = useState(false);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const isBusy = loadDemoMutation.isPending || resetMutation.isPending;

  async function handleConfirmLoadDemo() {
    setActionError(null);
    try {
      await loadDemoMutation.mutateAsync({ confirmOverwrite: true });
      setDemoConfirmOpen(false);
      toast.success("Datos de demostración cargados correctamente");
    } catch (error) {
      setDemoConfirmOpen(false);
      const message = getSettingsErrorMessage(
        error,
        "No se pudieron cargar los datos de demostración.",
      );
      setActionError(message);
      toast.error(message);
    }
  }

  async function handleConfirmReset() {
    setActionError(null);
    try {
      await resetMutation.mutateAsync({ confirmation: "BORRAR" });
      setResetConfirmOpen(false);
      toast.success("Todos los datos locales han sido borrados");
    } catch (error) {
      setResetConfirmOpen(false);
      const message = getSettingsErrorMessage(
        error,
        "No se pudieron borrar los datos locales.",
      );
      setActionError(message);
      toast.error(message);
    }
  }

  return (
    <section className="rounded-card border border-border bg-surface p-6 shadow-card">
      <div className="space-y-1">
        <h2 className="font-display text-lg font-semibold tracking-tight text-ink-primary">
          Datos de Demostración y Zona de Peligro
        </h2>
        <p className="text-[13px] text-ink-secondary">
          Herramientas de entorno de pruebas y restablecimiento completo local.
        </p>
      </div>

      {actionError !== null && (
        <div className="mt-4">
          <InlineBanner variant="error" message={actionError} />
        </div>
      )}

      <div className="mt-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-card border border-border bg-surface-subtle/30 p-4">
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-ink-primary">
              Cargar datos de demostración
            </h3>
            <p className="text-[13px] text-ink-secondary">
              Puebla la aplicación con un patrimonio ficticio de los últimos 6
              meses (cuentas, vehículos, flujos, movimientos y objetivos) junto
              con datos demo en Análisis y Watchlist (MSCI World, S&amp;P 500 e
              instrumentos con fichas, etiquetas y enlaces). Reemplazará tus
              datos actuales.
            </p>
          </div>
          <Button
            type="button"
            variant="secondary"
            disabled={isBusy}
            onClick={() => setDemoConfirmOpen(true)}
          >
            <Database className="h-4 w-4" />
            {loadDemoMutation.isPending
              ? "Cargando demo..."
              : "Cargar datos de demostración"}
          </Button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 rounded-card border border-negative/30 bg-negative-soft/30 p-4">
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-negative-ink">
              Zona de peligro: restablecer aplicación
            </h3>
            <p className="text-[13px] text-ink-secondary">
              Elimina todos los cierres, cuentas, cartera, movimientos,
              objetivos e instrumentos propios locales de Análisis y Watchlist,
              conservando únicamente el índice base MSCI World en ambos módulos
              y las preferencias por defecto. Requiere doble confirmación.
            </p>
          </div>
          <Button
            type="button"
            variant="destructive"
            disabled={isBusy}
            onClick={() => setResetConfirmOpen(true)}
          >
            <Trash2 className="h-4 w-4" />
            {resetMutation.isPending
              ? "Borrando..."
              : "Borrar todos los datos"}
          </Button>
        </div>
      </div>

      <ConfirmDialog
        open={demoConfirmOpen}
        onOpenChange={setDemoConfirmOpen}
        title="Cargar datos de demostración"
        description="Esta acción reemplazará todos tus datos actuales por un escenario ficticio de los últimos 6 meses y catálogos demo en Análisis y Watchlist (MSCI World, S&P 500 e instrumentos con series anuales y mensuales)."
        confirmLabel="Cargar datos demo"
        variant="destructive"
        isLoading={loadDemoMutation.isPending}
        onConfirm={handleConfirmLoadDemo}
      />

      <ConfirmDialog
        open={resetConfirmOpen}
        onOpenChange={setResetConfirmOpen}
        title="Borrar todos los datos"
        description="Esta acción es irreversible y eliminará todas tus cuentas, flujos mensuales, vehículos, valoraciones, movimientos, objetivos e instrumentos propios de Análisis y Watchlist (se conservará únicamente el índice base MSCI World en ambos módulos)."
        confirmLabel="Borrar todo"
        variant="destructive"
        confirmKeyword="BORRAR"
        isLoading={resetMutation.isPending}
        onConfirm={handleConfirmReset}
      />
    </section>
  );
}
