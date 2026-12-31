import fs from "node:fs";
import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { escapeRegExp } from "./helpers/regex";
import { resetAppState } from "./helpers/reset-db";

const VEHICLE_NAME = "Vanguard FTSE All-World S87";
const WATCHLIST_NAME = "Vanguard FTSE All-World Watchlist";
const ANALYSIS_NAME = "Vanguard FTSE All-World Análisis";

async function createPortfolioVehicleAndWaitSync(page: Page): Promise<string> {
  await page.goto("/portfolio");
  await expect(
    page.getByRole("heading", { name: /Cartera de Inversiones/i, level: 1 }),
  ).toBeVisible();

  await page.getByRole("button", { name: /Nuevo vehículo/i }).first().click();
  const drawer = page.getByRole("dialog");
  await expect(drawer).toBeVisible();

  await drawer.locator("#vehicle-name").fill(VEHICLE_NAME);
  await drawer.locator("#vehicle-isin").fill("IE00BK5BQT80");
  await drawer.locator("#vehicle-yahoo-ticker").fill("VWCE.DE");
  await drawer.locator("#vehicle-institution").fill("Interactive Brokers");
  await drawer.locator("#vehicle-initial-value").fill("6000,00");
  await drawer.locator("#vehicle-start-month").fill("2026-01");

  const syncResponsePromise = page.waitForResponse(
    (res) =>
      res.url().includes("/api/market-data/yahoo/fund-sheet/sync") &&
      res.request().method() === "POST",
  );

  await drawer.getByRole("button", { name: "Crear vehículo" }).click();
  await expect(drawer).not.toBeVisible();

  const syncResponse = await syncResponsePromise;
  expect(syncResponse.ok()).toBe(true);
  const syncBody = (await syncResponse.json()) as {
    reusedCache: boolean;
    monthlyQuotesCount: number;
  };
  expect(syncBody.reusedCache).toBe(false);
  expect(syncBody.monthlyQuotesCount).toBeGreaterThan(0);

  await page.getByRole("link", { name: VEHICLE_NAME }).first().click();
  await expect(page).toHaveURL(/\/portfolio\/([0-9a-f-]+)$/);
  const match = page.url().match(/\/portfolio\/([0-9a-f-]+)$/);
  expect(match).not.toBeNull();
  return match?.[1] ?? "";
}

async function verifyFundSheetEditXRayAndRefresh(page: Page): Promise<void> {
  // 1. Aislamiento patrimonial en "Mi posición"
  await expect(
    page.getByRole("tab", { name: "Mi posición", selected: true }),
  ).toBeVisible();
  await expect(page.getByText("6.000,00 €").first()).toBeVisible();

  // 2. Cambiar a "Ficha del fondo" -> ya poblada desde la sincronización en background
  await page.getByRole("tab", { name: "Ficha del fondo" }).click();
  await expect(page.getByText("Actualizado", { exact: true })).toBeVisible();
  await expect(
    page.getByLabel("Valoración Morningstar: 5 de 5 estrellas"),
  ).toBeVisible();
  await expect(page.getByText("0,22%").first()).toBeVisible();
  await expect(page.getByText(/Media categoría:\s*0,85%/i)).toBeVisible();
  await expect(page.getByText(/Vanguard Equity Index Group/i)).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Rentabilidad acumulada y anualizada" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Riesgo oficial frente a categoría" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Histórico mensual de mercado" }),
  ).toBeVisible();
  await expect(
    page.getByText("Valoración y múltiplos de renta variable"),
  ).toBeVisible();
  await expect(page.getByText("21,45x").first()).toBeVisible();

  // 3. Editar composición X-Ray (añadir posición manual + override en Microsoft Corp.)
  const xrayCard = page
    .getByRole("heading", { name: "Composición del vehículo (X-Ray)" })
    .locator("xpath=ancestor::section[1]");
  await expect(xrayCard).toBeVisible();
  await expect(xrayCard.getByText("Apple Inc.")).toBeVisible();

  await xrayCard
    .getByRole("button", { name: "Editar composición", exact: true })
    .click();
  const editor = page.getByRole("dialog");
  await expect(editor).toBeVisible();

  await editor
    .getByRole("button", { name: "Añadir posición", exact: true })
    .click();

  await editor
    .getByLabel("Nombre de la posición", { exact: true })
    .last()
    .fill("ASML Holding N.V.");
  await editor
    .getByLabel("Ticker de la posición", { exact: true })
    .last()
    .fill("ASML");
  await editor
    .getByLabel("Peso porcentual", { exact: true })
    .last()
    .fill("1,50");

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

  const viewAllBtn = xrayCard.getByRole("button", {
    name: /Ver las 11 posiciones/i,
  });
  if (await viewAllBtn.isVisible()) {
    await viewAllBtn.click();
  }
  const holdingsTable = xrayCard.locator("table");
  await expect(holdingsTable.getByText("ASML Holding N.V.")).toBeVisible();
  await expect(holdingsTable.getByText("4,50%")).toBeVisible();

  // 4. Refrescar ficha completa desde Yahoo Finance (Política 1.A)
  const refreshResponsePromise = page.waitForResponse(
    (res) =>
      res.url().includes("/api/market-data/yahoo/fund-sheet/sync") &&
      res.request().method() === "POST",
  );
  await page
    .getByRole("button", { name: "Actualizar desde Yahoo Finance" })
    .click();
  const refreshResponse = await refreshResponsePromise;
  expect(refreshResponse.ok()).toBe(true);

  // Conserva manuales y override, mantiene datos Yahoo y no altera "Mi posición"
  await expect(page.getByText("Actualizado", { exact: true })).toBeVisible();
  await expect(holdingsTable.getByText("ASML Holding N.V.")).toBeVisible();
  await expect(holdingsTable.getByText("4,50%")).toBeVisible();
  await expect(holdingsTable.getByText("Editado", { exact: true })).toBeVisible();
  await expect(holdingsTable.getByText("Apple Inc.")).toBeVisible();

  await page.getByRole("tab", { name: "Mi posición" }).click();
  await expect(page.getByText("6.000,00 €").first()).toBeVisible();
}

