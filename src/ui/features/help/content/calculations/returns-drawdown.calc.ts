import type { HelpCalculationEntry } from "@/shared/contracts/help.contract";

export const RETURNS_DRAWDOWN_CALCULATIONS: readonly HelpCalculationEntry[] = [
  {
    id: "returns-compound-rule-2b",
    category: "quantitative_market",
    title: "Rentabilidad compuesta, Regla 2B, CAGR y Base 100",
    shortSummary:
      "Resuelve rentabilidades mensuales desde precios, prioriza anuales con Regla 2B y construye CAGR y Base 100.",
    precisionBadge: "En memoria · Regla 2B · BigInt",
    whatItMeasures:
      "Homogeneiza datos anuales explícitos, retornos mensuales y precios de cierre (CSV o Yahoo Finance) para comparar instrumentos de forma coherente y reproducible.",
    formula:
      "r_mensual = round((P_t − P_{t−1}) × 10.000 / P_{t−1})\nAnual compuesto (12 m) = [ ∏_{m=1..12} (10.000 + r_m) / 10.000¹² ] − 1\nCAGR = exp( (1 / N) × Σ ln(1 + r_año) ) − 1",
    formulaLegend: [
      { symbol: "Regla 2B", meaning: "1) Anual explícito prevalece siempre · 2) Si falta, compuesto exacto de 12 meses · 3) Si hay < 12 meses, N/D." },
      { symbol: "P_t / P_{t−1}", meaning: "Precios de cierre convertidos a micro-unidades enteras (× 10⁶, máx. 6 decimales)." },
      { symbol: "Base 100", meaning: "Índice encadenado V_t = V_{t−1} × (1 + r_t) que arranca en 100 tras cada hueco." },
    ],
    steps: [
      "En cada celda mensual, usa el retorno guardado si existe; si solo hay closePrice, deriva el retorno en BigInt frente al cierre del mes anterior.",
      "Aplica la Regla 2B por año: si existe dato anual explícito lo conserva; si no, exige exactamente 12 meses efectivos para componer en BigInt.",
      "Calcula el CAGR anualizado mediante logaritmos (log1p/expm1) sobre los años efectivos del rango (o solo años comunes si el filtro está activo).",
      "Al importar desde Yahoo Finance, toma el último cierre diario válido de cada mes o año y señala el periodo en curso como parcial.",
    ],
    numericExample: {
      title: "Derivación de precio y aplicación de la Regla 2B",
      rows: [
        { label: "Precio cierre nov. → dic.", value: "100,00 € → 102,50 € (+2,50 %)" },
        { label: "12 meses al +1,00 % (sin anual explícito)", value: "+12,68 % (Calculado 12 m)", emphasis: "positive" },
        { label: "Con dato anual explícito cargado (+12,40 %)", value: "+12,40 % (Prevalece Regla 2B)", emphasis: "brand" },
        { label: "Año con solo 11 meses y sin explícito", value: "N/D (missing)" },
      ],
      takeaway:
        "La Regla 2B impide sobrescribir rentabilidades oficiales anuales y evita mostrar años incompletos como si fueran cerrados.",
    },
    edgeCases: [
      "Si un año registra una caída de −100,00 % (pérdida total), el CAGR devuelve N/D porque ln(0) no está definido.",
      "Si existe un salto entre años no consecutivos, la serie Base 100 se reinicia en 100 al reanudarse los datos.",
      "Las rentabilidades están acotadas al rango seguro [−100,00 %, +10.000,00 %] (−10.000 a +1.000.000 bps).",
    ],
    relatedSections: ["analysis", "watchlist"],
    keywords: [
      "regla 2b",
      "2b",
      "cagr",
      "base 100",
      "rentabilidad compuesta",
      "precio cierre",
      "yahoo",
    ],
  },
  {
    id: "drawdown-regimes",
    category: "quantitative_market",
    title: "Drawdown máximo, recuperación y regímenes de mercado",
    shortSummary:
      "Rastrea caídas desde máximos históricos mes a mes y clasifica automáticamente episodios de crisis (≤ −10 %).",
    precisionBadge: "Base 100 mensual · Mín. 12 m",
    whatItMeasures:
      "Cuantifica la peor caída sufrida desde un pico previo, cuánto tardó en recuperarse y en qué meses el índice de referencia atravesó crisis, recuperación o crecimiento.",
    formula:
      "Pico_t = max(Pico_{t−1}, V_t)   ·   DD_t = (V_t / Pico_t) − 1\nCrisis en benchmark ⇔ valle de excursión ≤ −10,00 % (−1.000 bps)",
    formulaLegend: [
      { symbol: "DD_t", meaning: "Drawdown mensual acotado entre −100,00 % y 0,00 % respecto al máximo histórico acumulado." },
      { symbol: "monthsToRecovery", meaning: "Meses de calendario desde el valle (troughMonth) hasta igualar o superar el pico previo." },
      { symbol: "totalDurationMonths", meaning: "Meses totales bajo el agua desde el pico (peakMonth) hasta la recuperación." },
    ],
    steps: [
      "Reconstruye mes a mes la trayectoria Base 100 (iniciando en 100) y actualiza el pico acumulado y el drawdown en bps.",
      "Con al menos 12 meses, localiza el valle más profundo, el último pico anterior y el primer mes posterior con valor ≥ pico.",
      "En el benchmark seleccionado, identifica toda excursión fuera de máximos cuyo valle sea ≤ −10,00 %.",
      "Etiqueta cada tramo de crisis como «Crisis» (caída hasta valle), «Recuperación» (mes siguiente al valle hasta nuevo máximo) y el resto como «Crecimiento».",
    ],
    numericExample: {
      title: "Caída del 20 % desde máximos y posterior recuperación",
      rows: [
        { label: "Máximo previo (2021-12)", value: "Base 125,00" },
        { label: "Valle de la caída (2022-09)", value: "Base 100,00" },
        { label: "Drawdown máximo", value: "−20,00 % (episodio de crisis)", emphasis: "negative" },
        { label: "Recuperación de máximos (2024-01)", value: "Base 126,25", emphasis: "positive" },
        { label: "Tiempo valle → recuperación / Duración total", value: "16 meses / 25 meses", emphasis: "brand" },
      ],
      takeaway:
        "No basta con mirar la profundidad de la caída: la duración total bajo el agua mide la paciencia real que exige el activo.",
    },
    edgeCases: [
      "Con menos de 12 meses efectivos, el resumen de Max Drawdown y los regímenes de mercado devuelven N/D / vacíos.",
      "Si el activo aún no ha recuperado su pico al cierre de la serie, isRecovered es falso y se informan los meses transcurridos desde el valle.",
      "En la tabla de episodios de crisis, un instrumento devuelve N/D si le falta algún mes dentro de la ventana pico→valle.",
    ],
    relatedSections: ["analysis", "watchlist"],
    keywords: [
      "drawdown",
      "max drawdown",
      "regímenes",
      "crisis",
      "recuperación",
      "underwater",
      "-10%",
    ],
  },
  {
    id: "rolling-returns",
    category: "quantitative_market",
    title: "Rentabilidades móviles (Rolling Returns 3A y 5A)",
    shortSummary:
      "Evalúa la consistencia histórica calculando el CAGR de todas las ventanas consecutivas de 36 y 60 meses.",
    precisionBadge: "Ventanas continuas · 36 m / 60 m",
    whatItMeasures:
      "Responde a qué rentabilidad anualizada habrías obtenido entrando en cualquier mes histórico y manteniendo el activo exactamente 3 o 5 años.",
    formula:
      "CAGR_rolling(t, W) = exp( (12 / W) × Σ_{k = t−W+1..t} ln(1 + r_k) ) − 1",
    formulaLegend: [
      { symbol: "W", meaning: "Tamaño de la ventana móvil: 36 meses (3 años) o 60 meses (5 años)." },
      { symbol: "Mediana", meaning: "Valor central de todas las ventanas ordenadas (media de los dos centrales si el total es par)." },
      { symbol: "% positivas", meaning: "Proporción de ventanas móviles con CAGR estrictamente mayor que 0,00 %." },
    ],
    steps: [
      "Recorre cronológicamente la serie mensual comprobando que cada mes sea exactamente el siguiente al anterior.",
      "Si detecta un hueco entre meses, reinicia el contador de racha para no mezclar periodos discontinuos.",
      "Cuando la racha consecutiva alcanza W meses (36 o 60), calcula el CAGR anualizado de esa ventana y lo registra en su mes final.",
      "Resume el total de ventanas válidas, la peor ventana, la mediana, la mejor ventana y el porcentaje de ventanas positivas.",
    ],
    numericExample: {
      title: "Ventanas móviles de 3 años (36 m) sobre 6 años consecutivos",
      rows: [
        { label: "Serie mensual consecutiva", value: "72 meses (sin huecos)" },
        { label: "Ventanas móviles generadas (72 − 36 + 1)", value: "37 ventanas" },
        { label: "Ejemplo de ventana (+33,10 % acumulado en 3A)", value: "+10,00 % CAGR anualizado", emphasis: "brand" },
        { label: "Lectura de consistencia", value: "Peor · Mediana · Mejor · % > 0 %" },
      ],
      takeaway:
        "Las rentabilidades móviles eliminan el sesgo de elegir una fecha concreta de entrada y muestran el rango realista de resultados.",
    },
    edgeCases: [
      "Si no existe ninguna racha ininterrumpida de al menos 36 (o 60) meses, el bloque muestra 0 ventanas y métricas N/D.",
      "Un solo mes faltante en mitad de la serie rompe las ventanas que lo atraviesan sin interpolar datos ficticios.",
      "En caso de empate en la mejor o peor ventana, se selecciona la de fecha final más reciente.",
    ],
    relatedSections: ["analysis", "watchlist"],
    keywords: [
      "rolling",
      "ventanas móviles",
      "36 meses",
      "60 meses",
      "3a",
      "5a",
      "mediana",
      "consistencia",
    ],
  },
];
