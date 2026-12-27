import { describe, expect, it } from "vitest";
import type { Account } from "@/domain/entities/Account";
import type { AnnualGoal } from "@/domain/entities/AnnualGoal";
import type { BucketTarget } from "@/domain/entities/BucketTarget";
import type { CapitalTransaction } from "@/domain/entities/CapitalTransaction";
import type { MonthlyFlow } from "@/domain/entities/MonthlyFlow";
import type { Valuation } from "@/domain/entities/Valuation";
import type { Vehicle } from "@/domain/entities/Vehicle";
import { ValidationError } from "@/domain/errors/DomainError";
import type { SpreadsheetCell } from "@/domain/ports/SpreadsheetGenerator";
import { LedgerWorkbookBuilder } from "@/domain/services/reports/LedgerWorkbookBuilder";
import { YearMonth } from "@/domain/value-objects/YearMonth";

const USER_ID = "user-ledger-1";
const GENERATED_AT = "2026-06-15T10:30:00.000Z";

const ACC_MAIN_ID = "11111111-1111-4111-8111-111111111111";
const ACC_ARCHIVED_ID = "22222222-2222-4222-8222-222222222222";
const VEH_MAIN_ID = "33333333-3333-4333-8333-333333333333";
const VEH_ARCHIVED_ID = "44444444-4444-4444-8444-444444444444";
const GOAL_2025_ID = "55555555-5555-4555-8555-555555555555";
const GOAL_2026_ID = "66666666-6666-4666-8666-666666666666";
const GOAL_2027_ID = "77777777-7777-4777-8777-777777777777";

function makeAccount(overrides: Partial<Account> = {}): Account {
  return {
    id: ACC_MAIN_ID,
    userId: USER_ID,
    name: "Cuenta Principal",
    institution: "ING",
    type: "checking",
    initialBalanceCents: 1_000_000,
    startMonth: "2025-12",
    bucketKey: "safety_liquidity",
    kidRiskLevel: 1,
    archivedAt: null,
    createdAt: "2025-12-01T00:00:00.000Z",
    updatedAt: "2025-12-01T00:00:00.000Z",
    ...overrides,
  };
}

function makeVehicle(overrides: Partial<Vehicle> = {}): Vehicle {
  return {
    id: VEH_MAIN_ID,
    userId: USER_ID,
    name: "Vanguard Global",
    isinOrTicker: "IE00B03HD191",
    yahooTicker: "VWCE.DE",
    type: "fund",
    institution: "MyInvestor",
    initialValueCents: 2_000_000,
    startMonth: "2025-12",
    infoUnits: "150.25",
    infoUnitPriceCents: 16_000,
    infoUpdatedAt: "2026-06-01T00:00:00.000Z",
    bucketKey: "liquid_growth",
    kidRiskLevel: 4,
    archivedAt: null,
    createdAt: "2025-12-01T00:00:00.000Z",
    updatedAt: "2025-12-01T00:00:00.000Z",
    ...overrides,
  };
}

function makeFlow(
  accountId: string,
  yearMonth: string,
  incomeCents: number,
  expenseCents: number,
  options: { adjustmentCents?: number; isClosed?: boolean } = {},
): MonthlyFlow {
  return {
    id: `flow-${accountId}-${yearMonth}`,
    userId: USER_ID,
    accountId,
    yearMonth,
    incomeCents,
    expenseCents,
    adjustmentCents: options.adjustmentCents ?? 0,
    isClosed: options.isClosed ?? true,
    updatedAt: `${yearMonth}-28T20:00:00.000Z`,
  };
}

function makeValuation(
  vehicleId: string,
  yearMonth: string,
  totalValueCents: number,
  options: { infoUnits?: string | null; infoUnitPriceCents?: number | null } = {},
): Valuation {
  return {
    id: `val-${vehicleId}-${yearMonth}`,
    userId: USER_ID,
    vehicleId,
    yearMonth,
    totalValueCents,
    infoUnits: options.infoUnits ?? null,
    infoUnitPriceCents: options.infoUnitPriceCents ?? null,
    updatedAt: `${yearMonth}-28T20:00:00.000Z`,
  };
}

