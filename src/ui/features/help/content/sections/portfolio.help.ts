import type { HelpSectionEntry } from "@/shared/contracts/help.contract";
import { PORTFOLIO_HELP_FIELDS } from "./portfolio-fields.help";

export const PORTFOLIO_HELP_SECTION: HelpSectionEntry = {
  id: "portfolio",
  group: "daily_wealth",
  title: "Cartera de Inversiones",
  shortLabel: "Cartera",
  appRoute: "/portfolio",
  summary:
    "Consolida tus fondos indexados, carteras de fondos, ETFs, acciones y planes de pensiones con evolución Valor vs. Aportado neto (traspasos neutros), valoraciones mensuales, ficha de mercado unificada Yahoo Finance y composición híbrida X-Ray de hasta 50 posiciones.",
  whenToUse:
    "Para dar de alta vehículos de inversión, consultar plusvalías y pesos actuales, registrar valoraciones manuales, inspeccionar la ficha fundamental/Morningstar de un fondo en /portfolio/:id o mantener su composición X-Ray.",
  workflowSteps: [
    {
      title: "1. Da de alta cada vehículo en «+ Nuevo vehículo»",
      description:
        "Completa nombre, tipo, entidad, valor inicial y mes de inicio. Añade ISIN y busca su «Ticker Yahoo Finance» con «Buscar en Yahoo» para activar la Ficha del fondo y el X-Ray automático.",
    },
    {
      title: "2. Actualiza valoraciones con «Valorar» o en el Cierre Mensual",
      description:
        "Usa el botón «Valorar» de cualquier fila activa (o el Paso 3 del Cierre Mensual) para registrar el valor real de cierre del mes y eliminar el indicador «Est.» de arrastre.",
    },
    {
      title: "3. Entra en /portfolio/:id para ver «Mi posición»",
      description:
        "Haz clic en el nombre de cualquier vehículo para revisar su evolución individual frente al aportado neto, editar o borrar valoraciones históricas y ver los movimientos vinculados.",
    },
    {
      title: "4. Consulta «Ficha del fondo» y edita la «Composición (X-Ray)»",
      description:
        "Cambia a la pestaña «Ficha del fondo» para revisar Morningstar, TER, 52 semanas, riesgo 3/5/10A, ratios RV/RF e histórico mensual, y pulsa «Editar composición» para completar posiciones manuales o fusionar con Yahoo.",
    },
  ],
  options: [
    {
      title: "Vista general (/portfolio)",
      badge: "Consolidado",
      summary:
        "3 KPIs globales, gráfica «Evolución de cartera» (Valor vs. Aportado neto con marcadores huecos para meses estimados por arrastre), barra de filtros y tabla «Posiciones en cartera».",
      details: [
        "Acciones por fila: botón directo «Valorar» y menú con «Ver ficha», «Editar», «Archivar» / «Reactivar» y «Eliminar».",
        "Zero-Balance Gate: impide archivar un vehículo cuyo valor actual sea distinto de 0,00 € (para liquidarlo y archivarlo de una vez usa «Liquidación total» en una Venta en Transacciones).",
        "Protección histórica (HistoryExistsError): un vehículo con valoraciones o transacciones históricas no puede eliminarse físicamente («Con historial — archívalo a 0,00 €»); tampoco si está ligado a un objetivo anual.",
      ],
    },
    {
      title: "Detalle /portfolio/:id · Pestaña «Mi posición»",
      badge: "Pestaña 1",
      summary:
        "Seguimiento contable individual de tu inversión real: 3 KPIs, Gráfica 4 («Histórico del vehículo»), «Historial de valoraciones» y «Movimientos vinculados».",
      details: [
        "Muestra la posición informativa en cabecera si tienes unidades y precio registrados.",
        "Permite crear («+ Registrar valoración»), editar o eliminar valoraciones mensuales y saltar a Transacciones para ver todas las operaciones.",
      ],
    },
    {
      title: "Detalle /portfolio/:id · Pestaña «Ficha del fondo»",
      badge: "Pestaña 2 · Política 2.B",
      summary:
        "Perfil unificado de mercado sincronizado desde Yahoo Finance (en segundo plano al guardar ticker o manualmente con «Actualizar desde Yahoo Finance») más la tarjeta «Composición del vehículo (X-Ray)».",
      details: [
        "Incluye estrellas Morningstar (Rentab. X/5, Riesgo X/5), 4 KPIs (Último precio/VL, Coste anual TER vs. categoría, Patrimonio AUM y Rentab. por dividendo), Rango 52 semanas y medias móviles 50/200d, perfil y descripción.",
        "Muestra rentabilidad acumulada/anualizada (YTD a 10A) y tabla «Riesgo oficial frente a categoría» (3A/5A/10A: Alpha, Beta, R², Volatilidad, Sharpe, Treynor), «Histórico mensual de mercado» (gráfica y matriz solo lectura), valoración RV (PER, P/B, P/S, P/CF) y «Calidad crediticia y renta fija» (duración, vencimiento y barras por rating).",
        "Política 2.B: la sincronización descarga hasta 25 años de histórico y reemplaza atómicamente los datos de Yahoo preservando siempre tus registros manuales y CSV.",
      ],
    },
    {
      title: "Composición híbrida X-Ray y «Editar composición (X-Ray)»",
      badge: "Hasta 50 posiciones",
      summary:
        "Combina el desglose automático de Yahoo con posiciones manuales, «Pegado rápido (CSV/texto)», atajo «100% este valor», reparto por clase de activo y 11 sectores GICS.",
      details: [
        "Disponible tanto en la tarjeta «Composición del vehículo (X-Ray)» de «Ficha del fondo» como en el acordeón opcional de «VehicleDrawer».",
        "Muestra badges de origen («Yahoo», «Editado», «Manual») y permite «Fusionar desde Yahoo» sin perder tus ediciones manuales o «Restablecer a datos de Yahoo» con confirmación.",
      ],
    },
  ],
  fields: [...PORTFOLIO_HELP_FIELDS],
  kpisAndCharts: [
    {
      name: "3 KPIs de Cartera (y 3 KPIs en /portfolio/:id)",
      description:
        "Valor actual de cartera (con badge «Estimado» si aplica), Aportado neto (traspasos neutros) y Ganancia / Rentabilidad acumulada.",
    },
    {
      name: "Gráfica 3 · Evolución de cartera (y Gráfica 4 · Histórico del vehículo)",
      description:
        "Comparan Valor de mercado frente a Aportado neto en 6M / 1A / Todo, destacando con puntos huecos los meses «Estimado por arrastre».",
    },
    {
      name: "Bloques analíticos de «Ficha del fondo»",
      description:
        "4 KPIs de mercado, Rango 52s/medias móviles, tablas de Rentabilidad y Riesgo 3A/5A/10A, Histórico mensual de mercado, múltiplos RV, calidad crediticia RF y Composición X-Ray.",
    },
  ],
  calculationIds: [
    "portfolio-carry-forward",
    "net-worth-distribution",
    "monthly-close-anomalies",
    "buckets-rebalance-kid",
    "xray-overlap",
  ],
  tips: [
    {
      variant: "info",
      title: "Los traspasos entre fondos son neutros en «Aportado neto»",
      body: "Cuando registras un Traspaso (switch) entre dos vehículos, el capital aportado neto global de tu cartera no se duplica ni se reduce: solo se mueve de un vehículo a otro.",
    },
    {
      variant: "warning",
      title: "Control de duplicados por ISIN y Ticker Yahoo",
      body: "FinTrack bloquea crear dos vehículos activos con el mismo ISIN o ticker Yahoo para evitar duplicidades contables. Si vuelves a contratar un fondo que ya habías archivado, confirma el aviso «Vehículo archivado con el mismo identificador» o reactiva el anterior.",
    },
    {
      variant: "info",
      title: "Usa «100% este valor» para acciones individuales en X-Ray",
      body: "Si tienes acciones individuales que no traen desglose de fondo en Yahoo, abre «Editar composición (X-Ray)» y pulsa «100% este valor» para que participen en el Detector de solapamiento de Análisis.",
    },
  ],
  keywords: [
    "cartera",
    "portfolio",
    "vehiculos",
    "fondos",
    "etf",
    "acciones",
    "valoracion",
    "aportado neto",
    "arrastre",
    "ficha del fondo",
    "morningstar",
    "ter",
    "x-ray",
    "composicion",
    "zero-balance",
    "yahoo",
  ],
};
