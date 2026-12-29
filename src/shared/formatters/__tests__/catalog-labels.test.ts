import { describe, expect, it } from "vitest";
import type {
  CatalogOptionDto,
  ListCatalogOptionsResponseDto,
} from "@/shared/contracts/catalog-options.contract";
import {
  buildCatalogLabelMaps,
  buildInstrumentTypeOptions,
  formatCatalogUsageCount,
  getAccountTypeLabel,
  getAccountTypeShortLabel,
  getSelectableCatalogOptions,
  getVehicleTypeLabel,
  getVehicleTypeShortLabel,
} from "@/shared/formatters/catalog-labels";

const SAMPLE_ACCOUNT_OPTIONS: CatalogOptionDto[] = [
  {
    id: "11111111-1111-4111-8111-111111111101",
    catalogType: "account_type",
    key: "checking",
    label: "Cuenta nómina",
    shortLabel: "Nómina",
    sortOrder: 0,
    isSystem: true,
    isActive: true,
    usageCount: 2,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "11111111-1111-4111-8111-111111111102",
    catalogType: "account_type",
    key: "cash",
    label: "Efectivo",
    shortLabel: "Efectivo",
    sortOrder: 2,
    isSystem: true,
    isActive: false,
    usageCount: 1,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "11111111-1111-4111-8111-111111111103",
    catalogType: "account_type",
    key: "savings",
    label: "Remunerada",
    shortLabel: "Remunerada",
    sortOrder: 1,
    isSystem: true,
    isActive: true,
    usageCount: 0,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  },
];

const SAMPLE_VEHICLE_OPTIONS: CatalogOptionDto[] = [
  {
    id: "22222222-2222-4222-8222-222222222201",
    catalogType: "vehicle_type",
    key: "fund_portfolio",
    label: "Cartera de fondos",
    shortLabel: "Cartera",
    sortOrder: 1,
    isSystem: true,
    isActive: true,
    usageCount: 3,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "22222222-2222-4222-8222-222222222202",
    catalogType: "vehicle_type",
    key: "etf",
    label: "ETF UCITS",
    shortLabel: "ETF",
    sortOrder: 0,
    isSystem: true,
    isActive: true,
    usageCount: 4,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "22222222-2222-4222-8222-222222222203",
    catalogType: "vehicle_type",
    key: "crypto_etp",
    label: "ETP Cripto",
    shortLabel: "Cripto",
    sortOrder: 2,
    isSystem: false,
    isActive: false,
    usageCount: 1,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  },
];

const SAMPLE_CATALOG: ListCatalogOptionsResponseDto = {
  accountTypes: SAMPLE_ACCOUNT_OPTIONS,
  vehicleTypes: SAMPLE_VEHICLE_OPTIONS,
};

