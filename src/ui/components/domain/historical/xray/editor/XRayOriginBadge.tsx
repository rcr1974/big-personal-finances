import type {
  XRayCompositionOrigin,
  XRayHoldingSource,
} from "@/shared/contracts/enums.contract";
import { Badge, type BadgeProps } from "@/ui/components/ui/badge";

interface BadgeMeta {
  readonly label: string;
  readonly variant: NonNullable<BadgeProps["variant"]>;
}

const HOLDING_SOURCE_META: Readonly<Record<XRayHoldingSource, BadgeMeta>> = {
  yahoo: { label: "Yahoo", variant: "neutral" },
  manual_override: { label: "Editado", variant: "brand" },
  manual: { label: "Manual", variant: "positive" },
};

const COMPOSITION_ORIGIN_META: Readonly<
  Record<XRayCompositionOrigin, BadgeMeta>
> = {
  yahoo: { label: "Yahoo", variant: "neutral" },
  manual: { label: "Manual", variant: "positive" },
  hybrid: { label: "Híbrido", variant: "brand" },
  empty: { label: "Sin datos", variant: "neutral" },
};

export interface XRayOriginBadgeProps {
  readonly source?: XRayHoldingSource | undefined;
  readonly origin?: XRayCompositionOrigin | undefined;
  readonly className?: string | undefined;
}

export function XRayOriginBadge({
  source,
  origin,
  className,
}: XRayOriginBadgeProps) {
  const meta =
    source !== undefined
      ? HOLDING_SOURCE_META[source]
      : origin !== undefined
        ? COMPOSITION_ORIGIN_META[origin]
        : HOLDING_SOURCE_META.manual;

  return (
    <Badge variant={meta.variant} className={className}>
      {meta.label}
    </Badge>
  );
}
