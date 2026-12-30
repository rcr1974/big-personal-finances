import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import type { RetirementMarketProfile } from "@/shared/contracts/enums.contract";

export function createRetirementTables(defaultUserId: string) {
  const retirementScenarios = sqliteTable("retirement_scenarios", {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().default(defaultUserId),
    name: text("name").notNull(),
    isDefault: integer("is_default", { mode: "boolean" })
      .notNull()
      .default(false),
    currentAge: integer("current_age").notNull(),
    targetRetirementAge: integer("target_retirement_age").notNull(),
    horizonAge: integer("horizon_age").notNull().default(92),
    initialLiquidCapitalCents: integer("initial_liquid_capital_cents"),
    includeIlliquidAssets: integer("include_illiquid_assets", {
      mode: "boolean",
    })
      .notNull()
      .default(false),
    monthlyContributionCents: integer("monthly_contribution_cents")
      .notNull()
      .default(0),
    monthlyRetirementExpenseCents: integer(
      "monthly_retirement_expense_cents",
    ).notNull(),
    publicPensionMonthlyNetCents: integer("public_pension_monthly_net_cents")
      .notNull()
      .default(0),
    publicPensionStartAge: integer("public_pension_start_age")
      .notNull()
      .default(65),
    marketProfile: text("market_profile")
      .$type<RetirementMarketProfile>()
      .notNull()
      .default("base"),
    customRealReturnBps: integer("custom_real_return_bps"),
    withdrawalTaxRateBps: integer("withdrawal_tax_rate_bps")
      .notNull()
      .default(1900),
    referenceInflationBps: integer("reference_inflation_bps")
      .notNull()
      .default(200),
    eventsJson: text("events_json").notNull().default("[]"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  });

  return { retirementScenarios };
}
