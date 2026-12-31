import type { HelpFieldDoc } from "@/shared/contracts/help.contract";

export const WATCHLIST_HELP_FIELDS: readonly HelpFieldDoc[] = [
  {
    name: "Filtros de la Watchlist (Rango, Buscador, Tipo, #Etiqueta y Presencia en Cartera)",
    requirement: "Filtro",
    description:
      "Combina rango temporal (5A / 10A / Todo / Personalizado), buscador amplio («Buscar por nombre, ISIN, ticker o Morningstar...»), pills por tipo de instrumento, pills de etiquetas personales (#tag) y filtro «Todos / En cartera / Solo seguimiento».",
    rule: "En la tabla de «Resumen anual», pulsar sobre cualquier pill #tag aplica ese filtro al instante; «Limpiar filtros» restablece toda la barra.",
  },
  {
    name: "Identificación (Nombre, Tipo, Gestora, ISIN, Tickers, Morningstar ID, TER y Vínculo)",
    requirement: "Obligatorio",
    description:
      "Campos de la primera sección de «WatchlistFormDrawer»: Nombre (obligatorio, 1–120 car.), Tipo (obligatorio), Gestora (máx. 100), ISIN (máx. 20), Ticker Yahoo Finance (máx. 24 + «Buscar en Yahoo» + «Completar ficha desde Yahoo»), Ticker (máx. 24), ID de Morningstar (máx. 32), TER anual (0,00 %–100,00 %) y «Vínculo informativo con Cartera».",
    rule: "El «Vínculo informativo con Cartera» es opcional (se deshabilita en índices) y permite detectar automáticamente la insignia «En cartera».",
  },
  {
    name: "Perfil y datos de mercado (Categoría, AUM, Divisa AUM, Dividendo y Benchmark)",
    requirement: "Opcional",
    description:
      "Categoría (máx. 100 car.), Patrimonio (AUM) en millones (entero >= 0) con Divisa AUM (ej. EUR), Rentabilidad por dividendo (0,00 %–1.000,00 %), «Índice de referencia» (MSCI World preseleccionado al crear) y «Benchmark alternativo» (máx. 120).",
    rule: "Estos metadatos se visualizan ordenados en la tarjeta de ficha descriptiva de /watchlist/:id.",
  },
  {
    name: "Tesis, notas y etiquetas personales (Descripción, Notas y #Etiquetas)",
    requirement: "Opcional",
    description:
      "Campos de texto amplio «Descripción» y «Notas personales» (hasta 2.000 car. cada uno) y editor de «Etiquetas personales» con sugerencias rápidas de etiquetas ya existentes.",
    rule: "Máximo 15 etiquetas por instrumento (1–40 car., sin duplicados sin distinguir mayúsculas).",
  },
  {
    name: "Enlaces externos (https://)",
    requirement: "Opcional",
    description:
      "Lista de referencias externas clasificadas por proveedor («Morningstar», «Finect», «JustETF», «Folleto / KID» u «Otro»), con etiqueta (1–60 car.) y URL.",
    rule: "Máximo 10 enlaces por instrumento. Validación de seguridad estricta: URL obligatoriamente https://, máx. 500 car., sin credenciales embebidas ni espacios/caracteres de control.",
  },
  {
    name: "Autocompletado desde Yahoo en 2 fases («Completar ficha desde Yahoo»)",
    requirement: "Opcional",
    description:
      "Consulta Yahoo Finance y muestra una tabla comparativa (Valor actual vs. Dato de Yahoo y estado Nuevo / Conflicto / Igual / Sin dato) sobre 6 campos: Gestora, Categoría, TER anual, Patrimonio (AUM), Rentabilidad por dividendo y Descripción.",
    rule: "Solo premarca campos vacíos para proteger tus datos manuales. Las notas personales, etiquetas y enlaces nunca se sobrescriben.",
  },
  {
    name: "Diálogo «Copiar histórico a Análisis» (Vehículo destino y estrategia)",
    requirement: "Condicional",
    description:
      "Disponible en instrumentos que no sean índices ni el benchmark del sistema. Exige elegir «Vehículo de destino en Cartera» y qué hacer si ya existen datos («Sobrescribir datos existentes», «Omitir existentes» o «Reemplazar serie completa»).",
    rule: "Copia atómicamente todas las series anuales y mensuales hacia Análisis y conserva intacto el instrumento en tu Watchlist.",
  },
];
