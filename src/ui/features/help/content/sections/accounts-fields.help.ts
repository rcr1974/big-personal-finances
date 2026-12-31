import type { HelpFieldDoc } from "@/shared/contracts/help.contract";

export const ACCOUNTS_HELP_FIELDS: readonly HelpFieldDoc[] = [
  {
    name: "Selector de mes (Flujo Mensual)",
    requirement: "Filtro",
    description:
      "Navega mes a mes (YYYY-MM) en la pestaña «Flujo Mensual» mostrando el badge «Mes cerrado» o «Mes abierto».",
    rule: "No permite registrar flujos en meses anteriores al «Mes de inicio» de cada cuenta ni editar cuentas archivadas.",
  },
  {
    name: "Ingresos y Gastos (tabla «Desglose por cuenta»)",
    requirement: "Editable al vuelo",
    description:
      "Celdas editables en línea por cuenta que recalculan inmediatamente «Saldo final», «Totales del periodo» y «Ahorro neto».",
    rule: "Importes >= 0,00 € en céntimos enteros. Al modificar un mes pasado que tiene meses posteriores con «Ajuste» distinto de 0, muestra el banner informativo «Meses posteriores con ajustes afectados».",
  },
  {
    name: "Popover «Cuadrar saldo» (Saldo real en el banco)",
    requirement: "Opcional",
    description:
      "Abierto desde el icono de balanza en la columna «Ajuste»: muestra «Saldo calculado sin ajuste», solicita «Saldo real en el banco» y calcula «Ajuste resultante».",
    rule: "Admite saldos negativos (descubiertos). Al pulsar «Aplicar cuadre» guarda únicamente el ajuste diferencial sin sobrescribir ingresos ni gastos.",
  },
  {
    name: "Rango temporal de la gráfica (6M / 1A / Todo)",
    requirement: "Filtro",
    description:
      "Controla la ventana visible de la gráfica «Evolución de ingresos, gastos y ahorro».",
    rule: "Por defecto muestra 1A; excluye siempre traspasos internos y ajustes de cuadre del ahorro operativo.",
  },
  {
    name: "Switch «Mostrar archivadas» (Catálogo de Cuentas)",
    requirement: "Filtro",
    description:
      "Alterna la visibilidad de las cuentas archivadas en la pestaña «Catálogo de Cuentas».",
    rule: "Desactivado por defecto. El total «Liquidez total activa» solo suma cuentas activas.",
  },
  {
    name: "Nombre de la cuenta y Entidad (Drawer de cuenta)",
    requirement: "Obligatorio",
    description:
      "Nombre identificador de la cuenta (ej. «Cuenta Nómina») y entidad bancaria o plataforma donde está depositada.",
    rule: "Cada campo requiere entre 1 y 80 caracteres.",
  },
  {
    name: "Tipo de cuenta",
    requirement: "Obligatorio",
    description:
      "Clasificación tomada del catálogo dinámico de Ajustes (por defecto: Corriente, Remunerada, Efectivo, Efectivo Bróker, más los tipos personalizados activos).",
    rule: "Si el tipo asignado se ocultó en Ajustes, la cuenta lo conserva visible con etiqueta de oculto sin perder historial.",
  },
  {
    name: "Saldo inicial y Mes de inicio",
    requirement: "Obligatorio",
    description:
      "Saldo de partida de la cuenta al comenzar a seguirla en FinTrack y mes base (AAAA-MM) desde el que arranca el cálculo en cascada.",
    rule: "«Saldo inicial» admite importes negativos (descubiertos). «Mes de inicio» acepta años entre 1970 y 2100.",
  },
  {
    name: "Clasificación patrimonial: Cubo patrimonial y Nivel de riesgo KID (0–7)",
    requirement: "Opcional",
    description:
      "Asigna la cuenta a uno de los 4 cubos patrimoniales (habitualmente Cubo 1: Seguridad y liquidez) y su nivel de riesgo KID (habitualmente 0).",
    rule: "KID acepta enteros 0–7 y es limpiable; mantenerlo informado alimenta los KPIs de Cubos, Estrés y Jubilación.",
  },
];
