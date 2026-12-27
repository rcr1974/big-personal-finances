import { cn } from "@/ui/lib/utils";

export interface FinTrackMarkProps {
  className?: string;
}

export function FinTrackMark({ className }: FinTrackMarkProps) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={cn("h-8 w-8 shrink-0", className)}
    >
      <rect width="64" height="64" rx="14" fill="var(--color-brand)" />
      <rect
        x="14"
        y="38"
        width="8"
        height="12"
        rx="2.5"
        fill="#93C5FD"
        fillOpacity="0.45"
      />
      <rect
        x="28"
        y="30"
        width="8"
        height="20"
        rx="2.5"
        fill="#93C5FD"
        fillOpacity="0.7"
      />
      <rect
        x="42"
        y="22"
        width="8"
        height="28"
        rx="2.5"
        fill="#FFFFFF"
        fillOpacity="0.92"
      />
      <path
        d="M16 32L29 22L38 26L48 15"
        stroke="#FFFFFF"
        strokeWidth="3.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="48" cy="15" r="4.25" fill="#34D399" />
    </svg>
  );
}
