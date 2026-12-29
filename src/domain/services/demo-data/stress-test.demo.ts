import {
  createCustomStressCrisis,
  type CustomStressCrisis,
} from "@/domain/entities/CustomStressCrisis";
import {
  createStressTestAssumption,
  type StressTestAssumption,
} from "@/domain/entities/StressTestAssumption";
import type { DemoBuildContext } from "./deterministic-ids";
import type { DemoVehicleRefs } from "./portfolio-goals.demo";

export interface DemoStressTestDataResult {
  readonly stressTestAssumptions: readonly StressTestAssumption[];
  readonly stressTestCustomCrises: readonly CustomStressCrisis[];
}

export function buildDemoStressTestData(params: {
  readonly ctx: DemoBuildContext;
  readonly vehicleRefs: DemoVehicleRefs;
}): DemoStressTestDataResult {
  const { ctx, vehicleRefs } = params;
  const { userId, nowIso, id } = ctx;

  const stressTestAssumptions: StressTestAssumption[] = [
    createStressTestAssumption({
      id: id("demo:stress:assumption:pension"),
      userId,
      vehicleId: vehicleRefs.pension.id,
      mode: "proxy",
      proxyKey: "mixed_balanced_eur",
      notes: "Plan indexado modelado como cartera mixta global 60/40 en EUR.",
      updatedAt: nowIso,
    }),
    createStressTestAssumption({
      id: id("demo:stress:assumption:stock"),
      userId,
      vehicleId: vehicleRefs.stock.id,
      mode: "manual",
      proxyKey: "equity_global_eur",
      manualSensitivityBps: 11500,
      manualCrisisShockBps: -3500,
      notes: "Acción individual con mayor sensibilidad estimada a caídas.",
      updatedAt: nowIso,
    }),
  ];

  const stressTestCustomCrises: CustomStressCrisis[] = [
    createCustomStressCrisis({
      id: id("demo:stress:crisis:eurozone_2011"),
      userId,
      name: "Crisis de deuda soberana europea (2011–2012)",
      peakMonth: "2011-04",
      troughMonth: "2012-05",
      recoveryMonths: 14,
      msciWorldDrawdownBps: -1820,
      balanced6040DrawdownBps: -940,
      bondEurDrawdownBps: 310,
      cashEurDrawdownBps: 80,
      goldEurDrawdownBps: 1950,
      alternativesDrawdownBps: -1100,
      description:
        "Episodio histórico en EUR marcado por tensiones periféricas en la Eurozona y refugio en oro y deuda core.",
      nowIso,
      maxYearMonth: ctx.currentMonth,
    }),
  ];

  return {
    stressTestAssumptions,
    stressTestCustomCrises,
  };
}
