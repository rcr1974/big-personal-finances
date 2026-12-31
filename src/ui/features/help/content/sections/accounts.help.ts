import type { HelpSectionEntry } from "@/shared/contracts/help.contract";
import { ACCOUNTS_HELP_FIELDS } from "./accounts-fields.help";

export const ACCOUNTS_HELP_SECTION: HelpSectionEntry = {
  id: "accounts",
  group: "daily_wealth",
  title: "Cuentas y Flujo",
  shortLabel: "Cuentas y Flujo",
  appRoute: "/accounts",
  summary:
    "Gestiona tus cuentas bancarias y de efectivo, registra ingresos y gastos mensuales con edición en línea, cuadra saldos reales con el banco y consulta la evolución de tu ahorro operativo con saldos calculados siempre en cascada histórica.",
  whenToUse:
    "Para dar de alta nuevas cuentas bancarias o de efectivo de bróker, corregir ingresos o gastos de cualquier mes, cuadrar un saldo con tu banco o archivar una cuenta cancelada a 0,00 €.",
  workflowSteps: [
    {
      title: "1. Crea tus cuentas en «+ Nueva cuenta»",
      description:
        "Introduce nombre, entidad, tipo de cuenta, saldo inicial y mes de inicio. Opcionalmente clasifícala en su Cubo patrimonial (p. ej. Cubo 1) y nivel KID (p. ej. 0).",
    },
    {
      title: "2. Registra ingresos y gastos en «Flujo Mensual»",
      description:
        "Selecciona el mes deseado y edita al vuelo las columnas «Ingresos» y «Gastos» en «Desglose por cuenta». El «Saldo final» y el «Ahorro neto» se recalculan al instante.",
    },
    {
      title: "3. Usa «Cuadrar saldo» cuando el extracto difiera unos euros",
      description:
        "Pulsa el icono de balanza en la columna «Ajuste», introduce el «Saldo real en el banco» y pulsa «Aplicar cuadre» para guardar la diferencia sin distorsionar tus gastos.",
    },
    {
      title: "4. Gestiona el ciclo de vida en «Catálogo de Cuentas»",
      description:
        "Edita metadatos, reactiva cuentas archivadas o archiva una cuenta cerrada únicamente cuando su saldo actual sea exactamente 0,00 € (Zero-Balance Gate).",
    },
  ],
  options: [
    {
      title: "Pestaña «Flujo Mensual»",
      badge: "Pestaña 1",
      summary:
        "Vista operativa mensual con edición en línea de ingresos/gastos, enlace directo a movimientos de capital, cuadre de saldo y gráfica de evolución del ahorro.",
      details: [
        "Muestra «Desglose por cuenta» con Saldo inicial, Ingresos, Gastos, Mov. Capital (enlazado a /transactions), Ajuste (+ popover «Cuadrar saldo») y Saldo final, más la fila «Totales del periodo».",
        "El saldo nunca se sobrescribe a mano: siempre es Saldo inicial + Ingresos − Gastos + Mov. Capital + Ajuste, propagándose mes a mes en cascada.",
        "Si editas un mes pasado y existen meses posteriores con ajustes de cuadre distintos de 0, aparece el aviso no bloqueante «Meses posteriores con ajustes afectados» para que revises si quieres re-cuadrarlos.",
      ],
    },
    {
      title: "Pestaña «Catálogo de Cuentas»",
      badge: "Pestaña 2",
      summary:
        "Inventario completo de tus cuentas activas (y archivadas activando «Mostrar archivadas») con badge de liquidez activa, tipo, KID, mes de inicio y saldo actual.",
      details: [
        "Menú de acciones por cuenta: «Editar», «Archivar» / «Reactivar» y «Eliminar».",
        "Zero-Balance Gate: el sistema impide archivar cualquier cuenta con saldo distinto de 0,00 €; primero debes transferir o ajustar su saldo hasta dejarla exactamente a cero.",
        "Protección histórica (HistoryExistsError): si la cuenta tiene flujos o transacciones históricas, el botón «Eliminar» aparece deshabilitado («Con historial — archívala a 0,00 €»); tampoco permite borrar una cuenta vinculada a un objetivo anual.",
      ],
    },
    {
      title: "Drawer «Nueva cuenta» / «Editar cuenta»",
      badge: "Alta y edición",
      summary:
        "Panel lateral para crear o modificar metadatos, saldo inicial, mes de inicio, cubo patrimonial y nivel de riesgo KID.",
      details: [
        "Usa el catálogo dinámico «Tipos de cuenta» administrable desde Ajustes y Datos.",
        "Permite indicar saldo inicial negativo si partes de un descubierto o tarjeta a liquidar.",
      ],
    },
    {
      title: "Popover «Cuadrar saldo»",
      badge: "Ajuste automático",
      summary:
        "Herramienta rápida para alinear el saldo calculado con el extracto bancario real registrando un ajuste auditable.",
      details: [
        "Muestra el «Saldo calculado sin ajuste», solicita el «Saldo real en el banco» y previsualiza el «Ajuste resultante» antes de pulsar «Aplicar cuadre».",
        "Los ajustes de cuadre se excluyen del cálculo de ahorro operativo y tasa de ahorro para no falsear tu capacidad de ahorro mensual.",
      ],
    },
  ],
  fields: [...ACCOUNTS_HELP_FIELDS],
  kpisAndCharts: [
    {
      name: "Ahorro neto y Tasa de ahorro (cabecera de Flujo Mensual)",
      description:
        "Indicadores del mes seleccionado calculados como Ingresos − Gastos y (Ahorro neto / Ingresos), excluyendo transferencias y ajustes.",
    },
    {
      name: "Gráfica 2 · Evolución de ingresos, gastos y ahorro",
      description:
        "Gráfico combinado de barras (Ingresos y Gastos) y línea (Ahorro neto) con selector 6M / 1A / Todo y tooltip con la tasa de ahorro mensual.",
    },
    {
      name: "Liquidez activa / Liquidez total activa",
      description:
        "Sumatorio consolidado del saldo vigente de todas tus cuentas activas en EUR.",
    },
  ],
  calculationIds: [
    "balance-cascade",
    "savings-rate",
    "net-worth-distribution",
    "buckets-rebalance-kid",
  ],
  tips: [
    {
      variant: "warning",
      title: "Por qué no puedes archivar una cuenta con saldo pendiente",
      body: "El invariante Zero-Balance Gate protege la integridad de tu patrimonio total: si vas a cerrar una cuenta bancaria, registra primero una transferencia en Transacciones vaciándola a otra cuenta (o cuadra a 0,00 €) y entonces podrás archivarla.",
    },
    {
      variant: "info",
      title: "Cuentas de efectivo de bróker",
      body: "Usa el tipo «Efectivo Bróker» para el dinero depositado en tu bróker pendiente de invertir: así podrás registrar compras y ventas contra esa cuenta manteniendo separada tu liquidez bancaria diaria.",
    },
  ],
  keywords: [
    "cuentas",
    "flujo mensual",
    "ingresos",
    "gastos",
    "ahorro",
    "cuadrar saldo",
    "ajuste",
    "cascada",
    "catalogo de cuentas",
    "zero-balance",
    "archivar cuenta",
    "kid",
  ],
};
