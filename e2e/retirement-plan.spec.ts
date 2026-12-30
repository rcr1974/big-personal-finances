import fs from "node:fs";
import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { resetAppState } from "./helpers/reset-db";

const QUICK_TEMPLATE_EVENT_NAME = "Convenio Especial Seguridad Social";

async function loadDemoDataAndOpenRetirement(page: Page): Promise<void> {
  await page.goto("/settings");
  await expect(
    page.getByRole("heading", {
      name: "Ajustes y Portabilidad",
      level: 1,
      exact: true,
    }),
  ).toBeVisible();

  await page
    .getByRole("button", { name: "Cargar datos de demostración" })
    .click();
  const demoDialog = page.getByRole("dialog");
  await expect(demoDialog).toBeVisible();
  await demoDialog.getByRole("button", { name: "Cargar datos demo" }).click();
  await expect(demoDialog).not.toBeVisible();

  await page
    .getByRole("link", { name: "Plan de jubilación", exact: true })
    .click();
  await expect(page).toHaveURL(/\/retirement$/);
  await expect(
    page.getByRole("heading", {
      name: "Plan de jubilación",
      level: 1,
      exact: true,
    }),
  ).toBeVisible();
}

async function verifyPreloadTaxNoteAndComparison(page: Page): Promise<void> {
  await expect(
    page.getByText("Datos precargados de tu patrimonio", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText(/Datos reales ·/i)).toBeVisible();

  // Nota fiscal del 19% siempre visible
  await expect(
    page.getByText("Neto · Retención aplicada: 19% s/ plusvalía estimada", {
      exact: true,
    }),
  ).toBeVisible();

  // Comparativa Escenario A vs. B precargada del demo
  await expect(
    page.getByText("Trayectoria patrimonial real (A vs. B)", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Diagnóstico del plan")).toBeVisible();
}

async function convertPensionInHelpDrawer(page: Page): Promise<void> {
  await page
    .getByRole("button", { name: "¿De dónde saco estos datos?" })
    .click();
  const drawer = page.getByRole("dialog");
  await expect(drawer).toBeVisible();
  await expect(
    drawer.getByText(/Conversor rápido: 14 pagas brutas/i),
  ).toBeVisible();

  const grossInput = drawer.getByLabel(/Bruto mensual \(14 pagas\)/i);
  await grossInput.click();
  await grossInput.fill("2100,00");

  const irpfInput = drawer.getByLabel(/IRPF estimado \(%\)/i);
  await irpfInput.fill("14");

  // 2.100 € * 14 * (1 - 14%) / 12 = 2.107,00 €/mes
  await expect(drawer.getByText("2.107,00 €/mes")).toBeVisible();

  await drawer.getByRole("button", { name: "Aplicar al escenario" }).click();
  await expect(drawer).not.toBeVisible();
}

async function addBridgeEventSaveAndVerifyPersistence(
  page: Page,
): Promise<void> {
  const bridgeToggle = page.getByRole("button", {
    name: /Eventos puente y flujos especiales/i,
  });
  await bridgeToggle.click();
  await expect(bridgeToggle).toHaveAttribute("aria-expanded", "true");

  await page
    .getByRole("button", { name: "+ Convenio Especial SS", exact: true })
    .click();
  await expect(
    page.getByText(QUICK_TEMPLATE_EVENT_NAME, { exact: true }),
  ).toBeVisible();

  const saveButton = page.getByRole("button", { name: "Guardar", exact: true });
  await expect(saveButton).toBeEnabled();
  await saveButton.click();
  await expect(saveButton).toBeDisabled();

  // Recargar página para comprobar persistencia en SQLite
  await page.reload();
  await expect(
    page.getByRole("heading", {
      name: "Plan de jubilación",
      level: 1,
      exact: true,
    }),
  ).toBeVisible();

  const reloadedBridgeToggle = page.getByRole("button", {
    name: /Eventos puente y flujos especiales/i,
  });
  await reloadedBridgeToggle.click();
  await expect(
    page.getByText(QUICK_TEMPLATE_EVENT_NAME, { exact: true }),
  ).toBeVisible();
}

async function verifyMonteCarloStressAndPrintA4(page: Page): Promise<void> {
  const stressToggle = page.getByRole("button", {
    name: /Prueba de estrés Monte Carlo/i,
  });
  await stressToggle.click();
  await expect(stressToggle).toHaveAttribute("aria-expanded", "true");

  await expect(
    page.getByText(/Probabilidad de supervivencia \(92 años\)/i),
  ).toBeVisible();
  await expect(page.getByText("Capital mediano (P50)")).toBeVisible();
  await expect(page.getByText("Escenario adverso (P10)")).toBeVisible();

  // Abrir vista imprimible A4 (/retirement/print) fuera de AppShell
  await page.getByRole("button", { name: /Imprimir \/ PDF/i }).click();
  await expect(page).toHaveURL(/\/retirement\/print\?scenarioAId=/);
  await expect(
    page.getByRole("heading", {
      name: "Plan de jubilación y escenarios puente",
      level: 1,
      exact: true,
    }),
  ).toBeVisible();

  // Sin sidebar de AppShell
  await expect(
    page.getByRole("navigation", { name: "Navegación principal" }),
  ).toHaveCount(0);

  // Nota fiscal del 19%, KPI de estrés, tabla de hitos y SVG Recharts estático
  await expect(
    page.getByText(
      /retención estimada del 19% sobre la fracción de plusvalía acumulada/i,
    ),
  ).toBeVisible();
  await expect(
    page.getByText("Escenario A vs. B", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Supervivencia estrés (P50)", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Hitos proyectados por edad" }),
  ).toBeVisible();

  const chartSvg = page.locator("svg.recharts-surface").first();
  await expect(chartSvg).toBeVisible();
  const box = await chartSvg.boundingBox();
  expect(box).not.toBeNull();
  expect(box?.width ?? 0).toBeGreaterThan(0);
  expect(box?.height ?? 0).toBeGreaterThan(0);

  // Volver a Plan de jubilación
  await page.getByRole("link", { name: /Volver a Plan de jubilación/i }).click();
  await expect(page).toHaveURL(/\/retirement$/);
  await expect(
    page.getByRole("navigation", { name: "Navegación principal" }),
  ).toBeVisible();
}

async function verifyBackupV9RoundTrip(
  page: Page,
  testInfo: TestInfo,
): Promise<void> {
  await page
    .getByRole("link", { name: "Ajustes y Datos", exact: true })
    .click();

  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exportar copia JSON" }).click();
  const download = await downloadPromise;
  const backupFilePath = testInfo.outputPath(download.suggestedFilename());
  await download.saveAs(backupFilePath);

  const parsedBackup = JSON.parse(fs.readFileSync(backupFilePath, "utf8")) as {
    schemaVersion: number;
    data: {
      retirementScenarios: Array<{
        name: string;
        events: Array<{ name: string }>;
      }>;
    };
  };

  expect(parsedBackup.schemaVersion).toBe(10);
  expect(parsedBackup.data.retirementScenarios.length).toBeGreaterThanOrEqual(
    2,
  );
  expect(
    parsedBackup.data.retirementScenarios.some((scenario) =>
      scenario.events.some(
        (event) => event.name === QUICK_TEMPLATE_EVENT_NAME,
      ),
    ),
  ).toBe(true);

  // Reset destructivo con BORRAR
  await page.getByRole("button", { name: "Borrar todos los datos" }).click();
  const resetDialog = page.getByRole("dialog");
  await resetDialog.getByPlaceholder("BORRAR").fill("BORRAR");
  await resetDialog.getByRole("button", { name: "Borrar todo" }).click();
  await expect(resetDialog).not.toBeVisible();

  // Restaurar Backup v9
  await page.getByLabel("Seleccionar archivo JSON").setInputFiles(backupFilePath);
  await expect(page.getByText(/Archivo validado correctamente/)).toBeVisible();
  await page.getByRole("button", { name: "Restaurar copia" }).click();
  const restoreDialog = page.getByRole("dialog");
  await restoreDialog
    .getByRole("button", { name: "Sí, restaurar copia" })
    .click();
  await expect(restoreDialog).not.toBeVisible();

  // Volver a /retirement y verificar restauración intacta del escenario y evento puente
  await page
    .getByRole("link", { name: "Plan de jubilación", exact: true })
    .click();
  await expect(
    page.getByRole("heading", {
      name: "Plan de jubilación",
      level: 1,
      exact: true,
    }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: /Eventos puente y flujos especiales/i })
    .click();
  await expect(
    page.getByText(QUICK_TEMPLATE_EVENT_NAME, { exact: true }),
  ).toBeVisible();
}

test.describe("Escenario E2E 11 — Plan de Jubilación (/retirement), Conversor 14→12, Monte Carlo, A4 y Backup v9", () => {
  test.beforeEach(async ({ request }) => {
    await resetAppState(request);
  });

  test("valida precarga real, nota fiscal 19%, A vs. B, conversor 14→12, evento puente persistido, Monte Carlo, vista A4 y round-trip Backup v9", async ({
    page,
  }, testInfo) => {
    await loadDemoDataAndOpenRetirement(page);
    await verifyPreloadTaxNoteAndComparison(page);
    await convertPensionInHelpDrawer(page);
    await addBridgeEventSaveAndVerifyPersistence(page);
    await verifyMonteCarloStressAndPrintA4(page);
    await verifyBackupV9RoundTrip(page, testInfo);
  });
});
