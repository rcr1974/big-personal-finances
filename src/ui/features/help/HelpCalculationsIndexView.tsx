import { useState } from "react";
import {
  HELP_CALCULATION_CATEGORIES,
  HELP_CALCULATION_CATEGORY_LABELS,
  type HelpCalculationCategory,
  type HelpCalculationId,
} from "@/shared/contracts/help.contract";
import { Badge } from "@/ui/components/ui/badge";
import {
  getHelpCalculationsByCategory,
  HELP_CALCULATIONS,
} from "@/ui/features/help/content/calculations";
import { HELP_SECTIONS_BY_ID } from "@/ui/features/help/content/sections";
import { cn } from "@/ui/lib/utils";

type CategoryFilter = "all" | HelpCalculationCategory;

export interface HelpCalculationsIndexViewProps {
  readonly onOpenCalculation: (calculationId: HelpCalculationId) => void;
}

export function HelpCalculationsIndexView({
  onOpenCalculation,
}: HelpCalculationsIndexViewProps) {
  const [selectedCategory, setSelectedCategory] =
    useState<CategoryFilter>("all");

  const visibleCalculations =
    selectedCategory === "all"
      ? HELP_CALCULATIONS
      : getHelpCalculationsByCategory(selectedCategory);

  return (
    <section className="space-y-5">
      <div className="space-y-1">
        <h2 className="font-display text-xl font-semibold tracking-tight text-ink-primary">
          Índice de cálculos y metodología ({HELP_CALCULATIONS.length})
        </h2>
        <p className="text-[13px] text-ink-secondary">
          Definiciones exactas, tratamiento de datos ausentes y ejemplos
          auditables de cada motor de cálculo de FinTrack.
        </p>
      </div>

      <div
        role="group"
        aria-label="Filtrar cálculos por categoría"
        className="flex flex-wrap items-center gap-2"
      >
        <button
          type="button"
          aria-pressed={selectedCategory === "all"}
          onClick={() => setSelectedCategory("all")}
          className={cn(
            "rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40 cursor-pointer",
            selectedCategory === "all"
              ? "border-brand bg-brand text-white"
              : "border-border bg-surface text-ink-secondary hover:bg-surface-hover hover:text-ink-primary",
          )}
        >
          Todos ({HELP_CALCULATIONS.length})
        </button>

        {HELP_CALCULATION_CATEGORIES.map((category) => {
          const count = getHelpCalculationsByCategory(category).length;
          const isActive = selectedCategory === category;
          return (
            <button
              key={category}
              type="button"
              aria-pressed={isActive}
              onClick={() => setSelectedCategory(category)}
              className={cn(
                "rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40 cursor-pointer",
                isActive
                  ? "border-brand bg-brand text-white"
                  : "border-border bg-surface text-ink-secondary hover:bg-surface-hover hover:text-ink-primary",
              )}
            >
              {HELP_CALCULATION_CATEGORY_LABELS[category]} ({count})
            </button>
          );
        })}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {visibleCalculations.map((calc) => (
          <article
            key={calc.id}
            className="flex flex-col justify-between gap-4 rounded-card border border-border bg-surface p-5 shadow-card transition-colors hover:border-border-strong"
          >
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                {calc.relatedSections.map((sectionId) => (
                  <Badge key={sectionId} variant="brand">
                    {HELP_SECTIONS_BY_ID[sectionId].shortLabel}
                  </Badge>
                ))}
              </div>
              <h3 className="text-[15px] font-semibold leading-snug text-ink-primary">
                {calc.title}
              </h3>
              <p className="text-[13px] leading-5 text-ink-secondary">
                {calc.shortSummary}
              </p>
            </div>

            <div>
              <button
                type="button"
                onClick={() => onOpenCalculation(calc.id)}
                className="text-[13px] font-medium text-action transition-colors hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40 cursor-pointer"
              >
                Ver fórmula y ejemplo →
              </button>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
