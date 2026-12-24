import type {
  BucketAnnualPerformanceCellDto,
  BucketAnnualPerformanceRowDto,
} from "@/shared/contracts/buckets.contract";
import {
  formatBpsToPercent,
  formatCentsToEur,
  PATRIMONIAL_BUCKET_SHORT_LABELS,
} from "@/shared/formatters";
import {
  DataTable,
  DataTableBody,
  DataTableCard,
  DataTableCell,
  DataTableHead,
  DataTableHeader,
  DataTableRow,
} from "@/ui/components/DataTableCard";
import { Badge } from "@/ui/components/ui/badge";
import { BUCKET_ORDER } from "@/ui/features/buckets/bucket-styles";
import { cn } from "@/ui/lib/utils";

export interface BucketsAnnualPerformanceTableProps {
  rows: readonly BucketAnnualPerformanceRowDto[];
  isLoading?: boolean;
}

function PerformanceCell({
  cell,
  emphasize = false,
}: {
  cell: BucketAnnualPerformanceCellDto;
  emphasize?: boolean;
}) {
  if (cell.returnBps === null) {
    return <span className="text-xs text-ink-muted tabular-nums">N/D</span>;
  }

  const percentToneClass =
    cell.returnBps > 0
      ? "text-positive-text"
      : cell.returnBps < 0
        ? "text-negative"
        : "text-ink-primary";

  return (
    <div className="flex flex-col items-end tabular-nums">
      <span
        className={cn(
          "text-sm",
          emphasize ? "font-semibold" : "font-medium",
          percentToneClass,
        )}
      >
        {formatBpsToPercent(cell.returnBps, { showSign: true, decimals: 2 })}
      </span>
      <span className="text-xs text-ink-muted">
        {formatCentsToEur(cell.gainLossCents, { showSign: true })}
      </span>
    </div>
  );
}

export function BucketsAnnualPerformanceTable({
  rows,
  isLoading = false,
}: BucketsAnnualPerformanceTableProps) {
  const showUnassignedColumn = rows.some(
    (row) =>
      row.byBucket.unassigned.returnBps !== null ||
      row.byBucket.unassigned.endingValueCents > 0 ||
      row.byBucket.unassigned.gainLossCents !== 0,
  );

  return (
    <DataTableCard
      title="Rentabilidad anual por cubo"
      subtitle="Beneficio o pérdida del año en curso (YTD) e histórico anual ajustado por flujos de capital (Modified Dietz)"
      isLoading={isLoading}
      skeletonRows={4}
      skeletonColumns={showUnassignedColumn ? 7 : 6}
    >
      <DataTable>
        <DataTableHeader>
          <DataTableRow hoverable={false}>
            <DataTableHead>Año</DataTableHead>
            {BUCKET_ORDER.map((bucketKey) => (
              <DataTableHead key={bucketKey} align="right">
                {PATRIMONIAL_BUCKET_SHORT_LABELS[bucketKey]}
              </DataTableHead>
            ))}
            {showUnassignedColumn && (
              <DataTableHead align="right">Sin asignar</DataTableHead>
            )}
            <DataTableHead align="right">Total patrimonio</DataTableHead>
          </DataTableRow>
        </DataTableHeader>

        <DataTableBody>
          {rows.map((row) => (
            <DataTableRow key={row.year}>
              <DataTableCell className="py-3.5 whitespace-nowrap">
                <div className="inline-flex items-center gap-2">
                  <span className="font-semibold tabular-nums text-ink-primary">
                    {row.year}
                  </span>
                  {row.isYtd && <Badge variant="brand">YTD</Badge>}
                </div>
              </DataTableCell>

              {BUCKET_ORDER.map((bucketKey) => (
                <DataTableCell
                  key={bucketKey}
                  align="right"
                  className="py-3.5 whitespace-nowrap"
                >
                  <PerformanceCell cell={row.byBucket[bucketKey]} />
                </DataTableCell>
              ))}

              {showUnassignedColumn && (
                <DataTableCell
                  align="right"
                  className="py-3.5 whitespace-nowrap"
                >
                  <PerformanceCell cell={row.byBucket.unassigned} />
                </DataTableCell>
              )}

              <DataTableCell
                align="right"
                className="py-3.5 whitespace-nowrap"
              >
                <PerformanceCell cell={row.total} emphasize={true} />
              </DataTableCell>
            </DataTableRow>
          ))}
        </DataTableBody>
      </DataTable>
    </DataTableCard>
  );
}
