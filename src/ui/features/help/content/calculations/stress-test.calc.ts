import type { HelpCalculationEntry } from "@/shared/contracts/help.contract";

export const STRESS_TEST_CALCULATIONS: readonly HelpCalculationEntry[] = [
  {
    id: "stress-sensitivity-runway",
    category: "stress_retirement",
    title: "Test de estrés: Cascada de 3 niveles y colchón de liquidez (Runway)",
    shortSummary:
      "Estima caídas por vehículo con cascada Manual → Dato real (R² ≥ 30 %, ≥ 24 m, ≥ 6 bajistas) → Proxy EUR y mide meses cubiertos.",
    precisionBadge: "Cascada 3 niveles · BigInt · Offline",
    whatItMeasures:
      "Simula sin modificar tu patrimonio cuánto caería tu cartera ante un desplome del MSCI World EUR (−10 %, −20 %, −30 % o −X %) y cuántos meses de gasto cubre tu colchón de liquidez.",
    formula:
      "Shock_vehículo = clamp( round(Shock_índice × Sensibilidad / 10.000), −99 %, +50 % )\nImpacto_€ = max(0, Valor + round(Valor × Shock_vehículo / 10.000)) − Valor\nRunway (meses) = Cubo_1_Seguridad / Gasto_mensual_efectivo\nCobertura_recuperación = Cubo_1_Seguridad / (Gasto_mensual × Meses_recuperación)",
    formulaLegend: [
      { symbol: "Puertas Dato real", meaning: "Exige ≥ 24 meses comunes, ≥ 6 meses bajistas del índice y R² ≥ 30,00 % (3.000 bps)." },
      { symbol: "Proxies EUR", meaning: "6 categorías por defecto: RV 100 %, Mixto 64 %, Alternativos 50 %, RF 20 %, Oro 10 %, Monetario 0 %." },
      { symbol: "Gasto_mensual_efectivo", meaning: "Gasto manual editable o promedio de los últimos hasta 12 meses cerrados." },
    ],
    steps: [
      "Fija el shock de escenario sobre MSCI World EUR (−1 % a −90 %, por defecto −20 %) usando la serie mensual del usuario (si ≥ 24 m) o la serie embebida 2007–2025.",
      "Para cada vehículo activo, aplica la cascada de 3 niveles: (1) sensibilidad manual (−200 % a +300 %), (2) Downside Capture real si supera las 3 puertas (≥ 24 m, ≥ 6 bajistas, R² ≥ 30 %), o (3) proxy EUR automático por Cubo → KID → tipo.",
      "Calcula impacto en céntimos en BigInt (las cuentas de efectivo tienen 0 % de caída de mercado) y agrega por cubo y top 2 contribuyentes de pérdida.",
      "Divide el saldo del Cubo 1 (Seguridad y liquidez) entre el gasto mensual efectivo para obtener el runway en décimas de mes y su cobertura frente a la recuperación.",
    ],
    numericExample: {
      title: "Escenario MSCI World −20,00 % con dos fondos y colchón Cubo 1",
      rows: [
        { label: "Fondo RV 50.000 € (Dato real: 36 m, 11 baj., R² 88 %, Capt. 95 %)", value: "−19,00 % (−9.500,00 €)", emphasis: "negative" },
        { label: "Fondo RF 20.000 € (R² 12 % < 30 % → Proxy RF 20 %)", value: "−4,00 % (−800,00 €)" },
        { label: "Impacto total sobre cartera de 70.000,00 €", value: "−10.300,00 € (−14,71 %)", emphasis: "negative" },
        { label: "Colchón Cubo 1 (18.000 €) / gasto medio 12 m (1.500 €/mes)", value: "12,0 meses de runway", emphasis: "brand" },
      ],
      takeaway:
        "Las tres puertas estadísticas impiden que un activo con pocos datos o baja correlación con la bolsa genere caídas irreales.",
    },
    edgeCases: [
      "El shock efectivo de un vehículo queda siempre acotado a [−99,00 %, +50,00 %] y su valor post-estrés nunca baja de 0,00 €.",
      "Si no hay meses cerrados ni gasto mensual personalizado (> 0), el runway y la cobertura de recuperación devuelven N/D.",
      "Las simulaciones son 100 % no destructivas y operan offline sin alterar cuentas, valoraciones ni transacciones.",
    ],
    relatedSections: ["stress-test", "buckets", "analysis"],
    keywords: [
      "estrés",
      "stress test",
      "sensibilidad",
      "runway",
      "colchón",
      "r²",
      "30%",
      "proxy",
      "cascada",
    ],
  },
  {
    id: "stress-crisis-replay",
    category: "stress_retirement",
    title: "Replay de crisis históricas EUR y episodios personalizados",
    shortSummary:
      "Aplica a tu cartera actual las caídas reales o por proxy de 4 crisis históricas EUR (y episodios propios) frente a MSCI World y 60/40.",
    precisionBadge: "4 episodios EUR · Ventana (pico, valle]",
    whatItMeasures:
      "Responde a cuánto habría caído tu cartera actual en episodios históricos reales en euros (2007–2009, 2018, COVID 2020 y 2022) o en escenarios propios de crisis.",
    formula:
      "Shock_real_crisis = [ ∏_{m ∈ (peak, trough]} (1 + r_m) ] − 1   (si cobertura 100 %)\nDelta_vs_benchmark = Drawdown_cartera − Drawdown_referencia",
    formulaLegend: [
      { symbol: "(peak, trough]", meaning: "Meses desde el siguiente al pico hasta el valle inclusive (si coinciden, ese único mes)." },
      { symbol: "4 episodios EUR", meaning: "GFC 2007–09 (−48,5 % / 49 m), 2018 (−12,1 % / 4 m), COVID 2020 (−20,1 % / 10 m) e Inflación 2022 (−16,7 % / 18 m)." },
      { symbol: "Delta_vs_benchmark", meaning: "Diferencia en puntos porcentuales frente a MSCI World EUR y 60/40 EUR (+ indica caer menos)." },
    ],
    steps: [
      "Construye la ventana mensual (peakMonth, troughMonth] del episodio seleccionado (sistema o personalizado, hasta 100 propios).",
      "Resuelve cada vehículo con la misma cascada de 3 niveles: (1) caída manual de crisis, (2) rentabilidad compuesta real si tiene el 100 % de los meses de la ventana, o (3) caída curada del proxy EUR en ese episodio.",
      "Agrega pérdidas en céntimos y calcula el drawdown porcentual de la cartera completa.",
      "Compara el drawdown resultante frente a MSCI World EUR y frente a una cartera 60/40 EUR de referencia.",
    ],
    numericExample: {
      title: "Replay del Shock de inflación y tipos 2022 (2021-12 → 2022-09)",
      rows: [
        { label: "Referencia MSCI World EUR / 60-40 EUR", value: "−16,70 % / −15,60 % (recup. 18 m)" },
        { label: "RV Global 60.000 € (dato real completo ene–sep 2022)", value: "−15,00 % (−9.000,00 €)", emphasis: "negative" },
        { label: "Monetario EUR 40.000 € (proxy 2022: −0,20 %)", value: "−0,20 % (−80,00 €)" },
        { label: "Caída total de la cartera (100.000,00 €)", value: "−9.080,00 € (−9,08 %)", emphasis: "brand" },
        { label: "Ventaja relativa frente a MSCI World EUR", value: "+7,62 pp menos de caída", emphasis: "positive" },
      ],
      takeaway:
        "El episodio de 2022 es clave porque modela la caída simultánea de renta variable (−16,70 %) y renta fija EUR (−16,40 %).",
    },
    edgeCases: [
      "Si falta un solo mes en la serie del instrumento dentro de la ventana (peak, trough], degrada automáticamente a proxy con motivo incomplete_crisis_window.",
      "En crisis con refugio (p. ej. oro +38,00 % o deuda core +2,50 % en 2007–2009), un activo puede amortiguar pérdidas con impacto positivo.",
      "Las cuentas de efectivo permanecen estables (0 % de caída de mercado) y no sufren drawdown bursátil.",
    ],
    relatedSections: ["stress-test", "analysis"],
    keywords: [
      "replay",
      "crisis",
      "2007",
      "2008",
      "covid",
      "2020",
      "2022",
      "60/40",
      "msci world",
      "episodios",
    ],
  },
];
