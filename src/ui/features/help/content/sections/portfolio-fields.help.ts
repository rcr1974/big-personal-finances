import type { HelpFieldDoc } from "@/shared/contracts/help.contract";

export const PORTFOLIO_HELP_FIELDS: readonly HelpFieldDoc[] = [
  {
    name: "Filtros de Cartera (Búsqueda, Tipo, Entidad y Mostrar archivados)",
    requirement: "Filtro",
    description:
      "Filtra la tabla «Posiciones en cartera» por nombre/ISIN, pills de tipo de vehículo del catálogo, entidad financiera y switch «Mostrar archivados».",
    rule: "La búsqueda aplica debounce de 250 ms. Los vehículos archivados quedan ocultos por defecto.",
  },
  {
    name: "Nombre del vehículo, Tipo de vehículo y Entidad",
    requirement: "Obligatorio",
    description:
      "Datos esenciales del vehículo en «Nuevo vehículo» / «Editar vehículo» (Nombre 1–100 car., Entidad 1–80 car., Tipo del catálogo extensible).",
    rule: "Los tipos de vehículo se sincronizan con Ajustes, Objetivos, Análisis y Watchlist.",
  },
  {
    name: "ISIN y Ticker Yahoo Finance (+ «Buscar en Yahoo»)",
    requirement: "Opcional",
    description:
      "Identificadores de mercado (máx. 24 car., en mayúsculas). El buscador «Buscar en Yahoo» sugiere hasta 10 candidatos priorizando bolsas europeas en EUR.",
    rule: "Un ISIN o ticker Yahoo ya usado por otro vehículo activo bloquea el alta/edición (duplicado activo). Si coincide con uno archivado, pide confirmación explícita. Al guardar un ticker nuevo/modificado se dispara la sincronización automática de la Ficha del fondo (Política 2.B).",
  },
  {
    name: "Valor inicial y Mes de inicio",
    requirement: "Obligatorio",
    description:
      "Valor de mercado del vehículo al incorporarlo a FinTrack y mes base (AAAA-MM, años 1970–2100).",
    rule: "«Valor inicial» debe ser >= 0,00 € (no admite valores negativos).",
  },
  {
    name: "Clasificación patrimonial (Cubo patrimonial y Nivel de riesgo KID 0–7)",
    requirement: "Opcional",
    description:
      "Asigna el vehículo a uno de los 4 cubos y a su indicador de riesgo PRIIPs (0–7).",
    rule: "Entero 0–7 limpiable; alimenta Cubos, Test de estrés y Plan de jubilación.",
  },
  {
    name: "Datos informativos (Unidades / participaciones y Precio unitario)",
    requirement: "Opcional",
    description:
      "Bloque informativo disponible tanto en «VehicleDrawer» como en «ValuationDrawer», con botón auxiliar «Usar Uds × Precio».",
    rule: "Unidades admite hasta 15 enteros y 8 decimales (> 0); el precio unitario es >= 0,00 €. Son informativos (no recalculan el valor solos), pero tener Unidades > 0 habilita «Sugerir valoraciones desde Yahoo» en el Cierre Mensual.",
  },
  {
    name: "Mes de valoración y Valor total actual (€) (ValuationDrawer)",
    requirement: "Obligatorio",
    description:
      "Registra o edita la valoración real de cierre de un mes concreto en «Actualizar valoración» / «Editar valoración».",
    rule: "Mes >= mes de inicio del vehículo; valor >= 0,00 €. Prohibido en vehículos archivados. Si es la valoración más reciente, sincroniza Unidades/Precio en la ficha del vehículo.",
  },
  {
    name: "Composición y posiciones X-Ray (Drawer y Acordeón)",
    requirement: "Opcional",
    description:
      "Gestiona hasta 50 posiciones (Posición máx. 120 car., Ticker máx. 24 car., Peso 0,01 %–100,00 %), «Pegado rápido (CSV/texto)» (hasta 100 líneas), atajo «100% este valor», reparto de activos y 11 sectores GICS.",
    rule: "Suma de posiciones <= 100,00 %, suma de reparto de activos <= 100,00 % y suma de sectores <= 100,00 %, sin duplicados canónicos. «Fusionar desde Yahoo» conserva tus ediciones manuales; «Restablecer a datos de Yahoo» las descarta.",
  },
];
