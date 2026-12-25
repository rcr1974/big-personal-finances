import { useEffect, useMemo, useState } from "react";
import {
  type BucketAssetItemDto,
  type BulkAssignBucketItem,
  type BulkAssignBucketsInput,
  BulkAssignBucketsInputSchema,
  type KidRiskLevel,
} from "@/shared/contracts/buckets.contract";
import type { PatrimonialBucket } from "@/shared/contracts/enums.contract";

export type BulkAssignFilter = "all" | "unassigned" | "accounts" | "vehicles";

export interface AssetDraft {
  readonly bucketKey: PatrimonialBucket | null;
  readonly kidRiskLevel: KidRiskLevel | null;
}

type AssetDraftMap = Record<string, AssetDraft>;

export function getAssetCompositeKey(asset: {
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

function computeAssetCounts(assets: readonly BucketAssetItemDto[]) {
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
  return { all: assets.length, unassigned, accounts, vehicles };
}

function filterAssignableAssets(
  assets: readonly BucketAssetItemDto[],
  draft: AssetDraftMap,
  filter: BulkAssignFilter,
  search: string,
): BucketAssetItemDto[] {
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
    if (needle.length === 0) {
      return true;
    }
    return (
      asset.name.toLowerCase().includes(needle) ||
      asset.institution.toLowerCase().includes(needle)
    );
  });
}

function computePendingAssignments(
  assets: readonly BucketAssetItemDto[],
  draft: AssetDraftMap,
): BulkAssignBucketItem[] {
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
}

export function useBulkAssignBuckets(params: {
  open: boolean;
  assets: readonly BucketAssetItemDto[];
  initialFilter: BulkAssignFilter;
  onSubmit: (input: BulkAssignBucketsInput) => Promise<void> | void;
}) {
  const { open, assets, initialFilter, onSubmit } = params;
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

  const counts = useMemo(() => computeAssetCounts(assets), [assets]);
  const filteredAssets = useMemo(
    () => filterAssignableAssets(assets, draft, filter, search),
    [assets, draft, filter, search],
  );
  const pendingAssignments = useMemo(
    () => computePendingAssignments(assets, draft),
    [assets, draft],
  );

  function patchAssetDraft(
    asset: BucketAssetItemDto,
    patch: Partial<AssetDraft>,
  ) {
    setFormError(null);
    const key = getAssetCompositeKey(asset);
    setDraft((prev) => {
      const current = prev[key] ?? {
        bucketKey: asset.bucketKey,
        kidRiskLevel: asset.kidRiskLevel,
      };
      return { ...prev, [key]: { ...current, ...patch } };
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

  return {
    filter,
    setFilter,
    search,
    setSearch,
    draft,
    formError,
    counts,
    filteredAssets,
    pendingCount: pendingAssignments.length,
    updateAssetBucket: (
      asset: BucketAssetItemDto,
      bucketKey: PatrimonialBucket | null,
    ) => patchAssetDraft(asset, { bucketKey }),
    updateAssetKid: (
      asset: BucketAssetItemDto,
      kidRiskLevel: KidRiskLevel | null,
    ) => patchAssetDraft(asset, { kidRiskLevel }),
    handleFormSubmit,
  };
}
