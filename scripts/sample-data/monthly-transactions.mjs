import { daysInMonth } from "./utils.mjs";

function emitMyInvestorTxs(ctx) {
  const { i, ym, year, month, yearProgress, timeline, accIds, vehIds, addTx } =
    ctx;

  // Ahorro periódico hacia Cuenta Remunerada Colchón
  if (month % 2 === 1) {
    addTx({
      date: `${ym}-04`,
      type: "transfer",
      sourceAccountId: accIds.checking,
      targetAccountId: accIds.savings,
      amountCents: 25_000 + Math.round(yearProgress * 25_000),
      notes:
        month === 1
          ? "Refuerzo colchón inicio de año"
          : "Ahorro periódico a remunerada",
    });
  }

  // Fondeo mensual Bróker MyInvestor + compra DCA Vanguard Global Stock Index
  const vanguardBuy = 40_000 + Math.round(yearProgress * 17_500);
  addTx({
    date: `${ym}-05`,
    type: "transfer",
    sourceAccountId: accIds.checking,
    targetAccountId: accIds.brokerMyInvestor,
    amountCents: vanguardBuy + 5_000,
    notes: "Traspaso mensual para DCA en fondos",
  });
  addTx({
    date: `${ym}-07`,
    type: "buy",
    sourceAccountId: accIds.brokerMyInvestor,
    targetVehicleId: vehIds.vanguardGlobal,
    amountCents: vanguardBuy,
    notes: "Aportación DCA mensual Vanguard Global",
  });

  // Aportación Plan de Pensiones desde Cuenta Nómina (125 €/mes)
  addTx({
    date: `${ym}-12`,
    type: "buy",
    sourceAccountId: accIds.checking,
    targetVehicleId: vehIds.pension,
    amountCents: 12_500,
    notes: "Aportación periódica plan de pensiones",
  });

  // Fondo Monetario: aportaciones trimestrales tras su apertura
  if (i >= timeline.monetaryStartIdx && month % 3 === 0) {
    addTx({
      date: `${ym}-09`,
      type: "transfer",
      sourceAccountId: accIds.checking,
      targetAccountId: accIds.brokerMyInvestor,
      amountCents: 30_000,
      notes: null,
    });
    addTx({
      date: `${ym}-10`,
      type: "buy",
      sourceAccountId: accIds.brokerMyInvestor,
      targetVehicleId: vehIds.monetary,
      amountCents: 30_000,
      notes: "Aportación trimestral fondo monetario",
    });
  }

  // Fondo Tecnológico: compras puntuales y liquidación total con plusvalía
  if (
    i === timeline.techExtraBuy1Idx ||
    (i === timeline.techExtraBuy2Idx &&
      timeline.techExtraBuy2Idx !== timeline.techExtraBuy1Idx)
  ) {
    addTx({
      date: `${ym}-14`,
      type: "transfer",
      sourceAccountId: accIds.checking,
      targetAccountId: accIds.brokerMyInvestor,
      amountCents: 100_000,
      notes: "Fondeo compra fondo temático",
    });
    addTx({
      date: `${ym}-15`,
      type: "buy",
      sourceAccountId: accIds.brokerMyInvestor,
      targetVehicleId: vehIds.techArchived,
      amountCents: 100_000,
      notes: "Aportación adicional fondo tecnológico",
    });
  }
  if (i === timeline.techArchiveIdx) {
    addTx({
      date: `${timeline.techArchiveYm}-20`,
      type: "sell",
      sourceVehicleId: vehIds.techArchived,
      targetAccountId: accIds.brokerMyInvestor,
      amountCents: 640_000,
      isFullLiquidation: true,
      notes: "Liquidación total fondo tecnológico con plusvalías",
    });
  }

  // Switch oportunista Monetario -> Vanguard Global
  if (i === timeline.switchDipIdx) {
    addTx({
      date: `${ym}-18`,
      type: "switch",
      sourceVehicleId: vehIds.monetary,
      targetVehicleId: vehIds.vanguardGlobal,
      amountCents: 120_000,
      notes: "Traspaso fiscal oportunista en corrección de mercado",
    });
  }

  // Switch hacia Vanguard Global Bond EUR Hedged (29 feb en año bisiesto si aplica)
  if (i === timeline.bondStartIdx) {
    const safeDay = String(Math.min(29, daysInMonth(year, month))).padStart(
      2,
      "0",
    );
    addTx({
      date: `${ym}-${safeDay}`,
      type: "switch",
      sourceVehicleId: vehIds.monetary,
      targetVehicleId: vehIds.vanguardBond,
      amountCents: 300_000,
      notes:
        month === 2 && safeDay === "29"
          ? "Traspaso en día bisiesto (29 feb) hacia renta fija global"
          : "Traspaso inicial hacia renta fija global",
    });
  }

  // Aportaciones semestrales a Vanguard Global Bond tras su apertura
  if (i > timeline.bondStartIdx && (month === 1 || month === 7)) {
    addTx({
      date: `${ym}-11`,
      type: "transfer",
      sourceAccountId: accIds.checking,
      targetAccountId: accIds.brokerMyInvestor,
      amountCents: 60_000,
      notes: "Fondeo renta fija",
    });
    addTx({
      date: `${ym}-12`,
      type: "buy",
      sourceAccountId: accIds.brokerMyInvestor,
      targetVehicleId: vehIds.vanguardBond,
      amountCents: 60_000,
      notes: "Compra semestral Vanguard Global Bond",
    });
  }

  // Venta parcial Fondo Monetario
  if (i === timeline.monetarySellIdx) {
    addTx({
      date: `${ym}-22`,
      type: "sell",
      sourceVehicleId: vehIds.monetary,
      targetAccountId: accIds.brokerMyInvestor,
      amountCents: 100_000,
      isFullLiquidation: false,
      notes: "Reembolso parcial fondo monetario para liquidez",
    });
  }

  // Micro-transferencia exacta de 0,01 € (1 céntimo)
  if (i === timeline.microTransferIdx) {
    addTx({
      date: `${ym}-15`,
      type: "transfer",
      sourceAccountId: accIds.checking,
      targetAccountId: accIds.savings,
      amountCents: 1,
      notes: null,
    });
  }
}

