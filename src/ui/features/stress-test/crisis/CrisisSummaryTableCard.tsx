import { useState } from "react";
import type { StressTestEpisodeSummaryRowDto } from "@/shared/contracts/stress-test.contract";
import { formatCentsToEur } from "@/shared/formatters";
import { ConfirmDialog } from "@/ui/components/ConfirmDialog";
import {
  DataTable,
  DataTableBody,
  DataTableCard,
  DataTableHead,
  DataTableHeader,
  DataTableRow,
} from "@/ui/components/DataTableCard";
import { CrisisSummaryRow } from "@/ui/features/stress-test/crisis/CrisisSummaryRow";

export interface CrisisSummaryTableCardProps {
  readonly summaries: readonly StressTestEpisodeSummaryRowDto[];
  readonly activeEpisodeId: string;
  readonly analyzedPortfolioCents: number;
  readonly isDeletingCrisis: boolean;
  readonly onSelectCrisis: (episodeId: string) => void;
  readonly onEditCustomCrisis: (episodeId: string) => void;
  readonly onDeleteCustomCrisis: (episodeId: string) => Promise<void>;
}

export function CrisisSummaryTableCard({
  summaries,
  activeEpisodeId,
  analyzedPortfolioCents,
  isDeletingCrisis,
  onSelectCrisis,
  onEditCustomCrisis,
  onDeleteCustomCrisis,
}: CrisisSummaryTableCardProps) {
  const [episodeToDelete, setEpisodeToDelete] =
    useState<StressTestEpisodeSummaryRowDto | null>(null);

  async function handleConfirmDelete() {
    if (episodeToDelete === null) {
      return;
    }
    await onDeleteCustomCrisis(episodeToDelete.episodeId);
    setEpisodeToDelete(null);
  }

  return (
    <>
      <DataTableCard
        title="Resumen comparativo de episodios históricos"
        subtitle={`Impacto estimado sobre tu cartera actual (${formatCentsToEur(analyzedPortfolioCents)}) en cada crisis`}
        footer={
          <p className="text-xs text-ink-muted">
            Recuperación orientativa estimada desde el valle hasta el máximo previo en EUR, asumiendo sin nuevas aportaciones.
          </p>
        }
      >
        <DataTable aria-label="Resumen comparativo de episodios históricos">
          <DataTableHeader>
            <DataTableRow hoverable={false}>
              <DataTableHead>Episodio</DataTableHead>
              <DataTableHead>Ventana</DataTableHead>
              <DataTableHead align="right">Cartera</DataTableHead>
              <DataTableHead align="right">Pérdida (€)</DataTableHead>
              <DataTableHead align="right">MSCI</DataTableHead>
              <DataTableHead align="right">60/40</DataTableHead>
              <DataTableHead align="right">Recup.</DataTableHead>
              <DataTableHead align="right">Acciones</DataTableHead>
            </DataTableRow>
          </DataTableHeader>
          <DataTableBody>
            {summaries.map((row) => (
              <CrisisSummaryRow
                key={row.episodeId}
                row={row}
                isActive={row.episodeId === activeEpisodeId}
                onSelectCrisis={onSelectCrisis}
                onEditCustomCrisis={onEditCustomCrisis}
                onRequestDelete={setEpisodeToDelete}
              />
            ))}
          </DataTableBody>
        </DataTable>
      </DataTableCard>

      <ConfirmDialog
        open={episodeToDelete !== null}
        onOpenChange={(open) => {
          if (!open) {
            setEpisodeToDelete(null);
          }
        }}
        title="Eliminar episodio personalizado"
        description={
          episodeToDelete !== null
            ? `¿Seguro que quieres eliminar el episodio «${episodeToDelete.name}»? Esta acción no afecta a tus saldos reales ni a tus otros episodios.`
            : ""
        }
        confirmLabel="Eliminar episodio"
        variant="destructive"
        isLoading={isDeletingCrisis}
        onConfirm={handleConfirmDelete}
      />
    </>
  );
}
