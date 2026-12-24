import { Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  type BucketAssetItemDto,
  type BulkAssignBucketItem,
  type BulkAssignBucketsInput,
  BulkAssignBucketsInputSchema,
  type KidRiskLevel,
} from "@/shared/contracts/buckets.contract";
import type { PatrimonialBucket } from "@/shared/contracts/enums.contract";
import {
  formatCentsToEur,
  PATRIMONIAL_BUCKET_OPTIONS,
} from "@/shared/formatters";
import { DrawerShell } from "@/ui/components/DrawerShell";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { KidRiskSelector } from "@/ui/components/KidRiskSelector";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import { Input } from "@/ui/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/components/ui/select";
import { formatBucketAssetType } from "@/ui/features/buckets/bucket-styles";
import { cn } from "@/ui/lib/utils";

export type BulkAssignFilter = "all" | "unassigned" | "accounts" | "vehicles";

interface AssetDraft {
  readonly bucketKey: PatrimonialBucket | null;
  readonly kidRiskLevel: KidRiskLevel | null;
}

type AssetDraftMap = Record<string, AssetDraft>;

const UNASSIGNED_BUCKET_VALUE = "__none__";
const FORM_ID = "bulk-assign-buckets-form";

function getAssetCompositeKey(asset: {
  assetKind: "account" | "vehicle";
  id: string;
}): string {
  return `${asset.assetKind}:${asset.id}`;
}

function buildInitialDraft(
  assets: readonly BucketAssetItemDto[],
): AssetDraftMap {
  const map: AssetDraftMap = {};
  for (const asset of assets) {
    map[getAssetCompositeKey(asset)] = {
      bucketKey: asset.bucketKey,
      kidRiskLevel: asset.kidRiskLevel,
    };
  }
  return map;
}

export interface BulkAssignBucketsDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  assets: readonly BucketAssetItemDto[];
  initialFilter?: BulkAssignFilter;
  onSubmit: (input: BulkAssignBucketsInput) => Promise<void> | void;
  isSubmitting?: boolean;
  submitError?: string | null;
}

