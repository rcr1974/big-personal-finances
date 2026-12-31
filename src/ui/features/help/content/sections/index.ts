import type {
  HelpSectionEntry,
  HelpSectionGroup,
  HelpSectionId,
} from "@/shared/contracts/help.contract";
import { ACCOUNTS_HELP_SECTION } from "./accounts.help";
import { ANALYSIS_HELP_SECTION } from "./analysis.help";
import { BUCKETS_HELP_SECTION } from "./buckets.help";
import { DASHBOARD_HELP_SECTION } from "./dashboard.help";
import { GOALS_HELP_SECTION } from "./goals.help";
import { MONTHLY_CLOSE_HELP_SECTION } from "./monthly-close.help";
import { PORTFOLIO_HELP_SECTION } from "./portfolio.help";
import { REPORTS_HELP_SECTION } from "./reports.help";
import { RETIREMENT_HELP_SECTION } from "./retirement.help";
import { SETTINGS_HELP_SECTION } from "./settings.help";
import { STRESS_TEST_HELP_SECTION } from "./stress-test.help";
import { TRANSACTIONS_HELP_SECTION } from "./transactions.help";
import { WATCHLIST_HELP_SECTION } from "./watchlist.help";

export const HELP_SECTIONS: readonly HelpSectionEntry[] = [
  DASHBOARD_HELP_SECTION,
  MONTHLY_CLOSE_HELP_SECTION,
  ACCOUNTS_HELP_SECTION,
  PORTFOLIO_HELP_SECTION,
  TRANSACTIONS_HELP_SECTION,
  GOALS_HELP_SECTION,
  BUCKETS_HELP_SECTION,
  STRESS_TEST_HELP_SECTION,
  RETIREMENT_HELP_SECTION,
  ANALYSIS_HELP_SECTION,
  WATCHLIST_HELP_SECTION,
  REPORTS_HELP_SECTION,
  SETTINGS_HELP_SECTION,
];

export const HELP_SECTIONS_BY_ID: Readonly<
  Record<HelpSectionId, HelpSectionEntry>
> = Object.fromEntries(
  HELP_SECTIONS.map((entry) => [entry.id, entry]),
) as Record<HelpSectionId, HelpSectionEntry>;

export function getHelpSectionsByGroup(
  group: HelpSectionGroup,
): readonly HelpSectionEntry[] {
  return HELP_SECTIONS.filter((entry) => entry.group === group);
}
