import { ChevronLeft, ChevronRight } from "lucide-react";
import { formatYearMonthLong } from "@/shared/formatters";
import { Button } from "@/ui/components/ui/button";
import { cn } from "@/ui/lib/utils";

function shiftYearMonth(yearMonth: string, deltaMonths: number): string {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(yearMonth);
  if (match === null) {
    return yearMonth;
  }

  const yearStr = match[1];
  const monthStr = match[2];
  if (yearStr === undefined || monthStr === undefined) {
    return yearMonth;
  }

  const year = Number.parseInt(yearStr, 10);
  const monthIndex = Number.parseInt(monthStr, 10) - 1;
  const totalMonths = year * 12 + monthIndex + deltaMonths;
  const nextYear = Math.floor(totalMonths / 12);
  const nextMonth = ((totalMonths % 12) + 12) % 12;

  return `${String(nextYear).padStart(4, "0")}-${String(nextMonth + 1).padStart(2, "0")}`;
}

export interface MonthNavigatorProps {
  value: string;
  onChange: (nextYearMonth: string) => void;
  disabled?: boolean;
  className?: string;
}

export function MonthNavigator({
  value,
  onChange,
  disabled = false,
  className,
}: MonthNavigatorProps) {
  return (
    <div
      className={cn(
        "inline-flex items-center gap-1 rounded-control border border-border bg-surface p-1 shadow-card",
        className,
      )}
    >
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label="Mes anterior"
        disabled={disabled}
        onClick={() => {
          onChange(shiftYearMonth(value, -1));
        }}
        className="h-7 w-7 text-ink-secondary hover:text-ink-primary"
      >
        <ChevronLeft className="h-4 w-4" />
      </Button>

      <span className="min-w-[144px] select-none px-2 text-center text-[13px] font-semibold text-ink-primary">
        {formatYearMonthLong(value)}
      </span>

      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label="Mes siguiente"
        disabled={disabled}
        onClick={() => {
          onChange(shiftYearMonth(value, 1));
        }}
        className="h-7 w-7 text-ink-secondary hover:text-ink-primary"
      >
        <ChevronRight className="h-4 w-4" />
      </Button>
    </div>
  );
}
