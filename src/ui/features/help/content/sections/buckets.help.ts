import type { HelpSectionEntry } from "@/shared/contracts/help.contract";

export const BUCKETS_HELP_SECTION: HelpSectionEntry = {
  id: "buckets",
  group: "planning",
  title: "Cubos patrimoniales",
  shortLabel: "Cubos",
  appRoute: "/buckets",
  summary:
    "Organiza todo tu patrimonio activo (cuentas y vehículos) en 4 cubos estratégicos con pesos objetivo, bandas de tolerancia, nivel de riesgo KID (0–7) y rentabilidad anual ajustada por flujos (Modified Dietz).",
  whenToUse:
    "Para definir tu asignación estratégica de activos, detectar cuándo un cubo se sale de su banda de tolerancia, conocer el importe exacto de rebalanceo y controlar el riesgo KID medio ponderado de tu patrimonio.",
  workflowSteps: [
    {
      title: "1. Clasifica todas tus cuentas y vehículos",
      description:
        "Si ves el banner «Clasificación pendiente», pulsa «Asignar ahora» (o «Asignar activos» en cabecera) para asignar cada cuenta y vehículo activo a uno de los 4 cubos y marcar su nivel de riesgo KID (0–7).",
    },
    {
      title: "2. Define tus objetivos y bandas de tolerancia",
      description:
        "Pulsa «Editar objetivos» para configurar el «Objetivo (%)» de cada cubo hasta sumar exactamente 100,00 % y la «Tolerancia (± pp)» que dispara las alertas de rebalanceo.",
    },
    {
      title: "3. Revisa desviaciones y ajustes sugeridos",
      description:
        "Consulta la tabla «Estado de los cubos patrimoniales», despliega cada cubo haciendo clic en su fila para inspeccionar sus activos y observa la columna «Ajuste sugerido» en EUR.",
    },
    {
      title: "4. Contrasta distribución y rendimiento anual",
      description:
        "Alterna la gráfica «Distribución real frente a objetivo» entre «Porcentaje (%)» e «Importe (€)» y revisa la tabla «Rentabilidad anual por cubo» (YTD e histórico Modified Dietz).",
    },
  ],
  options: [
    {
      title: "Los 4 cubos fijos + fila «Sin asignar»",
      badge: "Estructura patrimonial",
      summary:
        "Clasificación cerrada en 4 niveles estratégicos que también alimenta Test de estrés, Plan de jubilación e Informes.",
      details: [
        "Cubo 1: Seguridad y liquidez (sugerido 15,00 % ±5,00 %) · Cubo 2: Renta defensiva y generación de renta (35,00 % ±5,00 %) · Cubo 3: Crecimiento líquido (40,00 % ±5,00 %) · Cubo 4: Alternativos e ilíquidos (10,00 % ±5,00 %).",
        "Las cuentas o vehículos activos sin cubo asignado aparecen en la fila «Sin asignar» con badge «Pendiente» para que el 100 % del patrimonio siga cuadrando.",
        "Hacer clic en cualquier fila de cubo despliega sus cuentas y vehículos con badges de tipo, «KID 0–7» (o «Sin KID») y «Est.» si su valoración actual es estimada.",
      ],
    },
    {
      title: "Drawer «Editar objetivos y bandas»",
      badge: "Σ = 100,00 %",
      summary:
        "Panel lateral para fijar el peso objetivo y la banda absoluta de tolerancia de los 4 cubos con validación en tiempo real.",
      details: [
        "Muestra un banner en vivo («Suma de objetivos: X,XX %») que bloquea «Guardar objetivos» hasta que la suma sea exactamente 100,00 % (10.000 puntos básicos).",
        "Calcula automáticamente el «Rango sin alerta» (mínimo–máximo) bajo cada cubo y ofrece el botón «Restaurar sugeridos» (15 / 35 / 40 / 10 con ±5 %).",
      ],
    },
    {
      title: "Drawer «Asignar cubos y nivel KID»",
      badge: "Asignación masiva",
      summary:
        "Permite clasificar en bloque hasta 200 cuentas y vehículos activos en una sola operación, con filtros por estado y buscador.",
      details: [
        "Incluye pestañas rápidas («Todos», «Sin asignar», «Cuentas», «Vehículos») y barra de búsqueda por nombre o entidad.",
        "Cada tarjeta ofrece selector «Cubo patrimonial» y selector táctil «Nivel KID (0–7)» (0 = liquidez sin riesgo de mercado; 1–7 = escala PRIIPs; pulsar de nuevo el mismo número lo limpia).",
      ],
    },
    {
      title: "Rentabilidad anual por cubo (Modified Dietz)",
      badge: "YTD + Histórico",
      summary:
        "Tabla anual que calcula el beneficio o pérdida porcentual de cada cubo y del total patrimonial ajustando por el momento exacto de las aportaciones y retiradas.",
      details: [
        "El año en curso aparece marcado con el badge «YTD» y se calcula hasta el último mes con datos disponibles.",
        "Si un cubo no tuvo patrimonio inicial ni flujos en un año concreto, la celda muestra «N/D» en lugar de distorsionar el cálculo.",
      ],
    },
  ],
  fields: [
    {
      name: "Objetivo (%)",
      requirement: "Obligatorio",
      description:
        "Peso porcentual deseado para cada uno de los 4 cubos en «Editar objetivos y bandas».",
      rule: "Cada cubo entre 0,00 % y 100,00 %; la suma de los 4 cubos debe ser exactamente 100,00 %.",
    },
    {
      name: "Tolerancia (± pp)",
      requirement: "Obligatorio",
      description:
        "Margen absoluto en puntos porcentuales alrededor del objetivo antes de activar el estado «Rebalancear».",
      rule: "Entre 0,00 % y 100,00 % (por defecto ±5,00 %). Ejemplo: objetivo 40 % con ±5 pp permanece «En rango» entre 35 % y 45 %.",
    },
    {
      name: "Cubo patrimonial",
      requirement: "Opcional",
      description:
        "Cubo asignado a cada cuenta o vehículo desde el drawer «Asignar cubos y nivel KID» (o desde el formulario individual en Cuentas / Cartera).",
      rule: "Puede dejarse como «Sin asignar», pero clasificar el 100 % mejora la precisión de Cubos, Test de estrés y Plan de jubilación.",
    },
    {
      name: "Nivel KID (0–7)",
      requirement: "Opcional",
      description:
        "Indicador de riesgo sintético del activo: 0 para efectivo/cuentas sin riesgo de mercado y 1–7 según el documento DFI/PRIIPs del fondo o ETF.",
      rule: "Entero del 0 al 7. Se pondera por valor real en el KPI «Riesgo medio (KID)» mostrando su % de cobertura.",
    },
    {
      name: "Modo de visualización de gráfica",
      requirement: "Filtro",
      description:
        "Conmutador «Porcentaje (%)» | «Importe (€)» en la tarjeta «Distribución real frente a objetivo».",
      rule: "Cambia las unidades de ejes, barras y tooltip sin modificar tus datos ni tus objetivos.",
    },
    {
      name: "Filtros y buscador en «Asignar cubos y nivel KID»",
      requirement: "Filtro",
      description:
        "Pills («Todos», «Sin asignar», «Cuentas», «Vehículos») y buscador «Buscar cuenta o vehículo...» por nombre o entidad.",
      rule: "Los cambios pendientes se mantienen al cambiar de filtro y se guardan juntos al pulsar «Guardar asignaciones» (máx. 200 activos).",
    },
  ],
  kpisAndCharts: [
    {
      name: "4 KPIs superiores",
      description:
        "Patrimonio total, Estado de rebalanceo (cuántos de 4 cubos requieren ajuste + desviación máxima en pp), Riesgo medio (KID) con % de cobertura y Rentabilidad YTD del año en curso.",
    },
    {
      name: "Gráfica 8 · Distribución real frente a objetivo",
      description:
        "Gráfico de barras comparando peso o importe «Real» frente a «Objetivo» para los 4 cubos, con tooltip de desviación en pp y banda configurada.",
    },
    {
      name: "Tabla Estado de los cubos patrimoniales",
      description:
        "9 columnas (Cubo, Valor real, % real, Objetivo, Tolerancia, Desviación, Ajuste sugerido, KID medio y Estado) con despliegue de activos por cubo.",
    },
    {
      name: "Tabla Rentabilidad anual por cubo",
      description:
        "Histórico anual y YTD calculado mediante Modified Dietz en aritmética entera BigInt, por cubo y sobre el total del patrimonio.",
    },
  ],
  calculationIds: [
    "buckets-rebalance-kid",
    "buckets-modified-dietz",
    "stress-sensitivity-runway",
    "retirement-projection-mc",
  ],
  tips: [
    {
      variant: "info",
      title: "El Cubo 1 y el Cubo 4 impactan en Estrés y Jubilación",
      body: "Test de estrés usa tu Cubo 1 (Seguridad y liquidez) para calcular meses de colchón ante una caída, y Plan de jubilación deriva la rentabilidad real de tus 4 cubos y excluye por defecto el Cubo 4 (ilíquidos) de las retiradas.",
    },
    {
      variant: "warning",
      title: "Mantén el nivel KID informado para medir tu riesgo global",
      body: "Las cuentas corrientes y monetarios sin riesgo de mercado deben marcarse como KID 0 en lugar de dejarse vacías: así el indicador «Riesgo medio (KID)» refleja el peso real de tu liquidez y alcanza el 100 % de cobertura.",
    },
  ],
  keywords: [
    "cubos",
    "buckets",
    "rebalanceo",
    "tolerancia",
    "kid",
    "priips",
    "riesgo medio",
    "modified dietz",
    "ytd",
    "asignar activos",
    "desviacion",
  ],
};
