import { CircleHelp } from "lucide-react";
import { Link } from "react-router-dom";
import type {
  HelpCalculationId,
  HelpSectionId,
} from "@/shared/contracts/help.contract";
import { cn } from "@/ui/lib/utils";

const HELP_SECTION_ARIA_LABELS: Readonly<Record<HelpSectionId, string>> = {
  dashboard: "Dashboard",
  "monthly-close": "Cierre Mensual",
  accounts: "Cuentas y Flujo",
  portfolio: "Cartera",
  transactions: "Transacciones",
  goals: "Objetivos",
  buckets: "Cubos",
  "stress-test": "Test de estrés",
  retirement: "Plan de jubilación",
  analysis: "Análisis",
  watchlist: "Watchlist",
  reports: "Informes",
  settings: "Ajustes y Datos",
};

export interface SectionHelpLinkProps {
  readonly sectionId: HelpSectionId;
  readonly calculationId?: HelpCalculationId | undefined;
  readonly label?: string | undefined;
  readonly className?: string | undefined;
}

export function SectionHelpLink({
  sectionId,
  calculationId,
  label = "Ayuda",
  className,
}: SectionHelpLinkProps) {
  const target =
    calculationId !== undefined
      ? `/help/${sectionId}?calc=${calculationId}`
      : `/help/${sectionId}`;

  return (
    <Link
      to={target}
      aria-label={`Abrir manual de ${HELP_SECTION_ARIA_LABELS[sectionId]}`}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-2.5 py-1 text-xs font-medium text-ink-secondary transition-colors duration-150 hover:border-border-strong hover:bg-surface-hover hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40",
        className,
      )}
    >
      <CircleHelp
        className="h-3.5 w-3.5 shrink-0 text-ink-muted"
        aria-hidden="true"
      />
      <span>{label}</span>
    </Link>
  );
}