async function verifyReuseInWatchlistAndAnalysis(page: Page): Promise<void> {
  // 1. Alta en /watchlist con mismo ticker VWCE.DE -> reutiliza caché al instante
  await page.goto("/watchlist");
  await expect(
    page.getByRole("heading", { name: "Watchlist de instrumentos", level: 1 }),
  ).toBeVisible();

  await page.getByRole("button", { name: /Nuevo instrumento/i }).first().click();
  const wlDrawer = page.getByRole("dialog");
  await expect(wlDrawer).toBeVisible();
  await wlDrawer.locator("#watchlist-name").fill(WATCHLIST_NAME);
  await wlDrawer.locator("#watchlist-isin").fill("IE00BK5BQT80");
  await wlDrawer.locator("#watchlist-yahoo-ticker").fill("VWCE.DE");

  const wlSyncPromise = page.waitForResponse(
    (res) =>
      res.url().includes("/api/market-data/yahoo/fund-sheet/sync") &&
      res.request().method() === "POST",
  );
  await wlDrawer.getByRole("button", { name: "Crear instrumento" }).click();
  await expect(wlDrawer).not.toBeVisible();

  const wlSyncRes = await wlSyncPromise;
  expect(wlSyncRes.ok()).toBe(true);
  const wlSyncJson = (await wlSyncRes.json()) as { reusedCache: boolean };
  expect(wlSyncJson.reusedCache).toBe(true);

  await page.getByRole("link", { name: WATCHLIST_NAME }).first().click();
  await expect(page).toHaveURL(/\/watchlist\/[0-9a-f-]+$/);
  await expect(page.getByText("Matriz mensual por año")).toBeVisible();

  await page.getByRole("tab", { name: "Ficha de mercado" }).click();
  await expect(
    page.getByRole("button", { name: "Actualizar desde Yahoo Finance" }),
  ).toBeVisible();
  await expect(page.getByText("Actualizado", { exact: true })).toBeVisible();
  await expect(
    page.getByLabel("Valoración Morningstar: 5 de 5 estrellas"),
  ).toBeVisible();
  await expect(
    page.getByText("Valoración y múltiplos de renta variable"),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Histórico mensual de mercado" }),
  ).toHaveCount(0);

  // 2. Alta en /analysis vinculada al vehículo con VWCE.DE -> reutiliza ficha y X-Ray canónico
  await page.goto("/analysis");
  await expect(
    page.getByRole("heading", { name: "Análisis de instrumentos", level: 1 }),
  ).toBeVisible();

  await page
    .getByRole("button", { name: /Añadir instrumento/i })
    .first()
    .click();
  const analysisDrawer = page.getByRole("dialog");
  await expect(analysisDrawer).toBeVisible();
  await analysisDrawer
    .getByLabel("Nombre del instrumento")
    .fill(ANALYSIS_NAME);
  await analysisDrawer.getByLabel(/^ISIN/i).fill("IE00BK5BQT80");
  await analysisDrawer.locator("#analysis-instrument-type").click();
  await page.getByRole("option", { name: "ETF", exact: true }).click();
  await analysisDrawer.locator("#analysis-instrument-vehicle").click();
  const escapedVehicleName = escapeRegExp(VEHICLE_NAME);
  await page.getByRole("option", { name: new RegExp(escapedVehicleName) }).click();
  await analysisDrawer.getByLabel(/Ticker Yahoo Finance/i).fill("VWCE.DE");

  const analysisSyncPromise = page.waitForResponse(
    (res) =>
      res.url().includes("/api/market-data/yahoo/fund-sheet/sync") &&
      res.request().method() === "POST",
  );
  await analysisDrawer
    .getByRole("button", { name: "Crear instrumento" })
    .click();
  await expect(analysisDrawer).not.toBeVisible();

  const analysisSyncRes = await analysisSyncPromise;
  expect(analysisSyncRes.ok()).toBe(true);
  const analysisSyncJson = (await analysisSyncRes.json()) as {
    reusedCache: boolean;
  };
  expect(analysisSyncJson.reusedCache).toBe(true);

  await page.getByRole("link", { name: ANALYSIS_NAME }).first().click();
  await expect(page).toHaveURL(/\/analysis\/[0-9a-f-]+$/);

  await page.getByRole("tab", { name: "Ficha de mercado" }).click();
  await expect(
    page.getByRole("button", { name: "Actualizar desde Yahoo Finance" }),
  ).toBeVisible();
  await expect(
    page.getByLabel("Valoración Morningstar: 5 de 5 estrellas"),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Histórico mensual de mercado" }),
  ).toHaveCount(0);

  await page.getByRole("tab", { name: "Radiografía (X-Ray)" }).click();
  await expect(page.getByText("Posiciones (11)")).toBeVisible();
}