function makeTx(
  overrides: Partial<CapitalTransaction> & {
    id: string;
    date: string;
    type: CapitalTransaction["type"];
    amountCents: number;
  },
): CapitalTransaction {
  return {
    userId: USER_ID,
    yearMonth: overrides.date.slice(0, 7),
    sourceAccountId: null,
    targetAccountId: null,
    sourceVehicleId: null,
    targetVehicleId: null,
    isFullLiquidation: false,
    notes: null,
    createdAt: `${overrides.date}T12:00:00.000Z`,
    ...overrides,
  };
}

function makeGoal(overrides: Partial<AnnualGoal> & { id: string; year: number; name: string }): AnnualGoal {
  return {
    userId: USER_ID,
    type: "annual_savings",
    scope: "global",
    scopeIds: [],
    targetCents: 1_000_000,
    priorAccumulatedCents: 0,
    createdAt: `${overrides.year}-01-01T00:00:00.000Z`,
    updatedAt: `${overrides.year}-01-01T00:00:00.000Z`,
    ...overrides,
  };
}

function expectCell(cell: SpreadsheetCell | undefined): SpreadsheetCell {
  expect(cell).toBeDefined();
  return cell as SpreadsheetCell;
}

describe("LedgerWorkbookBuilder", () => {
  it("genera las 8 pestañas en orden con entidades activas/archivadas, flujos desglosados, objetivos multi-año y cuadre en Resumen", () => {
    const activeAccount = makeAccount();
    const archivedAccount = makeAccount({
      id: ACC_ARCHIVED_ID,
      name: "Cuenta Antigua",
      institution: "Openbank",
      type: "savings",
      initialBalanceCents: 200_000,
      startMonth: "2025-12",
      bucketKey: null,
      kidRiskLevel: null,
      archivedAt: "2026-02-20T12:00:00.000Z",
    });

    const activeVehicle = makeVehicle();
    const archivedVehicle = makeVehicle({
      id: VEH_ARCHIVED_ID,
      name: "ETF Liquidado",
      isinOrTicker: "IE00B4L5Y983",
      yahooTicker: null,
      type: "etf",
      institution: "MyInvestor",
      initialValueCents: 500_000,
      startMonth: "2025-12",
      infoUnits: null,
      infoUnitPriceCents: null,
      bucketKey: null,
      kidRiskLevel: 5,
      archivedAt: "2026-03-15T12:00:00.000Z",
    });

    const flows: MonthlyFlow[] = [
      makeFlow(ACC_MAIN_ID, "2025-12", 300_000, 100_000),
      makeFlow(ACC_MAIN_ID, "2026-01", 300_000, 150_000),
      makeFlow(ACC_MAIN_ID, "2026-02", 300_000, 100_000),
      // Flujo posterior al corte (debe quedar excluido)
      makeFlow(ACC_MAIN_ID, "2026-04", 999_000, 0),
    ];

    const transactions: CapitalTransaction[] = [
      // Transferencia que vacía Cuenta Antigua en 2026-01
      makeTx({
        id: "tx-1",
        date: "2026-01-10",
        type: "transfer",
        sourceAccountId: ACC_ARCHIVED_ID,
        targetAccountId: ACC_MAIN_ID,
        amountCents: 200_000,
        notes: "Traspaso de cierre",
      }),
      // Compra de vehículo desde Cuenta Principal en 2026-01
      makeTx({
        id: "tx-2",
        date: "2026-01-20",
        type: "buy",
        sourceAccountId: ACC_MAIN_ID,
        targetVehicleId: VEH_MAIN_ID,
        amountCents: 100_000,
      }),
      // Liquidación total del ETF en 2026-03
      makeTx({
        id: "tx-3",
        date: "2026-03-15",
        type: "sell",
        sourceVehicleId: VEH_ARCHIVED_ID,
        targetAccountId: ACC_MAIN_ID,
        amountCents: 600_000,
        isFullLiquidation: true,
        notes: "Venta total",
      }),
    ];

    const valuations: Valuation[] = [
      makeValuation(VEH_MAIN_ID, "2025-12", 2_000_000, {
        infoUnits: "100",
        infoUnitPriceCents: 20_000,
      }),
      makeValuation(VEH_MAIN_ID, "2026-03", 2_400_000, {
        infoUnits: "105.5",
        infoUnitPriceCents: 22_749,
      }),
      makeValuation(VEH_ARCHIVED_ID, "2026-03", 0),
    ];

    const goals: AnnualGoal[] = [
      makeGoal({ id: GOAL_2025_ID, year: 2025, name: "Ahorro 2025", targetCents: 200_000 }),
      makeGoal({ id: GOAL_2026_ID, year: 2026, name: "Ahorro 2026", targetCents: 1_000_000 }),
      // Año futuro > asOfMonth.year -> debe excluirse
      makeGoal({ id: GOAL_2027_ID, year: 2027, name: "Ahorro 2027", targetCents: 1_200_000 }),
    ];

    const bucketTargets: BucketTarget[] = [];

    const workbook = LedgerWorkbookBuilder.build({
      asOfMonth: YearMonth.parse("2026-03"),
      currentMonth: YearMonth.parse("2026-06"),
      generatedAt: GENERATED_AT,
      accounts: [activeAccount, archivedAccount],
      flows,
      vehicles: [activeVehicle, archivedVehicle],
      valuations,
      transactions,
      bucketTargets,
      goals,
    });

    // 1. Exactamente 8 pestañas en orden
    expect(workbook.sheets.map((s) => s.name)).toEqual([
      "Resumen",
      "Cuentas",
      "Flujo mensual",
      "Vehículos",
      "Valoraciones",
      "Transacciones",
      "Objetivos",
      "Cubos y rebalanceo",
    ]);

    const [
      resumen,
      cuentas,
      flujo,
      vehiculos,
      valoraciones,
      transacciones,
      objetivos,
      cubos,
    ] = workbook.sheets;

    // 2. Cuentas: activas y archivadas con Estado y Fecha archivo
    expect(cuentas?.columns.map((c) => c.header)).toEqual([
      "ID",
      "Nombre",
      "Entidad",
      "Tipo",
      "Cubo",
      "KID (0-7)",
      "Mes inicio",
      "Saldo inicial",
      "Saldo al corte",
      "Estado",
      "Fecha archivo",
    ]);
    expect(cuentas?.rows).toHaveLength(2);
    // Activa primero: saldo al 2026-03 = 1_000k + 200k(12) + 150k(01) + 200k(tx1) - 100k(tx2) + 200k(02) + 600k(tx3) = 2_250k
    expect(cuentas?.rows[0]?.cells[1]).toEqual({ kind: "string", value: "Cuenta Principal" });
    expect(cuentas?.rows[0]?.cells[3]).toEqual({ kind: "string", value: "Corriente" });
    expect(cuentas?.rows[0]?.cells[8]).toEqual({ kind: "currency_cents", cents: 2_250_000 });
    expect(cuentas?.rows[0]?.cells[9]).toEqual({ kind: "string", value: "Activo" });
    expect(cuentas?.rows[0]?.cells[10]).toEqual({ kind: "date_iso", isoDate: null });
    // Archivada segunda: saldo 0, Estado Archivado, Fecha archivo 2026-02-20
    expect(cuentas?.rows[1]?.cells[1]).toEqual({ kind: "string", value: "Cuenta Antigua" });
    expect(cuentas?.rows[1]?.cells[3]).toEqual({ kind: "string", value: "Remunerada" });
    expect(cuentas?.rows[1]?.cells[8]).toEqual({ kind: "currency_cents", cents: 0 });
    expect(cuentas?.rows[1]?.cells[9]).toEqual({ kind: "string", value: "Archivado" });
    expect(cuentas?.rows[1]?.cells[10]).toEqual({ kind: "date_iso", isoDate: "2026-02-20" });

    // 3. Flujo mensual: desglose de Transferencias netas vs Flujos cartera netos en 2026-01 para Cuenta Principal
    expect(flujo?.columns.map((c) => c.header)).toEqual([
      "Mes",
      "Año",
      "Cuenta",
      "Entidad",
      "Saldo apertura",
      "Ingresos",
      "Gastos",
      "Ahorro neto",
      "Tasa ahorro",
      "Transferencias netas",
      "Flujos cartera netos",
      "Ajuste cuadre",
      "Saldo cierre",
      "Mes cerrado",
    ]);
    const mainJanRow = flujo?.rows.find(
      (r) =>
        r.cells[0]?.kind === "string" &&
        r.cells[0].value === "2026-01" &&
        r.cells[2]?.kind === "string" &&
        r.cells[2].value === "Cuenta Principal",
    );
    expect(mainJanRow).toBeDefined();
    expect(mainJanRow?.cells[7]).toEqual({ kind: "currency_cents", cents: 150_000 }); // Ahorro neto
    expect(mainJanRow?.cells[9]).toEqual({ kind: "currency_cents", cents: 200_000 }); // Transferencias netas
    expect(mainJanRow?.cells[10]).toEqual({ kind: "currency_cents", cents: -100_000 }); // Flujos cartera netos (buy)
    expect(mainJanRow?.cells[12]).toEqual({ kind: "currency_cents", cents: 1_450_000 }); // 1200k + 150k + 200k - 100k

    // 4. Vehículos: activos + archivados con Participaciones (decimal_text), Estado y Fecha archivo
    expect(vehiculos?.columns.map((c) => c.header)).toEqual([
      "ID",
      "Nombre",
      "ISIN / Ticker",
      "Ticker Yahoo",
      "Tipo",
      "Entidad",
      "Cubo",
      "KID (0-7)",
      "Mes inicio",
      "Valor inicial",
      "Aportado neto",
      "Valor al corte",
      "Plusvalía / Minusvalía",
      "Rentabilidad",
      "Peso cartera",
      "Estimado",
      "Última valoración",
      "Participaciones (info)",
      "Estado",
      "Fecha archivo",
    ]);
    expect(vehiculos?.rows).toHaveLength(2);
    expect(vehiculos?.rows[0]?.cells[1]).toEqual({ kind: "string", value: "Vanguard Global" });
    expect(vehiculos?.rows[0]?.cells[11]).toEqual({ kind: "currency_cents", cents: 2_400_000 });
    expect(vehiculos?.rows[0]?.cells[17]).toEqual({ kind: "decimal_text", value: "150.25" });
    expect(vehiculos?.rows[0]?.cells[18]).toEqual({ kind: "string", value: "Activo" });
    expect(vehiculos?.rows[1]?.cells[1]).toEqual({ kind: "string", value: "ETF Liquidado" });
    expect(vehiculos?.rows[1]?.cells[18]).toEqual({ kind: "string", value: "Archivado" });
    expect(vehiculos?.rows[1]?.cells[19]).toEqual({ kind: "date_iso", isoDate: "2026-03-15" });

    // 5. Valoraciones: histórico ordenado cronológicamente con variación mensual
    expect(valoraciones?.rows).toHaveLength(3);
    const marMainVal = valoraciones?.rows.find(
      (r) =>
        r.cells[0]?.kind === "string" &&
        r.cells[0].value === "2026-03" &&
        r.cells[2]?.kind === "string" &&
        r.cells[2].value === "Vanguard Global",
    );
    expect(marMainVal?.cells[6]).toEqual({ kind: "currency_cents", cents: 2_400_000 });
    expect(marMainVal?.cells[7]).toEqual({ kind: "currency_cents", cents: 400_000 });
    expect(marMainVal?.cells[8]).toEqual({ kind: "ratio_percent", ratio: 0.2 });
    expect(marMainVal?.cells[9]).toEqual({ kind: "decimal_text", value: "105.5" });

    // 6. Transacciones: orden cronológico, nombres de origen/destino y liquidación total
    expect(transacciones?.rows).toHaveLength(3);
    expect(transacciones?.rows[0]?.cells[0]).toEqual({ kind: "date_iso", isoDate: "2026-01-10" });
    expect(transacciones?.rows[0]?.cells[4]).toEqual({ kind: "string", value: "Cuenta Antigua" });
    expect(transacciones?.rows[0]?.cells[6]).toEqual({ kind: "string", value: "Cuenta Principal" });
    expect(transacciones?.rows[2]?.cells[9]).toEqual({ kind: "boolean_es", value: true });

    // 7. Objetivos: incluye 2025 (evaluado a 2025-12) y 2026 (evaluado a 2026-03), excluye 2027
    expect(objetivos?.rows).toHaveLength(2);
    expect(objetivos?.rows[0]?.cells[0]).toEqual({ kind: "integer", value: 2025 });
    expect(objetivos?.rows[0]?.cells[5]).toEqual({ kind: "currency_cents", cents: 200_000 });
    expect(objetivos?.rows[0]?.cells[9]).toEqual({ kind: "string", value: "Completado" });
    expect(objetivos?.rows[1]?.cells[0]).toEqual({ kind: "integer", value: 2026 });
    expect(objetivos?.rows[1]?.cells[5]).toEqual({ kind: "currency_cents", cents: 350_000 });

    // 8. Cubos y rebalanceo: 4 cubos + Sin asignar + subtabla Modified Dietz
    expect(cubos?.columns.map((c) => c.header)).toEqual([
      "Cubo",
      "Valor real",
      "Peso real",
      "Peso objetivo",
      "Tolerancia",
      "Desviación",
      "Valor objetivo",
      "Ajuste sugerido",
      "Estado",
      "KID ponderado",
      "Nº activos",
    ]);
    expect(cubos?.rows[4]?.cells[0]).toEqual({ kind: "string", value: "Sin asignar" });
    const hasDietzSection = cubos?.rows.some(
      (r) =>
        r.kind === "section" &&
        r.cells[0]?.kind === "string" &&
        r.cells[0].value !== null &&
        r.cells[0].value.includes("Modified Dietz"),
    );
    expect(hasDietzSection).toBe(true);

    // 9. Resumen cuadra Patrimonio neto = Liquidez (2_250k) + Cartera (2_400k) = 4_650k
    const nwRow = resumen?.rows.find(
      (r) => r.cells[0]?.kind === "string" && r.cells[0].value === "Patrimonio neto",
    );
    expect(expectCell(nwRow?.cells[1])).toEqual({
      kind: "currency_cents",
      cents: 4_650_000,
    });
  });

  it("rechaza un mes de corte futuro con ValidationError", () => {
    expect(() =>
      LedgerWorkbookBuilder.build({
        asOfMonth: YearMonth.parse("2026-07"),
        currentMonth: YearMonth.parse("2026-06"),
        generatedAt: GENERATED_AT,
        accounts: [],
        flows: [],
        vehicles: [],
        valuations: [],
        transactions: [],
        bucketTargets: [],
        goals: [],
      }),
    ).toThrow(ValidationError);
  });

  it("genera 8 pestañas limpias cuando el usuario no tiene datos", () => {
    const workbook = LedgerWorkbookBuilder.build({
      asOfMonth: YearMonth.parse("2026-06"),
      currentMonth: YearMonth.parse("2026-06"),
      generatedAt: GENERATED_AT,
      accounts: [],
      flows: [],
      vehicles: [],
      valuations: [],
      transactions: [],
      bucketTargets: [],
      goals: [],
    });

    expect(workbook.sheets).toHaveLength(8);
    expect(workbook.sheets[1]?.rows).toHaveLength(0); // Cuentas
    expect(workbook.sheets[2]?.rows).toHaveLength(0); // Flujo mensual
    expect(workbook.sheets[3]?.rows).toHaveLength(0); // Vehículos
    expect(workbook.sheets[4]?.rows).toHaveLength(0); // Valoraciones
    expect(workbook.sheets[5]?.rows).toHaveLength(0); // Transacciones
    expect(workbook.sheets[6]?.rows).toHaveLength(0); // Objetivos
  });
});
