import fs from "node:fs";
import {
  expect,
  test,
  type APIRequestContext,
  type Page,
  type TestInfo,
} from "@playwright/test";
import { resetAppState } from "./helpers/reset-db";

const BASE_ORIGIN = "http://127.0.0.1:3457";

const MUTATION_HEADERS = {
  Origin: BASE_ORIGIN,
  "X-Cierre-Client": "web",
  "Content-Type": "application/json",
};

interface SeedVehicleInput {
  readonly name: string;
  readonly isinOrTicker?: string;
  readonly yahooTicker?: string | null;
  readonly type: "etf" | "fund" | "stock";
  readonly initialValueCents: number;
}

async function seedVehicleViaApi(
  request: APIRequestContext,
  input: SeedVehicleInput,
): Promise<{ id: string }> {
  const res = await request.post("/api/vehicles", {
    headers: MUTATION_HEADERS,
    data: {
      name: input.name,
      isinOrTicker: input.isinOrTicker ?? null,
      yahooTicker: input.yahooTicker ?? null,
      type: input.type,
      institution: "MyInvestor",
      initialValueCents: input.initialValueCents,
      startMonth: "2026-01",
    },
  });
  expect(res.ok()).toBe(true);
  return (await res.json()) as { id: string };
}

async function linkVehicleInAnalysis(
  request: APIRequestContext,
  input: {
    readonly name: string;
    readonly isinOrTicker: string | null;
    readonly yahooTicker: string | null;
    readonly type: "etf" | "fund" | "stock";
    readonly linkedVehicleId: string;
  },
): Promise<{ id: string }> {
  const res = await request.post("/api/instruments", {
    headers: MUTATION_HEADERS,
    data: input,
  });
  expect(res.ok()).toBe(true);
  return (await res.json()) as { id: string };
}

async function createHybridVehicleViaUi(page: Page): Promise<string> {
  await page.goto("/portfolio");
  await expect(
    page.getByRole("heading", { name: "Cartera de inversiones", level: 1 }),
  ).toBeVisible();

  await page.getByRole("button", { name: /Nuevo vehículo/i }).first().click();
  const drawer = page.getByRole("dialog");
  await expect(drawer).toBeVisible();

  await drawer.locator("#vehicle-name").fill("Vanguard FTSE All-World E2E");
  await drawer.locator("#vehicle-isin").fill("IE00BK5BQT80");
  await drawer.locator("#vehicle-yahoo-ticker").fill("VWCE.DE");
  await drawer.locator("#vehicle-institution").fill("Interactive Brokers");
  await drawer.locator("#vehicle-initial-value").fill("6000,00");
  await drawer.locator("#vehicle-start-month").fill("2026-01");

  await drawer
    .getByRole("button", { name: /Composición y posiciones \(X-Ray\)/i })
    .click();
  await drawer.getByRole("button", { name: "Obtener de Yahoo" }).click();
  await expect(drawer.getByText(/10 posiciones ·/i)).toBeVisible();

  await drawer
    .getByLabel("Nueva posición", { exact: true })
    .fill("ASML Holding N.V.");
  await drawer
    .getByLabel("Ticker de nueva posición", { exact: true })
    .fill("ASML");
  await drawer
    .getByLabel("Peso porcentual de nueva posición", { exact: true })
    .fill("1,15");
  await drawer.getByRole("button", { name: "Añadir posición", exact: true }).click();

  await drawer
    .getByLabel("Nueva posición", { exact: true })
    .fill("Novo Nordisk A/S");
  await drawer
    .getByLabel("Ticker de nueva posición", { exact: true })
    .fill("NOVO-B.CO");
  await drawer
    .getByLabel("Peso porcentual de nueva posición", { exact: true })
    .fill("1,08");
  await drawer.getByRole("button", { name: "Añadir posición", exact: true }).click();
  await expect(drawer.getByText(/12 posiciones ·/i)).toBeVisible();

  await drawer.getByRole("button", { name: "Crear vehículo" }).click();
  await expect(drawer).not.toBeVisible();

  await page
    .getByRole("link", { name: "Vanguard FTSE All-World E2E" })
    .first()
    .click();
  await expect(page).toHaveURL(/\/portfolio\/([0-9a-f-]+)$/);
  const match = page.url().match(/\/portfolio\/([0-9a-f-]+)$/);
  expect(match).not.toBeNull();
  return match?.[1] ?? "";
}

