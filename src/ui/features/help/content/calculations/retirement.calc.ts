import type { HelpCalculationEntry } from "@/shared/contracts/help.contract";

export const RETIREMENT_CALCULATIONS: readonly HelpCalculationEntry[] = [
  {
    id: "retirement-projection-mc",
    category: "stress_retirement",
    title: "Proyección de jubilación (euros constantes, 19 % fiscal y Monte Carlo)",
    shortSummary:
      "Proyecta capital mes a mes en euros de hoy, estima impuestos sobre plusvalía (19 %) y ejecuta 1.500 simulaciones Mulberry32.",
    precisionBadge: "Monte Carlo determinista · Mulberry32 · 1.500 iter.",
    whatItMeasures:
      "Comprueba si tu patrimonio, ahorro futuro y pensión neta sostienen tu gasto hasta el horizonte elegido (def. 92 años), cuantifica 3 palancas si hay déficit y mide la probabilidad de supervivencia ante la secuencia de retornos.",
    formula:
      "r_m = (1 + r_real)^{1/12} − 1   ·   g = max(0, (C − Coste) / C)\nt_eff = min(50 %, t_fiscal × g)   ·   Rescate_bruto = round(Neto / (1 − t_eff))\nPensión_neta_12 = round(Bruta_14 × 14 × (1 − IRPF) / 12)\nMC mensual: r_{t,m} = exp((ln(1 + r_real) − 0,5·σ²)/12 + (σ/√12)·Z) − 1",
    formulaLegend: [
      { symbol: "r_real / σ", meaning: "Rentabilidad real (descontada inflación) y volatilidad ponderadas por tus cubos (matriz 5×5, σ ∈ [1 %, 20 %])." },
      { symbol: "t_fiscal (19 %)", meaning: "Retención estimada por defecto (0 %–50 %) aplicada únicamente sobre la fracción de plusvalía acumulada g." },
      { symbol: "Z (Mulberry32)", meaning: "Variable normal estándar generada por Box-Muller desde PRNG determinista Mulberry32 (semilla 20260419)." },
    ],
    steps: [
      "Deriva rentabilidad real (Prudente / Base / Optimista) y volatilidad ponderando tus saldos por cubos (excluyendo Cubo 4 ilíquidos por defecto; fallback 2,0 % / 3,5 % / 5,0 % y σ = 10 % sin patrimonio).",
      "Simula mes a mes las 3 fases (acumulación, puente previo a pensión y pensión) en euros constantes de hoy, erosionando eventos no indexados con la inflación de referencia (def. 2,00 %).",
      "En meses con déficit, calcula el rescate bruto aplicando retención (def. 19 %) solo a la plusvalía proporcional y reduce el coste fiscal; si el plan se agota, busca por bisección 3 palancas (paso 5 € o +años).",
      "En la prueba de estrés Monte Carlo, ejecuta 1.500 trayectorias log-normales reproducibles y reporta percentiles P10–P90, edad de agotamiento P10 y tasa de supervivencia (≥ 80 % robusto, ≥ 60 % moderado).",
    ],
    numericExample: {
      title: "Rescate neto con plusvalía del 30 %, pensión 14→12 y Monte Carlo",
      rows: [
        { label: "Capital 100.000 € / Coste fiscal 70.000 € (plusvalía 30 %)", value: "Tipo efectivo: 19 % × 30 % = 5,70 %" },
        { label: "Déficit neto mensual 1.000,00 € → Rescate bruto", value: "1.060,45 € (60,45 € impuesto est.)", emphasis: "brand" },
        { label: "Conversor pensión: 2.100,00 € × 14 pagas (IRPF 15 %)", value: "2.082,50 € / mes netos (12 pagas)" },
        { label: "Monte Carlo (1.290 / 1.500 trayectorias sobreviven a 92 años)", value: "86,00 % · Plan robusto (≥ 80 %)", emphasis: "positive" },
      ],
      takeaway:
        "Aplicar el 19 % únicamente sobre la ganancia acumulada —y no sobre todo el rescate— refleja con mucha mayor fidelidad la fiscalidad real del ahorro en España.",
    },
    edgeCases: [
      "Diagnóstico de solvencia: holgado si el capital final cubre ≥ 12 meses de gasto, ajustado si sobrevive con menos y agotado si llega a 0 antes del horizonte.",
      "Tasa de retirada bruta (SWR pico): cómoda ≤ 4,00 %, elevada hasta 5,50 % y alta > 5,50 %. Liquidez puente: sólida si Cubo 1 cubre ≥ 24 meses (o todo el puente), moderada ≥ 12 m.",
      "Con volatilidad 0 % el simulador Monte Carlo reproduce exactamente la trayectoria determinista sin ruido aleatorio.",
    ],
    relatedSections: ["retirement", "buckets", "stress-test"],
    keywords: [
      "jubilación",
      "monte carlo",
      "mulberry32",
      "1.500",
      "19%",
      "plusvalía",
      "euros constantes",
      "swr",
      "14 pagas",
      "palancas",
    ],
  },
];
