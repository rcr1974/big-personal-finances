import type {
  HelpCalculationCategory,
  HelpCalculationEntry,
  HelpCalculationId,
} from "@/shared/contracts/help.contract";
import { BUCKETS_CALCULATIONS } from "./buckets.calc";
import { PORTFOLIO_GOALS_CALCULATIONS } from "./portfolio-goals.calc";
import { RETIREMENT_CALCULATIONS } from "./retirement.calc";
import { RETURNS_DRAWDOWN_CALCULATIONS } from "./returns-drawdown.calc";
import { RISK_REGRESSION_CALCULATIONS } from "./risk-regression.calc";
import { STRESS_TEST_CALCULATIONS } from "./stress-test.calc";
import { WEALTH_FLOW_CALCULATIONS } from "./wealth-flow.calc";
import { XRAY_DIVIDENDS_CALCULATIONS } from "./xray-dividends.calc";

const ALL_CALCULATIONS_UNORDERED: readonly HelpCalculationEntry[] = [
  ...WEALTH_FLOW_CALCULATIONS,
  ...PORTFOLIO_GOALS_CALCULATIONS,
  ...BUCKETS_CALCULATIONS,
  ...RETURNS_DRAWDOWN_CALCULATIONS,
  ...RISK_REGRESSION_CALCULATIONS,
  ...XRAY_DIVIDENDS_CALCULATIONS,
  ...STRESS_TEST_CALCULATIONS,
  ...RETIREMENT_CALCULATIONS,
];

const CATEGORY_ORDER: Readonly<Record<HelpCalculationCategory, number>> = {
  wealth_flow: 0,
  goals_buckets: 1,
  quantitative_market: 2,
  stress_retirement: 3,
};

export const HELP_CALCULATIONS: readonly HelpCalculationEntry[] = [
  ...ALL_CALCULATIONS_UNORDERED,
].sort((a, b) => CATEGORY_ORDER[a.category] - CATEGORY_ORDER[b.category]);

export const HELP_CALCULATIONS_BY_ID: Readonly<
  Record<HelpCalculationId, HelpCalculationEntry>
> = Object.fromEntries(
  HELP_CALCULATIONS.map((entry) => [entry.id, entry]),
) as Record<HelpCalculationId, HelpCalculationEntry>;

export function getHelpCalculationsByCategory(
  category: HelpCalculationCategory,
): readonly HelpCalculationEntry[] {
  return HELP_CALCULATIONS.filter((entry) => entry.category === category);
}
