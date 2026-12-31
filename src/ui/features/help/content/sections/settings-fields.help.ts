import type { HelpFieldDoc } from "@/shared/contracts/help.contract";

export const SETTINGS_HELP_FIELDS: readonly HelpFieldDoc[] = [
  {
    name: "Moneda base y Formato numérico",
    requirement: "Solo lectura",
    description:
      "Muestran la moneda única del sistema («EUR (€) — Euro») y la convención regional («1.234,56 € (Europeo / Español)»).",
    rule: "Valores fijos del sistema: todos los cálculos se realizan en céntimos enteros de euro.",
  },
  {
    name: "Activar alertas de variación brusca en Cierre Mensual",
    requirement: "Opcional",
    description:
      "Interruptor que enciende o apaga las alertas en ámbar del paso 4 del Cierre Mensual cuando una valoración salta de forma inusual respecto al mes anterior.",
    rule: "Activado por defecto. Al apagarlo se deshabilita el campo de umbral y, si tenía un valor inválido sin guardar, se restaura automáticamente.",
  },
  {
    name: "Umbral de variación (%)",
    requirement: "Condicional",
    description:
      "Porcentaje entero a partir del cual el detector de erratas señala una variación mensual como anómala.",
    rule: "Obligatorio cuando las alertas están activas. Entero entre 5 % y 100 % (25 % por defecto).",
  },
  {
    name: "Pestañas de catálogo (Tipos de cuenta / Tipos de vehículo)",
    requirement: "Filtro",
    description:
      "Conmutan entre los dos catálogos dinámicos administrables desde «Catálogos de tipos», mostrando el contador actual sobre el límite de 30.",
    rule: "Los tipos de vehículo aplican de forma sincronizada en Cartera, Análisis y Watchlist; el tipo «Índice de referencia» está reservado por el sistema.",
  },
  {
    name: "Nombre del tipo",
    requirement: "Obligatorio",
    description:
      "Nombre visible en formularios, tablas, filtros e informes del tipo de cuenta o vehículo que creas o editas.",
    rule: "Máximo 40 caracteres, único (sin distinguir mayúsculas/acentos) dentro del mismo catálogo y sin usar claves reservadas (index, liquidity, all, unassigned).",
  },
  {
    name: "Etiqueta corta (opcional)",
    requirement: "Opcional",
    description:
      "Abreviatura usada en badges y cabeceras estrechas (por ejemplo «Fondo» para «Fondo de inversión»).",
    rule: "Máximo 20 caracteres. Si la dejas vacía se deriva automáticamente del nombre principal.",
  },
  {
    name: "Acciones por fila (Subir, Bajar, Editar, Ocultar/Mostrar, Eliminar)",
    requirement: "Opcional",
    description:
      "Reordenan la aparición en selectores, editan etiquetas, ocultan tipos sin romper históricos o borran tipos personalizados sin uso.",
    rule: "Debe quedar siempre al menos 1 tipo activo por catálogo. Los tipos «Sistema» no se pueden eliminar y los «Personalizado» solo se eliminan si tienen 0 usos.",
  },
  {
    name: "Exportar copia JSON / Importar copia JSON",
    requirement: "Opcional",
    description:
      "Genera un archivo finanzas-backup-YYYY-MM-DD.json (schemaVersion: 11) o abre el selector de archivo .json para iniciar la restauración en 2 fases.",
    rule: "Tamaño máximo de archivo: 10 MB. Retrocompatible con copias v1 a v11. La vista previa nunca modifica la base de datos hasta confirmar el diálogo final.",
  },
  {
    name: "Cargar datos de demostración",
    requirement: "Opcional",
    description:
      "Puebla la aplicación con un escenario ficticio completo de los últimos 6 meses (cuentas, vehículos, flujos, movimientos, objetivos, Análisis y Watchlist).",
    rule: "Requiere confirmación explícita y sobrescribe íntegramente los datos locales actuales.",
  },
  {
    name: "Escribe BORRAR para confirmar",
    requirement: "Obligatorio",
    description:
      "Campo de doble confirmación dentro del diálogo destructivo «Borrar todos los datos» de la Zona de peligro.",
    rule: "Debe coincidir exactamente con la palabra literal BORRAR en mayúsculas para habilitar el botón «Borrar todo».",
  },
];