async function editMergeAndRestoreOnVehicleDetail(page: Page): Promise<void> {
  await page.getByRole("tab", { name: "Ficha del fondo" }).click();
  const xrayCard = page
    .getByRole("heading", { name: "Composición del vehículo (X-Ray)" })
    .locator("xpath=ancestor::section[1]");
  await expect(xrayCard).toBeVisible();
  await expect(xrayCard.getByText("Cobertura completa (híbrida)")).toBeVisible();

  await xrayCard
    .getByRole("button", { name: /Ver las 12 posiciones/i })
    .click();
  const holdingsTable = xrayCard.locator("table");
  await expect(holdingsTable.getByText("ASML Holding N.V.")).toBeVisible();
  await expect(holdingsTable.getByText("Novo Nordisk A/S")).toBeVisible();

  // Editar Microsoft Corp. (3,90% -> 4,50%) y guardar
  await xrayCard
    .getByRole("button", { name: "Editar composición", exact: true })
    .click();
  const editor = page.getByRole("dialog");
  await expect(editor).toBeVisible();

  const msftWeight = editor
    .getByRole("button", { name: "Eliminar Microsoft Corp.", exact: true })
    .locator("xpath=ancestor::div[contains(@class,'grid')][1]")
    .getByLabel("Peso porcentual", { exact: true });
  await msftWeight.fill("4,50");
  await expect(editor.getByText("Editado", { exact: true })).toBeVisible();

  await editor
    .getByRole("button", { name: "Guardar composición", exact: true })
    .click();
  await expect(editor).not.toBeVisible();
  await expect(holdingsTable.getByText("4,50%")).toBeVisible();

  // Fusión no destructiva al pulsar Actualizar desde Yahoo
  await xrayCard
    .getByRole("button", { name: "Actualizar desde Yahoo", exact: true })
    .click();
  await expect(
    page.getByText(/conservando tus datos manuales/i),
  ).toBeVisible();
  await expect(holdingsTable.getByText("4,50%")).toBeVisible();
  await expect(holdingsTable.getByText("Editado", { exact: true })).toBeVisible();
  await expect(holdingsTable.getByText("ASML Holding N.V.")).toBeVisible();

  // Restaurar valor Yahoo en Microsoft Corp.
  await xrayCard
    .getByRole("button", { name: "Editar composición", exact: true })
    .click();
  const editorAgain = page.getByRole("dialog");
  await editorAgain
    .getByRole("button", { name: /Restaurar Yahoo \(3,90%\)/i })
    .click();
  await editorAgain
    .getByRole("button", { name: "Guardar composición", exact: true })
    .click();
  await expect(editorAgain).not.toBeVisible();
  await expect(holdingsTable.getByText("3,90%")).toBeVisible();
}

async function configureUcitsAndDirectStockViaUi(
  page: Page,
  ucitsVehicleId: string,
  stockVehicleId: string,
): Promise<void> {
  // 1. Fondo UCITS sin ticker -> Pegado rápido + reparto de activos
  await page.goto(`/portfolio/${ucitsVehicleId}`);
  await page.getByRole("tab", { name: "Ficha del fondo" }).click();
  await page.getByRole("button", { name: "Añadir composición manual" }).click();
  const ucitsDrawer = page.getByRole("dialog");
  await expect(ucitsDrawer).toBeVisible();

  await ucitsDrawer
    .getByRole("button", { name: "Pegado rápido (CSV/texto)" })
    .click();
  await ucitsDrawer
    .getByLabel("Pegado rápido de posiciones")
    .fill("Nombre; Peso\nApple; 3,50%\nASML; ASML Holding N.V.; 2,00%");
  await expect(
    ucitsDrawer.getByText(/2 posiciones válidas detectadas/i),
  ).toBeVisible();
  await ucitsDrawer
    .getByRole("button", { name: "Añadir como manuales" })
    .click();

  await ucitsDrawer
    .getByRole("tab", { name: /Sectores y reparto/i })
    .click();
  await ucitsDrawer
    .getByLabel("Renta variable (%)", { exact: true })
    .fill("100");
  await ucitsDrawer
    .getByRole("button", { name: "Guardar composición", exact: true })
    .click();
  await expect(ucitsDrawer).not.toBeVisible();

  const ucitsXrayCard = page
    .getByRole("heading", { name: "Composición del vehículo (X-Ray)" })
    .locator("xpath=ancestor::section[1]");
  await expect(
    ucitsXrayCard.getByText("Cobertura parcial (manual)"),
  ).toBeVisible();
  const ucitsTable = ucitsXrayCard.locator("table");
  await expect(ucitsTable.getByText("Apple", { exact: true })).toBeVisible();
  await expect(
    ucitsTable.getByText("ASML Holding N.V.", { exact: true }),
  ).toBeVisible();

  // 2. Acción directa -> atajo 100% este valor
  await page.goto(`/portfolio/${stockVehicleId}`);
  await page.getByRole("tab", { name: "Ficha del fondo" }).click();
  await page.getByRole("button", { name: "Añadir composición manual" }).click();
  const stockDrawer = page.getByRole("dialog");
  await expect(stockDrawer).toBeVisible();
  await stockDrawer
    .getByRole("button", { name: "100% este valor", exact: true })
    .click();
  await stockDrawer
    .getByRole("button", { name: "Guardar composición", exact: true })
    .click();
  await expect(stockDrawer).not.toBeVisible();
  const stockXrayCard = page
    .getByRole("heading", { name: "Composición del vehículo (X-Ray)" })
    .locator("xpath=ancestor::section[1]");
  await expect(stockXrayCard.locator("table").getByText("100,00%")).toBeVisible();
}

