import { useMemo, useState } from "react";
import { toast } from "sonner";
import type { ListCatalogOptionsResponseDto } from "@/shared/contracts/catalog-options.contract";
import type {
  StressTestCrisisReplayResultDto,
  StressTestEpisodeDto,
  StressTestRunwayDto,
  StressTestVehicleImpactDto,
} from "@/shared/contracts/stress-test.contract";
import { useDeleteCustomStressCrisis } from "@/ui/api/stress-test.api";
import { CrisisComparisonChartCard } from "@/ui/features/stress-test/crisis/CrisisComparisonChartCard";
import { CrisisKpiRow } from "@/ui/features/stress-test/crisis/CrisisKpiRow";
import { CrisisSelectorCard } from "@/ui/features/stress-test/crisis/CrisisSelectorCard";
import { CrisisSummaryTableCard } from "@/ui/features/stress-test/crisis/CrisisSummaryTableCard";
import { CrisisVehiclesTable } from "@/ui/features/stress-test/crisis/CrisisVehiclesTable";
import {
  type SensitivitySortKey,
  type StressBucketFilter,
  type StressSourceFilter,
  filterAndSortSensitivityVehicles,
  getStressTestErrorMessage,
} from "@/ui/features/stress-test/stress-test.helpers";

export interface CrisisReplayTabPanelProps {
  readonly crisisReplay: StressTestCrisisReplayResultDto;
  readonly episodes: readonly StressTestEpisodeDto[];
  readonly runway: StressTestRunwayDto;
  readonly catalogOptions?: ListCatalogOptionsResponseDto | undefined;
  readonly selectedCrisisId: string | undefined;
  readonly excludedZeroValueVehiclesCount: number;
  readonly onSelectCrisis: (episodeId: string | undefined) => void;
  readonly onAddCustomCrisis: () => void;
  readonly onEditCustomCrisis: (episode: StressTestEpisodeDto) => void;
  readonly onConfigureVehicle: (vehicle: StressTestVehicleImpactDto) => void;
}

export function CrisisReplayTabPanel({
  crisisReplay,
  episodes,
  runway,
  catalogOptions,
  selectedCrisisId,
  excludedZeroValueVehiclesCount,
  onSelectCrisis,
  onAddCustomCrisis,
  onEditCustomCrisis,
  onConfigureVehicle,
}: CrisisReplayTabPanelProps) {
  const [bucketFilter, setBucketFilter] = useState<StressBucketFilter>("all");
  const [sourceFilter, setSourceFilter] = useState<StressSourceFilter>("all");
  const [sortBy, setSortBy] = useState<SensitivitySortKey>("loss_desc");

  const deleteCustomCrisis = useDeleteCustomStressCrisis({
    onBeforeInvalidate: (deletedId) => {
      if (
        selectedCrisisId === deletedId ||
        crisisReplay.activeEpisode.id === deletedId
      ) {
        onSelectCrisis(undefined);
      }
    },
  });

  const filteredVehicles = useMemo(
    () =>
      filterAndSortSensitivityVehicles(crisisReplay.vehicles, {
        bucketFilter,
        sourceFilter,
        sortBy,
      }),
    [crisisReplay.vehicles, bucketFilter, sourceFilter, sortBy],
  );

  const hasUnassignedVehicles = crisisReplay.vehicles.some(
    (vehicle) => vehicle.bucketKey === null,
  );

  function handleEditById(episodeId: string) {
    const episode = episodes.find((item) => item.id === episodeId);
    if (episode !== undefined) {
      onEditCustomCrisis(episode);
    }
  }

  async function handleDeleteCustomCrisis(episodeId: string) {
    try {
      await deleteCustomCrisis.mutateAsync(episodeId);
      toast.success("Episodio personalizado eliminado.");
    } catch (error) {
      toast.error(
        getStressTestErrorMessage(
          error,
          "No se pudo eliminar el episodio personalizado.",
        ),
      );
    }
  }

  function resetFilters() {
    setBucketFilter("all");
    setSourceFilter("all");
  }

  return (
    <div className="space-y-6">
      <CrisisSelectorCard
        episodes={episodes}
        activeEpisodeId={crisisReplay.activeEpisode.id}
        onSelectCrisis={(episodeId) => onSelectCrisis(episodeId)}
        onAddCustomCrisis={onAddCustomCrisis}
      />

      <CrisisKpiRow crisisReplay={crisisReplay} runway={runway} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <CrisisComparisonChartCard crisisReplay={crisisReplay} />
        <CrisisSummaryTableCard
          summaries={crisisReplay.episodeSummaries}
          activeEpisodeId={crisisReplay.activeEpisode.id}
          analyzedPortfolioCents={crisisReplay.analyzedPortfolioCents}
          isDeletingCrisis={deleteCustomCrisis.isPending}
          onSelectCrisis={(episodeId) => onSelectCrisis(episodeId)}
          onEditCustomCrisis={handleEditById}
          onDeleteCustomCrisis={handleDeleteCustomCrisis}
        />
      </div>

      <CrisisVehiclesTable
        crisisReplay={crisisReplay}
        filteredVehicles={filteredVehicles}
        catalogOptions={catalogOptions}
        hasUnassignedVehicles={hasUnassignedVehicles}
        bucketFilter={bucketFilter}
        sourceFilter={sourceFilter}
        sortBy={sortBy}
        excludedZeroValueVehiclesCount={excludedZeroValueVehiclesCount}
        onBucketFilterChange={setBucketFilter}
        onSourceFilterChange={setSourceFilter}
        onSortByChange={setSortBy}
        onResetFilters={resetFilters}
        onConfigureVehicle={onConfigureVehicle}
      />
    </div>
  );
}
