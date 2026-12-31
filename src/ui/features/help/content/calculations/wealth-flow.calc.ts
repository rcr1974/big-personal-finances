import type { HelpCalculationEntry } from "@/shared/contracts/help.contract";

export const WEALTH_FLOW_CALCULATIONS: readonly HelpCalculationEntry[] = [
  {
    id: "balance-cascade",
    category: "wealth_flow",
    title: "Saldos bancarios en cascada histórica",
    shortSummary:
      "Recalcula el saldo de cada cuenta mes a mes desde su mes de inicio sin sobrescribir el histórico.",
    precisionBadge: "Céntimos enteros · BalanceCalculator",
    whatItMeasures:
      "Determina el saldo de apertura y cierre de cada cuenta en cualquier mes a partir de su saldo inicial, sus ingresos, gastos, movimientos de capital y ajustes de cuadre.",
    formula:
      "Saldo_final(m) = Saldo_inicial(m) + Ingresos(m) − Gastos(m) + Mov_capital(m) + Ajuste(m)\nSaldo_inicial(m) = Saldo_final(m − 1)   (con Saldo_inicial(startMonth) = initialBalanceCents)",
    formulaLegend: [
      { symbol: "Saldo_inicial(m)", meaning: "Saldo de cierre arrastrado del mes inmediatamente anterior." },
      { symbol: "Ingresos(m) / Gastos(m)", meaning: "Flujos operativos mensuales registrados en la cuenta." },
      { symbol: "Mov_capital(m)", meaning: "Suma neta de transacciones (transfer, buy, sell) que entran (+) o salen (−) de la cuenta." },
      { symbol: "Ajuste(m)", meaning: "Diferencia introducida desde «Cuadrar saldo» para alinear con el banco." },
    ],
    steps: [
      "Parte del saldo inicial de la cuenta en su startMonth usando aritmética entera en céntimos (Money).",
      "Indexa los flujos mensuales y las transacciones de capital (targetAccountId suma; sourceAccountId resta).",
      "Recorre mes a mes de forma secuencial hasta el mes objetivo acumulando el saldo final como apertura del siguiente.",
      "Consolida los totales de todas las cuentas visibles en el mes sin persistir ni sobrescribir saldos calculados.",
    ],
    numericExample: {
      title: "Cuenta corriente en un mes con compra de fondo y cuadre",
      rows: [
        { label: "Saldo inicial (arrastrado)", value: "4.200,00 €" },
        { label: "Ingresos del mes", value: "+3.100,00 €", emphasis: "positive" },
        { label: "Gastos del mes", value: "−1.850,00 €", emphasis: "negative" },
        { label: "Movimientos de capital (compra fondo)", value: "−800,00 €" },
        { label: "Ajuste de cuadre bancario", value: "+12,45 €" },
        { label: "Saldo final calculado", value: "4.662,45 €", emphasis: "brand" },
      ],
      takeaway:
        "Editar un ingreso o transacción en un mes pasado recalcula automáticamente la cascada de todos los meses posteriores.",
    },
    edgeCases: [
      "Consultar un mes anterior al startMonth de la cuenta lanza un error de validación.",
      "Las cuentas archivadas siguen visibles hasta su mes de archivo o si tienen actividad registrada en el mes consultado.",
      "El ajuste de «Cuadrar saldo» corrige el saldo final pero no modifica el ahorro neto operativo del mes.",
    ],
    relatedSections: ["accounts", "monthly-close", "transactions", "dashboard"],
    keywords: [
      "saldo",
      "cascada",
      "cuadrar saldo",
      "ajuste",
      "apertura",
      "cierre",
      "liquidez",
    ],
  },
  {
    id: "savings-rate",
    category: "wealth_flow",
    title: "Ahorro neto mensual y tasa de ahorro",
    shortSummary:
      "Mide la capacidad real de ahorro mensual aislando ingresos y gastos operativos de los movimientos de capital.",
    precisionBadge: "Céntimos enteros · BalanceCalculator",
    whatItMeasures:
      "Cuantifica cuánto dinero genera o consume tu economía mensual antes de invertirlo o moverlo entre cuentas, y qué porcentaje de tus ingresos representa.",
    formula:
      "Ahorro_neto(m) = Σ Ingresos(m) − Σ Gastos(m)\nTasa_ahorro(m) = Ahorro_neto(m) / Σ Ingresos(m)",
    formulaLegend: [
      { symbol: "Σ Ingresos(m)", meaning: "Suma de ingresos operativos de todas las cuentas visibles en el mes." },
      { symbol: "Σ Gastos(m)", meaning: "Suma de gastos operativos del mes en céntimos enteros." },
      { symbol: "Tasa_ahorro(m)", meaning: "Proporción de ingresos retenida como ahorro neto (ratio exacto)." },
    ],
    steps: [
      "Suma los ingresos y los gastos operativos de todas las cuentas presentes en el mes.",
      "Excluye explícitamente movimientos de capital (transferencias, compras, ventas) y ajustes de cuadre.",
      "Calcula el ahorro neto restando gastos a ingresos y divide por el total de ingresos.",
      "Para el histórico gráfico, acota la ventana a 6M (últimos 6 meses), 1A (12 meses) o Todo desde el primer mes con datos.",
    ],
    numericExample: {
      title: "Mes con aportación a cartera excluida del gasto",
      rows: [
        { label: "Ingresos operativos totales", value: "3.200,00 €", emphasis: "positive" },
        { label: "Gastos operativos totales", value: "2.080,00 €", emphasis: "negative" },
        { label: "Compra de fondo (mov. capital excluido)", value: "600,00 €" },
        { label: "Ahorro neto mensual", value: "1.120,00 €", emphasis: "brand" },
        { label: "Tasa de ahorro", value: "35,00 %", emphasis: "positive" },
      ],
      takeaway:
        "Aportar a un fondo no cuenta como gasto: tu tasa de ahorro refleja fielmente lo que no consumes.",
    },
    edgeCases: [
      "Si los ingresos totales del mes son 0,00 € o negativos, la tasa de ahorro devuelve N/D (null) para evitar divisiones por cero.",
      "Si los gastos superan a los ingresos, tanto el ahorro neto como la tasa se muestran en negativo.",
      "Un mes solo figura como cerrado si tiene flujos registrados y todas sus cuentas del mes están marcadas como cerradas.",
    ],
    relatedSections: ["accounts", "dashboard", "monthly-close", "reports"],
    keywords: [
      "ahorro neto",
      "tasa de ahorro",
      "ingresos",
      "gastos",
      "flujo mensual",
      "6m",
      "1a",
    ],
  },
  {
    id: "net-worth-distribution",
    category: "wealth_flow",
    title: "Patrimonio neto consolidado y distribución positiva",
    shortSummary:
      "Consolida liquidez y cartera y calcula cuotas por tipo de activo y entidad sobre activos positivos.",
    precisionBadge: "Céntimos enteros · DistributionCalculator",
    whatItMeasures:
      "Combina el saldo total de cuentas y el valor de mercado de la cartera para obtener el patrimonio neto y su reparto porcentual sin distorsiones por saldos negativos.",
    formula:
      "Patrimonio_neto = Σ Saldo_cuentas + Σ Valor_vehículos\nCuota(k) = Suma_positiva(k) / Total_activos_positivos",
    formulaLegend: [
      { symbol: "Patrimonio_neto", meaning: "Suma íntegra de liquidez (incluidos descubiertos) más valor resuelto de cartera." },
      { symbol: "Total_activos_positivos", meaning: "Suma exclusiva de cuentas y vehículos con saldo o valor > 0,00 €." },
      { symbol: "Cuota(k)", meaning: "Peso relativo del tipo de activo (liquidity o tipo dinámico) o de la entidad." },
    ],
    steps: [
      "Obtiene el saldo de cierre en cascada de cada cuenta y la valoración resuelta de cada vehículo en el mes de corte.",
      "Filtra únicamente los elementos con importe estrictamente positivo (> 0 céntimos) para construir las bolsas de distribución.",
      "Agrupa todas las cuentas positivas bajo «Liquidez» y cada vehículo positivo por su tipo (incluidos tipos personalizados del catálogo).",
      "Agrupa por entidad financiera (descartando nombres vacíos) y ordena de mayor a menor importe con desempate alfabético es-ES.",
    ],
    numericExample: {
      title: "Patrimonio con cuenta en descubierto y dos tipos positivos",
      rows: [
        { label: "Cuentas positivas (corriente + ahorro)", value: "20.000,00 €" },
        { label: "Fondos de inversión", value: "30.000,00 €" },
        { label: "Cuenta en descubierto (excluida de cuotas)", value: "−500,00 €", emphasis: "negative" },
        { label: "Patrimonio neto consolidado", value: "49.500,00 €", emphasis: "brand" },
        { label: "Reparto sobre activos positivos (50.000,00 €)", value: "40,00 % Liquidez · 60,00 % Fondos" },
      ],
      takeaway:
        "Las cuentas en negativo reducen tu patrimonio neto total, pero se excluyen de las cuotas porcentuales para que el reparto sume exactamente 100 %.",
    },
    edgeCases: [
      "Si no existe ningún activo con saldo o valor positivo, la distribución devuelve listas vacías y total 0,00 €.",
      "Las cuentas o vehículos con entidad vacía no aparecen en el desglose por entidad, pero sí en el desglose por tipo.",
      "Las etiquetas personalizadas de tipos de vehículo del catálogo se respetan en los gráficos y tablas.",
    ],
    relatedSections: ["dashboard", "reports", "accounts", "portfolio"],
    keywords: [
      "patrimonio neto",
      "distribución",
      "liquidez",
      "entidad",
      "tipo de activo",
      "cuota",
    ],
  },
  {
    id: "monthly-close-anomalies",
    category: "wealth_flow",
    title: "Detección de anomalías (±25 %) y sugerencia asistida Yahoo",
    shortSummary:
      "Valida variaciones bruscas en el Cierre Mensual con BigInt exacto y estima valoraciones opcionales en EUR.",
    precisionBadge: "BigInt exacto · AnomalyDetector & Suggester",
    whatItMeasures:
      "Advierte de posibles erratas al teclear saldos o valoraciones durante el Cierre Mensual y calcula valoraciones sugeridas multiplicando participaciones por precio de cierre en EUR.",
    formula:
      "Alerta cuenta: |Cierre − Apertura| × 100 ≥ Apertura × Umbral%\nBase_vehículo = Valor_previo + Flujos_netos_mes\nAlerta vehículo: |Propuesto − Base_vehículo| × 100 ≥ Base_vehículo × Umbral%\nSugerencia Yahoo = round((infoUnits × 10⁸) × (closePrice × 10⁶) / 10¹²)",
    formulaLegend: [
      { symbol: "Umbral%", meaning: "Entero positivo configurable en Ajustes (5 % a 100 %; por defecto 25 %)." },
      { symbol: "Flujos_netos_mes", meaning: "Compras y traspasos entrantes menos ventas y traspasos salientes del mes." },
      { symbol: "infoUnits / closePrice", meaning: "Participaciones (hasta 8 decimales) y cierre crudo EUR (hasta 6 decimales)." },
    ],
    steps: [
      "Si la detección está activa, evalúa cada cuenta con saldo de apertura positivo comparando la variación exacta en BigInt frente al umbral.",
      "Para cada vehículo, suma al valor previo los flujos netos del mes para formar la base esperada y comprueba si el valor propuesto excede el umbral.",
      "Al pulsar «Sugerir valoraciones desde Yahoo», filtra vehículos con ticker Yahoo, participaciones > 0 y cotización estrictamente en divisa EUR.",
      "Toma la última sesión válida del mes (priceMode raw), multiplica en BigInt con redondeo half-up a céntimos y nunca sobrescribe sin confirmación.",
    ],
    numericExample: {
      title: "Revisión de fondo con compra mensual y errata tecleada",
      rows: [
        { label: "Valor anterior + compra del mes", value: "10.000,00 € + 2.000,00 € = 12.000,00 €" },
        { label: "Valor propuesto (errata)", value: "16.200,00 €", emphasis: "negative" },
        { label: "Desviación sobre base esperada (umbral 25 %)", value: "+35,00 % (alerta activa)", emphasis: "negative" },
        { label: "Sugerencia Yahoo (125,50 part. × 98,40 €)", value: "12.349,20 €", emphasis: "brand" },
      ],
      takeaway:
        "Descontar las compras del mes evita falsas alarmas por aportaciones nuevas y ayuda a detectar errores de teclado antes de cerrar.",
    },
    edgeCases: [
      "Si la apertura de cuenta o la base esperada del vehículo es ≤ 0,00 €, no se evalúa variación porcentual.",
      "Las anomalías son avisos informativos: no impiden cerrar el mes si el usuario confirma que el dato es real.",
      "Los vehículos en divisa distinta de EUR, sin participaciones o sin cotización en la ventana del mes aparecen en excluidos con motivo detallado.",
    ],
    relatedSections: ["monthly-close", "settings", "portfolio"],
    keywords: [
      "anomalías",
      "umbral",
      "25%",
      "cierre mensual",
      "sugerir valoraciones",
      "yahoo",
      "participaciones",
    ],
  },
];
