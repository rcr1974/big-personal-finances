import { useState } from "react";
import type {
  BucketRowDto,
  UnassignedBucketSummaryDto,
} from "@/shared/contracts/buckets.contract";
import type { ListCatalogOptionsResponseDto } from "@/shared/contracts/catalog-options.contract";
import { formatCentsToEur, formatKidHundredths } from "@/shared/formatters";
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
import {
  BucketStatusRow,
  UnassignedBucketRow,
} from "@/ui/features/buckets/BucketsStatusRows";
import { cn } from "@/ui/lib/utils";

export interface BucketsStatusTableProps {
  buckets: readonly BucketRowDto[];
  unassigned: UnassignedBucketSummaryDto;
  catalogOptions?: ListCatalogOptionsResponseDto | undefined;
  totalPositiveAssetsCents: number;
  weightedKidHundredths: number | null;
  rebalanceRequiredCount: number;
  isLoading?: boolean;
}

export function BucketsStatusTable({
  buckets,
  unassigned,
  catalogOptions,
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
          {buckets.map((bucket) => (
            <BucketStatusRow
              key={bucket.bucketKey}
              bucket={bucket}
              catalogOptions={catalogOptions}
              isExpanded={expandedKeys.has(bucket.bucketKey)}
              onToggle={() => toggleRow(bucket.bucketKey)}
            />
          ))}

          {showUnassigned && (
            <UnassignedBucketRow
              unassigned={unassigned}
              catalogOptions={catalogOptions}
              isExpanded={expandedKeys.has("unassigned")}
              onToggle={() => toggleRow("unassigned")}
            />
          )}
        </DataTableBody>

        <DataTableFooter>
          <DataTableRow hoverable={false}>
            <DataTableCell className="py-3.5 font-semibold">
              Total patrimonio
            </DataTableCell>
            <DataTableCell
              align="right"
              className="whitespace-nowrap py-3.5 font-semibold tabular-nums"
            >
              {formatCentsToEur(totalPositiveAssetsCents)}
            </DataTableCell>
            <DataTableCell
              align="right"
              className="whitespace-nowrap py-3.5 font-semibold tabular-nums"
            >
              {totalPositiveAssetsCents > 0 ? "100,00%" : "0,00%"}
            </DataTableCell>
            <DataTableCell
              align="right"
              className="whitespace-nowrap py-3.5 font-semibold tabular-nums"
            >
              {buckets.length > 0 ? "100,00%" : "0,00%"}
            </DataTableCell>
            <DataTableCell align="right" className="py-3.5 text-ink-muted">
              —
            </DataTableCell>
            <DataTableCell
              align="right"
              className={cn(
                "whitespace-nowrap py-3.5",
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
                "whitespace-nowrap py-3.5",
                showUnassigned
                  ? "text-ink-muted"
                  : "font-semibold tabular-nums",
              )}
            >
              {showUnassigned ? "—" : "0,00 €"}
            </DataTableCell>
            <DataTableCell
              align="right"
              className="whitespace-nowrap py-3.5 font-semibold tabular-nums"
            >
              {formatKidHundredths(weightedKidHundredths, { decimals: 2 })}
            </DataTableCell>
            <DataTableCell
              align="right"
              className="whitespace-nowrap py-3.5 text-xs font-medium tabular-nums text-ink-secondary"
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
