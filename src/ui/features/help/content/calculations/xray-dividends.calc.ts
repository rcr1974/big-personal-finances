import type { HelpCalculationEntry } from "@/shared/contracts/help.contract";

export const XRAY_DIVIDENDS_CALCULATIONS: readonly HelpCalculationEntry[] = [
  {
    id: "xray-overlap",
    category: "quantitative_market",
    title: "Radiografía X-Ray híbrida y Detector de solapamiento",
    shortSummary:
      "Fusiona hasta 50 posiciones Yahoo + manuales, empareja valores canónicos y mide concentración y solapamiento entre pares.",
    precisionBadge: "Top 50 · BigInt · Matching canónico",
    whatItMeasures:
      "Revela qué empresas y sectores acumulan realmente tus fondos y ETFs al combinarlos, evitando duplicidades ocultas entre vehículos distintos.",
    formula:
      "Exposición_combinada(h) = round( Σ_i (W_i × w_{i,h}) / 10.000 )\nSolapamiento_par(A, B) = Σ_{h ∈ A ∩ B} min(w_{A,h}, w_{B,h})\nNiveles de par: Alto ≥ 15,00 % · Medio ≥ 5,00 % · Bajo < 5,00 %",
    formulaLegend: [
      { symbol: "W_i", meaning: "Peso del instrumento i en el universo cubierto (suma exacta 10.000 bps por método del resto mayor)." },
      { symbol: "w_{i,h}", meaning: "Peso de la compañía h dentro del instrumento i en puntos básicos (hasta 50 posiciones)." },
      { symbol: "Solapamiento_par", meaning: "Porcentaje común mínimo compartido entre dos instrumentos por sus posiciones coincidentes." },
    ],
    steps: [
      "En cada instrumento, fusiona composición Yahoo y ediciones manuales (tope 50 posiciones) preservando siempre las filas manual y manual_override.",
      "Resuelve una clave canónica por compañía: prioriza ticker en mayúsculas; sin ticker, normaliza el nombre (NFD sin tildes, sin sufijos Inc/Corp/PLC/Ltd/S.A./N.V./AG ni Class A/B) y lo vincula al ticker inequívoco del universo.",
      "Pondera los instrumentos cubiertos por su valor de Cartera (portfolio_weighted en Análisis) o de forma equitativa 1/N (equal en Watchlist).",
      "Agrega exposición combinada en BigInt (Top 50 y concentración Top 5), suma sectores ponderados y calcula el solapamiento par a par.",
    ],
    numericExample: {
      title: "Exposición combinada a Microsoft en dos ETFs de cartera",
      rows: [
        { label: "ETF Mundo (30.000 € · W = 75,00 %)", value: "Microsoft 4,00 %" },
        { label: "ETF Nasdaq (10.000 € · W = 25,00 %)", value: "Microsoft 8,00 %" },
        { label: "Exposición combinada (0,75×4 % + 0,25×8 %)", value: "5,00 %", emphasis: "brand" },
        { label: "Aportación al solapamiento del par min(4 %, 8 %)", value: "4,00 %" },
        { label: "Umbral de alerta del par completo", value: "Alto si Σ min ≥ 15,00 %", emphasis: "negative" },
      ],
      takeaway:
        "Aunque inviertas en fondos distintos, el solapamiento mide cuánto de tu cartera acaba concentrado exactamente en las mismas compañías.",
    },
    edgeCases: [
      "La cobertura se clasifica en full (holdings + sectores + mix), partial (al menos un bloque o P/E–P/B) o unavailable; los instrumentos sin holdings ni sectores quedan excluidos del cálculo.",
      "Si la suma de pesos de un instrumento supera 100,00 % (10.000 bps), se activa el aviso hasWeightOverflow sin borrar datos manuales.",
      "En modo portfolio_weighted se excluyen instrumentos no vinculados a un vehículo de Cartera o con valor 0,00 €.",
    ],
    relatedSections: ["analysis", "portfolio", "watchlist"],
    keywords: [
      "x-ray",
      "xray",
      "solapamiento",
      "overlap",
      "top 50",
      "holdings",
      "matching",
      "sectores",
      "concentración",
    ],
  },
  {
    id: "dividends-analytics",
    category: "quantitative_market",
    title: "Agregación anual de dividendos, YoY, CAGR 5A y splits",
    shortSummary:
      "Suma dividendos por participación en micro-unidades enteras (BigInt), calcula YoY y CAGR 5A excluyendo el año parcial.",
    precisionBadge: "Micro-unidades (10⁶) · BigInt",
    whatItMeasures:
      "Resume el histórico de pagos por participación de un fondo, ETF o acción y mide el crecimiento sostenible del dividendo sin distorsiones por años incompletos.",
    formula:
      "Div_año = Σ importe_pago (en micro-unidades 10⁶)\nYoY(t) = round( (Div_t − Div_{t−1}) × 10.000 / Div_{t−1} )\nCAGR_div = (Div_fin / Div_ini)^{1 / (año_fin − año_ini)} − 1   (años completos, span ≤ 5)",
    formulaLegend: [
      { symbol: "Div_año", meaning: "Suma exacta de todos los pagos con fecha en ese año calendario (hasta 6 decimales)." },
      { symbol: "YoY(t)", meaning: "Variación interanual exacta en bps comparada exclusivamente contra el año t − 1." },
      { symbol: "span ≤ 5", meaning: "Distancia en años entre el último año completo con dividendo y el más antiguo en los últimos 5 años." },
    ],
    steps: [
      "Convierte cada importe de dividendo a micro-unidades enteras en BigInt (× 10⁶) y agrupa los pagos por año calendario.",
      "Calcula la variación YoY frente al año inmediatamente anterior (t − 1) con redondeo entero a puntos básicos.",
      "Excluye el año actual parcial (año < currentYear) al evaluar el último año completo y el CAGR de dividendos hasta 5 años.",
      "Ordena cronológicamente los splits corporativos como referencia informativa sin alterar precios ajustados.",
    ],
    numericExample: {
      title: "ETF de distribución con 6 años de historial y año actual parcial",
      rows: [
        { label: "Dividendo anual 2020 (inicio ventana 5A)", value: "1,20 € / part." },
        { label: "Dividendo anual 2024 → 2025 (último completo)", value: "1,45 € → 1,56 €" },
        { label: "Año actual 2026 (parcial, excluido del CAGR)", value: "0,40 €" },
        { label: "Crecimiento YoY 2025 vs 2024", value: "+7,59 %", emphasis: "positive" },
        { label: "CAGR 5 años (2020 → 2025)", value: "+5,39 % anual", emphasis: "brand" },
      ],
      takeaway:
        "Excluir el año en curso evita que un trimestre recién iniciado haga parecer que el dividendo se ha desplomado.",
    },
    edgeCases: [
      "Si el año anterior (t − 1) no registró pagos o fue 0, la variación YoY devuelve N/D (null).",
      "Si existen menos de 2 años completos con pagos positivos dentro de la ventana de 5 años, el CAGR devuelve N/D.",
      "Los fondos de acumulación no reparten dividendos y muestran 0 pagos sin afectar a su rentabilidad total.",
    ],
    relatedSections: ["analysis", "watchlist"],
    keywords: [
      "dividendos",
      "yoy",
      "cagr",
      "splits",
      "distribución",
      "pagos",
      "micro-unidades",
    ],
  },
];
