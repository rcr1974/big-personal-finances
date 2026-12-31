import type {
  HelpCalculationEntry,
  HelpSectionEntry,
} from "@/shared/contracts/help.contract";

const DIACRITICS_REGEX = /[\u0300-\u036f]/g;
const NON_ALNUM_REGEX = /[^a-z0-9]+/g;
const DEFAULT_MAX_CALCULATIONS = 6;
const DEFAULT_MAX_SECTIONS = 6;

export interface HelpCalculationSearchHit {
  readonly calculation: HelpCalculationEntry;
  readonly score: number;
  readonly matchContext: string;
}

export interface HelpSectionSearchHit {
  readonly section: HelpSectionEntry;
  readonly score: number;
  readonly matchContext: string;
}

export interface HelpSearchResult {
  readonly query: string;
  readonly totalMatches: number;
  readonly calculations: readonly HelpCalculationSearchHit[];
  readonly sections: readonly HelpSectionSearchHit[];
}

export interface SearchHelpCatalogParams {
  readonly query: string;
  readonly sections: readonly HelpSectionEntry[];
  readonly calculations: readonly HelpCalculationEntry[];
  readonly maxCalculations?: number | undefined;
  readonly maxSections?: number | undefined;
}

interface SearchableFragment {
  readonly contextLabel: string;
  readonly weight: number;
  readonly normalized: string;
  readonly compact: string;
}

export function normalizeHelpSearchText(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(DIACRITICS_REGEX, "")
    .toLowerCase()
    .replace(NON_ALNUM_REGEX, " ")
    .trim();
}

export function tokenizeHelpSearchQuery(raw: string): readonly string[] {
  const normalized = normalizeHelpSearchText(raw);
  if (normalized.length === 0) {
    return [];
  }
  return normalized.split(" ").filter((token) => token.length > 0);
}

function makeFragment(
  contextLabel: string,
  text: string,
  weight: number,
): SearchableFragment {
  const normalized = normalizeHelpSearchText(text);
  return {
    contextLabel,
    weight,
    normalized,
    compact: normalized.replaceAll(" ", ""),
  };
}

function tokenMatchesFragment(
  token: string,
  fragment: SearchableFragment,
): boolean {
  return (
    fragment.normalized.includes(token) || fragment.compact.includes(token)
  );
}

function computeFragmentTokenBonus(
  token: string,
  fragment: SearchableFragment,
): number {
  if (fragment.normalized === token || fragment.compact === token) {
    return fragment.weight * 3;
  }
  if (
    fragment.normalized.startsWith(token) ||
    fragment.compact.startsWith(token)
  ) {
    return fragment.weight * 2;
  }
  return fragment.weight;
}

function evaluateFragments(
  fragments: readonly SearchableFragment[],
  tokens: readonly string[],
  compactQuery: string,
): { readonly score: number; readonly matchContext: string } | null {
  let totalScore = 0;
  let bestContext = "";
  let bestContextScore = -1;

  for (const token of tokens) {
    let tokenMatched = false;
    for (const fragment of fragments) {
      if (!tokenMatchesFragment(token, fragment)) {
        continue;
      }
      tokenMatched = true;
      const bonus = computeFragmentTokenBonus(token, fragment);
      totalScore += bonus;
      if (bonus > bestContextScore) {
        bestContextScore = bonus;
        bestContext = fragment.contextLabel;
      }
    }
    if (!tokenMatched) {
      return null;
    }
  }

  for (const fragment of fragments) {
    if (
      compactQuery.length > 1 &&
      fragment.compact.includes(compactQuery)
    ) {
      const phraseBonus = fragment.weight * 2;
      totalScore += phraseBonus;
      if (phraseBonus > bestContextScore) {
        bestContextScore = phraseBonus;
        bestContext = fragment.contextLabel;
      }
    }
  }

  return { score: totalScore, matchContext: bestContext };
}

