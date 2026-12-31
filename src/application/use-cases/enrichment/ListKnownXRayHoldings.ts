import { parseOutputDto } from "@/application/helpers/parse-output-dto";
import type { InstrumentXRaySnapshotRepository } from "@/domain/ports/repositories";
import { XRayHoldingMatcher } from "@/domain/services/enrichment/XRayHoldingMatcher";
import {
  ListKnownXRayHoldingsResponseSchema,
  type ListKnownXRayHoldingsResponseDto,
} from "@/shared/contracts/xray.contract";

export interface ListKnownXRayHoldingsDeps {
  readonly instrumentXraySnapshots: Pick<
    InstrumentXRaySnapshotRepository,
    "findAll"
  >;
}

interface KnownHoldingAccumulator {
  symbol: string | null;
  name: string;
  readonly snapshotIds: Set<string>;
}

export class ListKnownXRayHoldingsUseCase {
  private readonly deps: ListKnownXRayHoldingsDeps;

  constructor(deps: ListKnownXRayHoldingsDeps) {
    this.deps = deps;
  }

  async execute(userId: string): Promise<ListKnownXRayHoldingsResponseDto> {
    const snapshots = await this.deps.instrumentXraySnapshots.findAll(userId);
    const allHoldings = snapshots.flatMap((snap) => snap.topHoldings);
    const matchIndex = XRayHoldingMatcher.buildIndex(allHoldings);

    const byKey = new Map<string, KnownHoldingAccumulator>();

    for (const snapshot of snapshots) {
      for (const holding of snapshot.topHoldings) {
        const key = XRayHoldingMatcher.resolveCanonicalKey(holding, matchIndex);
        let acc = byKey.get(key);
        if (acc === undefined) {
          acc = {
            symbol: holding.symbol,
            name: holding.name,
            snapshotIds: new Set<string>(),
          };
          byKey.set(key, acc);
        } else if (acc.symbol === null && holding.symbol !== null) {
          acc.symbol = holding.symbol;
          acc.name = holding.name;
        }
        acc.snapshotIds.add(snapshot.id);
      }
    }

    const items = Array.from(byKey.values())
      .map((acc) => ({
        symbol: acc.symbol,
        name: acc.name,
        instrumentsCount: acc.snapshotIds.size,
      }))
      .sort(
        (a, b) =>
          b.instrumentsCount - a.instrumentsCount ||
          a.name.localeCompare(b.name, "es-ES"),
      );

    return parseOutputDto(ListKnownXRayHoldingsResponseSchema, { items });
  }
}
