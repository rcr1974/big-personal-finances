import type { HelpFieldRequirement } from "@/shared/contracts/help.contract";
import { tokenizeHelpSearchQuery } from "@/ui/features/help/help-search.helpers";

const DIACRITICS_REGEX = /[\u0300-\u036f]/g;

export interface HighlightSegment {
  readonly text: string;
  readonly highlighted: boolean;
}

export type FieldBadgeVariant = "brand" | "warning" | "positive" | "neutral";

export function getFieldRequirementBadgeVariant(
  requirement: HelpFieldRequirement,
): FieldBadgeVariant {
  switch (requirement) {
    case "Obligatorio":
    case "Editable al vuelo":
      return "brand";
    case "Condicional":
      return "warning";
    case "Calculado":
      return "positive";
    case "Opcional":
    case "Filtro":
    case "Solo lectura":
      return "neutral";
  }
}

export function splitHighlightSegments(
  text: string,
  query: string,
): readonly HighlightSegment[] {
  const tokens = tokenizeHelpSearchQuery(query);
  if (tokens.length === 0 || text.length === 0) {
    return [{ text, highlighted: false }];
  }

  const nfcText = text.normalize("NFC");
  const chars = Array.from(nfcText);
  const normalizedChars = chars.map((ch) =>
    ch.normalize("NFD").replace(DIACRITICS_REGEX, "").toLowerCase(),
  );
  const normalizedJoined = normalizedChars.join("");
  const mask = new Array<boolean>(chars.length).fill(false);

  for (const token of tokens) {
    if (token.length < 2) {
      continue;
    }
    let startIndex = 0;
    while (startIndex < normalizedJoined.length) {
      const matchIndex = normalizedJoined.indexOf(token, startIndex);
      if (matchIndex === -1) {
        break;
      }
      for (let i = matchIndex; i < matchIndex + token.length; i += 1) {
        if (i < mask.length) {
          mask[i] = true;
        }
      }
      startIndex = matchIndex + token.length;
    }
  }

  const segments: HighlightSegment[] = [];
  let currentText = "";
  let currentFlag = mask[0] ?? false;

  for (let i = 0; i < chars.length; i += 1) {
    const flag = mask[i] ?? false;
    if (flag !== currentFlag && currentText.length > 0) {
      segments.push({ text: currentText, highlighted: currentFlag });
      currentText = "";
      currentFlag = flag;
    }
    currentText += chars[i] ?? "";
  }

  if (currentText.length > 0) {
    segments.push({ text: currentText, highlighted: currentFlag });
  }

  return segments;
}