export function BulkAssignBucketsDrawer({
  open,
  onOpenChange,
  assets,
  initialFilter = "all",
  onSubmit,
  isSubmitting = false,
  submitError = null,
}: BulkAssignBucketsDrawerProps) {
  const [filter, setFilter] = useState<BulkAssignFilter>(initialFilter);
  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState<AssetDraftMap>(() =>
    buildInitialDraft(assets),
  );
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setDraft(buildInitialDraft(assets));
      setFilter(initialFilter);
      setSearch("");
      setFormError(null);
    }
  }, [open, assets, initialFilter]);

  const counts = useMemo(() => {
    let unassigned = 0;
    let accounts = 0;
    let vehicles = 0;
    for (const asset of assets) {
      if (asset.bucketKey === null) {
        unassigned += 1;
      }
      if (asset.assetKind === "account") {
        accounts += 1;
      } else {
        vehicles += 1;
      }
    }
    return {
      all: assets.length,
      unassigned,
      accounts,
      vehicles,
    };
  }, [assets]);

  const filteredAssets = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return assets.filter((asset) => {
      const current = draft[getAssetCompositeKey(asset)];
      if (
        filter === "unassigned" &&
        asset.bucketKey !== null &&
        current?.bucketKey !== null
      ) {
        return false;
      }
      if (filter === "accounts" && asset.assetKind !== "account") {
        return false;
      }
      if (filter === "vehicles" && asset.assetKind !== "vehicle") {
        return false;
      }
      if (needle.length > 0) {
        const matchesName = asset.name.toLowerCase().includes(needle);
        const matchesInstitution = asset.institution
          .toLowerCase()
          .includes(needle);
        if (!matchesName && !matchesInstitution) {
          return false;
        }
      }
      return true;
    });
  }, [assets, draft, filter, search]);

  const pendingAssignments = useMemo<BulkAssignBucketItem[]>(() => {
    const changes: BulkAssignBucketItem[] = [];
    for (const asset of assets) {
      const current = draft[getAssetCompositeKey(asset)];
      if (current === undefined) {
        continue;
      }
      const bucketChanged = current.bucketKey !== asset.bucketKey;
      const kidChanged = current.kidRiskLevel !== asset.kidRiskLevel;
      if (!bucketChanged && !kidChanged) {
        continue;
      }
      changes.push({
        assetKind: asset.assetKind,
        id: asset.id,
        ...(bucketChanged ? { bucketKey: current.bucketKey } : {}),
        ...(kidChanged ? { kidRiskLevel: current.kidRiskLevel } : {}),
      });
    }
    return changes;
  }, [assets, draft]);

  function handleOpenChange(nextOpen: boolean) {
    if (isSubmitting && !nextOpen) {
      return;
    }
    onOpenChange(nextOpen);
  }

  function updateAssetBucket(
    asset: BucketAssetItemDto,
    bucketKey: PatrimonialBucket | null,
  ) {
    setFormError(null);
    const compositeKey = getAssetCompositeKey(asset);
    setDraft((prev) => {
      const current = prev[compositeKey] ?? {
        bucketKey: asset.bucketKey,
        kidRiskLevel: asset.kidRiskLevel,
      };
      return {
        ...prev,
        [compositeKey]: {
          ...current,
          bucketKey,
        },
      };
    });
  }

  function updateAssetKid(
    asset: BucketAssetItemDto,
    kidRiskLevel: KidRiskLevel | null,
  ) {
    setFormError(null);
    const compositeKey = getAssetCompositeKey(asset);
    setDraft((prev) => {
      const current = prev[compositeKey] ?? {
        bucketKey: asset.bucketKey,
        kidRiskLevel: asset.kidRiskLevel,
      };
      return {
        ...prev,
        [compositeKey]: {
          ...current,
          kidRiskLevel,
        },
      };
    });
  }

  async function handleFormSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    if (pendingAssignments.length === 0) {
      return;
    }

    const parsed = BulkAssignBucketsInputSchema.safeParse({
      assignments: pendingAssignments,
    });
    if (!parsed.success) {
      setFormError(
        parsed.error.issues[0]?.message ??
          "No se pudieron validar las asignaciones seleccionadas.",
      );
      return;
    }

    await onSubmit(parsed.data);
  }

  const pendingCount = pendingAssignments.length;
  const pendingLabel =
    pendingCount === 0
      ? "Sin cambios pendientes"
      : pendingCount === 1
        ? "1 cambio pendiente"
        : `${pendingCount} cambios pendientes`;

  const filterPills: readonly { value: BulkAssignFilter; label: string }[] = [
    { value: "all", label: `Todos (${counts.all})` },
    { value: "unassigned", label: `Sin asignar (${counts.unassigned})` },
    { value: "accounts", label: `Cuentas (${counts.accounts})` },
    { value: "vehicles", label: `Vehículos (${counts.vehicles})` },
  ];

  return (
    <DrawerShell
      open={open}
      onOpenChange={handleOpenChange}
      title="Asignar cubos y nivel KID"
      description="Clasifica tus cuentas y vehículos en un cubo patrimonial e indica su nivel de riesgo KID (0 = liquidez sin riesgo de mercado, 1–7 escala PRIIPs)."
      contentClassName="sm:max-w-[540px]"
      footer={
        <div className="flex w-full items-center justify-between gap-3">
          <span className="text-xs font-medium text-ink-secondary tabular-nums">
            {pendingLabel}
          </span>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              disabled={isSubmitting}
              onClick={() => handleOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              form={FORM_ID}
              disabled={isSubmitting || pendingCount === 0}
            >
              {isSubmitting ? "Guardando..." : "Guardar asignaciones"}
            </Button>
          </div>
        </div>
      }
    >
      <form
        id={FORM_ID}
        noValidate
        onSubmit={(event) => {
          void handleFormSubmit(event);
        }}
        className="space-y-4"
      >
        {submitError !== null && submitError.length > 0 && (
          <InlineBanner variant="error" message={submitError} />
        )}

        {formError !== null && formError.length > 0 && (
          <InlineBanner variant="error" message={formError} />
        )}

        <div
          role="group"
          aria-label="Filtrar activos"
          className="flex flex-wrap items-center gap-1.5"
        >
          {filterPills.map((pill) => {
            const isSelected = filter === pill.value;
            return (
              <button
                key={pill.value}
                type="button"
                aria-pressed={isSelected}
                onClick={() => setFilter(pill.value)}
                className={cn(
                  "cursor-pointer rounded-full px-3 py-1 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/30 tabular-nums",
                  isSelected
                    ? "bg-brand-soft text-brand"
                    : "border border-border bg-surface text-ink-secondary hover:bg-surface-hover hover:text-ink-primary",
                )}
              >
                {pill.label}
              </button>
            );
          })}
        </div>

        <div className="relative">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
          />
          <Input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar cuenta o vehículo..."
            aria-label="Buscar cuenta o vehículo"
            className="pl-9"
          />
        </div>

        {filteredAssets.length === 0 ? (
          <div className="rounded-card border border-border bg-canvas px-4 py-8 text-center text-xs text-ink-muted">
            No hay cuentas ni vehículos que coincidan con el filtro actual.
          </div>
        ) : (
          <div className="space-y-3">
            {filteredAssets.map((asset) => {
              const compositeKey = getAssetCompositeKey(asset);
              const current = draft[compositeKey] ?? {
                bucketKey: asset.bucketKey,
                kidRiskLevel: asset.kidRiskLevel,
              };
              const isUnassigned = current.bucketKey === null;

              return (
                <div
                  key={compositeKey}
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
                          )}
                        </Badge>
                        {isUnassigned && (
                          <Badge variant="warning">Sin asignar</Badge>
                        )}
                      </div>
                      <p className="text-xs text-ink-muted">
                        {asset.institution}
                      </p>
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
                          updateAssetBucket(
                            asset,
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
                        onChange={(kid) => updateAssetKid(asset, kid)}
                        disabled={isSubmitting}
                        ariaLabel={`Nivel KID de ${asset.name}`}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </form>
    </DrawerShell>
  );
}
