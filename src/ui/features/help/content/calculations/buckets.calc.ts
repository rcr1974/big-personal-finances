import type { HelpCalculationEntry } from "@/shared/contracts/help.contract";

export const BUCKETS_CALCULATIONS: readonly HelpCalculationEntry[] = [
  {
    id: "buckets-rebalance-kid",
    category: "goals_buckets",
    title: "Desviación de cubos patrimoniales, rebalanceo y KID ponderado",
    shortSummary:
      "Compara el peso real de los 4 cubos frente a sus objetivos y bandas, sugiere ajustes en € y pondera el riesgo KID (0–7).",
    precisionBadge: "Puntos básicos (bps) · BigInt",
    whatItMeasures:
      "Controla la asignación estratégica de tus activos positivos en 4 cubos fijos, indica qué cubos salen de su banda de tolerancia y resume el nivel de riesgo KID medio ponderado.",
    formula:
      "Peso_real(bps) = round(Valor_cubo × 10.000 / Total_positivo)\nDesviación(bps) = Peso_real − Objetivo   ·   Alerta si |Desviación| > Tolerancia\nAjuste_€ = round(Total_positivo × Objetivo / 10.000) − Valor_cubo\nKID_ponderado = Σ(Valor_i × KID_i) / Σ(Valor_i con KID informado)",
    formulaLegend: [
      { symbol: "Objetivo / Tolerancia", meaning: "Por defecto 15 % / 35 % / 40 % / 10 % con banda ±5,00 pp (500 bps); la suma debe ser 100,00 %." },
      { symbol: "Ajuste_€", meaning: "Importe positivo (+) a añadir o negativo (−) a reducir para volver al peso objetivo exacto." },
      { symbol: "KID_ponderado", meaning: "Media ponderada por valor en escala 0–7 (almacenada en centésimas) con su % de cobertura." },
    ],
    steps: [
      "Reúne únicamente las cuentas y vehículos activos con saldo o valor estrictamente positivo en el mes de corte.",
      "Asigna cada activo a uno de los 4 cubos (Seguridad, Renta defensiva, Crecimiento líquido, Alternativos) o a «Sin asignar».",
      "Calcula el peso real en puntos básicos (redondeo half-away-from-zero en BigInt), la desviación y el importe de ajuste sugerido.",
      "Dispara «Rebalanceo requerido» cuando |desviación| supera la banda de tolerancia y pondera el KID solo sobre activos con KID informado.",
    ],
    numericExample: {
      title: "Cubo 3 (Crecimiento líquido) sobreponderado tras subidas de bolsa",
      rows: [
        { label: "Patrimonio positivo total", value: "100.000,00 €" },
        { label: "Objetivo Cubo 3 (banda ±5,00 pp)", value: "40,00 % (40.000,00 €)" },
        { label: "Valor y peso real actual", value: "47.500,00 € (47,50 %)" },
        { label: "Desviación y estado", value: "+7,50 pp · Rebalanceo requerido", emphasis: "negative" },
        { label: "Ajuste sugerido", value: "−7.500,00 €", emphasis: "brand" },
        { label: "KID medio (30.000 € KID 4 + 17.500 € KID 5)", value: "4,37 / 7 (100 % cobertura)" },
      ],
      takeaway:
        "El ajuste en euros te indica exactamente cuánto traspasar o redirigir con nuevas aportaciones para devolver el cubo a su objetivo.",
    },
    edgeCases: [
      "Los activos sin cubo asignado entran en el denominador total positivo y aparecen en la fila «Sin asignar».",
      "Si ningún activo de un cubo tiene nivel KID informado, el KID ponderado devuelve N/D y cobertura 0,00 %.",
      "Las cuentas con saldo negativo o cero y los vehículos archivados no entran en el cálculo de pesos ni de KID.",
    ],
    relatedSections: ["buckets", "accounts", "portfolio", "reports"],
    keywords: [
      "cubos",
      "rebalanceo",
      "bandas",
      "tolerancia",
      "kid",
      "riesgo",
      "asignación",
    ],
  },
  {
    id: "buckets-modified-dietz",
    category: "goals_buckets",
    title: "Rentabilidad anual y YTD por cubos (Modified Dietz en BigInt)",
    shortSummary:
      "Calcula la rentabilidad ponderada por dinero de cada cubo y del patrimonio total respetando el momento de cada flujo.",
    precisionBadge: "Puntos básicos (bps) · BigInt",
    whatItMeasures:
      "Estima el rendimiento porcentual anual (o YTD hasta el mes de corte) de cada cubo descontando el efecto distorsionador de aportaciones y reembolsos realizados a lo largo del año.",
    formula:
      "G = V_fin − V_ini − F_neto\nBase_2M = V_ini × 2M + Σ [ F_m × (2(M − m) + 1) ]\nRentabilidad(bps) = round( G × 10.000 × 2M / Base_2M )",
    formulaLegend: [
      { symbol: "M", meaning: "Número de meses del periodo (12 en años cerrados; mes actual en YTD)." },
      { symbol: "G", meaning: "Ganancia o pérdida neta de mercado (las cuentas bancarias aportan G = 0)." },
      { symbol: "2(M − m) + 1", meaning: "Peso exacto de mitad de mes en escala 2M para el flujo neto del mes m (sin decimales)." },
    ],
    steps: [
      "Para cada año (desde el año en curso YTD hacia atrás hasta el primer activo), fija el corte inicial en diciembre del año previo.",
      "En vehículos existentes al inicio, pondera su valor inicial por 2M; si nacieron en un mes m₀ del año, pondera initialValueCents por 2(M − m₀ + 1).",
      "Suma cada flujo mensual neto (compras/traspasos entrantes menos ventas/salientes) con peso de mitad de mes 2(M − m) + 1 en BigInt.",
      "Incluye el capital ponderado de las cuentas de efectivo en el denominador (con ganancia 0) para reflejar el efecto real de la liquidez en cada cubo y en el total.",
    ],
    numericExample: {
      title: "Cubo de crecimiento en un año completo (M = 12) con aportación en julio",
      rows: [
        { label: "Valor inicial (dic. previo · peso 24/24)", value: "10.000,00 €" },
        { label: "Aportación en julio (m = 7 · peso 11/24)", value: "+2.000,00 €" },
        { label: "Valor final (diciembre)", value: "13.100,00 €" },
        { label: "Ganancia neta de mercado (G)", value: "+1.100,00 €", emphasis: "positive" },
        { label: "Capital medio ponderado (Base_2M / 24)", value: "10.916,67 €" },
        { label: "Rentabilidad Modified Dietz", value: "+10,08 %", emphasis: "brand" },
      ],
      takeaway:
        "Modified Dietz evita confundir aportaciones nuevas con rentabilidad real y mantiene precisión entera en BigInt.",
    },
    edgeCases: [
      "Si el capital ponderado (Base_2M) es ≤ 0 o el resultado excede el rango [−10.000 %, +10.000 %], la celda devuelve N/D (null).",
      "Los vehículos con valoración arrastrada o cuentas con el mes sin cerrar marcan el indicador de valor estimado en la celda.",
      "Las cuentas remuneradas registran sus intereses como ingresos operativos de flujo, por lo que su ganancia de mercado en Modified Dietz es 0,00 €.",
    ],
    relatedSections: ["buckets", "reports"],
    keywords: [
      "modified dietz",
      "dietz",
      "ytd",
      "rentabilidad anual",
      "cubos",
      "bigint",
      "ponderada por dinero",
    ],
  },
];