function emitDegiroAndStockTxs(ctx) {
  const {
    i,
    ym,
    month,
    yearProgress,
    isCurrentOpenMonth,
    timeline,
    accIds,
    vehIds,
    addTx,
  } = ctx;

  // Efectivo Bróker DEGIRO + ETF World
  if (i === timeline.degiroStartIdx) {
    addTx({
      date: `${ym}-06`,
      type: "transfer",
      sourceAccountId: accIds.checking,
      targetAccountId: accIds.brokerDegiro,
      amountCents: 350_000,
      notes: "Fondeo inicial cuenta DEGIRO",
    });
    addTx({
      date: `${ym}-08`,
      type: "buy",
      sourceAccountId: accIds.brokerDegiro,
      targetVehicleId: vehIds.etfWorld,
      amountCents: 250_000,
      notes: "Compra inicial iShares Core MSCI World ETF",
    });
  } else if (
    i > timeline.degiroStartIdx &&
    month % 2 === 0 &&
    !isCurrentOpenMonth
  ) {
    const etfBuy = 60_000 + Math.round(yearProgress * 25_000);
    addTx({
      date: `${ym}-06`,
      type: "transfer",
      sourceAccountId: accIds.checking,
      targetAccountId: accIds.brokerDegiro,
      amountCents: etfBuy + 10_000,
      notes: "Traspaso bimestral a DEGIRO",
    });
    addTx({
      date: `${ym}-09`,
      type: "buy",
      sourceAccountId: accIds.brokerDegiro,
      targetVehicleId: vehIds.etfWorld,
      amountCents: etfBuy,
      notes: "Compra periódica ETF MSCI World",
    });
  }

  // Inditex: compra inicial, refuerzo y venta parcial
  if (i === timeline.inditexStartIdx) {
    addTx({
      date: `${ym}-10`,
      type: "transfer",
      sourceAccountId: accIds.checking,
      targetAccountId: accIds.brokerDegiro,
      amountCents: 280_000,
      notes: "Fondeo compra Inditex",
    });
    addTx({
      date: `${ym}-12`,
      type: "buy",
      sourceAccountId: accIds.brokerDegiro,
      targetVehicleId: vehIds.inditex,
      amountCents: 280_000,
      notes: "Compra inicial acciones Inditex S.A.",
    });
  }
  if (i === timeline.inditexBuy2Idx) {
    addTx({
      date: `${ym}-15`,
      type: "transfer",
      sourceAccountId: accIds.checking,
      targetAccountId: accIds.brokerDegiro,
      amountCents: 120_000,
      notes: "Ampliación posición Inditex",
    });
    addTx({
      date: `${ym}-16`,
      type: "buy",
      sourceAccountId: accIds.brokerDegiro,
      targetVehicleId: vehIds.inditex,
      amountCents: 120_000,
      notes: "Ampliación posición acciones Inditex",
    });
  }
  if (i === timeline.inditexSellIdx) {
    addTx({
      date: `${ym}-21`,
      type: "sell",
      sourceVehicleId: vehIds.inditex,
      targetAccountId: accIds.brokerDegiro,
      amountCents: 150_000,
      isFullLiquidation: false,
      notes: "Toma parcial de beneficios en Inditex",
    });
  }

  // BioTech Especulativa: compra y liquidación total con pérdidas
  if (i === timeline.biotechStartIdx) {
    addTx({
      date: `${ym}-08`,
      type: "transfer",
      sourceAccountId: accIds.checking,
      targetAccountId: accIds.brokerDegiro,
      amountCents: 300_000,
      notes: "Fondeo posición especulativa BioTech",
    });
    addTx({
      date: `${ym}-10`,
      type: "buy",
      sourceAccountId: accIds.brokerDegiro,
      targetVehicleId: vehIds.biotechArchived,
      amountCents: 300_000,
      notes: "Compra especulativa acción BioTech",
    });
  }
  if (i === timeline.biotechArchiveIdx) {
    addTx({
      date: `${timeline.biotechArchiveYm}-15`,
      type: "sell",
      sourceVehicleId: vehIds.biotechArchived,
      targetAccountId: accIds.brokerDegiro,
      amountCents: 175_000,
      isFullLiquidation: true,
      notes: "Liquidación total con pérdidas (stop-loss)",
    });
  }

  // ETF Oro Físico: compra inicial y refuerzo
  if (i === timeline.goldStartIdx) {
    addTx({
      date: `${ym}-10`,
      type: "transfer",
      sourceAccountId: accIds.checking,
      targetAccountId: accIds.brokerDegiro,
      amountCents: 240_000,
      notes: "Fondeo cobertura oro físico",
    });
    addTx({
      date: `${ym}-12`,
      type: "buy",
      sourceAccountId: accIds.brokerDegiro,
      targetVehicleId: vehIds.goldEtf,
      amountCents: 240_000,
      notes: "Compra inicial ETC Oro Físico",
    });
  }
  if (i === timeline.goldBuy2Idx) {
    addTx({
      date: `${ym}-14`,
      type: "transfer",
      sourceAccountId: accIds.checking,
      targetAccountId: accIds.brokerDegiro,
      amountCents: 110_000,
      notes: "Refuerzo oro físico",
    });
    addTx({
      date: `${ym}-15`,
      type: "buy",
      sourceAccountId: accIds.brokerDegiro,
      targetVehicleId: vehIds.goldEtf,
      amountCents: 110_000,
      notes: "Ampliación ETC Oro Físico",
    });
  }

  // Iberdrola: posición activa con plusvalía latente negativa
  if (i === timeline.iberdrolaStartIdx) {
    addTx({
      date: `${ym}-14`,
      type: "transfer",
      sourceAccountId: accIds.checking,
      targetAccountId: accIds.brokerDegiro,
      amountCents: 220_000,
      notes: "Fondeo compra Iberdrola",
    });
    addTx({
      date: `${ym}-16`,
      type: "buy",
      sourceAccountId: accIds.brokerDegiro,
      targetVehicleId: vehIds.iberdrola,
      amountCents: 220_000,
      notes: "Compra inicial acciones Iberdrola",
    });
  }
}

