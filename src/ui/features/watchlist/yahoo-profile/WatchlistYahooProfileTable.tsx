import type { ProfileEnrichFieldKey } from "@/shared/contracts/enums.contract";
import type { WatchlistProfileFieldDiffDto } from "@/shared/contracts/profile-enrichment.contract";
import { Badge } from "@/ui/components/ui/badge";
import {
  getProfileFieldStatusMeta,
  isNumericProfileField,
} from "@/ui/features/watchlist/yahoo-profile/watchlist-yahoo-profile.helpers";
import { cn } from "@/ui/lib/utils";

export interface WatchlistYahooProfileTableProps {
  readonly fields: readonly WatchlistProfileFieldDiffDto[];
  readonly selectedKeys: ReadonlySet<ProfileEnrichFieldKey>;
  readonly disabled?: boolean;
  readonly onToggleField: (key: ProfileEnrichFieldKey) => void;
}

export function WatchlistYahooProfileTable({
  fields,
  selectedKeys,
  disabled = false,
  onToggleField,
}: WatchlistYahooProfileTableProps) {
  return (
    <div className="overflow-x-auto rounded-card border border-border">
      <table className="w-full border-collapse text-left text-[13px]">
        <thead>
          <tr className="border-b border-border bg-surface-subtle/60 text-[11px] font-semibold tracking-[0.04em] text-ink-muted">
            <th className="w-10 px-3 py-2.5">
              <span className="sr-only">Seleccionar</span>
            </th>
            <th className="px-3 py-2.5">Campo</th>
            <th className="px-3 py-2.5">Valor actual</th>
            <th className="px-3 py-2.5">Dato de Yahoo</th>
            <th className="px-3 py-2.5 text-right">Estado</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border bg-surface">
          {fields.map((field) => {
            const isChecked = selectedKeys.has(field.key);
            const isDisabled = disabled || !field.selectable;
            const statusMeta = getProfileFieldStatusMeta(field.status);
            const isNumeric = isNumericProfileField(field.key);
            const isDescription = field.key === "description";

            return (
              <tr
                key={field.key}
                className={cn(
                  "transition-colors",
                  isDisabled
                    ? "bg-surface-subtle/30 text-ink-muted"
                    : "hover:bg-surface-hover/50",
                  field.status === "conflict" && "bg-warning-soft/25",
                )}
              >
                <td className="px-3 py-3 align-middle">
                  <input
                    type="checkbox"
                    checked={isChecked}
                    disabled={isDisabled}
                    aria-label={`Seleccionar ${field.label}`}
                    onChange={() => onToggleField(field.key)}
                    className="h-4 w-4 cursor-pointer rounded border-border-strong accent-brand disabled:cursor-not-allowed disabled:opacity-45"
                  />
                </td>

                <td
                  className={cn(
                    "px-3 py-3 align-middle font-medium whitespace-nowrap",
                    isDisabled ? "text-ink-muted" : "text-ink-primary",
                  )}
                >
                  {field.label}
                </td>

                <td
                  title={field.currentDisplay ?? undefined}
                  className={cn(
                    "max-w-[180px] px-3 py-3 align-middle text-ink-secondary",
                    isNumeric && "tabular-nums",
                  )}
                >
                  <span
                    className={cn(
                      isDescription ? "line-clamp-2" : "block truncate",
                      field.currentDisplay === null && "text-ink-muted",
                    )}
                  >
                    {field.currentDisplay ?? "—"}
                  </span>
                </td>

                <td
                  title={field.yahooDisplay ?? undefined}
                  className={cn(
                    "max-w-[240px] px-3 py-3 align-middle",
                    isNumeric && "tabular-nums",
                    field.yahooDisplay !== null
                      ? "font-medium text-ink-primary"
                      : "text-ink-muted",
                  )}
                >
                  <span
                    className={
                      isDescription ? "line-clamp-2" : "block truncate"
                    }
                  >
                    {field.yahooDisplay ?? "No disponible en Yahoo"}
                  </span>
                </td>

                <td className="px-3 py-3 align-middle text-right whitespace-nowrap">
                  <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
