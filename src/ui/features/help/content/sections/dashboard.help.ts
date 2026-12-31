import type { HelpSectionEntry } from "@/shared/contracts/help.contract";

export const DASHBOARD_HELP_SECTION: HelpSectionEntry = {
  id: "dashboard",
  group: "overview",
  title: "Resumen patrimonial",
  shortLabel: "Dashboard",
  appRoute: "/",
  summary:
    "Panel ejecutivo consolidado con tu Patrimonio neto, Liquidez, Cartera y Ahorro del mes, evolución histórica apilada, distribución por clase de activo o entidad, pulso de objetivos prioritarios y tabla rápida de cuentas activas.",
  whenToUse:
    "Como punto de entrada diario o mensual para verificar de un vistazo la salud global de tu patrimonio, detectar si tienes un cierre mensual pendiente y registrar movimientos puntuales sin cambiar de pantalla.",
  workflowSteps: [
    {
      title: "1. Comprueba el mes de referencia y el banner de cierre pendiente",
      description:
        "Revisa el pill superior («Foto consolidada a ...») y, si aparece el banner «Cierre mensual pendiente», pulsa «Ir a Cierre Mensual» para consolidar tus saldos y valoraciones del mes.",
    },
    {
      title: "2. Lee los 4 KPIs consolidados",
      description:
        "Verifica Patrimonio neto (con variación MoM e indicador «Est.» si existen posiciones estimadas por arrastre), Liquidez (% del total), Cartera (rentabilidad acumulada) y Ahorro del mes (con tasa de ahorro).",
    },
    {
      title: "3. Explora la evolución y la distribución patrimonial",
      description:
        "En «Evolución del patrimonio» cambia el rango entre 6M, 1A y Todo; en «Distribución patrimonial» alterna entre «Por tipo» y «Por entidad» para detectar concentraciones.",
    },
    {
      title: "4. Revisa objetivos, cuentas activas o registra un movimiento",
      description:
        "Consulta tus 4 objetivos prioritarios en «Pulso de objetivos», el estado Cerrado/Pendiente de tus «Cuentas activas» o pulsa «+ Añadir movimiento» para abrir el drawer de transacciones directamente.",
    },
  ],
  options: [
    {
      title: "4 KPIs consolidados",
      badge: "Foto global",
      summary:
        "Indicadores principales calculados en tiempo real a partir de cuentas, flujos mensuales y valoraciones vigentes en EUR.",
      details: [
        "«Patrimonio neto»: suma de Liquidez + Cartera, con variación porcentual y en EUR frente al mes anterior y badge «Est.» cuando algún vehículo hereda valoración por arrastre.",
        "«Liquidez»: saldo total en cuentas activas y su porcentaje sobre el patrimonio positivo.",
        "«Cartera»: valor total de vehículos activos y su ganancia/pérdida acumulada sobre el capital aportado neto.",
        "«Ahorro del mes»: ahorro operativo (ingresos menos gastos) y tasa de ahorro del mes de referencia, indicando «(en curso)» si el mes aún está abierto.",
      ],
    },
    {
      title: "Evolución del patrimonio y Distribución patrimonial",
      badge: "Gráfica 1 + Reparto",
      summary:
        "Visualización temporal apilada de Liquidez + Cartera junto con el desglose porcentual actual de tus activos positivos.",
      details: [
        "«Evolución del patrimonio» permite filtrar por «6M», «1A» (por defecto) o «Todo», y avisa «Incluye mes abierto / estimado» cuando algún punto contiene estimaciones.",
        "«Distribución patrimonial» conmuta entre «Por tipo» (clase de activo) y «Por entidad» (entidad financiera), excluyendo cuentas en descubierto para evitar porcentajes negativos distorsionados.",
      ],
    },
    {
      title: "Pulso de objetivos y Cuentas activas",
      badge: "Accesos rápidos",
      summary:
        "Resúmenes accionables que enlazan directamente con Objetivos (/goals) y Cuentas y Flujo (/accounts).",
      details: [
        "«Pulso de objetivos» prioriza hasta 4 objetivos del año en curso con barra de ritmo esperado y badges de estado (Completado, Adelantado, En ritmo, Atrasado, En alerta o Superado).",
        "«Cuentas activas» muestra cada cuenta con su entidad, badge de estado del mes («Cerrado» o «Pendiente») y saldo actual calculado en cascada.",
      ],
    },
    {
      title: "Botón «+ Añadir movimiento» y estado inicial guiado",
      badge: "Atajo operativo",
      summary:
        "Permite registrar transferencias, compras, ventas o traspasos desde el propio Dashboard mediante el drawer de transacciones.",
      details: [
        "Cuando la aplicación aún no tiene cuentas ni vehículos, muestra «Empieza a construir tu foto patrimonial» con accesos directos «+ Añadir primera cuenta» (/accounts) e «Ir a Ajustes para cargar datos demo» (/settings).",
      ],
    },
  ],
  fields: [
    {
      name: "Rango temporal de la gráfica (6M / 1A / Todo)",
      requirement: "Filtro",
      description:
        "Selector en la cabecera de «Evolución del patrimonio» que recorta el horizonte visible del gráfico de áreas apiladas.",
      rule: "Valor por defecto: «1A». Solo afecta a la visualización de la gráfica sin alterar los KPIs del mes vigente.",
    },
    {
      name: "Agrupación de distribución patrimonial (Por tipo / Por entidad)",
      requirement: "Filtro",
      description:
        "Selector segmentado de la tarjeta «Distribución patrimonial» para agrupar activos positivos por clase de activo o por entidad financiera.",
      rule: "Solo incluye cuentas y vehículos con saldo o valor estrictamente positivo (> 0,00 €).",
    },
    {
      name: "Mes de referencia (pill de cabecera)",
      requirement: "Solo lectura",
      description:
        "Indica la fecha consolidada a la que corresponden las cifras del panel.",
      rule: "Se determina automáticamente según el mes actual y los cierres registrados.",
    },
    {
      name: "Banner «Cierre mensual pendiente»",
      requirement: "Calculado",
      description:
        "Aviso condicional con CTA «Ir a Cierre Mensual» cuando el mes anterior aún no se ha cerrado.",
      rule: "Desaparece automáticamente al completar el cierre correspondiente desde /monthly-close.",
    },
  ],
  kpisAndCharts: [
    {
      name: "4 KPIs superiores",
      description:
        "Patrimonio neto, Liquidez, Cartera y Ahorro del mes con variación MoM, tasa de ahorro y badge «Est.» si existen valoraciones arrastradas.",
    },
    {
      name: "Gráfica 1 · Evolución del patrimonio",
      description:
        "Gráfico de áreas apiladas (Liquidez + Cartera) con selector 6M / 1A / Todo y tooltip que desglosa Liquidez, Cartera y Patrimonio neto.",
    },
    {
      name: "Distribución patrimonial",
      description:
        "Barra horizontal segmentada y lista detallada «Por tipo» o «Por entidad» sobre «Activos positivos totales».",
    },
    {
      name: "Pulso de objetivos y Cuentas activas",
      description:
        "Hasta 4 metas prioritarias con barra de ritmo y tabla compacta de cuentas activas con su estado de cierre.",
    },
  ],
  calculationIds: [
    "balance-cascade",
    "savings-rate",
    "portfolio-carry-forward",
    "net-worth-distribution",
    "goals-pace",
  ],
  tips: [
    {
      variant: "info",
      title: "Qué significa el badge «Est.» junto a Patrimonio neto",
      body: "Indica que al menos un vehículo activo todavía no tiene valoración explícita en el mes de referencia y FinTrack está proyectando su valor por arrastre (última valoración registrada con fecha igual o anterior al mes, o su valor inicial si aún no tiene valoraciones).",
    },
    {
      variant: "info",
      title: "Las transferencias entre tus cuentas no inflan el Ahorro del mes",
      body: "El KPI «Ahorro del mes» y su tasa de ahorro miden únicamente ingresos menos gastos operativos; los traspasos internos y movimientos de capital hacia la cartera son neutros.",
    },
  ],
  keywords: [
    "dashboard",
    "resumen patrimonial",
    "patrimonio neto",
    "liquidez",
    "cartera",
    "ahorro del mes",
    "distribucion",
    "pulso de objetivos",
    "estimado",
    "cierre pendiente",
  ],
};
