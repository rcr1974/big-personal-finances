import {
  integer,
  sqliteTable,
  text,
  uniqueIndex,
  type AnySQLiteColumn,
} from "drizzle-orm/sqlite-core";
import type {
  StressTestEstimationMode,
  StressTestProxyKey,
} from "@/shared/contracts/enums.contract";

export function createStressTestTables(params: {
  readonly defaultUserId: string;
  readonly vehicleIdRef: () => AnySQLiteColumn;
}) {
  const { defaultUserId, vehicleIdRef } = params;

  const stressTestAssumptions = sqliteTable(
    "stress_test_assumptions",
    {
      id: text("id").primaryKey(),
      userId: text("user_id").notNull().default(defaultUserId),
      vehicleId: text("vehicle_id")
        .notNull()
        .references(vehicleIdRef, { onDelete: "cascade" }),
      mode: text("mode").$type<StressTestEstimationMode>().notNull(),
      proxyKey: text("proxy_key").$type<StressTestProxyKey>(),
      manualSensitivityBps: integer("manual_sensitivity_bps"),
      manualCrisisShockBps: integer("manual_crisis_shock_bps"),
      notes: text("notes"),
      updatedAt: text("updated_at").notNull(),
    },
    (table) => [
      uniqueIndex("stress_test_assumptions_user_vehicle_idx").on(
        table.userId,
        table.vehicleId,
      ),
    ],
  );

  const stressTestCustomCrises = sqliteTable("stress_test_custom_crises", {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().default(defaultUserId),
    name: text("name").notNull(),
    peakMonth: text("peak_month").notNull(),
    troughMonth: text("trough_month").notNull(),
    recoveryMonths: integer("recovery_months").notNull(),
    msciWorldDrawdownBps: integer("msci_world_drawdown_bps").notNull(),
    balanced6040DrawdownBps: integer("balanced_6040_drawdown_bps").notNull(),
    bondEurDrawdownBps: integer("bond_eur_drawdown_bps").notNull(),
    cashEurDrawdownBps: integer("cash_eur_drawdown_bps").notNull(),
    goldEurDrawdownBps: integer("gold_eur_drawdown_bps").notNull(),
    alternativesDrawdownBps: integer("alternatives_drawdown_bps").notNull(),
    description: text("description"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  });

  return { stressTestAssumptions, stressTestCustomCrises };
}
