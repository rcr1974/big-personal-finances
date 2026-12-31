import type { HelpSectionEntry } from "@/shared/contracts/help.contract";
import { ANALYSIS_HELP_FIELDS } from "./analysis-fields.help";

export const ANALYSIS_HELP_SECTION: HelpSectionEntry = {
  id: "analysis",
  group: "market",
  title: "Análisis de instrumentos",
  shortLabel: "Análisis",
  appRoute: "/analysis",
  summary:
    "Laboratorio cuantitativo 100 % aislado de tu patrimonio personal para analizar los históricos puros en EUR (acumulación) de tus vehículos en Cartera frente a índices de referencia (semilla MSCI World EUR 2001–2025): comparativa anual, riesgo/benchmark, correlación, rolling, solapamiento X-Ray ponderado por Cartera y dividendos.",
  whenToUse:
    "Para cargar series históricas mensuales o anuales de tus fondos/ETFs (manual, CSV o Yahoo), evaluar riesgo, drawdown, correlaciones y solapamiento oculto de tu cartera real y alimentar con datos reales el Test de estrés.",
  workflowSteps: [
    {
      title: "1. Vincula tus vehículos de Cartera o añade un benchmark",
      description:
        "Pulsa «Añadir instrumento» para vincular 1:1 un «Vehículo de tu Cartera» o crear un «Índice de referencia». El sistema incluye de serie «MSCI World (EUR, Acumulación)» (2001–2025) protegido contra borrado.",
    },
    {
      title: "2. Alimenta históricos puros por Yahoo, CSV o edición manual",
      description:
        "Usa «Importar Yahoo» (por rango o en lote mensual), «Importar CSV» (Investing.com ES / Yahoo Adj Close) o haz clic en cualquier celda de año / «Añadir año» para editar rentabilidades sin tocar jamás tus saldos.",
    },
    {
      title: "3. Recorre las 4 pestañas del comparador principal",
      description:
        "Analiza rentabilidades en «Resumen anual», compara drawdowns/crisis y ratios en «Riesgo y Benchmark», estudia diversificación en «Correlación y Rolling» y detecta empresas repetidas en «Solapamiento (X-Ray)».",
    },
    {
      title: "4. Profundiza en las 5 pestañas de /analysis/:id",
      description:
        "Haz clic en el nombre de cualquier instrumento para inspeccionar su «Histórico y matriz mensual», «Análisis cuantitativo», «Radiografía (X-Ray)», «Dividendos y splits» y «Ficha de mercado».",
    },
  ],
  options: [
    {
      title: "Pestaña 1 · «Resumen anual»",
      badge: "Tabla Excel + Gráficas 5 y 6",
      summary:
        "Tabla comparativa «Rentabilidades anuales por instrumento» con edición inline por celda, botón «Añadir año», métricas CAGR / Mejor año / Peor año / % Años + y dos gráficas comparativas.",
      details: [
        "Gráfica 5 («Rentabilidad anual comparada»): barras para hasta 5 instrumentos seleccionables con botón «Restaurar selección por defecto».",
        "Gráfica 6 («Evolución anual multi-instrumento»): líneas conmutables entre «Rentabilidad anual (%)» y «Base 100 acumulada».",
        "Menú de acciones por fila: «Ver detalle mensual», «Editar metadatos», «Editar anuales», «Editar mensuales», «Importar CSV», «Importar Yahoo» y «Eliminar» (salvo benchmark del sistema).",
      ],
    },
    {
      title: "Pestaña 2 · «Riesgo y Benchmark»",
      badge: "Gráficas 9 y 10 + Crisis",
      summary:
        "Evaluación cuantitativa mensual con selector de Benchmark y «Tasa libre de riesgo (Rf)» configurable.",
      details: [
        "Incluye «Evolución Base 100 mensual y regímenes de mercado» (con switch «Mostrar bandas de regímenes»: Crisis, Recuperación y Crecimiento), «Drawdown comparativo (Underwater)», tabla de 12 métricas ordenables (CAGR, Volatilidad, Máx. Drawdown, Sharpe, Sortino, Calmar, Beta, Alpha, R², Captura Alc./Baj.) y «Comportamiento en episodios de crisis (DD ≤ -10%)».",
      ],
    },
    {
      title: "Pestaña 3 · «Correlación y Rolling»",
      badge: "Gráficas 11 y 12",
      summary:
        "Mide la diversificación real entre instrumentos y la consistencia de sus rentabilidades móviles a 3 y 5 años.",
      details: [
        "«Matriz de correlación mensual (-1 a +1)» calcula Pearson sobre meses comunes (mín. 12 meses, hasta 12 instrumentos).",
        "«Retornos móviles anualizados (Rolling Returns)» alterna entre «3 años (36 m)» y «5 años (60 m)» con gráfica y tabla resumen (Ventanas válidas, Peor CAGR móvil, Mediana, Mejor CAGR móvil y % ventanas positivas).",
      ],
    },
    {
      title: "Pestaña 4 · «Solapamiento (X-Ray)»",
      badge: "Ponderado vs. Equitativo",
      summary:
        "Detecta empresas repetidas, concentración Top 5 combinada, exposición sectorial agregada y solapamiento por pares (sobre hasta 50 posiciones Yahoo + manuales).",
      details: [
        "A diferencia de Watchlist, permite alternar entre «Ponderado por Cartera» (pondera cada fondo por su peso real en Cartera) y «Comparativa equitativa».",
        "La banda interactiva de cobertura muestra el origen de cada vehículo («Yahoo», «Manual», «Híbrido» o excluido con motivo y botón «+ Añadir composición») y permite abrir directamente «Editar composición (X-Ray)».",
      ],
    },
    {
      title: "Vista de detalle /analysis/:id (5 pestañas)",
      badge: "Detalle profundo",
      summary:
        "Enlace directo «Vinculado en Cartera» (/portfolio/:id) y 5 pestañas especializadas sobre el instrumento.",
      details: [
        "1) «Histórico y matriz mensual» (4 KPIs, Gráfica 7 con Variación % / Precio cierre y «Matriz mensual por año»); 2) «Análisis cuantitativo» (8 KPIs, Base 100, Underwater, Rolling 3A/5A y tabla de crisis).",
        "3) «Radiografía (X-Ray)» (reparto por clase de activo, valoración PER/P/B, Gráfica 13 de 11 sectores GICS y Top posiciones); 4) «Dividendos y splits» (3 KPIs brutos analíticos, Gráfica 14, tabla anual expandible y splits); 5) «Ficha de mercado» (Yahoo Finance Política 1.A/2.B).",
      ],
    },
  ],
  fields: [...ANALYSIS_HELP_FIELDS],
  kpisAndCharts: [
    {
      name: "Gráficas 5 y 6 · Comparativa anual",
      description:
        "«Rentabilidad anual comparada» (barras, máx. 5) y «Evolución anual multi-instrumento» (Rentabilidad anual % o Base 100 acumulada).",
    },
    {
      name: "Gráfica 7 · Detalle mensual (/analysis/:id)",
      description:
        "Navegador por año con barras de «Variación (%)» o línea de «Precio cierre (Último)» junto a la matriz mensual Ene–Dic.",
    },
    {
      name: "Gráficas 9, 10, 11 y 12 · Analítica cuantitativa",
      description:
        "Base 100 con bandas de regímenes, Drawdown Underwater, Matriz de correlación (-1 a +1) y Retornos móviles (Rolling 3A/5A).",
    },
    {
      name: "Gráficas 13 y 14 · Radiografía X-Ray y Dividendos",
      description:
        "Pesos por sector GICS (11 sectores) y Evolución anual de dividendos brutos por participación (Año completo vs. Año en curso).",
    },
  ],
  calculationIds: [
    "returns-compound-rule-2b",
    "drawdown-regimes",
    "risk-ratios",
    "benchmark-regression",
    "rolling-returns",
    "correlation-matrix",
    "xray-overlap",
    "dividends-analytics",
    "stress-sensitivity-runway",
    "stress-crisis-replay",
  ],
  tips: [
    {
      variant: "info",
      title: "Aislamiento total respecto a tu contabilidad",
      body: "Ninguna importación CSV, descarga de Yahoo ni edición manual en Análisis modifica tus saldos de cuentas, valoraciones de cartera ni transacciones. Además, las series mensuales que cargues aquí alimentan automáticamente el modo «Dato real» del Test de estrés.",
    },
    {
      variant: "warning",
      title: "Atención a la divisa al importar desde Yahoo Finance",
      body: "Análisis trabaja en EUR (acumulación). Si un ticker cotiza en USD u otra divisa, el asistente de Yahoo lo destaca en la vista previa para que busques el ticker equivalente cotizado en EUR (p. ej. en Xetra, Milán o París).",
    },
  ],
  keywords: [
    "analisis",
    "instrumentos",
    "msci world",
    "benchmark",
    "cagr",
    "drawdown",
    "underwater",
    "sharpe",
    "sortino",
    "calmar",
    "beta",
    "alpha",
    "correlacion",
    "rolling",
    "solapamiento",
    "x-ray",
    "dividendos",
    "splits",
    "csv",
    "yahoo",
  ],
};
