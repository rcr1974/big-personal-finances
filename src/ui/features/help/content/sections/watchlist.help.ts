import type { HelpSectionEntry } from "@/shared/contracts/help.contract";
import { WATCHLIST_HELP_FIELDS } from "./watchlist-fields.help";

export const WATCHLIST_HELP_SECTION: HelpSectionEntry = {
  id: "watchlist",
  group: "market",
  title: "Watchlist de instrumentos",
  shortLabel: "Watchlist",
  appRoute: "/watchlist",
  summary:
    "Catálogo independiente de seguimiento para investigar fondos, ETFs, acciones, planes e índices candidatos (estén o no en tu cartera) con ficha enriquecida, etiquetas, enlaces https://, autocompletado en 2 fases desde Yahoo, las 4 pestañas comparativas, 5 pestañas de detalle y copia atómica de históricos a Análisis.",
  whenToUse:
    "Cuando estudias nuevos fondos o ETFs antes de invertir, comparas alternativas frente a MSCI World o frente a lo que ya llevas en cartera, documentas tu tesis con notas/enlaces o trasladas un candidato ya comprado hacia Análisis.",
  workflowSteps: [
    {
      title: "1. Crea un candidato en «Nuevo instrumento»",
      description:
        "Rellena su identificación (Nombre, Tipo, ISIN, Ticker Yahoo), añade tus notas personales, etiquetas (#tag) y enlaces externos https:// a Morningstar, JustETF o Finect.",
    },
    {
      title: "2. Completa la ficha automáticamente desde Yahoo (2 fases)",
      description:
        "Con un Ticker Yahoo válido, pulsa «Completar ficha desde Yahoo» (en el formulario) o «Completar desde Yahoo» (en /watchlist/:id), revisa el diff de los 6 campos y aplica solo lo que desees sin pisar datos manuales.",
    },
    {
      title: "3. Importa históricos y compara en las 4 pestañas",
      description:
        "Carga series desde «Importar Yahoo», «Importar CSV» o edición manual y compara candidatos en «Resumen anual», «Riesgo y Benchmark», «Correlación y Rolling» y «Solapamiento (X-Ray)» (en modo equitativo).",
    },
    {
      title: "4. Copia el histórico a Análisis si decides incorporarlo a tu Cartera",
      description:
        "Una vez dado de alta el vehículo en Cartera, pulsa «Copiar histórico a Análisis» (o «Copiar a Análisis» en /watchlist/:id), elige el vehículo destino y la estrategia de fusión sin perder el instrumento en Watchlist.",
    },
  ],
  options: [
    {
      title: "Catálogo enriquecido y filtros avanzados",
      badge: "Desacoplado",
      summary:
        "Permite seguir candidatos externos con total independencia de Cartera, manteniendo la semilla «MSCI World (EUR, Acumulación)» lista para comparar.",
      details: [
        "Muestra badges de «En cartera» (si coincide o está vinculado), «TER X,XX%» y hasta 4 pills #tag clicables por fila en «Resumen anual».",
        "Filtra de forma combinada por rango temporal, búsqueda libre (nombre, ISIN, ticker o Morningstar), tipo de instrumento, etiqueta personal (#tag) y presencia en cartera («Todos», «En cartera», «Solo seguimiento»).",
      ],
    },
    {
      title: "Ficha descriptiva y Autocompletado Yahoo en 2 fases",
      badge: "Protege manuales",
      summary:
        "Tarjeta completa en /watchlist/:id con 10 metadatos, descripción, tesis/notas, etiquetas y enlaces seguros https://, más diálogo selectivo «Completar ficha desde Yahoo».",
      details: [
        "El autocompletado Yahoo analiza Gestora, Categoría, TER anual, Patrimonio (AUM), Rentabilidad por dividendo y Descripción y solo premarca campos vacíos (los que ya rellenaste a mano aparecen desmarcados como «Conflicto» o «Igual»).",
        "Ofrece atajos «Solo vacíos», «Marcar disponibles» y «Desmarcar» y nunca altera tus notas personales, etiquetas ni enlaces externos.",
      ],
    },
    {
      title: "4 pestañas comparativas y 5 pestañas en /watchlist/:id",
      badge: "Mismo motor cuantitativo",
      summary:
        "Comparte el motor analítico de Análisis con «Resumen anual», «Riesgo y Benchmark», «Correlación y Rolling» y «Solapamiento (X-Ray)», más las 5 pestañas de detalle.",
      details: [
        "En «Solapamiento (X-Ray)» opera siempre en modo «Comparativa equitativa» (mismo peso a cada instrumento seleccionado) porque los candidatos de Watchlist no tienen por qué estar en Cartera.",
        "En /watchlist/:id despliega bajo el dossier las 5 pestañas: «Histórico y matriz mensual», «Análisis cuantitativo», «Radiografía (X-Ray)», «Dividendos y splits» y «Ficha de mercado».",
      ],
    },
    {
      title: "Puente atómico «Copiar histórico a Análisis»",
      badge: "Sin pérdida",
      summary:
        "Transfiere todas las series anuales y mensuales ya recopiladas en Watchlist hacia un vehículo de tu Cartera en Análisis.",
      details: [
        "Detecta automáticamente coincidencias con vehículos en Cartera y muestra cuántos registros anuales y mensuales se copiarán.",
        "Permite elegir entre «Sobrescribir datos existentes» (defecto), «Omitir existentes» o «Reemplazar serie completa» y mantiene intacto el instrumento en tu Watchlist.",
      ],
    },
  ],
  fields: [...WATCHLIST_HELP_FIELDS],
  kpisAndCharts: [
    {
      name: "Dossier de 10 metadatos (/watchlist/:id)",
      description:
        "ISIN, Ticker Yahoo, Ticker, Morningstar ID, Gestora, Categoría, TER anual, Patrimonio (AUM), Rentabilidad por dividendo y Benchmark.",
    },
    {
      name: "Gráficas comparativas y de detalle compartidas",
      description:
        "Comparativa anual (barras y líneas/Base 100), Base 100 con regímenes, Underwater Drawdown, Matriz de correlación, Rolling 3A/5A, Detalle mensual, Sectores GICS X-Ray y Dividendos anuales.",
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
  ],
  tips: [
    {
      variant: "info",
      title: "Diferencia práctica entre Watchlist y Análisis",
      body: "Usa Watchlist para investigar y comparar candidatos que aún no has comprado (con notas, etiquetas y enlaces); usa Análisis para los vehículos que ya tienes en Cartera (con X-Ray ponderado por tus euros reales y conexión directa al Test de estrés).",
    },
    {
      variant: "warning",
      title: "Solo se admiten enlaces externos https://",
      body: "Por seguridad (OWASP XSS y phishing), el editor de enlaces rechaza cualquier protocolo distinto de https:// (como http:// o esquemas ejecutables) y URLs con credenciales embebidas, abriendo siempre los enlaces válidos en una pestaña nueva aislada.",
    },
  ],
  keywords: [
    "watchlist",
    "seguimiento",
    "candidatos",
    "ficha descriptiva",
    "etiquetas",
    "enlaces",
    "https",
    "morningstar",
    "ter",
    "aum",
    "completar desde yahoo",
    "copiar historico",
    "copiar a analisis",
    "solapamiento equitativo",
  ],
};
