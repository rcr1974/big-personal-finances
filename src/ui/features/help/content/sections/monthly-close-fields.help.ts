import type { HelpFieldDoc } from "@/shared/contracts/help.contract";

export const MONTHLY_CLOSE_HELP_FIELDS: readonly HelpFieldDoc[] = [
  {
    name: "Selector de mes (MonthNavigator)",
    requirement: "Filtro",
    description:
      "Elige el mes (YYYY-MM) que deseas cerrar, guardar en borrador o reabrir para actualizar.",
    rule: "No permite cerrar meses futuros. Muestra badge «Cerrado» o «Abierto» y, si hay meses anteriores abiertos, el banner «Cerrar [mes] sin actividad».",
  },
  {
    name: "Movimientos de capital del mes (Paso 1)",
    requirement: "Opcional",
    description:
      "Lista los movimientos ya registrados en el mes y permite añadir transferencias, compras, ventas o traspasos con «+ Registrar movimiento».",
    rule: "Cada movimiento afecta automáticamente a la columna «Mov. Capital (auto)» del Paso 2 y a «Flujos del mes» del Paso 3.",
  },
  {
    name: "Ingresos (€) y Gastos (€) por cuenta (Paso 2)",
    requirement: "Editable al vuelo",
    description:
      "Celdas monetarias editables en línea para anotar ingresos y gastos operativos de cada cuenta durante el mes.",
    rule: "Importes >= 0,00 € en céntimos enteros (sin valores negativos). Se bloquean para cuentas archivadas o meses anteriores a su mes de inicio.",
  },
  {
    name: "Cuadrar saldo / Saldo real en el banco (Paso 2)",
    requirement: "Opcional",
    description:
      "Popover que calcula automáticamente la columna «Ajuste» a partir de la diferencia entre el «Saldo real en el banco» y el «Saldo calculado sin ajuste».",
    rule: "Admite saldos reales negativos (descubiertos) y genera ajustes positivos o negativos sin borrar tus ingresos ni gastos.",
  },
  {
    name: "Valor de cierre (€) por vehículo (Paso 3)",
    requirement: "Editable al vuelo",
    description:
      "Importe de mercado al cierre del mes para cada vehículo activo, precargado por arrastre («Sugerido (arrastre)») o con la valoración previa si ya existe.",
    rule: "Importe >= 0,00 €. Deshabilitado para vehículos archivados. Al cerrar, si es la valoración más reciente, sincroniza participaciones/precio informativo si se aplicaron sugerencias.",
  },
  {
    name: "Modal «Sugerir valoraciones desde Yahoo» (Paso 3)",
    requirement: "Opcional",
    description:
      "Asistente de solo lectura que consulta el cierre real (raw close) del último día hábil del mes en EUR y propone «infoUnits × close» para vehículos elegibles.",
    rule: "Solo incluye vehículos con ticker Yahoo, participaciones informativas > 0 y cotización en EUR (máx. 50 tickers). Los excluidos se listan con motivo exacto y nunca escribe en BD hasta confirmar el cierre.",
  },
  {
    name: "Alertas de revisión / Detector de erratas (Paso 4)",
    requirement: "Calculado",
    description:
      "Revisa automáticamente saltos inusuales de saldo en cuentas o de valoración (descontando flujos) en vehículos respecto al umbral configurado en Ajustes (25 % por defecto).",
    rule: "Las alertas son estrictamente informativas y nunca bloquean el cierre definitivo.",
  },
  {
    name: "Guardar borrador vs. Confirmar y cerrar mes",
    requirement: "Obligatorio",
    description:
      "«Guardar borrador» persiste tu avance sin marcar el mes como cerrado (mostrando «Borrador guardado · HH:mm»); «Confirmar y cerrar mes» ejecuta el cierre atómico en UnitOfWork tras diálogo de confirmación.",
    rule: "Hasta 500 cuentas y 500 vehículos por cierre. Un mes ya cerrado puede actualizarse re-confirmando («Actualizar cierre de ...»).",
  },
];
