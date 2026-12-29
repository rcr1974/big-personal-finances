import type {
  BucketAssetItemDto,
  KidRiskLevel,
} from "@/shared/contracts/buckets.contract";
import type { ListCatalogOptionsResponseDto } from "@/shared/contracts/catalog-options.contract";
import type { PatrimonialBucket } from "@/shared/contracts/enums.contract";
import {
  formatCentsToEur,
  PATRIMONIAL_BUCKET_OPTIONS,
} from "@/shared/formatters";
import { KidRiskSelector } from "@/ui/components/KidRiskSelector";
import { Badge } from "@/ui/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/components/ui/select";
import { formatBucketAssetType } from "@/ui/features/buckets/bucket-styles";
import type { AssetDraft } from "@/ui/features/buckets/useBulkAssignBuckets";
import { cn } from "@/ui/lib/utils";

const UNASSIGNED_BUCKET_VALUE = "__none__";

export interface BulkAssignAssetCardProps {
  asset: BucketAssetItemDto;
  catalogOptions?: ListCatalogOptionsResponseDto | undefined;
  compositeKey: string;
  current: AssetDraft;
  isSubmitting: boolean;
  onChangeBucket: (bucketKey: PatrimonialBucket | null) => void;
  onChangeKid: (kidRiskLevel: KidRiskLevel | null) => void;
}

export function BulkAssignAssetCard({
  asset,
  catalogOptions,
  compositeKey,
  current,
  isSubmitting,
  onChangeBucket,
  onChangeKid,
}: BulkAssignAssetCardProps) {
  const isUnassigned = current.bucketKey === null;

  return (
    <div
      className={cn(
        "space-y-3 rounded-card border p-4 transition-colors",
        isUnassigned
          ? "border-warning/40 bg-warning-soft/20"
          : "border-border bg-surface",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <p className="text-sm font-semibold text-ink-primary">
              {asset.name}
            </p>
            <Badge variant="neutral">
              {formatBucketAssetType(
                asset.assetKind,
                asset.assetType,
                catalogOptions,
              )}
            </Badge>
            {isUnassigned && <Badge variant="warning">Sin asignar</Badge>}
          </div>
          <p className="text-xs text-ink-muted">{asset.institution}</p>
        </div>
        <span className="shrink-0 text-sm font-semibold tabular-nums text-ink-primary">
          {formatCentsToEur(asset.valueCents)}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
        <div className="space-y-1">
          <label
            htmlFor={`assign-bucket-${compositeKey}`}
            className="block text-xs font-medium text-ink-secondary"
          >
            Cubo patrimonial
          </label>
          <Select
            value={current.bucketKey ?? UNASSIGNED_BUCKET_VALUE}
            onValueChange={(value) =>
              onChangeBucket(
                value === UNASSIGNED_BUCKET_VALUE
                  ? null
                  : (value as PatrimonialBucket),
              )
            }
            disabled={isSubmitting}
          >
            <SelectTrigger
              id={`assign-bucket-${compositeKey}`}
              aria-label={`Cubo patrimonial de ${asset.name}`}
            >
              <SelectValue placeholder="Seleccionar cubo..." />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={UNASSIGNED_BUCKET_VALUE}>
                Sin asignar
              </SelectItem>
              {PATRIMONIAL_BUCKET_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1">
          <span className="block text-xs font-medium text-ink-secondary">
            Nivel KID (0–7)
          </span>
          <KidRiskSelector
            size="sm"
            value={current.kidRiskLevel}
            onChange={onChangeKid}
            disabled={isSubmitting}
            ariaLabel={`Nivel KID de ${asset.name}`}
          />
        </div>
      </div>
    </div>
  );
}
