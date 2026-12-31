import type { Vehicle } from "@/domain/entities/Vehicle";
import { ConflictError } from "@/domain/errors/DomainError";
import type { VehicleRepository } from "@/domain/ports/repositories";
import {
  VEHICLE_DUPLICATE_ACTIVE_CODE,
  VEHICLE_DUPLICATE_ARCHIVED_CODE,
} from "@/shared/contracts/vehicles.contract";

export type DuplicateVehicleAction = "create" | "update" | "unarchive";

interface IdentifierMatch {
  readonly isinMatch: Vehicle | null;
  readonly tickerMatch: Vehicle | null;
}

interface ConflictDetailItem {
  readonly field: "isinOrTicker" | "yahooTicker";
  readonly value: string;
  readonly vehicleId: string;
  readonly vehicleName: string;
  readonly institution: string;
}

function normalizeIdentifier(value: string | null | undefined): string | null {
  if (value === undefined || value === null) {
    return null;
  }
  const normalized = value.trim().toUpperCase();
  return normalized.length > 0 ? normalized : null;
}

function findIdentifierMatches(
  candidates: readonly Vehicle[],
  isin: string | null,
  ticker: string | null,
): IdentifierMatch {
  const isinMatch =
    isin !== null
      ? (candidates.find(
          (v) => normalizeIdentifier(v.isinOrTicker) === isin,
        ) ?? null)
      : null;

  const tickerMatch =
    ticker !== null
      ? (candidates.find(
          (v) => normalizeIdentifier(v.yahooTicker) === ticker,
        ) ?? null)
      : null;

  return { isinMatch, tickerMatch };
}

function buildConflictDetails(
  match: IdentifierMatch,
  isin: string | null,
  ticker: string | null,
): ConflictDetailItem[] {
  const items: ConflictDetailItem[] = [];
  if (match.isinMatch !== null && isin !== null) {
    items.push({
      field: "isinOrTicker",
      value: isin,
      vehicleId: match.isinMatch.id,
      vehicleName: match.isinMatch.name,
      institution: match.isinMatch.institution,
    });
  }
  if (match.tickerMatch !== null && ticker !== null) {
    items.push({
      field: "yahooTicker",
      value: ticker,
      vehicleId: match.tickerMatch.id,
      vehicleName: match.tickerMatch.name,
      institution: match.tickerMatch.institution,
    });
  }
  return items;
}

function formatActiveDuplicateMessage(
  match: IdentifierMatch,
  isin: string | null,
  ticker: string | null,
  action: DuplicateVehicleAction,
): string {
  const prefix =
    action === "unarchive"
      ? "No se puede reactivar el vehículo porque ya existe"
      : "Ya existe";

  if (match.isinMatch !== null && match.tickerMatch !== null) {
    if (match.isinMatch.id === match.tickerMatch.id) {
      return `${prefix} un vehículo activo con el ISIN «${isin ?? ""}» y el ticker de Yahoo «${ticker ?? ""}»: «${match.isinMatch.name}» (${match.isinMatch.institution}). No se puede duplicar.`;
    }
    return `${prefix} un vehículo activo con el ISIN «${isin ?? ""}» («${match.isinMatch.name}») y otro con el ticker de Yahoo «${ticker ?? ""}» («${match.tickerMatch.name}»). No se puede duplicar.`;
  }

  if (match.isinMatch !== null) {
    return `${prefix} un vehículo activo con el ISIN «${isin ?? ""}»: «${match.isinMatch.name}» (${match.isinMatch.institution}). No se puede duplicar.`;
  }

  if (match.tickerMatch !== null) {
    return `${prefix} un vehículo activo con el ticker de Yahoo «${ticker ?? ""}»: «${match.tickerMatch.name}» (${match.tickerMatch.institution}). No se puede duplicar.`;
  }

  return `${prefix} un vehículo activo con los mismos identificadores. No se puede duplicar.`;
}

function formatArchivedDuplicateMessage(
  match: IdentifierMatch,
  isin: string | null,
  ticker: string | null,
  action: DuplicateVehicleAction,
): string {
  const suffix =
    action === "update"
      ? "Puedes reactivarlo desde la cartera o continuar para guardar el cambio."
      : "Puedes reactivarlo desde la cartera o continuar para crear uno nuevo.";

  if (match.isinMatch !== null && match.tickerMatch !== null) {
    if (match.isinMatch.id === match.tickerMatch.id) {
      return `El ISIN «${isin ?? ""}» y el ticker de Yahoo «${ticker ?? ""}» ya pertenecen al vehículo archivado «${match.isinMatch.name}» (${match.isinMatch.institution}). ${suffix}`;
    }
    return `El ISIN «${isin ?? ""}» ya pertenece al vehículo archivado «${match.isinMatch.name}» y el ticker de Yahoo «${ticker ?? ""}» al vehículo archivado «${match.tickerMatch.name}». ${suffix}`;
  }

  if (match.isinMatch !== null) {
    return `El ISIN «${isin ?? ""}» ya pertenece al vehículo archivado «${match.isinMatch.name}» (${match.isinMatch.institution}). ${suffix}`;
  }

  if (match.tickerMatch !== null) {
    return `El ticker de Yahoo «${ticker ?? ""}» ya pertenece al vehículo archivado «${match.tickerMatch.name}» (${match.tickerMatch.institution}). ${suffix}`;
  }

  return `Estos identificadores ya pertenecen a un vehículo archivado. ${suffix}`;
}

export async function assertNoDuplicateVehicleIdentifiers(params: {
  readonly repo: Pick<VehicleRepository, "findByIdentifiers">;
  readonly userId: string;
  readonly isinOrTicker: string | null;
  readonly yahooTicker: string | null;
  readonly excludeVehicleId?: string | undefined;
  readonly allowArchivedDuplicate?: boolean | undefined;
  readonly action?: DuplicateVehicleAction | undefined;
}): Promise<void> {
  const isin = normalizeIdentifier(params.isinOrTicker);
  const ticker = normalizeIdentifier(params.yahooTicker);
  if (isin === null && ticker === null) {
    return;
  }

  const candidates = await params.repo.findByIdentifiers(params.userId, {
    isinOrTicker: isin,
    yahooTicker: ticker,
    excludeVehicleId: params.excludeVehicleId,
  });

  if (candidates.length === 0) {
    return;
  }

  const action = params.action ?? "create";
  const activeCandidates = candidates.filter((v) => v.archivedAt === null);
  const activeMatch = findIdentifierMatches(activeCandidates, isin, ticker);

  if (activeMatch.isinMatch !== null || activeMatch.tickerMatch !== null) {
    throw new ConflictError(
      formatActiveDuplicateMessage(activeMatch, isin, ticker, action),
      {
        status: "active",
        conflicts: buildConflictDetails(activeMatch, isin, ticker),
      },
      VEHICLE_DUPLICATE_ACTIVE_CODE,
    );
  }

  if (action === "unarchive" || params.allowArchivedDuplicate === true) {
    return;
  }

  const archivedCandidates = candidates.filter((v) => v.archivedAt !== null);
  const archivedMatch = findIdentifierMatches(archivedCandidates, isin, ticker);

  if (archivedMatch.isinMatch !== null || archivedMatch.tickerMatch !== null) {
    throw new ConflictError(
      formatArchivedDuplicateMessage(archivedMatch, isin, ticker, action),
      {
        status: "archived",
        conflicts: buildConflictDetails(archivedMatch, isin, ticker),
      },
      VEHICLE_DUPLICATE_ARCHIVED_CODE,
    );
  }
}
