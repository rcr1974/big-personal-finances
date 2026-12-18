import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  type LucideIcon,
  Repeat,
} from "lucide-react";
import type { TransactionType } from "@/shared/contracts/enums.contract";
import { cn } from "@/ui/lib/utils";

export interface TransactionTypeBadgeProps {
  type: TransactionType;
  className?: string;
}

interface TransactionTypeStyleConfig {
  label: string;
  classes: string;
  Icon: LucideIcon;
}

const TRANSACTION_TYPE_CONFIG: Record<
  TransactionType,
  TransactionTypeStyleConfig
> = {
  transfer: {
    label: "Transferencia",
    classes: "bg-surface-subtle text-ink-secondary",
    Icon: ArrowLeftRight,
  },
  buy: {
    label: "Compra",
    classes: "bg-action-soft text-brand",
    Icon: ArrowUpRight,
  },
  sell: {
    label: "Venta",
    classes: "bg-positive-soft text-positive-ink",
    Icon: ArrowDownLeft,
  },
  switch: {
    label: "Traspaso",
    classes: "bg-brand-soft text-brand",
    Icon: Repeat,
  },
};

export function TransactionTypeBadge({
  type,
  className,
}: TransactionTypeBadgeProps) {
  const { label, classes, Icon } = TRANSACTION_TYPE_CONFIG[type];

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold tracking-[0.02em] whitespace-nowrap",
        classes,
        className,
      )}
    >
      <Icon aria-hidden="true" className="h-3 w-3 shrink-0" />
      {label}
    </span>
  );
}
