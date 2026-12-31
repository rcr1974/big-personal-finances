import type { HelpCalculationEntry } from "@/shared/contracts/help.contract";

export const RISK_REGRESSION_CALCULATIONS: readonly HelpCalculationEntry[] = [
  {
    id: "risk-ratios",
    category: "quantitative_market",
    title: "Volatilidad anualizada y ratios Sharpe, Sortino y Calmar",
    shortSummary:
      "Mide la eficiencia rentabilidad-riesgo mensual ajustada a la tasa libre de riesgo (Rf) y a la caída máxima.",
    precisionBadge: "Muestral (N−1) · Mín. 12 m · Rf 2,00 %",
    whatItMeasures:
      "Evalúa cuánta rentabilidad adicional ha generado un instrumento por cada unidad de volatilidad total (Sharpe), volatilidad bajista (Sortino) o drawdown máximo (Calmar).",
    formula:
      "r_{f,m} = (1 + R_f)^{1/12} − 1   ·   σ_anual = s_m × √12\nSharpe = ((r̄_m − r_{f,m}) / s_m) × √12\nSortino = ((r̄_m − r_{f,m}) / DD_m) × √12   con DD_m = √( (1/N) × Σ min(0, r_i − r_{f,m})² )\nCalmar = CAGR / |MaxDrawdown|",
    formulaLegend: [
      { symbol: "R_f", meaning: "Tasa libre de riesgo anual configurable (0,00 % a 20,00 %; por defecto 2,00 %)." },
      { symbol: "s_m", meaning: "Desviación típica muestral (denominador N − 1) de los retornos mensuales." },
      { symbol: "DD_m", meaning: "Desviación a la baja respecto a r_{f,m} promediada sobre los N meses de la serie." },
    ],
    steps: [
      "Exige un mínimo de 12 meses efectivos (MIN_ANALYTICS_MONTHS = 12); con menos meses devuelve N/D.",
      "Convierte la tasa anual Rf a tasa mensual compuesta y calcula el exceso medio mensual (r̄_m − r_{f,m}).",
      "Calcula la volatilidad anualizada escalando la desviación muestral por √12 y obtiene Sharpe y Sortino redondeados a 2 decimales.",
      "Divide el CAGR anualizado entre el valor absoluto del Max Drawdown mensual para obtener el ratio de Calmar.",
    ],
    numericExample: {
      title: "Fondo de renta variable sobre 36 meses con Rf = 2,00 %",
      rows: [
        { label: "Retorno medio mensual (r̄_m) / Rf mensual", value: "0,80 % / 0,1652 %" },
        { label: "Volatilidad mensual s_m / anualizada (× √12)", value: "4,00 % / 13,86 %" },
        { label: "Desviación bajista mensual (DD_m)", value: "2,60 %" },
        { label: "Ratio de Sharpe", value: "0,55", emphasis: "brand" },
        { label: "Ratio de Sortino", value: "0,85", emphasis: "positive" },
        { label: "Ratio de Calmar (CAGR 9,00 % / |−18,00 %|)", value: "0,50" },
      ],
      takeaway:
        "Sortino complementa a Sharpe al penalizar únicamente las desviaciones por debajo de la tasa sin riesgo, no la volatilidad al alza.",
    },
    edgeCases: [
      "Si la varianza muestral o la desviación bajista es ≤ 10⁻¹⁵ (activo sin volatilidad o sin meses por debajo de Rf), Sharpe o Sortino devuelven N/D.",
      "Si el activo nunca ha tenido drawdown (MaxDrawdown = 0,00 %), el ratio de Calmar devuelve N/D.",
      "Si existen huecos en los meses, se muestra un indicador de advertencia (hasMonthlyGaps) sobre la serie.",
    ],
    relatedSections: ["analysis", "watchlist"],
    keywords: [
      "sharpe",
      "sortino",
      "calmar",
      "volatilidad",
      "tasa libre de riesgo",
      "rf",
      "riesgo",
    ],
  },
  {
    id: "benchmark-regression",
    category: "quantitative_market",
    title: "Regresión frente a Benchmark: Beta, Alpha, R² y Capture Ratios",
    shortSummary:
      "Compara un activo contra su índice en meses comunes midiendo sensibilidad, valor añadido y captura alcista/bajista.",
    precisionBadge: "Mín. 12 m comunes · Regresión OLS",
    whatItMeasures:
      "Cuantifica cuánto amplifica o amortigua un instrumento los movimientos del índice (Beta), su exceso anualizado ajustado a riesgo (Alpha), cuánto explica el índice (R²) y su comportamiento asimétrico en meses alcistas y bajistas.",
    formula:
      "β = Cov_muestral(I, B) / Var_muestral(B)   ·   R² = [ Cov(I, B) / √(Var(I)·Var(B)) ]²\nα_m = r̄_I − r_{f,m} − β × (r̄_B − r_{f,m})   ·   α_anual = (1 + α_m)¹² − 1\nCapture_alcista/bajista = Anualizado_geométrico(I_sub) / Anualizado_geométrico(B_sub)",
    formulaLegend: [
      { symbol: "β (Beta)", meaning: "Sensibilidad lineal del activo frente al benchmark (1,00 equivale a moverse en línea)." },
      { symbol: "α_anual (Alpha)", meaning: "Alpha de Jensen mensual anualizado compuesto (usando β sin redondear)." },
      { symbol: "R²", meaning: "Porcentaje (0 % a 100 %) de la varianza del activo explicada por el benchmark." },
      { symbol: "Capture", meaning: "Ratio en meses con r_B > 0 (Upside) o r_B < 0 (Downside); menor de 100 % en bajadas es defensivo." },
    ],
    steps: [
      "Alinea exclusivamente los meses presentes tanto en el instrumento como en el benchmark seleccionado.",
      "Si existen menos de 12 meses comunes, devuelve N/D en todas las métricas de regresión y captura.",
      "Calcula covarianza y varianzas muestrales (N − 1) para obtener Beta (2 decimales), Alpha anualizado (bps) y R² acotado a [0 %, 100 %].",
      "Separa meses comunes alcistas (r_B > 0) y bajistas (r_B < 0), anualiza geométricamente ambos subconjuntos y divide I entre B.",
    ],
    numericExample: {
      title: "Fondo global defensivo frente a MSCI World EUR (36 meses comunes)",
      rows: [
        { label: "Beta (β) y R²", value: "0,85 · R² = 82,00 %" },
        { label: "Alpha mensual (+0,10 %) → anualizado", value: "+1,21 %", emphasis: "positive" },
        { label: "Meses bajistas: índice −20,00 % vs fondo −16,00 %", value: "Downside Capture 80,00 %", emphasis: "brand" },
      ],
      takeaway:
        "Un R² alto confirma que Beta y Alpha son representativos; un Downside Capture de 80 % indica haber caído un 20 % menos que el índice en meses negativos.",
    },
    edgeCases: [
      "Si la varianza del benchmark es ≤ 10⁻¹⁵ o no hay benchmark seleccionado, Beta, Alpha y R² devuelven N/D.",
      "Si no hay meses bajistas (o alcistas) en el periodo común, o algún retorno es ≤ −100 %, el ratio de captura correspondiente devuelve N/D.",
      "El Downside Capture con R² ≥ 30 %, ≥ 24 meses comunes y ≥ 6 meses bajistas alimenta el nivel «Dato real» del Test de estrés.",
    ],
    relatedSections: ["analysis", "watchlist", "stress-test"],
    keywords: [
      "beta",
      "alpha",
      "jensen",
      "r2",
      "r²",
      "upside capture",
      "downside capture",
      "benchmark",
    ],
  },
  {
    id: "correlation-matrix",
    category: "quantitative_market",
    title: "Matriz de correlación mensual de Pearson (−1 a +1)",
    shortSummary:
      "Mide la relación lineal par a par entre instrumentos sobre meses comunes con mínimo 12 m y aviso * < 24 m.",
    precisionBadge: "Pearson muestral · Mín. 12 m · * < 24 m",
    whatItMeasures:
      "Detecta qué activos de tu cartera o Watchlist se mueven al unísono (+1,00), de forma independiente (0,00) o en sentido opuesto (−1,00) para evaluar la diversificación real.",
    formula:
      "r(A, B) = [ Σ (r_{A,t} − r̄_A)(r_{B,t} − r̄_B) / (N − 1) ] / √( Var_muestral(A) × Var_muestral(B) )",
    formulaLegend: [
      { symbol: "N", meaning: "Número exacto de meses comunes entre ambos instrumentos." },
      { symbol: "r(A, B)", meaning: "Coeficiente acotado a [−1,00, +1,00] y redondeado a 2 decimales." },
      { symbol: "* (< 24 m)", meaning: "Indicador isLowSample cuando el par tiene entre 12 y 23 meses comunes." },
    ],
    steps: [
      "Para cada par único (A, B), alinea los meses exactamente comunes entre ambas series mensuales.",
      "Si el par tiene menos de 12 meses comunes (MIN_ANALYTICS_MONTHS = 12), devuelve N/D (null).",
      "Calcula el coeficiente de Pearson muestral (denominador N − 1) y acota el resultado al intervalo [−1,00, +1,00].",
      "Marca isLowSample = true (* < 24 m) si hay menos de 24 meses comunes y fija la diagonal en 1,00 cuando el activo tiene ≥ 12 meses.",
    ],
    numericExample: {
      title: "Par Fondo RV Global frente a Fondo RF EUR (36 meses comunes)",
      rows: [
        { label: "Meses comunes alineados", value: "36 meses (≥ 24 m · muestra sólida)" },
        { label: "Covarianza muestral (Cov)", value: "0,00018" },
        { label: "Producto desviaciones (0,040 × 0,018)", value: "0,00072" },
        { label: "Correlación de Pearson", value: "+0,25", emphasis: "brand" },
      ],
      takeaway:
        "Combinar activos con correlación baja o cercana a cero reduce la volatilidad agregada de la cartera sin renunciar a rentabilidad.",
    },
    edgeCases: [
      "Con menos de 12 meses comunes la celda muestra N/D; entre 12 y 23 meses muestra el valor acompañado del aviso * (< 24 m).",
      "Si uno de los activos tiene varianza ≤ 10⁻¹⁵ (p. ej. monetario totalmente plano), devuelve N/D para evitar división por cero.",
      "La matriz es simétrica (r(A, B) = r(B, A)) y se calcula una única vez por par en memoria.",
    ],
    relatedSections: ["analysis", "watchlist"],
    keywords: [
      "correlación",
      "pearson",
      "matriz",
      "diversificación",
      "12 meses",
      "24 meses",
      "muestra baja",
    ],
  },
];
