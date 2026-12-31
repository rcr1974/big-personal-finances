import { Search, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type {
  HelpCalculationId,
  HelpSectionId,
} from "@/shared/contracts/help.contract";
import { Input } from "@/ui/components/ui/input";
import { HELP_CALCULATIONS } from "@/ui/features/help/content/calculations";
import { HELP_SECTIONS } from "@/ui/features/help/content/sections";
import { searchHelpCatalog } from "@/ui/features/help/help-search.helpers";
import { HelpSearchResultsPopover } from "@/ui/features/help/HelpSearchResultsPopover";

export interface HelpSearchBarProps {
  readonly onSelectSection: (sectionId: HelpSectionId) => void;
  readonly onSelectCalculation: (calculationId: HelpCalculationId) => void;
  readonly onOpenCalculationsIndex: () => void;
}

export function HelpSearchBar({
  onSelectSection,
  onSelectCalculation,
  onOpenCalculationsIndex,
}: HelpSearchBarProps) {
  const [query, setQuery] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const results = useMemo(
    () =>
      searchHelpCatalog({
        query,
        sections: HELP_SECTIONS,
        calculations: HELP_CALCULATIONS,
      }),
    [query],
  );

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (
        containerRef.current !== null &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  const showPopover = isOpen && query.trim().length > 0;

  return (
    <div ref={containerRef} className="relative w-full md:w-[340px] lg:w-[380px]">
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
          aria-hidden="true"
        />
        <Input
          type="search"
          value={query}
          aria-label="Buscar en el manual de usuario"
          placeholder="Buscar sección, campo o cálculo (ej. correlación...)"
          onFocus={() => setIsOpen(true)}
          onChange={(event) => {
            setQuery(event.target.value);
            setIsOpen(true);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              setIsOpen(false);
            }
          }}
          className="pl-9 pr-8"
        />
        {query.length > 0 && (
          <button
            type="button"
            aria-label="Limpiar búsqueda"
            onClick={() => {
              setQuery("");
              setIsOpen(false);
            }}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-sm p-0.5 text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      {showPopover && (
        <HelpSearchResultsPopover
          results={results}
          onSelectCalculation={(calculationId) => {
            setIsOpen(false);
            onSelectCalculation(calculationId);
          }}
          onSelectSection={(sectionId) => {
            setIsOpen(false);
            onSelectSection(sectionId);
          }}
          onOpenCalculationsIndex={() => {
            setIsOpen(false);
            onOpenCalculationsIndex();
          }}
        />
      )}
    </div>
  );
}
