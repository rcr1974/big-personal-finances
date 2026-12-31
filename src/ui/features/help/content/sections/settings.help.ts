import type { HelpSectionEntry } from "@/shared/contracts/help.contract";
import { SETTINGS_HELP_FIELDS } from "./settings-fields.help";

export const SETTINGS_HELP_SECTION: HelpSectionEntry = {
  id: "settings",
  group: "outputs_system",
  title: "Ajustes y Portabilidad",
  shortLabel: "Ajustes y Datos",
  appRoute: "/settings",
  summary:
    "Centraliza las preferencias locales del detector de erratas, la gestión de los catálogos dinámicos de tipos de cuentas y vehículos, las copias de seguridad portables JSON (v11), los datos de demostración y el restablecimiento completo.",
  whenToUse:
    "Para ajustar la sensibilidad de las alertas del Cierre Mensual, personalizar tus tipos de cuentas o vehículos, exportar una copia de seguridad periódica antes de grandes cambios o restaurar tu historial en otro equipo.",
  workflowSteps: [
    {
      title: "1. Configura el detector de erratas del Cierre Mensual",
      description:
        "En «Preferencias y Detector de Erratas», decide si quieres alertas de variación brusca y fija tu umbral entre 5 % y 100 % (por defecto 25 %). Pulsa «Guardar preferencias».",
    },
    {
      title: "2. Personaliza tus catálogos de tipos",
      description:
        "En «Catálogos de tipos», cambia entre «Tipos de cuenta» y «Tipos de vehículo» para añadir hasta 30 opciones por catálogo, renombrar etiquetas, reordenarlas con las flechas u ocultar las que no utilices.",
    },
    {
      title: "3. Exporta una copia JSON periódica",
      description:
        "En «Copia de Seguridad Portable JSON», pulsa «Exportar copia JSON» para descargar finanzas-backup-YYYY-MM-DD.json. La tarjeta registrará la fecha y hora de tu última copia.",
    },
    {
      title: "4. Restaura en 2 fases sin riesgos",
      description:
        "Pulsa «Importar copia JSON», revisa la tabla comparativa de las 23 colecciones en la vista previa (datos actuales vs. datos del backup) y confirma en el diálogo final solo cuando todas las validaciones estén en verde.",
    },
  ],
  options: [
    {
      title: "Preferencias y Detector de Erratas",
      badge: "Configuración local",
      summary:
        "Muestra la moneda fija EUR y formato español, y controla el umbral de detección automática de posibles erratas al valorar activos en Cierre Mensual.",
      details: [
        "El switch «Activar alertas de variación brusca en Cierre Mensual» y el «Umbral de variación (%)» (entero 5 %–100 %, 25 % por defecto) se persisten localmente.",
        "Cambiar el umbral afecta inmediatamente a las comprobaciones del paso 4 del Cierre Mensual sin alterar valoraciones guardadas.",
      ],
    },
    {
      title: "Catálogos de tipos",
      badge: "Hasta 30 / catálogo",
      summary:
        "Gestiona de forma dinámica las opciones de «Tipos de cuenta» (base: Corriente, Remunerada, Efectivo, Efectivo Bróker) y «Tipos de vehículo» (base: Fondo de inversión, Cartera de fondos, ETF, Acción, Plan de pensiones).",
      details: [
        "Los tipos de vehículo se sincronizan en Cartera, Objetivos (alcance por tipos), Análisis y Watchlist.",
        "Puedes ocultar cualquier tipo salvo el último activo del catálogo: las cuentas o vehículos ya creados con él seguirán funcionando y mostrarán el indicador «Oculto» para no romper el histórico.",
        "Solo puedes eliminar definitivamente tipos «Personalizado» con 0 usos; los tipos «Sistema» únicamente pueden ocultarse o renombrarse.",
      ],
    },
    {
      title: "Copia de Seguridad Portable JSON",
      badge: "schemaVersion: 11",
      summary:
        "Exportación e importación completa 100 % offline sin nube ni terceros, retrocompatible con copias desde la versión v1 hasta v11.",
      details: [
        "Fase 1 (Vista previa): valida estructura Zod e integridad referencial (límite 10 MB) y muestra una tabla comparativa con las 23 colecciones (cuentas, vehículos, flujos, valoraciones, transacciones, objetivos, cubos, análisis, watchlist, X-Ray, dividendos, estrés, catálogos, jubilación y fichas de mercado).",
        "Fase 2 (Restauración atómica): tras el diálogo destructivo «Restaurar copia de seguridad», reemplaza toda la base local en una única transacción y rota la cookie de sesión.",
      ],
    },
    {
      title: "Datos de Demostración y Zona de Peligro",
      badge: "Acciones destructivas",
      summary:
        "Permite poblar la app con un entorno demo realista de 6 meses o limpiar todos tus datos locales mediante doble confirmación literal.",
      details: [
        "«Cargar datos de demostración» sustituye tus datos actuales por cuentas, vehículos, flujos, objetivos, Análisis y Watchlist ficticios para explorar la aplicación.",
        "«Borrar todos los datos» exige escribir literalmente BORRAR en mayúsculas, vacía las colecciones locales en una transacción atómica, restablece preferencias por defecto (25 % y alertas activas) y conserva únicamente los catálogos base y el índice semilla MSCI World en Análisis y Watchlist.",
      ],
    },
  ],
  fields: [...SETTINGS_HELP_FIELDS],
  calculationIds: ["monthly-close-anomalies"],
  tips: [
    {
      variant: "warning",
      title: "Exporta siempre un JSON antes de importar o cargar demo",
      body: "Tanto «Restaurar copia» como «Cargar datos de demostración» sustituyen íntegramente tu base local. Descargar primero una copia JSON tarda segundos y te protege frente a cualquier arrepentimiento.",
    },
    {
      variant: "info",
      title: "Ocultar es mejor que borrar cuando tienes histórico",
      body: "Si dejas de usar un tipo de vehículo o cuenta que ya tiene registros históricos, ocúltalo desde «Catálogos de tipos»: desaparecerá de los nuevos formularios pero tus informes pasados seguirán intactos.",
    },
    {
      variant: "info",
      title: "Retrocompatibilidad garantizada v1–v11",
      body: "Puedes importar copias generadas en versiones anteriores de FinTrack: el importador migra los campos nuevos con valores seguros y avisa en la vista previa cuando detecta formatos antiguos.",
    },
  ],
  keywords: [
    "ajustes",
    "configuracion",
    "preferencias",
    "umbral",
    "anomalias",
    "catalogos",
    "tipos de cuenta",
    "tipos de vehiculo",
    "backup",
    "copia de seguridad",
    "json",
    "importar",
    "exportar",
    "demo",
    "borrar",
    "reset",
  ],
};