describe("catalog-labels helpers", () => {
  it("construye mapas de etiquetas largas y cortas y resuelve fallbacks cuando aún no cargó el catálogo", () => {
    const emptyMaps = buildCatalogLabelMaps(undefined);
    expect(emptyMaps.accountLabels.size).toBe(0);
    expect(emptyMaps.vehicleLabels.size).toBe(0);

    expect(getAccountTypeLabel("checking")).toBe("Corriente");
    expect(getVehicleTypeLabel("fund_portfolio")).toBe("Cartera de fondos");
    expect(getVehicleTypeShortLabel("fund_portfolio")).toBe("Cartera");
    expect(getVehicleTypeLabel("index")).toBe("Índice de referencia");
    expect(getVehicleTypeShortLabel("index")).toBe("Índice");

    const loadedMaps = buildCatalogLabelMaps(SAMPLE_CATALOG);
    expect(loadedMaps.accountLabels.get("checking")).toBe("Cuenta nómina");
    expect(loadedMaps.accountShortLabels.get("checking")).toBe("Nómina");
    expect(loadedMaps.vehicleLabels.get("etf")).toBe("ETF UCITS");
    expect(loadedMaps.vehicleShortLabels.get("crypto_etp")).toBe("Cripto");

    expect(getAccountTypeLabel("checking", SAMPLE_CATALOG)).toBe(
      "Cuenta nómina",
    );
    expect(getAccountTypeShortLabel("checking", SAMPLE_CATALOG)).toBe("Nómina");
    expect(getVehicleTypeLabel("etf", SAMPLE_CATALOG)).toBe("ETF UCITS");
    expect(getVehicleTypeShortLabel("fund_portfolio", SAMPLE_CATALOG)).toBe(
      "Cartera",
    );
    expect(getVehicleTypeLabel("index", SAMPLE_CATALOG)).toBe(
      "Índice de referencia",
    );
    expect(getVehicleTypeShortLabel("index", SAMPLE_CATALOG)).toBe("Índice");
  });

  it("filtra opciones activas ordenadas por sortOrder y añade la opción actual marcada como (Oculto) si está inactiva", () => {
    const activeOnly = getSelectableCatalogOptions(
      "account_type",
      SAMPLE_ACCOUNT_OPTIONS,
    );
    expect(activeOnly.map((o) => o.value)).toEqual(["checking", "savings"]);
    expect(activeOnly.every((o) => !o.isInactive)).toBe(true);

    const editingInactive = getSelectableCatalogOptions(
      "account_type",
      SAMPLE_ACCOUNT_OPTIONS,
      "cash",
    );
    expect(editingInactive.map((o) => o.value)).toEqual([
      "checking",
      "savings",
      "cash",
    ]);
    expect(editingInactive[2]).toEqual({
      value: "cash",
      label: "Efectivo (Oculto)",
      shortLabel: "Efectivo",
      isInactive: true,
    });
  });

  it("provee opciones por defecto si todavía no se ha recibido el catálogo del servidor", () => {
    const fallbackAccounts = getSelectableCatalogOptions(
      "account_type",
      undefined,
    );
    expect(fallbackAccounts.map((o) => o.value)).toEqual([
      "checking",
      "savings",
      "cash",
      "broker_cash",
    ]);

    const fallbackVehicles = getSelectableCatalogOptions(
      "vehicle_type",
      undefined,
    );
    expect(fallbackVehicles.map((o) => o.value)).toEqual([
      "fund",
      "fund_portfolio",
      "etf",
      "stock",
      "pension_plan",
    ]);
  });

  it("buildInstrumentTypeOptions mantiene Índice de referencia al inicio y preserva tipos de vehículo inactivos al editar", () => {
    const forNew = buildInstrumentTypeOptions(SAMPLE_VEHICLE_OPTIONS);
    expect(forNew.map((o) => o.value)).toEqual([
      "index",
      "etf",
      "fund_portfolio",
    ]);
    expect(forNew[0]?.label).toBe("Índice de referencia");

    const forEditingIndex = buildInstrumentTypeOptions(
      SAMPLE_VEHICLE_OPTIONS,
      "index",
    );
    expect(forEditingIndex.map((o) => o.value)).toEqual([
      "index",
      "etf",
      "fund_portfolio",
    ]);

    const forEditingInactive = buildInstrumentTypeOptions(
      SAMPLE_VEHICLE_OPTIONS,
      "crypto_etp",
    );
    expect(forEditingInactive.map((o) => o.value)).toEqual([
      "index",
      "etf",
      "fund_portfolio",
      "crypto_etp",
    ]);
    expect(forEditingInactive[3]?.label).toBe("ETP Cripto (Oculto)");
    expect(forEditingInactive[3]?.isInactive).toBe(true);
  });

  it("formatea el contador de uso en español", () => {
    expect(formatCatalogUsageCount(0)).toBe("Sin uso");
    expect(formatCatalogUsageCount(1)).toBe("1 uso");
    expect(formatCatalogUsageCount(12)).toBe("12 usos");
  });
});