async function verifyCanonicalAnalysisAndHybridOverlap(
  page: Page,
  etfAnalysisId: string,
): Promise<void> {
  // Fuente única de verdad en /analysis/:id
  await page.goto(`/analysis/${etfAnalysisId}`);
  await page.getByRole("tab", { name: "Radiografía (X-Ray)" }).click();
  await expect(page.getByText("Posiciones (12)")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Editar composición" }),
  ).toBeVisible();

  // Solapamiento híbrido en /analysis
  await page.goto("/analysis");
  await page.getByRole("tab", { name: "Solapamiento (X-Ray)" }).click();

  await expect(
    page.getByRole("button", { name: /Actualizar X-Ray \(Yahoo\)/i }),
  ).toContainText("(conserva manuales)");

  const strip = page
    .getByRole("status")
    .filter({ hasText: /Cobertura X-Ray:/i })
    .first();
  await expect(strip).toContainText("100,00%");
  await expect(strip).toContainText("Híbrido (12)");
  await expect(strip).toContainText("Manual (2)");
  await expect(strip).toContainText("Manual (1)");

  const holdingsTable = page
    .getByRole("heading", { name: "Empresas repetidas y concentración oculta" })
    .locator("xpath=ancestor::section[1]");

  // Cruce secundario sin ticker: "Apple" (UCITS) <-> "AAPL" (VWCE)
  const appleRow = holdingsTable
    .locator("tbody tr")
    .filter({ hasText: "Apple Inc. (AAPL)" })
    .first();
  await expect(appleRow).toBeVisible();
  await expect(appleRow).toContainText("2 de 3");
  await expect(appleRow).toContainText("(Manual)");

  // Acción directa 100% + ETF manual + UCITS manual combinados en ASML
  const asmlRow = holdingsTable
    .locator("tbody tr")
    .filter({ hasText: "ASML Holding N.V. (ASML)" })
    .first();
  await expect(asmlRow).toBeVisible();
  await expect(asmlRow).toContainText("3 de 3");
  await expect(asmlRow).toContainText("(Manual)");

  // Abrir editor en 1 clic desde un chip de la banda de cobertura
  await strip
    .getByRole("button", { name: /Fidelity MSCI World UCITS/i })
    .click();
  const drawerFromChip = page.getByRole("dialog");
  await expect(drawerFromChip).toBeVisible();
  await expect(
    drawerFromChip.getByText("Fidelity MSCI World UCITS"),
  ).toBeVisible();
  await drawerFromChip.getByRole("button", { name: "Cancelar" }).click();
  await expect(drawerFromChip).not.toBeVisible();
}