function emitAccountLifecycleTxs(ctx) {
  const {
    i,
    ym,
    month,
    isCurrentOpenMonth,
    timeline,
    accIds,
    accountBalance,
    addTx,
  } = ctx;

  // Cuenta Ahorro Fiscal: aportación anual en abril antes de archivar
  if (
    i >= timeline.fiscalStartIdx &&
    i < timeline.fiscalArchiveIdx &&
    month === 4
  ) {
    addTx({
      date: `${ym}-15`,
      type: "transfer",
      sourceAccountId: accIds.checking,
      targetAccountId: accIds.fiscalArchived,
      amountCents: 100_000,
      notes: "Reserva anual para IRPF",
    });
  }

  // Cuenta Gastos Conjuntos: fondeo mensual + recuperación tras descubierto puntual
  if (i >= timeline.jointStartIdx) {
    addTx({
      date: `${ym}-03`,
      type: "transfer",
      sourceAccountId: accIds.checking,
      targetAccountId: accIds.jointOverdraft,
      amountCents: 65_000,
      notes: "Aportación mensual gastos conjuntos",
    });
    if (i === timeline.jointRecoveryIdx) {
      addTx({
        date: `${ym}-05`,
        type: "transfer",
        sourceAccountId: accIds.checking,
        targetAccountId: accIds.jointOverdraft,
        amountCents: 90_000,
        notes: "Regularización descubierto puntual",
      });
    }
  }

  // Cuenta Secundaria Inactiva N26: tránsito puntual a 0 €
  if (i === timeline.inactiveTransitIdx) {
    addTx({
      date: `${ym}-06`,
      type: "transfer",
      sourceAccountId: accIds.checking,
      targetAccountId: accIds.inactiveZero,
      amountCents: 50_000,
      notes: "Prueba transferencia cuenta N26",
    });
    addTx({
      date: `${ym}-18`,
      type: "transfer",
      sourceAccountId: accIds.inactiveZero,
      targetAccountId: accIds.checking,
      amountCents: 50_000,
      notes: "Devolución total cuenta N26 (saldo 0 €)",
    });
  }

  // Caso borde AnomalyDetector en mes abierto (DEGIRO < 25% exacto)
  if (isCurrentOpenMonth) {
    const degiroOpening = accountBalance.get(accIds.brokerDegiro) ?? 0;
    if (degiroOpening > 100) {
      const justBelow25Pct = Math.floor((degiroOpening * 25 - 1) / 100);
      addTx({
        date: `${ym}-10`,
        type: "transfer",
        sourceAccountId: accIds.checking,
        targetAccountId: accIds.brokerDegiro,
        amountCents: justBelow25Pct,
        notes: "Traspaso de fin de periodo a DEGIRO (<25% variación)",
      });
    }
  }
}

export function emitScheduledMonthTransactions(ctx) {
  emitMyInvestorTxs(ctx);
  emitDegiroAndStockTxs(ctx);
  emitAccountLifecycleTxs(ctx);
}
