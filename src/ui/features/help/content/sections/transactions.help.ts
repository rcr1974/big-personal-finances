import type { HelpSectionEntry } from "@/shared/contracts/help.contract";

export const TRANSACTIONS_HELP_SECTION: HelpSectionEntry = {
  id: "transactions",
  group: "daily_wealth",
  title: "Movimientos de Capital",
  shortLabel: "Transacciones",
  appRoute: "/transactions",
  summary:
    "Libro histórico de todos tus movimientos de capital entre cuentas y vehículos (Transferencias, Compras, Ventas y Traspasos), con filtros combinables, soporte para Venta total atómica con archivo automático y recálculo inmediato en cascada.",
  whenToUse:
    "Cada vez que mueves dinero entre tus cuentas bancarias, realizas una aportación (compra) o reembolso (venta) en tu cartera, haces un traspaso entre fondos o necesitas auditar, corregir o borrar un movimiento pasado.",
  workflowSteps: [
    {
      title: "1. Abre «+ Nuevo movimiento» y elige el tipo de operación",
      description:
        "Pulsa «+ Nuevo movimiento» (también disponible desde Dashboard y el Paso 1 del Cierre Mensual) y selecciona «Transferencia», «Compra», «Venta» o «Traspaso».",
    },
    {
      title: "2. Completa fecha, importe y participantes",
      description:
        "Introduce la fecha real (YYYY-MM-DD), un importe estrictamente mayor que 0,00 € y selecciona el origen y destino correspondientes al tipo elegido.",
    },
    {
      title: "3. Activa «Liquidación total» solo si vendes el 100 % de un vehículo",
      description:
        "En una «Venta» nueva, activar «Liquidación total» valora automáticamente el vehículo a 0,00 € en ese mes y lo archiva en una única operación atómica tras confirmar el diálogo.",
    },
    {
      title: "4. Filtra, audita o edita desde el «Libro de movimientos»",
      description:
        "Combina filtros de fechas («Desde» / «Hasta»), «Tipo», «Cuenta» y «Vehículo» para localizar operaciones y usa el menú de fila para editar o eliminar con recálculo automático en cascada.",
    },
  ],
  options: [
    {
      title: "Los 4 tipos de movimiento de capital",
      badge: "Contabilidad",
      summary:
        "Cada tipo determina automáticamente los participantes válidos y su efecto en saldos de cuentas y aportado neto de cartera.",
      details: [
        "«Transferencia» (Cuenta origen → Cuenta destino distinta): mueve liquidez entre tus cuentas sin alterar patrimonio neto ni ahorro operativo.",
        "«Compra» (Cuenta origen → Vehículo destino): resta saldo en la cuenta y suma aportado neto al vehículo.",
        "«Venta» (Vehículo origen → Cuenta destino): suma liquidez a la cuenta y reduce aportado neto del vehículo (admite «Liquidación total»).",
        "«Traspaso» (Vehículo origen → Vehículo destino distinto): mueve capital entre dos vehículos manteniendo neutro el aportado neto global de la cartera.",
      ],
    },
    {
      title: "Venta total atómica («Liquidación total»)",
      badge: "UnitOfWork",
      summary:
        "Cierra completamente una posición de cartera en un solo paso atómico sin violar el Zero-Balance Gate.",
      details: [
        "Solo está disponible al crear una nueva «Venta». Tras pulsar «Confirmar venta total», registra el reembolso, fija la valoración del vehículo a 0,00 € en ese mes (limpiando unidades/precio informativos) y archiva automáticamente el vehículo.",
        "Exige que no existan valoraciones registradas para ese vehículo en meses posteriores al de la venta.",
        "Al editar después esa operación, el tipo de operación y el indicador «Liquidación total» quedan bloqueados como inmutables.",
      ],
    },
    {
      title: "Libro de movimientos y filtros combinables",
      badge: "Auditoría",
      summary:
        "Tabla ordenada por fecha descendente que incluye entidades activas y archivadas en sus filtros para revisar cualquier etapa histórica.",
      details: [
        "Muestra Fecha (DD/MM/AAAA), Tipo (con badge «Liquidación total» cuando aplica), Origen → Destino, Notas, Importe y acciones («Editar» / «Eliminar»).",
        "Editar o eliminar un movimiento recalcula automáticamente en cascada todos los saldos posteriores de cuentas y el aportado neto de cartera.",
      ],
    },
  ],
  fields: [
    {
      name: "Filtros: Desde, Hasta, Tipo, Cuenta y Vehículo",
      requirement: "Filtro",
      description:
        "Barra superior para acotar el «Libro de movimientos» por rango de fechas (YYYY-MM-DD), tipo de operación, cuenta o vehículo (incluyendo archivados).",
      rule: "El botón «Limpiar filtros» aparece en cuanto hay al menos un filtro activo.",
    },
    {
      name: "Tipo de operación",
      requirement: "Obligatorio",
      description:
        "Selector segmentado en el drawer «Nueva Transacción» / «Editar movimiento»: Transferencia, Compra, Venta o Traspaso.",
      rule: "Por defecto es «Transferencia». Se deshabilita al editar un movimiento marcado como «Liquidación total».",
    },
    {
      name: "Fecha",
      requirement: "Obligatorio",
      description:
        "Fecha efectiva del movimiento en formato calendario (YYYY-MM-DD).",
      rule: "Fecha válida entre 1970 y 2100. Su mes no puede ser anterior al «Mes de inicio» de ninguna cuenta o vehículo participante.",
    },
    {
      name: "Importe (€)",
      requirement: "Obligatorio",
      description:
        "Cantidad movida en euros exactos.",
      rule: "Debe ser estrictamente mayor que 0,00 € (sin ceros ni negativos).",
    },
    {
      name: "Participantes (Cuenta / Vehículo origen y destino)",
      requirement: "Obligatorio",
      description:
        "Selectores adaptados al tipo de operación: dos cuentas distintas en Transferencia, cuenta→vehículo en Compra, vehículo→cuenta en Venta y dos vehículos distintos en Traspaso.",
      rule: "Al crear, solo se permiten cuentas y vehículos activos. Al editar o eliminar, si interviene una cuenta archivada deberás reactivarla primero.",
    },
    {
      name: "Switch «Liquidación total»",
      requirement: "Condicional",
      description:
        "Disponible exclusivamente al crear una nueva «Venta» para liquidar a 0,00 € y archivar el vehículo de forma atómica.",
      rule: "Requiere confirmación explícita en «¿Confirmar liquidación total?». No se puede activar ni desactivar al editar.",
    },
    {
      name: "Notas opcionales",
      requirement: "Opcional",
      description:
        "Campo de texto libre para anotar referencia bancaria, motivo de la aportación o detalle del traspaso.",
      rule: "Máximo 500 caracteres.",
    },
  ],
  calculationIds: ["balance-cascade", "portfolio-carry-forward"],
  tips: [
    {
      variant: "info",
      title: "Registra siempre las compras y ventas aquí, no como gastos o ingresos",
      body: "Si anotas una aportación a un fondo como «Gasto» en Cuentas y Flujo, empeorarás artificialmente tu tasa de ahorro. Al registrarla como «Compra» en Transacciones, sale de tu cuenta y entra a tu cartera sin distorsionar tu ahorro.",
    },
    {
      variant: "warning",
      title: "Eliminar una liquidación total no reactiva el vehículo automáticamente",
      body: "Por seguridad contable, borrar una transacción recalcula saldos y aportados pero no desarchiva vehículos ni elimina valoraciones previas; si te equivocaste en una venta total, reactiva el vehículo desde Cartera y revisa su valoración del mes.",
    },
  ],
  keywords: [
    "transacciones",
    "movimientos de capital",
    "transferencia",
    "compra",
    "venta",
    "traspaso",
    "switch",
    "liquidacion total",
    "venta total",
    "libro de movimientos",
  ],
};
