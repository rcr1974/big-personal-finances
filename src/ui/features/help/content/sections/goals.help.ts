import type { HelpSectionEntry } from "@/shared/contracts/help.contract";

export const GOALS_HELP_SECTION: HelpSectionEntry = {
  id: "goals",
  group: "planning",
  title: "Objetivos y Previsiones",
  shortLabel: "Objetivos",
  appRoute: "/goals",
  summary:
    "Define metas anuales de ahorro y aportaciones, objetivos de patrimonio o colchón y techos máximos de gasto, midiendo tu progreso real frente al ritmo esperado del año.",
  whenToUse:
    "Al inicio de cada año para fijar tus objetivos financieros, o cada mes tras el Cierre Mensual para comprobar si vas adelantado, en ritmo, atrasado o cerca de superar un límite de gasto.",
  workflowSteps: [
    {
      title: "1. Elige el año a consultar o planificar",
      description:
        "Usa el selector superior («Año anterior» / «Año siguiente», rango 2000–2100) y consulta el pill de avance temporal («Mes X de 12 · Y % del año transcurrido»).",
    },
    {
      title: "2. Crea un objetivo desde «Nuevo objetivo»",
      description:
        "Pulsa «Nuevo objetivo», indica un nombre descriptivo, elige entre los 3 tipos disponibles y selecciona su ámbito («Global», «Cuentas específicas», «Vehículos específicos» o «Tipos de vehículo»).",
    },
    {
      title: "3. Introduce el importe y, si aplica, el acumulado previo",
      description:
        "Indica un «Importe objetivo» mayor que 0,00 €. Si empezaste a usar FinTrack con el año ya iniciado, añade «Acumulado previo a la app» en objetivos de ahorro o techos de gasto para no perder los primeros meses.",
    },
    {
      title: "4. Evalúa la barra de ritmo y la proyección anual",
      description:
        "Compara el relleno de la barra con la marca vertical de ritmo esperado del año, revisa el badge de estado y consulta la «Proyección anual» para anticipar ajustes antes de diciembre.",
    },
  ],
  options: [
    {
      title: "Ahorro y Aportaciones (Acumulativo anual)",
      badge: "annual_savings",
      summary:
        "Suma tus flujos de ahorro o aportaciones netas durante el año natural seleccionado (más el acumulado previo opcional) frente a la meta fijada.",
      details: [
        "Admite los 4 alcances: Global (ahorro total), Cuentas específicas, Vehículos específicos (aportaciones netas) y Tipos de vehículo (agrupa todos los vehículos de los tipos elegidos).",
        "Muestra la barra de progreso con marca de ritmo esperado, el importe faltante («Faltan: ...» u «Objetivo cubierto al 100 %») y la «Proyección anual» lineal según los meses transcurridos.",
      ],
    },
    {
      title: "Metas de Patrimonio y Colchón (Foto actual)",
      badge: "net_worth_target",
      summary:
        "Mide el saldo o valoración vigente al cierre más reciente del año (foto puntual, no acumulativa), ideal para fondos de emergencia o metas de patrimonio neto.",
      details: [
        "Admite los 4 alcances (Global, Cuentas específicas, Vehículos específicos y Tipos de vehículo).",
        "El campo «Acumulado previo a la app» se oculta automáticamente y se fija a 0,00 € porque el saldo actual ya refleja el total acumulado.",
      ],
    },
    {
      title: "Techos de Gasto (Límite anual)",
      badge: "spending_cap",
      summary:
        "Controla que el gasto acumulado durante el año no supere un presupuesto máximo, alertando con antelación si el ritmo de gasto va por encima del calendario.",
      details: [
        "Por coherencia contable solo permite los ámbitos «Global» y «Cuentas específicas» (los vehículos de inversión no registran gasto corriente).",
        "Muestra «Margen disponible» mientras no se supere el límite, y cambia al badge «Superado» (negativo) en cuanto el gasto rebasa el importe objetivo.",
      ],
    },
    {
      title: "Modal «Nuevo objetivo anual» / «Editar objetivo»",
      badge: "CRUD",
      summary:
        "Formulario guiado para alta y edición de metas, además del menú contextual por tarjeta («Editar» y «Eliminar» con confirmación).",
      details: [
        "Al elegir un ámbito distinto de «Global», se despliega el selector multi-casilla («Cuentas incluidas», «Vehículos incluidos» o «Tipos de vehículo incluidos») con tope de 100 elementos.",
        "Si editas un objetivo que apuntaba a una cuenta o vehículo ya borrado, el selector lo marca como «Cuenta eliminada» / «Vehículo eliminado» para que lo desmarques antes de guardar.",
      ],
    },
  ],
  fields: [
    {
      name: "Selector de año",
      requirement: "Filtro",
      description:
        "Botones «Año anterior» y «Año siguiente» para filtrar las metas del año natural seleccionado.",
      rule: "Rango admitido: 2000 a 2100. Los años pasados evalúan 12 de 12 meses (100 %); los años futuros muestran 0 meses transcurridos.",
    },
    {
      name: "Nombre del objetivo",
      requirement: "Obligatorio",
      description:
        "Título descriptivo que identifica la meta en la pantalla de Objetivos, en el Dashboard y en los informes.",
      rule: "Entre 1 y 100 caracteres sin espacios vacíos.",
    },
    {
      name: "Año",
      requirement: "Obligatorio",
      description:
        "Ejercicio natural al que pertenece el objetivo.",
      rule: "Número entero entre 2000 y 2100.",
    },
    {
      name: "Tipo de objetivo",
      requirement: "Obligatorio",
      description:
        "Selecciona entre «Ahorro y aportaciones anuales», «Meta de patrimonio / colchón» o «Techo de gasto anual».",
      rule: "Al elegir «Techo de gasto anual» se restringe el ámbito a «Global» o «Cuentas específicas».",
    },
    {
      name: "Ámbito",
      requirement: "Obligatorio",
      description:
        "Define qué partidas alimentan el cálculo del progreso: «Global», «Cuentas específicas», «Vehículos específicos» o «Tipos de vehículo».",
      rule: "El alcance «Tipos de vehículo» incluye automáticamente tus tipos personalizados del catálogo de Ajustes.",
    },
    {
      name: "Cuentas / Vehículos / Tipos de vehículo incluidos",
      requirement: "Condicional",
      description:
        "Lista de casillas visible cuando el ámbito no es «Global» para escoger exactamente las entidades o categorías medidas.",
      rule: "Obligatorio marcar al menos 1 elemento y máximo 100.",
    },
    {
      name: "Importe objetivo",
      requirement: "Obligatorio",
      description:
        "Cantidad meta en euros a alcanzar (o límite máximo en techos de gasto).",
      rule: "Debe ser estrictamente mayor que 0,00 €; no admite importes negativos.",
    },
    {
      name: "Acumulado previo a la app",
      requirement: "Opcional",
      description:
        "Ahorro, aportación o gasto ocurrido en el mismo año antes de empezar a registrar datos en FinTrack.",
      rule: "Solo visible en «Ahorro y aportaciones anuales» y «Techo de gasto anual». Valor >= 0,00 € (0,00 € por defecto).",
    },
  ],
  kpisAndCharts: [
    {
      name: "Barra de resumen superior",
      description:
        "Resume total de objetivos del año, cuántos van «en ritmo o completados», cuántos «requieren atención» y el porcentaje de año transcurrido.",
    },
    {
      name: "Barra de progreso con marca de ritmo (ProgressBarWithPace)",
      description:
        "Compara visualmente el porcentaje alcanzado con una línea vertical en el % esperado del año y asigna uno de los 6 estados: «Completado», «Adelantado», «En ritmo», «Atrasado», «En alerta» o «Superado».",
    },
  ],
  calculationIds: ["goals-pace"],
  tips: [
    {
      variant: "info",
      title: "Usa «Tipos de vehículo» para metas flexibles",
      body: "Si tu meta es aportar a «Fondo de inversión» o «ETF» y durante el año contratas un fondo nuevo del mismo tipo, el ámbito «Tipos de vehículo» lo incorporará automáticamente sin editar el objetivo.",
    },
    {
      variant: "warning",
      title: "Diferencia entre «En alerta» y «Superado» en techos de gasto",
      body: "En un techo de gasto anual, «En alerta» avisa de que tu gasto acumulado supera el ritmo esperado del calendario aunque aún quede margen; «Superado» indica que ya has rebasado el 100 % del presupuesto.",
    },
  ],
  keywords: [
    "objetivos",
    "previsiones",
    "metas",
    "ahorro anual",
    "techo de gasto",
    "colchon",
    "ritmo",
    "pace",
    "proyeccion anual",
    "acumulado previo",
  ],
};
