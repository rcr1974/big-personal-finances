import { deterministicUuid } from "./utils.mjs";

export function buildSyntheticStressTest({ timeline, vehIds }) {
  const { exportedAt } = timeline;

  const stressTestAssumptions = [
    {
      id: deterministicUuid("stress:assumption:vanguard_global"),
      vehicleId: vehIds.vanguardGlobal,
      mode: "auto",
      proxyKey: "equity_global_eur",
      manualSensitivityBps: null,
      manualCrisisShockBps: null,
      notes: "Cascada automática con histórico vinculado en Análisis.",
      updatedAt: exportedAt,
    },
    {
      id: deterministicUuid("stress:assumption:pension"),
      vehicleId: vehIds.pension,
      mode: "proxy",
      proxyKey: "mixed_balanced_eur",
      manualSensitivityBps: null,
      manualCrisisShockBps: null,
      notes: "Plan de pensiones indexado modelado con proxy 60/40 EUR.",
      updatedAt: exportedAt,
    },
    {
      id: deterministicUuid("stress:assumption:gold_etf"),
      vehicleId: vehIds.goldEtf,
      mode: "proxy",
      proxyKey: "gold_eur",
      manualSensitivityBps: null,
      manualCrisisShockBps: null,
      notes: "ETC de oro físico en EUR con comportamiento refugio.",
      updatedAt: exportedAt,
    },
    {
      id: deterministicUuid("stress:assumption:inditex"),
      vehicleId: vehIds.inditex,
      mode: "manual",
      proxyKey: "equity_global_eur",
      manualSensitivityBps: 11500,
      manualCrisisShockBps: -3600,
      notes: "Acción individual europea con mayor sensibilidad a caídas.",
      updatedAt: exportedAt,
    },
  ];

  const stressTestCustomCrises = [
    {
      id: deterministicUuid("stress:crisis:dotcom_2000"),
      name: "Burbuja Dot-com (2000–2003)",
      peakMonth: "2000-08",
      troughMonth: "2003-03",
      recoveryMonths: 62,
      msciWorldDrawdownBps: -5350,
      balanced6040DrawdownBps: -2900,
      bondEurDrawdownBps: 1650,
      cashEurDrawdownBps: 820,
      goldEurDrawdownBps: 1400,
      alternativesDrawdownBps: -2200,
      description:
        "Pinchazo tecnológico y apreciación del euro frente al dólar durante 2000–2003.",
      createdAt: exportedAt,
      updatedAt: exportedAt,
    },
    {
      id: deterministicUuid("stress:crisis:eurozone_2011"),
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
        "Tensiones periféricas en la Eurozona con comportamiento refugio del oro y liquidez EUR.",
      createdAt: exportedAt,
      updatedAt: exportedAt,
    },
  ];

  return {
    stressTestAssumptions,
    stressTestCustomCrises,
  };
}
