import type { HelpSectionEntry } from "@/shared/contracts/help.contract";
import { RETIREMENT_HELP_FIELDS } from "./retirement-fields.help";

export const RETIREMENT_HELP_SECTION: HelpSectionEntry = {
  id: "retirement",
  group: "planning",
  title: "Plan de jubilación",
  shortLabel: "Plan de jubilación",
  appRoute: "/retirement",
  summary:
    "Proyecta la sostenibilidad de tu patrimonio hasta el horizonte vital en euros constantes de hoy e importes netos, integrando años puente antes de la pensión pública, fiscalidad estimada sobre plusvalías, comparador Escenario A vs. B, estrés Monte Carlo y dossier A4.",
  whenToUse:
    "Para planificar tu edad objetivo de retiro, comprobar si necesitas aportar más o reducir gasto, modelar años puente (paro, Convenio Especial SS) y comparar alternativas de forma rigurosa.",
  workflowSteps: [
    {
      title: "1. Revisa los datos precargados de tu patrimonio",
      description:
        "Comprueba «Patrimonio líquido inicial», «Cubo 1 (Liquidez)», «Ahorro medio real» y «Gasto medio real». Si quieres probar otro punto de partida, edita el capital inicial al vuelo o pulsa «Recargar».",
    },
    {
      title: "2. Completa los 5 controles base en «Parámetros del plan»",
      description:
        "Define tus edades, «Gasto mensual neto en retiro», «Aportación mensual hasta el retiro», «Pensión pública neta (12 pagas)» y el «Perfil de rentabilidad real» («Prudente», «Base», «Optimista» o «Ajuste manual»).",
    },
    {
      title: "3. Añade eventos puente y ajustes avanzados si lo necesitas",
      description:
        "Despliega «Eventos puente y flujos especiales» para insertar plantillas de 1 clic (paro, Convenio Especial SS, pagos puntuales o cambios de gasto) y revisa «Ajustes avanzados» (horizonte, retención del 19 %, Cubo 4).",
    },
    {
      title: "4. Analiza el diagnóstico, compara A vs. B, corre estrés e imprime",
      description:
        "Revisa el diagnóstico y sus 3 palancas si hay déficit, guarda el escenario para activar «Comparar con escenario B», despliega «Prueba de estrés Monte Carlo (determinista)» y pulsa «Imprimir / PDF» para /retirement/print.",
    },
  ],
  options: [
    {
      title: "Capas progresivas 1–3 y Comparador Escenario A vs. B",
      badge: "Hasta 20 escenarios",
      summary:
        "Mantiene en primer plano los 5 controles esenciales y agrupa eventos puente, ajustes avanzados, Monte Carlo y tabla anual en acordeones desplegables bajo demanda.",
      details: [
        "La barra superior permite guardar el borrador actual, crear nuevos escenarios, duplicarlos o eliminarlos (hasta 20 escenarios guardados).",
        "Al activar «Comparar con escenario B», los KPIs muestran el diferencial en EUR frente a B y la gráfica «Trayectoria patrimonial real (A vs. B)» superpone ambas curvas.",
      ],
    },
    {
      title: "Eventos puente y flujos especiales",
      badge: "4 plantillas · Máx. 30",
      summary:
        "Modela ingresos o gastos temporales en euros de hoy entre el retiro anticipado y la pensión pública o en cualquier tramo de edad.",
      details: [
        "4 plantillas rápidas de 1 clic: «+ Paro / sin ingresos», «+ Convenio Especial SS», «+ Ingreso / gasto puntual» y «+ Cambio de gasto base».",
        "Cada evento indica si está «Indexado IPC» (mantiene poder adquisitivo) o «No indexado» (se erosiona cada año según la «Inflación de referencia» de Ajustes avanzados).",
      ],
    },
    {
      title: "Diagnóstico, 3 palancas y Prueba de estrés Monte Carlo",
      badge: "1.500 simulaciones",
      summary:
        "Combina proyección determinista con diagnóstico accionable y simulación estocástica determinista (semilla fija) de riesgo de secuencia.",
      details: [
        "Si el capital se agota antes del horizonte («Capital insuficiente»), el diagnóstico calcula automáticamente 3 palancas alternativas: «Aportar más», «Reducir gasto en retiro» y «Retrasar retiro».",
        "El acordeón «Prueba de estrés Monte Carlo (determinista)» ejecuta 1.500 trayectorias con volatilidad derivada de tus cubos, clasificando la probabilidad de supervivencia como «Robusta», «Moderada» o «Frágil» y graficando bandas P10–P90.",
      ],
    },
    {
      title: "Drawer «¿De dónde saco estos datos?» y vista A4 /retirement/print",
      badge: "Ayuda práctica + PDF",
      summary:
        "Coexiste con este manual ofreciendo herramientas operativas españolas y una vista A4 lista para imprimir o guardar en PDF.",
      details: [
        "«¿De dónde saco estos datos?» incluye el conversor «14 pagas brutas → 12 pagas netas» con botón «Aplicar al escenario» y enlaces informativos a fuentes oficiales (Import@ss, SEPE, Convenio Especial SS y AEAT).",
        "«Imprimir / PDF» abre /retirement/print en formato A4 vertical con diagnóstico, 4 KPIs (incluyendo supervivencia Monte Carlo P50), rejilla de parámetros y eventos, gráfica y tabla de hitos por edad.",
      ],
    },
  ],
  fields: [...RETIREMENT_HELP_FIELDS],
  kpisAndCharts: [
    {
      name: "4 KPIs principales del plan",
      description:
        "Capital al retiro, Remanente al horizonte (neto tras retención sobre plusvalía), Pico tasa retirada (SWR en puente y tras pensión) y Colchón Cubo 1 puente en meses.",
    },
    {
      name: "Gráfica 18 · Trayectoria patrimonial real",
      description:
        "Curva de evolución patrimonial en euros constantes (Escenario A y opcionalmente Escenario B) con sombreado de «Años puente» y marcas verticales de «Retiro» y «Pensión».",
    },
    {
      name: "Gráfica 19 · Abanico de estrés Monte Carlo (P10–P90)",
      description:
        "Muestra la mediana (P50), la banda central P25–P75, la banda extrema P10–P90 y, si aplica, la edad de agotamiento del escenario adverso P10.",
    },
    {
      name: "Tabla de evolución año a año",
      description:
        "Desglose completo desde la edad actual hasta el horizonte con Edad, Fase (Acumulación / Años puente / Pensión), Capital inicial, Aportación/Flujo, Pensión, Impuesto estimado, Capital final y SWR real.",
    },
  ],
  calculationIds: ["retirement-projection-mc"],
  tips: [
    {
      variant: "info",
      title: "Todas las cifras están en euros constantes de hoy",
      body: "No necesitas inflar mentalmente tus gastos futuros ni tu pensión: introduce todo en poder adquisitivo actual y el motor trabaja con rentabilidades reales (ya descontada la inflación).",
    },
    {
      variant: "warning",
      title: "Por qué el Cubo 4 se excluye por defecto",
      body: "Los activos ilíquidos (Cubo 4) pueden no ser vendibles mes a mes para pagar gastos corrientes. Solo activa «Incluir activos ilíquidos (Cubo 4)» en Ajustes avanzados si prevés liquidarlos o recibir rentas periódicas de ellos.",
    },
    {
      variant: "info",
      title: "Convivencia con «¿De dónde saco estos datos?»",
      body: "Usa el botón «¿De dónde saco estos datos?» de la pantalla para convertir pensiones de 14 pagas brutas a 12 netas y consultar fuentes oficiales españolas; usa este manual y la ficha técnica de cálculo para entender las fórmulas.",
    },
  ],
  keywords: [
    "jubilacion",
    "retiro",
    "retirement",
    "pension",
    "14 pagas",
    "12 pagas",
    "swr",
    "monte carlo",
    "anos puente",
    "convenio especial",
    "retencion 19",
    "euros constantes",
    "escenario a",
    "escenario b",
  ],
};
