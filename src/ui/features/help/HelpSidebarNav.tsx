import { Calculator } from "lucide-react";
import {
  HELP_SECTION_GROUP_LABELS,
  HELP_SECTION_GROUPS,
  HelpSectionIdSchema,
  type HelpSectionId,
} from "@/shared/contracts/help.contract";
import { HELP_CALCULATIONS } from "@/ui/features/help/content/calculations";
import { getHelpSectionsByGroup } from "@/ui/features/help/content/sections";
import { cn } from "@/ui/lib/utils";

export interface HelpSidebarNavProps {
  readonly activeSectionId: HelpSectionId;
  readonly isCalculationsIndex: boolean;
  readonly onSelectSection: (sectionId: HelpSectionId) => void;
  readonly onSelectCalculationsIndex: () => void;
}

export function HelpSidebarNav({
  activeSectionId,
  isCalculationsIndex,
  onSelectSection,
  onSelectCalculationsIndex,
}: HelpSidebarNavProps) {
  const calculationsCount = HELP_CALCULATIONS.length;

  return (
    <div className="lg:sticky lg:top-6">
      <div className="flex flex-col gap-2 rounded-card border border-border bg-surface p-3 shadow-card sm:flex-row sm:items-center lg:hidden">
        <label htmlFor="help-mobile-section" className="sr-only">
          Elegir sección del manual
        </label>
        <select
          id="help-mobile-section"
          value={isCalculationsIndex ? "__calculations__" : activeSectionId}
          onChange={(event) => {
            const value = event.target.value;
            if (value === "__calculations__") {
              onSelectCalculationsIndex();
              return;
            }
            const parsed = HelpSectionIdSchema.safeParse(value);
            if (parsed.success) {
              onSelectSection(parsed.data);
            }
          }}
          className="h-9 flex-1 rounded-control border border-border bg-surface px-3 text-sm text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/30"
        >
          {HELP_SECTION_GROUPS.map((group) => (
            <optgroup key={group} label={HELP_SECTION_GROUP_LABELS[group]}>
              {getHelpSectionsByGroup(group).map((section) => (
                <option key={section.id} value={section.id}>
                  {section.shortLabel}
                </option>
              ))}
            </optgroup>
          ))}
          <optgroup label="Metodología">
            <option value="__calculations__">
              Índice de cálculos técnicos ({calculationsCount})
            </option>
          </optgroup>
        </select>

        <button
          type="button"
          onClick={onSelectCalculationsIndex}
          className={cn(
            "inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-control border px-3 text-xs font-medium transition-colors cursor-pointer",
            isCalculationsIndex
              ? "border-action/30 bg-brand-soft text-brand"
              : "border-border bg-surface text-ink-secondary hover:bg-surface-hover",
          )}
        >
          <Calculator className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Cálculos ({calculationsCount})</span>
        </button>
      </div>

      <nav
        aria-label="Índice del manual de usuario"
        className="hidden rounded-card border border-border bg-surface p-3 shadow-card lg:block"
      >
        <div className="space-y-4">
          {HELP_SECTION_GROUPS.map((group) => (
            <div key={group} className="space-y-1">
              <p className="px-2.5 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                {HELP_SECTION_GROUP_LABELS[group]}
              </p>
              <div className="space-y-0.5">
                {getHelpSectionsByGroup(group).map((section) => {
                  const isActive =
                    !isCalculationsIndex && section.id === activeSectionId;
                  return (
                    <button
                      key={section.id}
                      type="button"
                      aria-current={isActive ? "page" : undefined}
                      onClick={() => onSelectSection(section.id)}
                      className={cn(
                        "flex w-full items-center rounded-control px-2.5 py-1.5 text-left text-[13px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40 cursor-pointer",
                        isActive
                          ? "bg-brand-soft font-medium text-brand"
                          : "text-ink-secondary hover:bg-surface-hover hover:text-ink-primary",
                      )}
                    >
                      <span className="truncate">{section.shortLabel}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-4 border-t border-border pt-3">
          <button
            type="button"
            aria-current={isCalculationsIndex ? "page" : undefined}
            onClick={onSelectCalculationsIndex}
            className={cn(
              "flex w-full items-center justify-between gap-2 rounded-control border px-2.5 py-2 text-left text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40 cursor-pointer",
              isCalculationsIndex
                ? "border-action/30 bg-brand-soft text-brand"
                : "border-transparent bg-canvas text-brand hover:border-border hover:bg-brand-soft/60",
            )}
          >
            <span className="flex min-w-0 items-center gap-2">
              <Calculator className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">Índice de cálculos técnicos</span>
            </span>
            <span className="shrink-0 rounded-sm bg-surface px-1.5 py-0.5 text-[11px] font-semibold text-brand tabular-nums">
              {calculationsCount}
            </span>
          </button>
        </div>
      </nav>
    </div>
  );
}
