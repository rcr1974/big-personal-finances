import type { HelpSectionEntry } from "@/shared/contracts/help.contract";

export const REPORTS_HELP_SECTION: HelpSectionEntry = {
  id: "reports",
  group: "outputs_system",
  title: "Informes y exportación",
  shortLabel: "Informes",
  appRoute: "/reports",
  summary:
    "Genera dos salidas patrimoniales fijas 100 % locales: un dossier visual A4 listo para imprimir o guardar como PDF desde el navegador y un libro contable completo en Excel (.xlsx) con 8 pestañas limpias y numéricas.",
  whenToUse:
    "Tras completar un cierre mensual, al finalizar un trimestre o un año para archivar una foto ejecutiva en PDF, o siempre que quieras analizar tus datos históricos con tablas dinámicas y fórmulas propias en Excel o LibreOffice.",
  workflowSteps: [
    {
      title: "1. Configura el periodo del dossier PDF",
      description:
        "En la tarjeta «Dossier de situación y evolución», elige uno de los 4 presets («Último mes cerrado», «Trimestre», «Año» o «Personalizado») y comprueba el texto de cobertura real bajo los controles.",
    },
    {
      title: "2. Activa o desactiva los bloques opcionales",
      description:
        "La base (KPIs, evolución patrimonial y distribución) siempre se incluye. Marca o desmarca «Cubos patrimoniales y riesgo KID», «Cuentas y evolución del ahorro», «Resumen de vehículos en cartera» y «Estado de objetivos anuales».",
    },
    {
      title: "3. Abre la vista previa A4 e imprime en PDF",
      description:
        "Pulsa «Abrir vista previa e imprimir PDF» para abrir /reports/executive/print. Revisa la hoja A4 y pulsa «Imprimir / Guardar como PDF» para usar el motor nativo del navegador sin subir datos a ningún servidor.",
    },
    {
      title: "4. Descarga el libro contable Excel (.xlsx)",
      description:
        "En «Libro contable y cartera», selecciona «Fecha de corte de saldos y posiciones» y pulsa «Descargar libro Excel (.xlsx)» para obtener fintrack-libro-contable-YYYY-MM.xlsx con las 8 hojas listas para análisis tabular.",
    },
  ],
  options: [
    {
      title: "Dossier de situación y evolución",
      badge: "PDF · Hoja A4",
      summary:
        "Informe ejecutivo visual maquetado en hoja A4 (/reports/executive/print) que combina indicadores consolidados, gráficos sin animación y tablas limpias.",
      details: [
        "Presets de periodo disponibles: «Último mes cerrado», «Trimestre» (T1 a T4 recortados al mes actual si el año es el vigente), «Año» y «Personalizado» (Desde / Hasta en formato YYYY-MM).",
        "Base siempre incluida: 4 KPIs del periodo (Patrimonio neto, Liquidez, Cartera invertida y Ahorro del periodo), gráfico apilado de evolución patrimonial y distribución al cierre por tipo de activo y por entidad.",
        "4 bloques opcionales seleccionables (todos activos por defecto): Cubos patrimoniales y riesgo KID, Cuentas y evolución del ahorro, Resumen de vehículos en cartera y Estado de objetivos anuales del año final del periodo.",
        "Si el periodo incluye un mes aún abierto o vehículos sin valoración exacta ese mes, la cabecera muestra el aviso «Incluye mes abierto / estimado» y marca cada vehículo afectado con (Est.).",
      ],
    },
    {
      title: "Vista previa A4 (/reports/executive/print)",
      badge: "Impresión nativa",
      summary:
        "Pantalla dedicada de impresión con barra superior sticky («Volver a Informes» e «Imprimir / Guardar como PDF») que se oculta automáticamente al imprimir (@media print).",
      details: [
        "Los parámetros de periodo y bloques viajan en la URL (?fromMonth=...&toMonth=...&blocks=...), de modo que puedes recargar o guardar la vista de un trimestre concreto.",
        "Si el bloque de vehículos detecta liquidaciones totales durante el periodo, añade al pie la nota de reembolso y resultado acumulado registrado de cada vehículo liquidado.",
        "Si una cuenta se archivó tras haber tenido actividad durante el periodo, su historial se mantiene en las series y totales con una nota aclaratoria al pie de la tabla.",
      ],
    },
    {
      title: "Libro contable y cartera (.xlsx)",
      badge: "Excel · .xlsx",
      summary:
        "Exportación tabular multipestaña generada en local con celdas numéricas en EUR (#,##0.00 €), porcentajes reales (0,00 %), fechas dd/mm/yyyy y primera fila fija.",
      details: [
        "Incluye 8 pestañas exactas: Resumen, Cuentas, Flujo mensual, Vehículos, Valoraciones, Transacciones, Objetivos y Cubos y rebalanceo (con subtabla de rendimiento anual Modified Dietz).",
        "Incluye entidades activas y archivadas con columna de Estado («Activo» / «Archivado») y fecha de archivo para auditar el histórico sin huecos.",
        "Todas las cadenas de texto y cabeceras se sanean frente a inyección de fórmulas en hojas de cálculo (OWASP CWE-1236), neutralizando prefijos =, +, -, @, tabulaciones o retornos.",
      ],
    },
  ],
  fields: [
    {
      name: "Periodo del informe",
      requirement: "Obligatorio",
      description:
        "Selector con 4 presets («Último mes cerrado», «Trimestre», «Año» y «Personalizado») que determina el rango [fromMonth, toMonth] del dossier PDF.",
      rule: "Por defecto se selecciona «Año». Si todavía no existe ningún mes cerrado, «Último mes cerrado» usa el mes en curso con aviso informativo.",
    },
    {
      name: "Año / Trimestre",
      requirement: "Condicional",
      description:
        "Desplegables visibles en los presets «Año» y «Trimestre» (T1 Ene–Mar, T2 Abr–Jun, T3 Jul–Sep, T4 Oct–Dic).",
      rule: "En el año actual se ocultan los trimestres futuros y el límite superior se recorta automáticamente al mes en curso.",
    },
    {
      name: "Desde / Hasta (YYYY-MM)",
      requirement: "Condicional",
      description:
        "Campos manuales de mes inicial y final cuando se elige el preset «Personalizado».",
      rule: "Formato estricto YYYY-MM, Desde <= Hasta, Hasta no puede ser posterior al mes actual y amplitud máxima de 240 meses (20 años).",
    },
    {
      name: "Bloques incluidos (4 casillas)",
      requirement: "Opcional",
      description:
        "Casillas independientes para añadir al dossier PDF los bloques de Cubos y KID, Cuentas y ahorro, Vehículos en cartera y Objetivos del año final.",
      rule: "La base ejecutiva (4 KPIs, evolución y distribución) siempre se incluye incluso si desmarcas las 4 casillas.",
    },
    {
      name: "Fecha de corte de saldos y posiciones",
      requirement: "Obligatorio",
      description:
        "Selector «Mes de corte» del libro Excel (.xlsx) que fija la fecha en la que se evalúan saldos de cuentas, valoraciones vigentes, objetivos y cubos.",
      rule: "No puede ser posterior al mes actual y cubre hasta 240 meses hacia atrás; el histórico completo de flujos, valoraciones y transacciones se exporta siempre íntegro.",
    },
  ],
  kpisAndCharts: [
    {
      name: "KPIs del dossier A4 (4 indicadores base)",
      description:
        "Patrimonio neto (con variación en € y %), Liquidez (con % del total), Cartera invertida (con plusvalía en € y %) y Ahorro del periodo (con tasa media de ahorro).",
    },
    {
      name: "Gráficos integrados en la hoja A4",
      description:
        "Evolución del patrimonio (área apilada Cartera + Liquidez), Real vs. Objetivo por cubo (barras) y Cuentas y evolución del ahorro (Ingresos, Gastos y Ahorro neto).",
    },
    {
      name: "8 pestañas del libro Excel (.xlsx)",
      description:
        "Resumen, Cuentas, Flujo mensual, Vehículos, Valoraciones, Transacciones, Objetivos y Cubos y rebalanceo.",
    },
  ],
  calculationIds: [
    "savings-rate",
    "net-worth-distribution",
    "goals-pace",
    "buckets-rebalance-kid",
    "buckets-modified-dietz",
  ],
  tips: [
    {
      variant: "info",
      title: "Impresión limpia en PDF desde el navegador",
      body: "En el diálogo de impresión del navegador activa «Gráficos en segundo plano» y tamaño A4 para conservar colores de badges, bandas y leyendas de los gráficos exactamente como en la vista previa.",
    },
    {
      variant: "warning",
      title: "Sin informes fiscales FIFO",
      body: "FinTrack se centra exclusivamente en seguimiento patrimonial y contable: no calcula impuestos de la renta ni desgloses FIFO fiscales para Hacienda.",
    },
    {
      variant: "info",
      title: "Protección frente a fórmulas maliciosas en Excel",
      body: "Si un nombre de cuenta, vehículo o nota empieza por =, +, - o @, el exportador antepone un apóstrofe al generar el .xlsx (OWASP CWE-1236) para evitar ejecuciones no deseadas al abrir el archivo.",
    },
  ],
  keywords: [
    "informes",
    "exportacion",
    "pdf",
    "imprimir",
    "a4",
    "dossier",
    "excel",
    "xlsx",
    "libro contable",
    "pestanas",
    "cwe-1236",
    "mes de corte",
  ],
};