async function verifyBackupV10RoundTrip(
  page: Page,
  ucitsVehicleId: string,
  testInfo: TestInfo,
): Promise<void> {
  await page.goto("/settings");
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exportar copia JSON" }).click();
  const download = await downloadPromise;
  const backupPath = testInfo.outputPath(download.suggestedFilename());
  await download.saveAs(backupPath);

  const backupJson = JSON.parse(fs.readFileSync(backupPath, "utf8")) as {
    schemaVersion: number;
    data: {
      instrumentXraySnapshots: Array<{
        scope: string;
        vehicleId: string | null;
        yahooTicker: string | null;
        topHoldings: Array<{ name: string; source: string }>;
      }>;
    };
  };

  expect(backupJson.schemaVersion).toBe(11);
  const ucitsSnapshot = backupJson.data.instrumentXraySnapshots.find(
    (snap) => snap.scope === "vehicle" && snap.vehicleId === ucitsVehicleId,
  );
  expect(ucitsSnapshot).toBeDefined();
  expect(ucitsSnapshot?.yahooTicker).toBeNull();
  expect(
    ucitsSnapshot?.topHoldings.some(
      (h) => h.name === "Apple" && h.source === "manual",
    ),
  ).toBe(true);

  // Reset destructivo
  await page.getByRole("button", { name: "Borrar todos los datos" }).click();
  const resetDialog = page.getByRole("dialog");
  await resetDialog.getByPlaceholder("BORRAR").fill("BORRAR");
  await resetDialog.getByRole("button", { name: "Borrar todo" }).click();
  await expect(resetDialog).not.toBeVisible();

  // Reimportar backup v10
  await page.getByLabel("Seleccionar archivo JSON").setInputFiles(backupPath);
  await expect(page.getByText(/Archivo validado correctamente/)).toBeVisible();
  await page.getByRole("button", { name: "Restaurar copia" }).click();
  const restoreDialog = page.getByRole("dialog");
  await restoreDialog
    .getByRole("button", { name: "Sí, restaurar copia" })
    .click();
  await expect(restoreDialog).not.toBeVisible();

  // Verificar recuperación intacta en /portfolio/:id y Solapamiento
  await page.goto(`/portfolio/${ucitsVehicleId}`);
  await page.getByRole("tab", { name: "Ficha del fondo" }).click();
  const restoredTable = page
    .getByRole("heading", { name: "Composición del vehículo (X-Ray)" })
    .locator("xpath=ancestor::section[1]")
    .locator("table");
  await expect(
    restoredTable.getByText("ASML Holding N.V.", { exact: true }),
  ).toBeVisible();
  await expect(restoredTable.getByText("Apple", { exact: true })).toBeVisible();

  await page.goto("/analysis");
  await page.getByRole("tab", { name: "Solapamiento (X-Ray)" }).click();
  await expect(page.getByText("ASML Holding N.V. (ASML)")).toBeVisible();
}

test.describe("Escenario E2E 12 — Spec 24: Composición Híbrida de Vehículos, X-Ray Manual, Solapamiento Híbrido y Backup v10", () => {
  test.beforeEach(async ({ request }) => {
    await resetAppState(request);
  });

  test("cubre alta Yahoo+manual, edición y fusión no destructiva en /portfolio/:id, pegado rápido UCITS, acción 100%, solapamiento híbrido y round-trip Backup v10", async ({
    page,
    request,
  }, testInfo) => {
    const etfVehicleId = await createHybridVehicleViaUi(page);
    await editMergeAndRestoreOnVehicleDetail(page);

    const ucitsVehicle = await seedVehicleViaApi(request, {
      name: "Fidelity MSCI World UCITS",
      isinOrTicker: "IE00BYX5NX33",
      yahooTicker: null,
      type: "fund",
      initialValueCents: 300_000,
    });
    const stockVehicle = await seedVehicleViaApi(request, {
      name: "ASML Holding N.V.",
      isinOrTicker: "NL0010273215",
      yahooTicker: null,
      type: "stock",
      initialValueCents: 100_000,
    });

    await configureUcitsAndDirectStockViaUi(
      page,
      ucitsVehicle.id,
      stockVehicle.id,
    );

    const etfAnalysis = await linkVehicleInAnalysis(request, {
      name: "Vanguard FTSE All-World E2E",
      isinOrTicker: "IE00BK5BQT80",
      yahooTicker: "VWCE.DE",
      type: "etf",
      linkedVehicleId: etfVehicleId,
    });
    await linkVehicleInAnalysis(request, {
      name: "Fidelity MSCI World UCITS",
      isinOrTicker: "IE00BYX5NX33",
      yahooTicker: null,
      type: "fund",
      linkedVehicleId: ucitsVehicle.id,
    });
    await linkVehicleInAnalysis(request, {
      name: "ASML Holding N.V.",
      isinOrTicker: "NL0010273215",
      yahooTicker: null,
      type: "stock",
      linkedVehicleId: stockVehicle.id,
    });

    await verifyCanonicalAnalysisAndHybridOverlap(page, etfAnalysis.id);
    await verifyBackupV10RoundTrip(page, ucitsVehicle.id, testInfo);
  });
});
