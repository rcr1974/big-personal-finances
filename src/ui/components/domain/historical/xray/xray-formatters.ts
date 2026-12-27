import type {
  XRayCoverageStatus,
  XRaySector,
} from "@/shared/contracts/enums.contract";
import type {
  XRayAssetAllocationDto,
  XRayHolding,
} from "@/shared/contracts/xray.contract";
import { formatIsoDateShortEs } from "@/ui/components/domain/historical/historical-utils";

export const XRAY_SECTOR_LABELS: Readonly<Record<XRaySector, string>> = {
  technology: "Tecnología",
  financial_services: "Servicios financieros",
  healthcare: "Salud",
  industrials: "Industria",
  consumer_cyclical: "Consumo cíclico",
  communication_services: "Servicios de comunicación",
  consumer_defensive: "Consumo defensivo",
  energy: "Energía",
  basic_materials: "Materiales básicos",
  utilities: "Suministros públicos",
  realestate: "Inmobiliario",
};

export interface XRayCoverageBadgeMeta {
  readonly label: string;
  readonly badgeVariant: "positive" | "warning" | "neutral";
  readonly dotClassName: string;
}

export const XRAY_COVERAGE_META: Readonly<
  Record<XRayCoverageStatus, XRayCoverageBadgeMeta>
> = {
  full: {
    label: "Cobertura completa",
    badgeVariant: "positive",
    dotClassName: "bg-positive",
  },
  partial: {
    label: "Cobertura parcial",
    badgeVariant: "warning",
    dotClassName: "bg-warning",
  },
  unavailable: {
    label: "Sin desglose",
    badgeVariant: "neutral",
    dotClassName: "bg-ink-muted",
  },
};

export interface AssetAllocationSegment {
  readonly key: "stock" | "cash" | "bond" | "other";
  readonly label: string;
  readonly bps: number | null;
  readonly barClassName: string;
  readonly dotClassName: string;
}

export function buildAssetAllocationSegments(
  allocation: XRayAssetAllocationDto,
): readonly AssetAllocationSegment[] {
  return [
    {
      key: "stock",
      label: "Renta variable",
      bps: allocation.stockBps,
      barClassName: "bg-brand",
      dotClassName: "bg-brand",
    },
    {
      key: "cash",
      label: "Liquidez",
      bps: allocation.cashBps,
      barClassName: "bg-positive",
      dotClassName: "bg-positive",
    },
    {
      key: "bond",
      label: "Renta fija",
      bps: allocation.bondBps,
      barClassName: "bg-action",
      dotClassName: "bg-action",
    },
    {
      key: "other",
      label: "Otros",
      bps: allocation.otherBps,
      barClassName: "bg-border-strong",
      dotClassName: "bg-border-strong",
    },
  ];
}

export function computeAssetAllocationTotalBps(
  allocation: XRayAssetAllocationDto,
): number | null {
  const values = [
    allocation.stockBps,
    allocation.bondBps,
    allocation.cashBps,
    allocation.otherBps,
  ].filter((value): value is number => value !== null);

  if (values.length === 0) {
    return null;
  }

  return values.reduce((acc, current) => acc + current, 0);
}

export function computeTopHoldingsTotalBps(
  holdings: readonly XRayHolding[],
): number {
  return holdings.reduce((acc, holding) => acc + holding.weightBps, 0);
}

export function formatUpdatedAtDateEs(
  isoDateTime: string | null,
): string | null {
  if (isoDateTime === null) {
    return null;
  }
  const isoDate = isoDateTime.slice(0, 10);
  const formatted = formatIsoDateShortEs(isoDate);
  return formatted === "—" ? null : formatted;
}
