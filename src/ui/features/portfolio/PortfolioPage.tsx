import { Plus } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import type { ListCatalogOptionsResponseDto } from "@/shared/contracts/catalog-options.contract";
import type { VehicleType } from "@/shared/contracts/enums.contract";
import type { ChartRange } from "@/shared/contracts/monthly-flows.contract";
import type { GetPortfolioOverviewResponseDto } from "@/shared/contracts/portfolio.contract";
import {
  formatCentsToEur,
  formatRatioToPercent,
  formatYearMonthLong,
} from "@/shared/formatters";
import { useCatalogOptions } from "@/ui/api/catalog-options.api";
import { usePortfolioOverview } from "@/ui/api/portfolio.api";
import { ConfirmDialog } from "@/ui/components/ConfirmDialog";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { KpiCard } from "@/ui/components/KpiCard";
import { PercentBadge } from "@/ui/components/PercentBadge";
import { SectionHelpLink } from "@/ui/components/SectionHelpLink";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import { ArchivedDuplicateConfirmDialog } from "@/ui/features/portfolio/ArchivedDuplicateConfirmDialog";
import { PortfolioEvolutionChart } from "@/ui/features/portfolio/PortfolioEvolutionChart";
import { PortfolioFiltersBar } from "@/ui/features/portfolio/PortfolioFiltersBar";
import { PortfolioPositionsTable } from "@/ui/features/portfolio/PortfolioPositionsTable";
import { usePortfolioActions } from "@/ui/features/portfolio/usePortfolioActions";
import {
  extractAvailableInstitutions,
  filterPortfolioPositions,
  getGainBadgeVariant,
  getGainTone,
  getPortfolioErrorMessage,
} from "@/ui/features/portfolio/utils";
import { ValuationDrawer } from "@/ui/features/portfolio/ValuationDrawer";
import { VehicleDrawer } from "@/ui/features/portfolio/VehicleDrawer";

const SEARCH_DEBOUNCE_MS = 250;

function PortfolioKpiRow({
  overview,
  isLoading,
}: {
  overview: GetPortfolioOverviewResponseDto | undefined;
  isLoading: boolean;
}) {
  const kpis = overview?.kpis;
  const gainLossCents = kpis?.gainLossCents ?? 0;
  const gainPercentLabel =
    kpis !== undefined && kpis.gainLossRatio !== null
      ? formatRatioToPercent(kpis.gainLossRatio, { showSign: true })
      : "—";

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
      <KpiCard
        title="Valor actual de cartera"
        value={formatCentsToEur(kpis?.totalValueCents ?? 0)}
        subtitle={
          overview !== undefined
            ? `A fecha de ${formatYearMonthLong(overview.asOfMonth)}`
            : undefined
        }
        badge={
          kpis?.hasEstimatedPositions === true ? (
            <Badge variant="warning">Estimado</Badge>
          ) : undefined
        }
        isLoading={isLoading}
      />

      <KpiCard
        title="Aportado neto"
        value={formatCentsToEur(kpis?.netContributedCents ?? 0)}
        subtitle="Capital invertido acumulado (traspasos neutros)"
        isLoading={isLoading}
      />

      <KpiCard
        title="Ganancia / Rentabilidad"
        value={formatCentsToEur(gainLossCents, { showSign: true })}
        tone={getGainTone(gainLossCents)}
        badge={
          <PercentBadge variant={getGainBadgeVariant(gainLossCents)}>
            {gainPercentLabel}
          </PercentBadge>
        }
        subtitle="Plusvalía o minusvalía sobre capital aportado"
        isLoading={isLoading}
      />
    </div>
  );
}

function PortfolioDialogsHost({
  actions,
  asOfMonth,
  catalogOptions,
}: {
  actions: ReturnType<typeof usePortfolioActions>;
  asOfMonth: string | undefined;
  catalogOptions: ListCatalogOptionsResponseDto | undefined;
}) {
  return (
    <>
      <ValuationDrawer
        open={actions.valuationTarget !== null}
        onOpenChange={actions.handleValuationDrawerOpenChange}
        vehicle={actions.valuationTarget?.vehicle ?? null}
        {...(actions.valuationTarget !== null
          ? {
              netContributedCents: actions.valuationTarget.netContributedCents,
              currentValueCents: actions.valuationTarget.currentValueCents,
            }
          : {})}
        {...(asOfMonth !== undefined ? { defaultYearMonth: asOfMonth } : {})}
        onSubmit={actions.handleValuationSubmit}
        isSubmitting={actions.isValuationSubmitting}
        submitError={actions.valuationError}
      />

      <VehicleDrawer
        open={actions.vehicleDrawerOpen}
        onOpenChange={actions.handleVehicleDrawerOpenChange}
        vehicle={actions.editingVehicle}
        catalogOptions={catalogOptions}
        onSubmit={actions.handleVehicleSubmit}
        isSubmitting={actions.isVehicleSubmitting}
        submitError={actions.vehicleDrawerError}
      />

      <ArchivedDuplicateConfirmDialog
        prompt={actions.archivedDuplicatePrompt}
        isLoading={actions.isVehicleSubmitting}
        onCancel={actions.clearArchivedDuplicatePrompt}
        onConfirm={actions.handleConfirmArchivedDuplicate}
      />

      <ConfirmDialog
        open={actions.archiveTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            actions.setArchiveTarget(null);
          }
        }}
        title={
          actions.archiveTarget !== null
            ? `¿Archivar «${actions.archiveTarget.name}»?`
            : "Archivar vehículo"
        }
        description="El vehículo dejará de mostrarse en el catálogo activo y podrás reactivarlo más adelante. Para archivarlo su valor actual debe ser 0,00 €."
        confirmLabel="Archivar vehículo"
        isLoading={actions.isArchiving}
        onConfirm={actions.handleConfirmArchive}
      />

      <ConfirmDialog
        open={actions.deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            actions.setDeleteTarget(null);
          }
        }}
        title={
          actions.deleteTarget !== null
            ? `¿Eliminar «${actions.deleteTarget.name}»?`
            : "Eliminar vehículo"
        }
        description="Esta acción eliminará el vehículo de forma permanente y no se puede deshacer."
        confirmLabel="Eliminar vehículo"
        variant="destructive"
        isLoading={actions.isDeleting}
        onConfirm={actions.handleConfirmDelete}
      />
    </>
  );
}