async function verifyBackupV11RoundTrip(
  page: Page,
  vehicleId: string,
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
      marketFundSheets: Array<{ yahooTicker: string; syncStatus: string }>;
      marketFundMonthlyQuotes: Array<{ yahooTicker: string }>;
    };
  };

  expect(backupJson.schemaVersion).toBe(11);
  expect(
    backupJson.data.marketFundSheets.some(
      (sheet) => sheet.yahooTicker === "VWCE.DE" && sheet.syncStatus === "ready",
    ),
  ).toBe(true);
  expect(backupJson.data.marketFundMonthlyQuotes.length).toBeGreaterThan(0);

  // Reset destructivo
  await page.getByRole("button", { name: "Borrar todos los datos" }).click();
  const resetDialog = page.getByRole("dialog");
  await resetDialog.getByPlaceholder("BORRAR").fill("BORRAR");
  await resetDialog.getByRole("button", { name: "Borrar todo" }).click();
  await expect(resetDialog).not.toBeVisible();

  // Reimportar backup v11
  await page.getByLabel("Seleccionar archivo JSON").setInputFiles(backupPath);
  await expect(page.getByText(/Archivo validado correctamente/)).toBeVisible();
  await page.getByRole("button", { name: "Restaurar copia" }).click();
  const restoreDialog = page.getByRole("dialog");
  await restoreDialog
    .getByRole("button", { name: "Sí, restaurar copia" })
    .click();
  await expect(restoreDialog).not.toBeVisible();

  // Comprobar recuperación completa de la Ficha del fondo y X-Ray manual en /portfolio/:id
  await page.goto(`/portfolio/${vehicleId}`);
  await page.getByRole("tab", { name: "Ficha del fondo" }).click();
  await expect(page.getByText("Actualizado", { exact: true })).toBeVisible();
  await expect(
    page.getByLabel("Valoración Morningstar: 5 de 5 estrellas"),
  ).toBeVisible();
  await expect(page.getByText(/Vanguard Equity Index Group/i)).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Histórico mensual de mercado" }),
  ).toBeVisible();

  const restoredXrayCard = page
    .getByRole("heading", { name: "Composición del vehículo (X-Ray)" })
    .locator("xpath=ancestor::section[1]");
  const viewAllBtn = restoredXrayCard.getByRole("button", {
    name: /Ver las 11 posiciones/i,
  });
  if (await viewAllBtn.isVisible()) {
    await viewAllBtn.click();
  }
  await expect(
    restoredXrayCard.locator("table").getByText("ASML Holding N.V."),
  ).toBeVisible();
}

test.describe("Escenario E2E 13 — Spec 25: Ficha Unificada de Mercado, Sync Automático 2.B, Reemplazo Atómico 1.A y Backup v11", () => {
  test.beforeEach(async ({ request }) => {
    await resetAppState(request);
  });

  test("cubre alta con sync automático en /portfolio, Ficha del fondo poblada, edición manual X-Ray + refresco Yahoo, reutilización en /watchlist y /analysis y round-trip Backup v11", async ({
    page,
  }, testInfo) => {
    const vehicleId = await createPortfolioVehicleAndWaitSync(page);
    await verifyFundSheetEditXRayAndRefresh(page);
    await verifyReuseInWatchlistAndAnalysis(page);
    await verifyBackupV11RoundTrip(page, vehicleId, testInfo);
  });
});
