import type { HelpFieldDoc } from "@/shared/contracts/help.contract";

export const ANALYSIS_HELP_FIELDS: readonly HelpFieldDoc[] = [
  {
    name: "Rango temporal (5A / 10A / Todo / Personalizado) y Buscador",
    requirement: "Filtro",
    description:
      "Acota el periodo comparado («10A» por defecto; «Personalizado» admite Desde/Hasta 1900–2100) y filtra por nombre o ISIN («Buscar por nombre o ISIN...»).",
    rule: "Esta barra se oculta en la pestaña «Solapamiento (X-Ray)». El switch «Métricas solo en años comunes» alinea CAGR, Mejor/Peor año y % Años + únicamente a los ejercicios compartidos.",
  },
  {
    name: "Origen del instrumento y Vehículo de tu Cartera (InstrumentFormDrawer)",
    requirement: "Obligatorio",
    description:
      "Al crear, elige entre «Vehículo de tu Cartera» (vínculo 1:1 exclusivo) o «Índice de referencia». El formulario incluye Nombre (1–120 car.), ISIN/código (máx. 40), Ticker Yahoo Finance (+ «Buscar en Yahoo»), Tipo y Notas (máx. 500).",
    rule: "Cada vehículo de Cartera solo puede vincularse a un instrumento en Análisis (autorrellena nombre, ISIN, ticker y tipo). Los candidatos externos deben ir en Watchlist.",
  },
  {
    name: "Edición inline de celda anual, «Añadir año» y «Editar históricos manuales»",
    requirement: "Editable al vuelo",
    description:
      "Clic en cualquier celda de año abre el popover de rentabilidad anual (-100,00 % a +10.000,00 %) con opción «Eliminar dato» si es explícito. «Añadir año» carga un ejercicio en lote y «Editar históricos manuales» edita anuales o la matriz de 12 meses (Último y/o % var.).",
    rule: "Política 2.B: los datos anuales explícitos prevalecen sobre el compuesto de 12 meses; si faltan, se compone automáticamente al tener 12 meses completos.",
  },
  {
    name: "Importar CSV en 2 fases (CsvImportDialog)",
    requirement: "Opcional",
    description:
      "Soporta subir archivo .csv o «Pegar texto CSV» (Investing.com ES, Yahoo Finance Adj Close, mensual genérico o anual), con «Vista previa de validación», botón «Descargar plantilla CSV» y modo de conflicto («Sobrescribir», «Omitir» o «Reemplazar serie completa»).",
    rule: "Límite: 5.000 filas / 900 KB. Nunca modifica tu patrimonio personal.",
  },
  {
    name: "Importar Yahoo Finance en 2 fases (YahooMarketDataDialog)",
    requirement: "Opcional",
    description:
      "Incluye 2 pestañas: «Histórico por rango» (Granularidad Mensual o Anual, Desde/Hasta, checkbox «Guardar ticker en la ficha» y «Reemplazar serie completa») y «Actualización mensual (lote)» con navegador de mes y filtro de ámbito.",
    rule: "Muestra vista previa de cierres (Adj Close), % var. nuevo, dato actual y estado (Nuevo / Conflicto / En curso / Divisa distinta de EUR) antes de pulsar «Integrar N registro(s)».",
  },
  {
    name: "Benchmark y Tasa libre de riesgo (Rf)",
    requirement: "Filtro",
    description:
      "Controles de «Riesgo y Benchmark» y del detalle cuantitativo: selector de benchmark (MSCI World por defecto) y Rf con presets «0%», «2%» (defecto), «3%» o entrada libre.",
    rule: "Rf admite entre 0,00 % y 20,00 %. En gráficas de Base 100, Drawdown y Rolling pueden mostrarse hasta 6 series (>= 12 meses); en la Matriz de correlación hasta 12 instrumentos (mín. 12 meses comunes).",
  },
  {
    name: "Controles de «Solapamiento (X-Ray)» y «Editar composición (X-Ray)»",
    requirement: "Filtro",
    description:
      "Conmutador «Ponderado por Cartera» | «Comparativa equitativa», selector de instrumentos con X-Ray, botón «Actualizar X-Ray (Yahoo) (conserva manuales)» (lote máx. 25) y banda interactiva de chips para editar o añadir composiciones (máx. 50 posiciones, suma <= 100 %).",
    rule: "En modo «Ponderado por Cartera» los vehículos sin valor > 0,00 € o sin vínculo en Cartera se excluyen automáticamente con motivo visible en la banda de cobertura.",
  },
];
