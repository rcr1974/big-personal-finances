import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
} from "lucide-react";
import { Fragment, useState } from "react";
import type {
  BucketAssetItemDto,
  BucketRowDto,
  UnassignedBucketSummaryDto,
} from "@/shared/contracts/buckets.contract";
import {
  formatBpsToPercent,
  formatCentsToEur,
  formatKidHundredths,
} from "@/shared/formatters";
import {
  DataTable,
  DataTableBody,
  DataTableCard,
  DataTableCell,
  DataTableFooter,
  DataTableHead,
  DataTableHeader,
  DataTableRow,
} from "@/ui/components/DataTableCard";
import { Badge } from "@/ui/components/ui/badge";
import {
  BUCKET_COLORS,
  formatBucketAssetType,
} from "@/ui/features/buckets/bucket-styles";
import { cn } from "@/ui/lib/utils";

export interface BucketsStatusTableProps {
  buckets: readonly BucketRowDto[];
  unassigned: UnassignedBucketSummaryDto;
  totalPositiveAssetsCents: number;
  weightedKidHundredths: number | null;
  rebalanceRequiredCount: number;
  isLoading?: boolean;
}

function ExpandedAssetsPanel({
  assets,
  emptyLabel,
}: {
  assets: readonly BucketAssetItemDto[];
  emptyLabel: string;
}) {
  if (assets.length === 0) {
    return (
      <div className="rounded-control border border-border bg-canvas px-4 py-3 text-xs text-ink-muted">
        {emptyLabel}
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-control border border-border bg-surface">
      <ul className="divide-y divide-border">
        {assets.map((asset) => (
          <li
            key={`${asset.assetKind}:${asset.id}`}
            className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-[13px]"
          >
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <span className="font-medium text-ink-primary">{asset.name}</span>
              <Badge variant="neutral">
                {formatBucketAssetType(asset.assetKind, asset.assetType)}
              </Badge>
              {asset.kidRiskLevel !== null ? (
                <Badge variant="brand" className="tabular-nums">
                  KID {asset.kidRiskLevel}
                </Badge>
              ) : (
                <Badge variant="warning">Sin KID</Badge>
              )}
              {asset.isEstimated && (
                <Badge
                  variant="warning"
                  title="Valor estimado por arrastre desde el mes anterior"
                >
                  Est.
                </Badge>
              )}
            </div>

            <div className="flex items-center gap-6 shrink-0 tabular-nums">
              <span className="font-semibold text-ink-primary">
                {formatCentsToEur(asset.valueCents)}
              </span>
              <span className="w-16 text-right text-ink-secondary">
                {formatBpsToPercent(asset.shareBps, { decimals: 2 })}
              </span>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function BucketsStatusTable({
  buckets,
  unassigned,
  totalPositiveAssetsCents,
  weightedKidHundredths,
  rebalanceRequiredCount,
  isLoading = false,
}: BucketsStatusTableProps) {
  const [expandedKeys, setExpandedKeys] = useState<ReadonlySet<string>>(
    () => new Set<string>(),
  );

  function toggleRow(key: string) {
    setExpandedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  }

  const showUnassigned = unassigned.assetsCount > 0;

  return (
    <DataTableCard
      title="Estado de los cubos patrimoniales"
      subtitle="Haz clic en un cubo para ver las cuentas y vehículos asignados"
      isLoading={isLoading}
      skeletonRows={5}
      skeletonColumns={9}
    >
      <DataTable>
        <DataTableHeader>
          <DataTableRow hoverable={false}>
            <DataTableHead>Cubo</DataTableHead>
            <DataTableHead align="right">Valor real</DataTableHead>
            <DataTableHead align="right">% real</DataTableHead>
            <DataTableHead align="right">Objetivo</DataTableHead>
            <DataTableHead align="right">Tolerancia</DataTableHead>
            <DataTableHead align="right">Desviación</DataTableHead>
            <DataTableHead align="right">Ajuste sugerido</DataTableHead>
            <DataTableHead align="right">KID medio</DataTableHead>
            <DataTableHead align="right">Estado</DataTableHead>
          </DataTableRow>
        </DataTableHeader>

        <DataTableBody>
          {buckets.map((bucket) => {
            const isExpanded = expandedKeys.has(bucket.bucketKey);
            const isRebalance = bucket.status === "rebalance_required";
            const adjustmentClass =
              bucket.suggestedAdjustmentCents > 0
                ? "text-positive-text font-medium"
                : "text-ink-secondary";

            return (
              <Fragment key={bucket.bucketKey}>
                <DataTableRow>
                  <DataTableCell className="py-3.5">
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      onClick={() => toggleRow(bucket.bucketKey)}
                      className="flex w-full cursor-pointer items-center gap-2 text-left font-medium text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40 rounded-sm"
                    >
                      {isExpanded ? (
                        <ChevronDown className="h-4 w-4 shrink-0 text-ink-muted" />
                      ) : (
                        <ChevronRight className="h-4 w-4 shrink-0 text-ink-muted" />
                      )}
                      <span
                        aria-hidden="true"
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{
                          backgroundColor: BUCKET_COLORS[bucket.bucketKey],
                        }}
                      />
                      <span className="truncate">{bucket.label}</span>
                    </button>
                  </DataTableCell>

                  <DataTableCell
                    align="right"
                    className="py-3.5 font-semibold tabular-nums whitespace-nowrap"
                  >
                    {formatCentsToEur(bucket.actualValueCents)}
                  </DataTableCell>

                  <DataTableCell
                    align="right"
                    className="py-3.5 tabular-nums whitespace-nowrap text-ink-secondary"
                  >
                    {formatBpsToPercent(bucket.actualBps, { decimals: 2 })}
                  </DataTableCell>

                  <DataTableCell
                    align="right"
                    className="py-3.5 tabular-nums whitespace-nowrap text-ink-secondary"
                  >
                    {formatBpsToPercent(bucket.targetBps, { decimals: 2 })}
                  </DataTableCell>

                  <DataTableCell
                    align="right"
                    className="py-3.5 tabular-nums whitespace-nowrap text-ink-muted"
                  >
                    ±{formatBpsToPercent(bucket.toleranceBps, { decimals: 2 })}
                  </DataTableCell>

                  <DataTableCell
                    align="right"
                    className={cn(
                      "py-3.5 font-medium tabular-nums whitespace-nowrap",
                      isRebalance ? "text-warning-text" : "text-ink-secondary",
                    )}
                  >
                    {formatBpsToPercent(bucket.deviationBps, {
                      showSign: true,
                      decimals: 2,
                    })}
                  </DataTableCell>

                  <DataTableCell
                    align="right"
                    className={cn(
                      "py-3.5 tabular-nums whitespace-nowrap",
                      adjustmentClass,
                    )}
                  >
                    {formatCentsToEur(bucket.suggestedAdjustmentCents, {
                      showSign: true,
                    })}
                  </DataTableCell>

                  <DataTableCell
                    align="right"
                    className="py-3.5 tabular-nums whitespace-nowrap text-ink-secondary"
                  >
                    {formatKidHundredths(bucket.weightedKidHundredths, {
                      decimals: 1,
                    })}
                  </DataTableCell>

                  <DataTableCell align="right" className="py-3.5 whitespace-nowrap">
                    {isRebalance ? (
                      <Badge variant="warning" className="gap-1">
                        <AlertTriangle className="h-3 w-3" />
                        Rebalancear
                      </Badge>
                    ) : (
                      <Badge variant="positive" className="gap-1">
                        <CheckCircle2 className="h-3 w-3" />
                        En rango
                      </Badge>
                    )}
                  </DataTableCell>
                </DataTableRow>

                {isExpanded && (
                  <DataTableRow
                    hoverable={false}
                    className="bg-surface-subtle/30"
                  >
                    <DataTableCell colSpan={9} className="px-6 py-3">
                      <ExpandedAssetsPanel
                        assets={bucket.assets}
                        emptyLabel="No hay cuentas ni vehículos positivos asignados a este cubo."
                      />
                    </DataTableCell>
                  </DataTableRow>
                )}
              </Fragment>
            );
          })}

          {showUnassigned && (
            <Fragment>
              <DataTableRow className="bg-warning-soft/30">
                <DataTableCell className="py-3.5">
                  <button
                    type="button"
                    aria-expanded={expandedKeys.has("unassigned")}
                    onClick={() => toggleRow("unassigned")}
                    className="flex w-full cursor-pointer items-center gap-2 text-left font-medium text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40 rounded-sm"
                  >
                    {expandedKeys.has("unassigned") ? (
                      <ChevronDown className="h-4 w-4 shrink-0 text-ink-muted" />
                    ) : (
                      <ChevronRight className="h-4 w-4 shrink-0 text-ink-muted" />
                    )}
                    <span
                      aria-hidden="true"
                      className="h-2.5 w-2.5 shrink-0 rounded-full bg-border-strong"
                    />
                    <span>
                      Sin asignar ({unassigned.assetsCount}{" "}
                      {unassigned.assetsCount === 1 ? "activo" : "activos"})
                    </span>
                  </button>
                </DataTableCell>

                <DataTableCell
                  align="right"
                  className="py-3.5 font-semibold tabular-nums whitespace-nowrap"
                >
                  {formatCentsToEur(unassigned.valueCents)}
                </DataTableCell>

                <DataTableCell
                  align="right"
                  className="py-3.5 tabular-nums whitespace-nowrap text-ink-secondary"
                >
                  {formatBpsToPercent(unassigned.shareBps, { decimals: 2 })}
                </DataTableCell>

                <DataTableCell align="right" className="py-3.5 text-ink-muted">
                  —
                </DataTableCell>
                <DataTableCell align="right" className="py-3.5 text-ink-muted">
                  —
                </DataTableCell>
                <DataTableCell align="right" className="py-3.5 text-ink-muted">
                  —
                </DataTableCell>
                <DataTableCell align="right" className="py-3.5 text-ink-muted">
                  —
                </DataTableCell>
                <DataTableCell align="right" className="py-3.5 text-ink-muted">
                  —
                </DataTableCell>
                <DataTableCell align="right" className="py-3.5 whitespace-nowrap">
                  <Badge variant="warning">Pendiente</Badge>
                </DataTableCell>
              </DataTableRow>

              {expandedKeys.has("unassigned") && (
                <DataTableRow
                  hoverable={false}
                  className="bg-surface-subtle/30"
                >
                  <DataTableCell colSpan={9} className="px-6 py-3">
                    <ExpandedAssetsPanel
                      assets={unassigned.assets}
                      emptyLabel="No hay activos sin asignar."
                    />
                  </DataTableCell>
                </DataTableRow>
              )}
            </Fragment>
          )}
        </DataTableBody>

        <DataTableFooter>
          <DataTableRow hoverable={false}>
            <DataTableCell className="py-3.5 font-semibold">
              Total patrimonio
            </DataTableCell>
            <DataTableCell
              align="right"
              className="py-3.5 font-semibold tabular-nums whitespace-nowrap"
            >
              {formatCentsToEur(totalPositiveAssetsCents)}
            </DataTableCell>
            <DataTableCell
              align="right"
              className="py-3.5 font-semibold tabular-nums whitespace-nowrap"
            >
              {totalPositiveAssetsCents > 0 ? "100,00%" : "0,00%"}
            </DataTableCell>
            <DataTableCell
              align="right"
              className="py-3.5 font-semibold tabular-nums whitespace-nowrap"
            >
              {buckets.length > 0 ? "100,00%" : "0,00%"}
            </DataTableCell>
            <DataTableCell align="right" className="py-3.5 text-ink-muted">
              —
            </DataTableCell>
            <DataTableCell
              align="right"
              className={cn(
                "py-3.5 whitespace-nowrap",
                showUnassigned
                  ? "text-ink-muted"
                  : "font-semibold tabular-nums",
              )}
            >
              {showUnassigned ? "—" : "0,00%"}
            </DataTableCell>
            <DataTableCell
              align="right"
              className={cn(
                "py-3.5 whitespace-nowrap",
                showUnassigned
                  ? "text-ink-muted"
                  : "font-semibold tabular-nums",
              )}
            >
              {showUnassigned ? "—" : "0,00 €"}
            </DataTableCell>
            <DataTableCell
              align="right"
              className="py-3.5 font-semibold tabular-nums whitespace-nowrap"
            >
              {formatKidHundredths(weightedKidHundredths, { decimals: 2 })}
            </DataTableCell>
            <DataTableCell
              align="right"
              className="py-3.5 text-xs font-medium text-ink-secondary whitespace-nowrap tabular-nums"
            >
              {rebalanceRequiredCount > 0
                ? `${rebalanceRequiredCount} en alerta`
                : "Todo en rango"}
            </DataTableCell>
          </DataTableRow>
        </DataTableFooter>
      </DataTable>
    </DataTableCard>
  );
}
