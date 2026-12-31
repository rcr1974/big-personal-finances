import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  HelpCalculationIdSchema,
  type HelpCalculationId,
  HelpSectionIdSchema,
  type HelpSectionId,
} from "@/shared/contracts/help.contract";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { CalculationDetailDialog } from "@/ui/features/help/CalculationDetailDialog";
import { HELP_CALCULATIONS_BY_ID } from "@/ui/features/help/content/calculations";
import { HELP_SECTIONS_BY_ID } from "@/ui/features/help/content/sections";
import { HelpCalculationsIndexView } from "@/ui/features/help/HelpCalculationsIndexView";
import { HelpSearchBar } from "@/ui/features/help/HelpSearchBar";
import { HelpSectionArticle } from "@/ui/features/help/HelpSectionArticle";
import { HelpSidebarNav } from "@/ui/features/help/HelpSidebarNav";

const DEFAULT_SECTION_ID: HelpSectionId = "dashboard";

export function HelpPage() {
  const { sectionId: rawSectionId } = useParams<{ sectionId?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const isCalculationsIndex = searchParams.get("view") === "calculations";

  const parsedSection =
    rawSectionId !== undefined
      ? HelpSectionIdSchema.safeParse(rawSectionId)
      : null;

  const activeSectionId: HelpSectionId =
    parsedSection !== null && parsedSection.success
      ? parsedSection.data
      : DEFAULT_SECTION_ID;

  const unknownSectionId =
    parsedSection !== null && !parsedSection.success ? rawSectionId : null;

  const rawCalcId = searchParams.get("calc");
  const parsedCalc =
    rawCalcId !== null ? HelpCalculationIdSchema.safeParse(rawCalcId) : null;
  const activeCalculation =
    parsedCalc !== null && parsedCalc.success
      ? HELP_CALCULATIONS_BY_ID[parsedCalc.data]
      : null;

  function handleSelectSection(nextSectionId: HelpSectionId) {
    navigate(`/help/${nextSectionId}`);
  }

  function handleSelectCalculationsIndex() {
    navigate("/help?view=calculations");
  }

  function handleOpenCalculation(calculationId: HelpCalculationId) {
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set("calc", calculationId);
    setSearchParams(nextParams);
  }

  function handleCloseCalculation() {
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete("calc");
    setSearchParams(nextParams, { replace: true });
  }

  const activeSection = HELP_SECTIONS_BY_ID[activeSectionId];

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-ink-primary">
            Manual de usuario
          </h1>
          <p className="text-[13px] text-ink-secondary">
            Guía paso a paso de todas las secciones, campos y metodología de
            cálculo de FinTrack.
          </p>
        </div>

        <HelpSearchBar
          onSelectSection={handleSelectSection}
          onSelectCalculation={handleOpenCalculation}
          onOpenCalculationsIndex={handleSelectCalculationsIndex}
        />
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-[248px_minmax(0,1fr)]">
        <HelpSidebarNav
          activeSectionId={activeSectionId}
          isCalculationsIndex={isCalculationsIndex}
          onSelectSection={handleSelectSection}
          onSelectCalculationsIndex={handleSelectCalculationsIndex}
        />

        <div className="min-w-0 space-y-4">
          {unknownSectionId !== null && (
            <InlineBanner
              variant="info"
              title="Sección no encontrada en el manual"
              message={`La sección «${unknownSectionId}» no existe. Se muestra Dashboard como vista inicial.`}
            />
          )}

          {isCalculationsIndex ? (
            <HelpCalculationsIndexView
              onOpenCalculation={handleOpenCalculation}
            />
          ) : (
            <HelpSectionArticle
              section={activeSection}
              onOpenCalculation={handleOpenCalculation}
            />
          )}
        </div>
      </div>

      <CalculationDetailDialog
        calculation={activeCalculation}
        onClose={handleCloseCalculation}
        onSelectSection={handleSelectSection}
        onViewAllCalculations={handleSelectCalculationsIndex}
      />
    </div>
  );
}