function buildCalculationFragments(
  calc: HelpCalculationEntry,
): SearchableFragment[] {
  return [
    makeFragment("Título", calc.title, 40),
    makeFragment("Palabra clave", calc.keywords.join(" "), 30),
    makeFragment("Resumen", `${calc.shortSummary} ${calc.precisionBadge}`, 20),
    makeFragment("Qué mide", calc.whatItMeasures, 15),
    makeFragment("Fórmula", calc.formula, 12),
    makeFragment(
      "Detalle técnico",
      [
        ...calc.formulaLegend.map((item) => `${item.symbol} ${item.meaning}`),
        ...calc.steps,
        ...calc.edgeCases,
        calc.numericExample.title,
        calc.numericExample.takeaway,
      ].join(" "),
      8,
    ),
  ];
}

function buildSectionFragments(
  section: HelpSectionEntry,
): SearchableFragment[] {
  const fragments: SearchableFragment[] = [
    makeFragment("Sección", `${section.title} ${section.shortLabel}`, 40),
    makeFragment("Palabra clave", section.keywords.join(" "), 28),
    makeFragment("Resumen", `${section.summary} ${section.whenToUse}`, 16),
  ];

  for (const option of section.options) {
    fragments.push(
      makeFragment(
        `Opción: ${option.title}`,
        `${option.title} ${option.summary} ${option.details.join(" ")}`,
        24,
      ),
    );
  }

  for (const field of section.fields) {
    fragments.push(
      makeFragment(
        `Campo: ${field.name}`,
        `${field.name} ${field.description} ${field.rule ?? ""}`,
        26,
      ),
    );
  }

  for (const step of section.workflowSteps) {
    fragments.push(
      makeFragment(
        `Paso: ${step.title}`,
        `${step.title} ${step.description}`,
        12,
      ),
    );
  }

  for (const item of section.kpisAndCharts ?? []) {
    fragments.push(
      makeFragment(
        `Gráfica / KPI: ${item.name}`,
        `${item.name} ${item.description}`,
        18,
      ),
    );
  }

  for (const tip of section.tips) {
    fragments.push(
      makeFragment(`Consejo: ${tip.title}`, `${tip.title} ${tip.body}`, 10),
    );
  }

  return fragments;
}

export function searchHelpCatalog(
  params: SearchHelpCatalogParams,
): HelpSearchResult {
  const trimmedQuery = params.query.trim();
  const tokens = tokenizeHelpSearchQuery(trimmedQuery);
  if (tokens.length === 0) {
    return {
      query: "",
      totalMatches: 0,
      calculations: [],
      sections: [],
    };
  }

  const compactQuery = tokens.join("");
  const maxCalculations = params.maxCalculations ?? DEFAULT_MAX_CALCULATIONS;
  const maxSections = params.maxSections ?? DEFAULT_MAX_SECTIONS;

  const matchedCalculations: HelpCalculationSearchHit[] = [];
  for (const calculation of params.calculations) {
    const match = evaluateFragments(
      buildCalculationFragments(calculation),
      tokens,
      compactQuery,
    );
    if (match !== null) {
      matchedCalculations.push({
        calculation,
        score: match.score,
        matchContext: match.matchContext,
      });
    }
  }

  matchedCalculations.sort(
    (a, b) =>
      b.score - a.score ||
      a.calculation.title.localeCompare(b.calculation.title, "es-ES"),
  );

  const matchedSections: HelpSectionSearchHit[] = [];
  for (const section of params.sections) {
    const match = evaluateFragments(
      buildSectionFragments(section),
      tokens,
      compactQuery,
    );
    if (match !== null) {
      matchedSections.push({
        section,
        score: match.score,
        matchContext: match.matchContext,
      });
    }
  }

  matchedSections.sort(
    (a, b) =>
      b.score - a.score ||
      a.section.title.localeCompare(b.section.title, "es-ES"),
  );

  return {
    query: trimmedQuery,
    totalMatches: matchedCalculations.length + matchedSections.length,
    calculations: matchedCalculations.slice(0, Math.max(0, maxCalculations)),
    sections: matchedSections.slice(0, Math.max(0, maxSections)),
  };
}
