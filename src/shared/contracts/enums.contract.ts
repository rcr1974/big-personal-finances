import { z } from "zod";
import { CatalogKeySchema } from "./catalog-options.contract";

export const DEFAULT_ACCOUNT_TYPES = [
  "checking",
  "savings",
  "cash",
  "broker_cash",
] as const;

export const AccountTypeSchema = CatalogKeySchema;
export type AccountType = z.infer<typeof AccountTypeSchema>;

export const DEFAULT_VEHICLE_TYPES = [
  "fund",
  "fund_portfolio",
  "etf",
  "stock",
  "pension_plan",
] as const;

export const VehicleTypeSchema = CatalogKeySchema;
export type VehicleType = z.infer<typeof VehicleTypeSchema>;

export const TransactionTypeSchema = z.enum([
  "transfer",
  "buy",
  "sell",
  "switch",
]);
export type TransactionType = z.infer<typeof TransactionTypeSchema>;

export const GoalTypeSchema = z.enum([
  "annual_savings",
  "net_worth_target",
  "spending_cap",
]);
export type GoalType = z.infer<typeof GoalTypeSchema>;

export const GoalScopeSchema = z.enum([
  "global",
  "accounts",
  "vehicles",
  "vehicle_types",
]);
export type GoalScope = z.infer<typeof GoalScopeSchema>;

export const GoalStatusSchema = z.enum([
  "completed",
  "ahead",
  "on_track",
  "behind",
  "warning",
  "exceeded",
]);
export type GoalStatus = z.infer<typeof GoalStatusSchema>;

export const InstrumentTypeSchema = z.union([
  z.literal("index"),
  VehicleTypeSchema,
]);
export type InstrumentType = z.infer<typeof InstrumentTypeSchema>;

export const ReturnSourceSchema = z.enum([
  "manual",
  "csv",
  "system_seed",
  "yahoo_finance",
]);
export type ReturnSource = z.infer<typeof ReturnSourceSchema>;

export const MarketDataScopeSchema = z.enum(["analysis", "watchlist"]);
export type MarketDataScope = z.infer<typeof MarketDataScopeSchema>;

export const MarketDataGranularitySchema = z.enum(["monthly", "annual"]);
export type MarketDataGranularity = z.infer<typeof MarketDataGranularitySchema>;

export const MarketDataPreviewRowStatusSchema = z.enum([
  "new",
  "conflict",
  "no_data",
  "error",
]);
export type MarketDataPreviewRowStatus = z.infer<
  typeof MarketDataPreviewRowStatusSchema
>;

export const AnnualReturnOriginSchema = z.enum([
  "explicit",
  "computed_monthly",
  "missing",
]);
export type AnnualReturnOrigin = z.infer<typeof AnnualReturnOriginSchema>;

export const MonthlyReturnOriginSchema = z.enum([
  "stored",
  "derived_from_price",
  "missing",
]);
export type MonthlyReturnOrigin = z.infer<typeof MonthlyReturnOriginSchema>;

export const CsvGranularitySchema = z.enum(["auto", "annual", "monthly"]);
export type CsvGranularity = z.infer<typeof CsvGranularitySchema>;

export const CsvDetectedFormatSchema = z.enum([
  "investing_monthly",
  "generic_monthly",
  "annual",
]);
export type CsvDetectedFormat = z.infer<typeof CsvDetectedFormatSchema>;

export const CsvConflictPolicySchema = z.enum([
  "skip_conflicts",
  "overwrite_conflicts",
  "replace_all",
]);
export type CsvConflictPolicy = z.infer<typeof CsvConflictPolicySchema>;

export const CsvPreviewRowStatusSchema = z.enum([
  "new",
  "overwrite",
  "skipped",
  "ignored_empty",
  "error",
]);
export type CsvPreviewRowStatus = z.infer<typeof CsvPreviewRowStatusSchema>;

export const WatchlistLinkProviderSchema = z.enum([
  "morningstar",
  "finect",
  "justetf",
  "prospectus",
  "other",
]);
export type WatchlistLinkProvider = z.infer<typeof WatchlistLinkProviderSchema>;

export const WatchlistPortfolioFilterSchema = z.enum([
  "all",
  "in_portfolio",
  "not_in_portfolio",
]);
export type WatchlistPortfolioFilter = z.infer<
  typeof WatchlistPortfolioFilterSchema
>;

export const PatrimonialBucketSchema = z.enum([
  "safety_liquidity",
  "defensive_income",
  "liquid_growth",
  "alternatives_illiquid",
]);
export type PatrimonialBucket = z.infer<typeof PatrimonialBucketSchema>;

export const BucketRebalanceStatusSchema = z.enum([
  "on_target",
  "rebalance_required",
]);
export type BucketRebalanceStatus = z.infer<
  typeof BucketRebalanceStatusSchema
>;

export const YahooSearchQuoteTypeSchema = z.enum([
  "EQUITY",
  "ETF",
  "MUTUALFUND",
  "INDEX",
]);
export type YahooSearchQuoteType = z.infer<typeof YahooSearchQuoteTypeSchema>;

export const MarketRegimeSchema = z.enum(["growth", "crisis", "recovery"]);
export type MarketRegime = z.infer<typeof MarketRegimeSchema>;

export const XRaySnapshotScopeSchema = z.enum([
  "vehicle",
  "analysis",
  "watchlist",
]);
export type XRaySnapshotScope = z.infer<typeof XRaySnapshotScopeSchema>;

export const XRayHoldingSourceSchema = z.enum([
  "yahoo",
  "manual",
  "manual_override",
]);
export type XRayHoldingSource = z.infer<typeof XRayHoldingSourceSchema>;

