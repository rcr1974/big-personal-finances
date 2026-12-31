import type { HelpCalculationEntry } from "@/shared/contracts/help.contract";

export const PORTFOLIO_GOALS_CALCULATIONS: readonly HelpCalculationEntry[] = [
  {
    id: "portfolio-carry-forward",
    category: "wealth_flow",
    title: "Valoración por arrastre (carry-forward) y aportado neto",
    shortSummary:
      "Resuelve el valor histórico de cada vehículo sin huecos y calcula su aportado neto y plusvalía acumulada.",
    precisionBadge: "Céntimos enteros · PortfolioCalculator",
    whatItMeasures:
      "Determina cuánto vale cada vehículo (y la cartera global) en cualquier mes incluso si falta la valoración exacta de ese mes, y compara ese valor con el capital aportado neto.",
    formula:
      "Valor(m) = Última valoración registrada con yearMonth ≤ m  (o initialValueCents si no hay ninguna)\nAportado_vehículo(m) = Valor_inicial + Σ(buy + switch_in) − Σ(sell + switch_out)\nAportado_global(m) = Σ Valor_inicial + Σ(buy) − Σ(sell)   (switch neutro)\nPlusvalía = Valor(m) − Aportado(m)   ·   Rentab.% = Plusvalía / Aportado(m)",
    formulaLegend: [
      { symbol: "isEstimated", meaning: "Verdadero si el vehículo está activo en m y su valoración viene arrastrada de un mes anterior." },
      { symbol: "switch_in / switch_out", meaning: "Traspasos internos entre vehículos: ajustan cada fondo pero se anulan en el total de cartera." },
      { symbol: "Rentab.%", meaning: "Rentabilidad simple acumulada sobre capital aportado neto (N/D si aportado ≤ 0)." },
    ],
    steps: [
      "Si el mes consultado es anterior a startMonth del vehículo, resuelve 0,00 € sin marcarlo como estimado.",
      "Busca la valoración con yearMonth más reciente menor o igual al mes objetivo; si no existe, usa initialValueCents como estimado.",
      "Calcula el aportado neto individual incluyendo compras, ventas y traspasos (switch) hasta el mes objetivo.",
      "Para el total de cartera, suma aportaciones externas (initialValueCents + buy − sell) manteniendo los traspasos internos neutros.",
    ],
    numericExample: {
      title: "Fondo con compra, traspaso entrante y valoración arrastrada",
      rows: [
        { label: "Valor inicial (enero) + compra (febrero)", value: "5.000,00 € + 1.000,00 €" },
        { label: "Traspaso entrante (marzo, neutro en global)", value: "+500,00 €" },
        { label: "Aportado neto del vehículo", value: "6.500,00 €" },
        { label: "Última valoración disponible (febrero · Estimado)", value: "6.950,00 €" },
        { label: "Plusvalía y rentabilidad simple", value: "+450,00 € (+6,92 %)", emphasis: "positive" },
      ],
      takeaway:
        "Los puntos huecos en las gráficas avisan de valoraciones arrastradas y se vuelven sólidos en cuanto registras el cierre del mes.",
    },
    edgeCases: [
      "Los vehículos archivados antes del mes consultado (con saldo 0,00 € tras liquidación) no activan el aviso de cartera estimada.",
      "Si el aportado neto es 0,00 € o negativo (p. ej. tras reembolsos que superan lo invertido), la rentabilidad porcentual devuelve N/D.",
      "El peso de cada posición se calcula como valor del vehículo dividido entre el valor total de la cartera.",
    ],
    relatedSections: ["portfolio", "transactions", "monthly-close", "dashboard"],
    keywords: [
      "carry-forward",
      "arrastre",
      "estimado",
      "aportado neto",
      "plusvalía",
      "traspaso",
      "switch",
    ],
  },
  {
    id: "goals-pace",
    category: "goals_buckets",
    title: "Progreso de objetivos anuales, ritmo esperado y proyección",
    shortSummary:
      "Evalúa objetivos de ahorro, patrimonio o tope de gasto con comparaciones exactas en BigInt y banda ±5 pp.",
    precisionBadge: "BigInt racional · GoalCalculator",
    whatItMeasures:
      "Compara el avance real acumulado de cada objetivo anual contra el ritmo calendario esperado del año y proyecta el cierre estimado a diciembre.",
    formula:
      "Ritmo_esperado = meses_transcurridos / 12 = (5 × meses) / 60\nBanda «En ritmo» = Ritmo_esperado ± 5 pp  (±3 / 60 en BigInt)\nProyección_anual = round(Actual × 12 / meses_transcurridos)",
    formulaLegend: [
      { symbol: "meses_transcurridos", meaning: "12 para años pasados, 0 para años futuros y el número de mes actual (1–12) en el año en curso." },
      { symbol: "Actual", meaning: "Ahorro neto/flujos + priorAccumulated (ahorro), saldo/valor al corte (patrimonio) o gastos + priorAccumulated (tope)." },
      { symbol: "Proyección_anual", meaning: "Extrapolación lineal a fin de año (solo para ahorro anual y tope de gasto)." },
    ],
    steps: [
      "Determina el mes de corte y el ritmo esperado según si el año del objetivo es pasado, actual o futuro.",
      "Calcula el importe actual según el tipo (annual_savings, net_worth_target o spending_cap) y alcance (global, cuentas, vehículos o tipos).",
      "Evalúa el estado con desigualdades racionales exactas en BigInt multiplicando por 60 para evitar errores de coma flotante en la banda ±5 pp.",
      "Para tope de gasto (spending_cap), marca «En alerta» si se alcanza el ≥ 90 % del tope o se supera ritmo + 5 pp, y «Superado» si rebasa el 100 %.",
    ],
    numericExample: {
      title: "Objetivo de ahorro anual evaluado al cierre de junio",
      rows: [
        { label: "Objetivo anual / Mes de corte", value: "12.000,00 € · Junio (6/12)" },
        { label: "Ritmo esperado y banda en ritmo", value: "50,00 % (45,00 % – 55,00 %)" },
        { label: "Ahorro acumulado real", value: "6.900,00 € (57,50 %)", emphasis: "positive" },
        { label: "Estado asignado", value: "Adelantado (≥ 55,00 %)", emphasis: "brand" },
        { label: "Proyección estimada a diciembre", value: "13.800,00 €", emphasis: "positive" },
      ],
      takeaway:
        "La marca vertical de la barra indica dónde deberías estar hoy; mantenerte dentro de ±5 pp asegura el estado «En ritmo».",
    },
    edgeCases: [
      "En objetivos de patrimonio neto (net_worth_target) o con 0 meses transcurridos, la proyección anual devuelve N/D (null).",
      "El campo «Acumulado previo» (priorAccumulatedCents) solo suma en ahorro anual y tope de gasto para incorporar meses anteriores al uso de la app.",
      "En el pulso del Dashboard se priorizan hasta 4 objetivos mostrando primero los que requieren atención (superado, alerta, atrasado).",
    ],
    relatedSections: ["goals", "dashboard", "reports"],
    keywords: [
      "objetivos",
      "ritmo esperado",
      "pace",
      "proyección",
      "tope de gasto",
      "banda",
      "5 pp",
    ],
  },
];