export function PortfolioPage() {
  const navigate = useNavigate();

  const [range, setRange] = useState<ChartRange>("1y");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedType, setSelectedType] = useState<VehicleType | undefined>(
    undefined,
  );
  const [selectedInstitution, setSelectedInstitution] = useState<
    string | undefined
  >(undefined);
  const [includeArchived, setIncludeArchived] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const overviewQuery = usePortfolioOverview({ range, includeArchived });
  const catalogQuery = useCatalogOptions();
  const actions = usePortfolioActions();

  const overview = overviewQuery.data;
  const allPositions = useMemo(
    () => overview?.positions ?? [],
    [overview?.positions],
  );
  const presentVehicleTypes = useMemo(
    () => allPositions.map((position) => position.vehicle.type),
    [allPositions],
  );
  const availableInstitutions = useMemo(
    () => extractAvailableInstitutions(allPositions),
    [allPositions],
  );
  const filteredPositions = useMemo(
    () =>
      filterPortfolioPositions(allPositions, {
        search: debouncedSearch,
        type: selectedType,
        institution: selectedInstitution,
      }),
    [allPositions, debouncedSearch, selectedType, selectedInstitution],
  );

  const activeCount = allPositions.filter(
    (pos) => pos.vehicle.archivedAt === null,
  ).length;
  const hasActiveFilters =
    debouncedSearch.length > 0 ||
    selectedType !== undefined ||
    selectedInstitution !== undefined;

  function handleClearFilters() {
    setSearchInput("");
    setDebouncedSearch("");
    setSelectedType(undefined);
    setSelectedInstitution(undefined);
  }

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-2xl font-semibold tracking-tight text-ink-primary">
              Cartera de Inversiones
            </h1>
            <SectionHelpLink sectionId="portfolio" />
          </div>
          <p className="text-[13px] text-ink-secondary">
            Fondos indexados, ETFs, acciones y planes de pensiones consolidados.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" onClick={actions.handleOpenCreate}>
            <Plus className="h-4 w-4" />
            Nuevo vehículo
          </Button>
        </div>
      </header>

      {overviewQuery.isError ? (
        <InlineBanner
          variant="error"
          title="No se pudo cargar la cartera de inversiones"
          message={getPortfolioErrorMessage(
            overviewQuery.error,
            "No se pudo conectar con el servidor local.",
          )}
          onRetry={() => {
            void overviewQuery.refetch();
          }}
        />
      ) : (
        <>
          <PortfolioKpiRow
            overview={overview}
            isLoading={overviewQuery.isLoading}
          />

          <PortfolioEvolutionChart
            points={overview?.portfolioHistory ?? []}
            range={range}
            onRangeChange={setRange}
            isLoading={overviewQuery.isLoading}
          />

          <div className="space-y-4">
            <PortfolioFiltersBar
              searchInput={searchInput}
              onSearchChange={setSearchInput}
              selectedType={selectedType}
              onTypeChange={setSelectedType}
              catalogOptions={catalogQuery.data}
              presentVehicleTypes={presentVehicleTypes}
              selectedInstitution={selectedInstitution}
              onInstitutionChange={setSelectedInstitution}
              availableInstitutions={availableInstitutions}
              includeArchived={includeArchived}
              onIncludeArchivedChange={setIncludeArchived}
            />

            {actions.actionError !== null && (
              <InlineBanner
                variant="error"
                title="Acción no permitida"
                message={actions.actionError}
              />
            )}

            <PortfolioPositionsTable
              positions={filteredPositions}
              catalogOptions={catalogQuery.data}
              totalPositionsCount={allPositions.length}
              activeCount={activeCount}
              totalValueCents={overview?.kpis.totalValueCents ?? 0}
              includeArchived={includeArchived}
              hasActiveFilters={hasActiveFilters}
              isLoading={overviewQuery.isLoading}
              isUnarchiving={actions.isUnarchiving}
              onClearFilters={handleClearFilters}
              onOpenCreate={actions.handleOpenCreate}
              onNavigateToDetail={(vehicleId) => {
                void navigate(`/portfolio/${vehicleId}`);
              }}
              onOpenValuation={actions.handleOpenValuation}
              onOpenEdit={actions.handleOpenEdit}
              onUnarchive={(vehicle) => {
                void actions.handleUnarchive(vehicle);
              }}
              onRequestArchive={(vehicle) => {
                actions.setActionError(null);
                actions.setArchiveTarget(vehicle);
              }}
              onRequestDelete={(vehicle) => {
                actions.setActionError(null);
                actions.setDeleteTarget(vehicle);
              }}
            />
          </div>
        </>
      )}

      <PortfolioDialogsHost
        actions={actions}
        asOfMonth={overview?.asOfMonth}
        catalogOptions={catalogQuery.data}
      />
    </section>
  );
}