export const XRayBlockSourceSchema = z.enum(["yahoo", "manual"]);
export type XRayBlockSource = z.infer<typeof XRayBlockSourceSchema>;

export const XRayCompositionOriginSchema = z.enum([
  "empty",
  "yahoo",
  "manual",
  "hybrid",
]);
export type XRayCompositionOrigin = z.infer<typeof XRayCompositionOriginSchema>;

export const XRayCoverageStatusSchema = z.enum([
  "full",
  "partial",
  "unavailable",
]);
export type XRayCoverageStatus = z.infer<typeof XRayCoverageStatusSchema>;

export const XRaySectorSchema = z.enum([
  "technology",
  "financial_services",
  "healthcare",
  "industrials",
  "consumer_cyclical",
  "communication_services",
  "consumer_defensive",
  "energy",
  "basic_materials",
  "utilities",
  "realestate",
]);
export type XRaySector = z.infer<typeof XRaySectorSchema>;

export const XRayOverlapModeSchema = z.enum(["portfolio_weighted", "equal"]);
export type XRayOverlapMode = z.infer<typeof XRayOverlapModeSchema>;

export const XRayPairOverlapLevelSchema = z.enum(["high", "medium", "low"]);
export type XRayPairOverlapLevel = z.infer<typeof XRayPairOverlapLevelSchema>;

export const ProfileEnrichFieldKeySchema = z.enum([
  "assetManager",
  "category",
  "terBps",
  "aum",
  "dividendYieldBps",
  "description",
]);
export type ProfileEnrichFieldKey = z.infer<typeof ProfileEnrichFieldKeySchema>;

export const ProfileEnrichFieldStatusSchema = z.enum([
  "new",
  "conflict",
  "unchanged",
  "unavailable",
]);
export type ProfileEnrichFieldStatus = z.infer<
  typeof ProfileEnrichFieldStatusSchema
>;

export const MonthlyCloseSuggestionExclusionReasonSchema = z.enum([
  "missing_yahoo_ticker",
  "missing_info_units",
  "non_eur_currency",
  "no_market_data",
  "provider_error",
]);
export type MonthlyCloseSuggestionExclusionReason = z.infer<
  typeof MonthlyCloseSuggestionExclusionReasonSchema
>;

export const StressTestEstimationModeSchema = z.enum([
  "auto",
  "proxy",
  "manual",
]);
export type StressTestEstimationMode = z.infer<
  typeof StressTestEstimationModeSchema
>;

export const StressTestResolvedSourceSchema = z.enum([
  "real_data",
  "category_proxy",
  "manual_override",
]);
export type StressTestResolvedSource = z.infer<
  typeof StressTestResolvedSourceSchema
>;

export const StressTestProxyKeySchema = z.enum([
  "equity_global_eur",
  "bond_eur_aggregate",
  "cash_money_market_eur",
  "mixed_balanced_eur",
  "gold_eur",
  "alternatives_illiquid",
]);
export type StressTestProxyKey = z.infer<typeof StressTestProxyKeySchema>;

export const StressTestDegradationReasonSchema = z.enum([
  "no_analysis_instrument",
  "insufficient_sample",
  "low_r_squared",
  "missing_capture_ratio",
  "incomplete_crisis_window",
  "forced_proxy",
]);
export type StressTestDegradationReason = z.infer<
  typeof StressTestDegradationReasonSchema
>;

export const RetirementMarketProfileSchema = z.enum([
  "prudent",
  "base",
  "optimistic",
  "custom",
]);
export type RetirementMarketProfile = z.infer<
  typeof RetirementMarketProfileSchema
>;

export const RetirementReturnSourceSchema = z.enum([
  "buckets_weighted",
  "default_preset",
  "manual_override",
]);
export type RetirementReturnSource = z.infer<
  typeof RetirementReturnSourceSchema
>;

export const RetirementEventKindSchema = z.enum(["income", "expense"]);
export type RetirementEventKind = z.infer<typeof RetirementEventKindSchema>;

export const RetirementEventFrequencySchema = z.enum(["one_time", "monthly"]);
export type RetirementEventFrequency = z.infer<
  typeof RetirementEventFrequencySchema
>;

export const RetirementEventTemplateKeySchema = z.enum([
  "unemployment",
  "ss_special_agreement",
  "lump_sum",
  "base_expense_change",
  "custom",
]);
export type RetirementEventTemplateKey = z.infer<
  typeof RetirementEventTemplateKeySchema
>;

export const RetirementPhaseSchema = z.enum([
  "accumulation",
  "bridge",
  "pension",
]);
export type RetirementPhase = z.infer<typeof RetirementPhaseSchema>;

export const RetirementSolvencyStatusSchema = z.enum([
  "surplus",
  "tight",
  "depleted",
]);
export type RetirementSolvencyStatus = z.infer<
  typeof RetirementSolvencyStatusSchema
>;

export const RetirementBridgeLiquidityStatusSchema = z.enum([
  "not_applicable",
  "strong",
  "moderate",
  "insufficient",
]);
export type RetirementBridgeLiquidityStatus = z.infer<
  typeof RetirementBridgeLiquidityStatusSchema
>;

export const RetirementSwrStatusSchema = z.enum([
  "comfortable",
  "elevated",
  "high",
]);
export type RetirementSwrStatus = z.infer<typeof RetirementSwrStatusSchema>;

export const RetirementStressStatusSchema = z.enum([
  "robust",
  "moderate",
  "fragile",
]);
export type RetirementStressStatus = z.infer<
  typeof RetirementStressStatusSchema
>;

export const MarketFundSheetSyncStatusSchema = z.enum([
  "idle",
  "syncing",
  "ready",
  "error",
]);
export type MarketFundSheetSyncStatus = z.infer<
  typeof MarketFundSheetSyncStatusSchema
>;
