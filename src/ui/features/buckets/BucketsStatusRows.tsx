import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
} from "lucide-react";
import { Fragment } from "react";
import type {
  BucketAssetItemDto,
  BucketRowDto,
  UnassignedBucketSummaryDto,
} from "@/shared/contracts/buckets.contract";
import type { ListCatalogOptionsResponseDto } from "@/shared/contracts/catalog-options.contract";
import {
  formatBpsToPercent,
  formatCentsToEur,
  formatKidHundredths,
} from "@/shared/formatters";
import { DataTableCell, DataTableRow } from "@/ui/components/DataTableCard";
import { Badge } from "@/ui/components/ui/badge";
import {
  BUCKET_COLORS,
  formatBucketAssetType,
} from "@/ui/features/buckets/bucket-styles";
import { cn } from "@/ui/lib/utils";

function ExpandedAssetsPanel({
  assets,
  catalogOptions,
  emptyLabel,
}: {
  assets: readonly BucketAssetItemDto[];
  catalogOptions?: ListCatalogOptionsResponseDto | undefined;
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
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <span className="font-medium text-ink-primary">{asset.name}</span>
              <Badge variant="neutral">
                {formatBucketAssetType(
                  asset.assetKind,
                  asset.assetType,
                  catalogOptions,
                )}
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

            <div className="flex shrink-0 items-center gap-6 tabular-nums">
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

export function BucketStatusRow({
  bucket,
  catalogOptions,
  isExpanded,
  onToggle,
}: {
  bucket: BucketRowDto;
  catalogOptions?: ListCatalogOptionsResponseDto | undefined;
  isExpanded: boolean;
  onToggle: () => void;
}) {
  const isRebalance = bucket.status === "rebalance_required";
  const adjustmentClass =
    bucket.suggestedAdjustmentCents > 0
      ? "text-positive-text font-medium"
      : "text-ink-secondary";

  return (
    <Fragment>
      <DataTableRow>
        <DataTableCell className="py-3.5">
          <button
            type="button"
            aria-expanded={isExpanded}
            onClick={onToggle}
            className="flex w-full cursor-pointer items-center gap-2 rounded-sm text-left font-medium text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40"
          >
            {isExpanded ? (
              <ChevronDown className="h-4 w-4 shrink-0 text-ink-muted" />
            ) : (
              <ChevronRight className="h-4 w-4 shrink-0 text-ink-muted" />
            )}
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: BUCKET_COLORS[bucket.bucketKey] }}
            />
            <span className="truncate">{bucket.label}</span>
          </button>
        </DataTableCell>

        <DataTableCell
          align="right"
          className="whitespace-nowrap py-3.5 font-semibold tabular-nums"
        >
          {formatCentsToEur(bucket.actualValueCents)}
        </DataTableCell>

        <DataTableCell
          align="right"
          className="whitespace-nowrap py-3.5 tabular-nums text-ink-secondary"
        >
          {formatBpsToPercent(bucket.actualBps, { decimals: 2 })}
        </DataTableCell>

        <DataTableCell
          align="right"
          className="whitespace-nowrap py-3.5 tabular-nums text-ink-secondary"
        >
          {formatBpsToPercent(bucket.targetBps, { decimals: 2 })}
        </DataTableCell>

        <DataTableCell
          align="right"
          className="whitespace-nowrap py-3.5 tabular-nums text-ink-muted"
        >
          ±{formatBpsToPercent(bucket.toleranceBps, { decimals: 2 })}
        </DataTableCell>

        <DataTableCell
          align="right"
          className={cn(
            "whitespace-nowrap py-3.5 font-medium tabular-nums",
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
            "whitespace-nowrap py-3.5 tabular-nums",
            adjustmentClass,
          )}
        >
          {formatCentsToEur(bucket.suggestedAdjustmentCents, {
            showSign: true,
          })}
        </DataTableCell>

        <DataTableCell
          align="right"
          className="whitespace-nowrap py-3.5 tabular-nums text-ink-secondary"
        >
          {formatKidHundredths(bucket.weightedKidHundredths, { decimals: 1 })}
        </DataTableCell>

        <DataTableCell align="right" className="whitespace-nowrap py-3.5">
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
        <DataTableRow hoverable={false} className="bg-surface-subtle/30">
          <DataTableCell colSpan={9} className="px-6 py-3">
            <ExpandedAssetsPanel
              assets={bucket.assets}
              catalogOptions={catalogOptions}
              emptyLabel="No hay cuentas ni vehículos positivos asignados a este cubo."
            />
          </DataTableCell>
        </DataTableRow>
      )}
    </Fragment>
  );
}

export function UnassignedBucketRow({
  unassigned,
  catalogOptions,
  isExpanded,
  onToggle,
}: {
  unassigned: UnassignedBucketSummaryDto;
  catalogOptions?: ListCatalogOptionsResponseDto | undefined;
  isExpanded: boolean;
  onToggle: () => void;
}) {
  return (
    <Fragment>
      <DataTableRow className="bg-warning-soft/30">
        <DataTableCell className="py-3.5">
          <button
            type="button"
            aria-expanded={isExpanded}
            onClick={onToggle}
            className="flex w-full cursor-pointer items-center gap-2 rounded-sm text-left font-medium text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40"
          >
            {isExpanded ? (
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
          className="whitespace-nowrap py-3.5 font-semibold tabular-nums"
        >
          {formatCentsToEur(unassigned.valueCents)}
        </DataTableCell>

        <DataTableCell
          align="right"
          className="whitespace-nowrap py-3.5 tabular-nums text-ink-secondary"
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
        <DataTableCell align="right" className="whitespace-nowrap py-3.5">
          <Badge variant="warning">Pendiente</Badge>
        </DataTableCell>
      </DataTableRow>

      {isExpanded && (
        <DataTableRow hoverable={false} className="bg-surface-subtle/30">
          <DataTableCell colSpan={9} className="px-6 py-3">
            <ExpandedAssetsPanel
              assets={unassigned.assets}
              catalogOptions={catalogOptions}
              emptyLabel="No hay activos sin asignar."
            />
          </DataTableCell>
        </DataTableRow>
      )}
    </Fragment>
  );
}
