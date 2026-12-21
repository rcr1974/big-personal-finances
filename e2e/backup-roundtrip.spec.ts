import { expect, test, type Page } from "@playwright/test";
import { resetAppState } from "./helpers/reset-db";

function normalizeNbsp(text: string): string {
  return text.replace(/\u00a0/g, " ").trim();
}

async function readNetWorthKpi(page: Page): Promise<string> {
  const card = page
    .locator("article")
    .filter({ has: page.getByText("Patrimonio neto", { exact: true }) })
    .first();
  await expect(card).toBeVisible();
  const valueLocator = card.locator("p.tabular-nums").first();
  await expect(valueLocator).toBeVisible();
  return normalizeNbsp(await valueLocator.innerText());
}

test.describe("Escenario E2E 2 — Backup portable y Reset destructivo", () => {
  test.beforeEach(async ({ request }) => {
    await resetAppState(request);
  });

  test("exporta backup de datos demo, resetea con palabra clave BORRAR y restaura al céntimo exacto", async ({
    page,
  }, testInfo) => {
    // 1. Ir a /settings -> pulsar "Cargar datos de demostración" y confirmar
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

    // 2. Navegar a / y capturar el texto exacto del KPI Patrimonio neto
    await page.getByRole("link", { name: "Dashboard" }).click();
    await expect(
      page.getByRole("heading", {
        name: "Resumen patrimonial",
        level: 1,
        exact: true,
      }),
    ).toBeVisible();
    const originalNetWorth = await readNetWorthKpi(page);
    expect(originalNetWorth).toMatch(/€$/);

    // 3. Volver a /settings -> pulsar "Exportar copia JSON" y capturar archivo descargado
    await page.getByRole("link", { name: "Ajustes y Datos" }).click();
    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: "Exportar copia JSON" }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/\.json$/);
    const backupFilePath = testInfo.outputPath(download.suggestedFilename());
    await download.saveAs(backupFilePath);

    // 4. Pulsar "Borrar todos los datos" -> verificar deshabilitado hasta escribir "BORRAR" -> confirmar reset
    await page.getByRole("button", { name: "Borrar todos los datos" }).click();
    const resetDialog = page.getByRole("dialog");
    await expect(resetDialog).toBeVisible();

    const confirmResetButton = resetDialog.getByRole("button", {
      name: "Borrar todo",
    });
    await expect(confirmResetButton).toBeDisabled();

    const keywordInput = resetDialog.getByPlaceholder("BORRAR");
    await keywordInput.fill("borrar");
    await expect(confirmResetButton).toBeDisabled();

    await keywordInput.fill("BORRAR");
    await expect(confirmResetButton).toBeEnabled();
    await confirmResetButton.click();
    await expect(resetDialog).not.toBeVisible();

    // 5. Ir a / y comprobar que muestra estado vacío sin datos
    await page.getByRole("link", { name: "Dashboard" }).click();
    await expect(
      page.getByText("Empieza a construir tu foto patrimonial"),
    ).toBeVisible();

    // 6. Volver a /settings -> subir JSON exportado -> previsualización válida -> confirmar restauración
    await page.getByRole("link", { name: "Ajustes y Datos" }).click();
    await page
      .getByLabel("Seleccionar archivo JSON")
      .setInputFiles(backupFilePath);

    await expect(
      page.getByText(/Archivo validado correctamente/),
    ).toBeVisible();
    await expect(
      page.getByRole("table", { name: "Comparativa de datos del backup" }),
    ).toBeVisible();

    await page.getByRole("button", { name: "Restaurar copia" }).click();
    const restoreDialog = page.getByRole("dialog");
    await expect(restoreDialog).toBeVisible();
    await restoreDialog
      .getByRole("button", { name: "Sí, restaurar copia" })
      .click();
    await expect(restoreDialog).not.toBeVisible();

    // 7. Volver a / y comprobar que Patrimonio neto coincide exactamente al céntimo con paso 2
    await page.getByRole("link", { name: "Dashboard" }).click();
    await expect(
      page.getByRole("heading", {
        name: "Resumen patrimonial",
        level: 1,
        exact: true,
      }),
    ).toBeVisible();
    const restoredNetWorth = await readNetWorthKpi(page);
    expect(restoredNetWorth).toBe(originalNetWorth);
  });
});
