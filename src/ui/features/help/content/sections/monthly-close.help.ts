import type { HelpSectionEntry } from "@/shared/contracts/help.contract";
import { MONTHLY_CLOSE_HELP_FIELDS } from "./monthly-close-fields.help";

export const MONTHLY_CLOSE_HELP_SECTION: HelpSectionEntry = {
  id: "monthly-close",
  group: "overview",
  title: "Cierre Mensual",
  shortLabel: "Cierre Mensual",
  appRoute: "/monthly-close",
  summary:
    "Asistente guiado en 4 pasos para consolidar tu contabilidad de cada mes de forma atómica: movimientos de capital, flujos y cuadre de cuentas bancarias, valoraciones de cartera (con sugerencias opcionales desde Yahoo en EUR) y revisión final con detector de erratas.",
  whenToUse:
    "Al finalizar cada mes (en 5–10 minutos) para cerrar oficialmente tus saldos y valoraciones, dejar de depender de arrastres estimados y alimentar con precisión Dashboard, Objetivos, Cubos, Estrés, Jubilación e Informes.",
  workflowSteps: [
    {
      title: "1. Paso 1 · Movimientos de capital",
      description:
        "Selecciona el mes en el navegador superior. Si dejaste meses anteriores abiertos puedes pulsar «Cerrar [mes] sin actividad». Registra con «+ Registrar movimiento» todas las compras, ventas, transferencias y traspasos del mes.",
    },
    {
      title: "2. Paso 2 · Cuentas bancarias",
      description:
        "Introduce «Ingresos (€)» y «Gastos (€)» por cuenta o pulsa «Cuadrar saldo» para introducir el saldo exacto que ves en tu banco y dejar que FinTrack calcule el «Ajuste» automáticamente.",
    },
    {
      title: "3. Paso 3 · Valoración de cartera",
      description:
        "Actualiza el «Valor de cierre (€)» de cada vehículo activo. Si tienes participaciones informativas y ticker Yahoo en EUR, pulsa «Sugerir valoraciones desde Yahoo» para precalcular el borrador de un clic.",
    },
    {
      title: "4. Paso 4 · Revisión y cierre",
      description:
        "Revisa la comparativa Antes vs. Después (Liquidez, Cartera, Patrimonio Neto y Ahorro neto), inspecciona las «Alertas de revisión» del detector de erratas y pulsa «Confirmar y cerrar mes» (o «Guardar borrador» para seguir luego).",
    },
  ],
  options: [
    {
      title: "Paso 1 · Movimientos de capital",
      badge: "Paso 1 de 4",
      summary:
        "Consolida primero el capital que entra, sale o cambia de bolsillo para que el Paso 2 y el Paso 3 reflejen automáticamente los flujos.",
      details: [
        "Muestra la tabla «Movimientos de capital del mes» con Fecha, Tipo (incluyendo badge «Liquidación total»), Origen → Destino, Notas e Importe.",
        "El botón «+ Registrar movimiento» abre el drawer de transacciones preconfigurado con fecha dentro del mes seleccionado.",
      ],
    },
    {
      title: "Paso 2 · Cuentas bancarias y Cuadre rápido",
      badge: "Paso 2 de 4",
      summary:
        "Calcula en tiempo real el saldo final de cada cuenta: Saldo anterior + Ingresos − Gastos + Mov. Capital (auto) + Ajuste.",
      details: [
        "Permite editar Ingresos y Gastos directamente en la tabla y muestra el «Total calculado» de toda tu liquidez en la cabecera.",
        "«Cuadrar saldo» evita buscar céntimos perdidos: introduces el saldo real del extracto bancario y el sistema registra únicamente la diferencia en la columna «Ajuste».",
      ],
    },
    {
      title: "Paso 3 · Valoración de cartera + Sugerir desde Yahoo",
      badge: "Paso 3 de 4",
      summary:
        "Registra el valor de cierre de cada vehículo activo con etiquetas claras de estado («Sugerencia Yahoo», «Editado», «Valoración registrada», «Sugerido (arrastre)»).",
      details: [
        "«Sugerir valoraciones desde Yahoo» es 100 % opcional y de solo lectura: multiplica tus participaciones informativas por el precio de cierre real (raw close) del último día hábil en EUR.",
        "Clasifica los vehículos en «Vehículos elegibles en EUR» (seleccionables con checkbox) y «Vehículos excluidos automáticamente» (sin ticker, sin participaciones, divisa distinta de EUR o sin cotización).",
        "Al pulsar «Aplicar N sugerencia(s) al borrador», los importes pasan como borradores editables al Paso 3 y muestran la fórmula utilizada bajo el nombre del vehículo.",
      ],
    },
    {
      title: "Paso 4 · Revisión, Detector de erratas y Cierre atómico",
      badge: "Paso 4 de 4",
      summary:
        "Presenta el resumen Antes vs. Después, avisa de variaciones bruscas y consolida todos los cambios en una única transacción.",
      details: [
        "El detector de erratas compara variaciones frente al mes anterior (descontando flujos de cartera) usando el umbral configurado en Ajustes (25 % por defecto).",
        "«Guardar borrador» está disponible en todos los pasos si necesitas pausar el cierre y retomarlo más tarde.",
        "Si cerraste un mes y olvidaste una operación, puedes volver a ese mes y pulsar «Confirmar y cerrar mes» para actualizar el cierre de forma segura.",
      ],
    },
  ],
  fields: [...MONTHLY_CLOSE_HELP_FIELDS],
  kpisAndCharts: [
    {
      name: "3 KPIs de Paso 4 (Antes vs. Después)",
      description:
        "Liquidez, Cartera y Patrimonio Neto comparando el saldo previo frente al nuevo cierre con su variación en EUR y %.",
    },
    {
      name: "Tarjeta de Ahorro neto del mes",
      description:
        "Muestra el ahorro operativo consolidado (ingresos menos gastos) y la tasa de ahorro resultante del mes cerrado.",
    },
  ],
  calculationIds: [
    "balance-cascade",
    "savings-rate",
    "portfolio-carry-forward",
    "monthly-close-anomalies",
  ],
  tips: [
    {
      variant: "info",
      title: "Sigue siempre el orden de los 4 pasos",
      body: "Registrar compras, ventas o transferencias en el Paso 1 antes de cuadrar cuentas en el Paso 2 evita que una transferencia o compra parezca un gasto o un descuadre artificial.",
    },
    {
      variant: "warning",
      title: "Las sugerencias de Yahoo usan tus participaciones informativas",
      body: "Si compraste o vendiste participaciones durante el mes, actualiza primero las «Unidades / participaciones» en la ficha del vehículo (o revisa el importe en el Paso 3) antes de dar por buena la valoración sugerida.",
    },
    {
      variant: "info",
      title: "Qué hace «Cerrar [mes] sin actividad»",
      body: "Cuando saltaste un mes sin apenas movimientos, este atajo cierra el mes dejando ingresos/gastos en 0,00 € (o conservando los ya anotados) y arrastrando las valoraciones de vehículos activos para mantener limpia la serie histórica.",
    },
  ],
  keywords: [
    "cierre mensual",
    "asistente",
    "borrador",
    "cuadrar saldo",
    "sugerir valoraciones",
    "yahoo",
    "detector de erratas",
    "anomalias",
    "meses saltados",
    "cerrar sin actividad",
  ],
};
