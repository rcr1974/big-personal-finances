import fs from "node:fs";
import { expect, test } from "@playwright/test";
import { resetAppState } from "./helpers/reset-db";

const OOXML_CONTENT_TYPE =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

test.describe("Escenario E2E 9 — Informes (/reports), Dossier A4 imprimible y Libro Excel (.xlsx)", () => {
  test.beforeEach(async ({ request }) => {
    await resetAppState(request);
  });

  test("navega a /reports, abre dossier imprimible A4 sin sidebar con SVGs reales y descarga libro Excel .xlsx válido", async ({
    page,
  }, testInfo) => {
    // 1. Cargar datos demo deterministas en /settings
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

    // 2. Navegar desde el sidebar a Informes (/reports)
    await page.getByRole("link", { name: "Informes", exact: true }).click();
    await expect(
      page.getByRole("heading", {
        name: "Informes y exportación",
        level: 1,
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Dossier de situación y evolución" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Libro contable y cartera" }),
    ).toBeVisible();

    // 3. Seleccionar preset Año y desmarcar el bloque de objetivos
    const yearPresetBtn = page.getByRole("button", {
      name: "Año",
      exact: true,
    });
    await yearPresetBtn.click();
    await expect(yearPresetBtn).toHaveAttribute("aria-pressed", "true");

    const goalsCheckbox = page.getByRole("checkbox", {
      name: /Estado de objetivos anuales/i,
    });
    await expect(goalsCheckbox).toBeChecked();
    await page
      .locator("label", { hasText: "Estado de objetivos anuales" })
      .click();
    await expect(goalsCheckbox).not.toBeChecked();

    // 4. Abrir vista previa imprimible (/reports/executive/print)
    await page
      .getByRole("button", { name: /Abrir vista previa e imprimir PDF/i })
      .click();

    await expect(page).toHaveURL(/\/reports\/executive\/print\?/);
    await expect(
      page.getByRole("heading", {
        name: "Dossier de situación y evolución patrimonial",
        level: 1,
        exact: true,
      }),
    ).toBeVisible();

    // Verificar ausencia de sidebar de AppShell
    await expect(
      page.getByRole("navigation", { name: "Navegación principal" }),
    ).toHaveCount(0);

    // Verificar controles sticky y KPIs
    await expect(
      page.getByRole("button", { name: /Imprimir \/ Guardar como PDF/i }),
    ).toBeEnabled();
    const kpiRegion = page.getByRole("region", {
      name: "Indicadores principales del periodo",
    });
    await expect(
      kpiRegion.getByText("Patrimonio neto", { exact: true }),
    ).toBeVisible();
    await expect(
      kpiRegion.getByText("Liquidez", { exact: true }),
    ).toBeVisible();
    await expect(
      kpiRegion.getByText("Cartera invertida", { exact: true }),
    ).toBeVisible();
    await expect(
      kpiRegion.getByText("Ahorro del periodo", { exact: true }),
    ).toBeVisible();

    // Verificar bloques activos presentes y bloque desmarcado ausente
    await expect(
      page.getByRole("heading", {
        name: "Cubos patrimoniales y riesgo KID",
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", {
        name: "Cuentas y evolución del ahorro",
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", {
        name: "Resumen de vehículos en cartera",
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      page.getByText(/Estado de objetivos anuales/i),
    ).toHaveCount(0);

    // Verificar SVGs Recharts renderizados con dimensiones reales (width > 0)
    const chartSvgs = page.locator("svg.recharts-surface");
    const svgCount = await chartSvgs.count();
    expect(svgCount).toBeGreaterThanOrEqual(3);
    for (let i = 0; i < svgCount; i += 1) {
      const box = await chartSvgs.nth(i).boundingBox();
      expect(box).not.toBeNull();
      expect(box?.width ?? 0).toBeGreaterThan(0);
      expect(box?.height ?? 0).toBeGreaterThan(0);
    }

    // 5. Volver a /reports y descargar libro contable Excel (.xlsx)
    await page.getByRole("link", { name: /Volver a Informes/i }).click();
    await expect(
      page.getByRole("heading", {
        name: "Informes y exportación",
        level: 1,
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      page.getByRole("navigation", { name: "Navegación principal" }),
    ).toBeVisible();

    const responsePromise = page.waitForResponse(
      (res) =>
        res.url().includes("/api/reports/ledger.xlsx") &&
        res.request().method() === "GET",
    );
    const downloadPromise = page.waitForEvent("download");

    await page
      .getByRole("button", { name: /Descargar libro Excel/i })
      .click();

    const [response, download] = await Promise.all([
      responsePromise,
      downloadPromise,
    ]);

    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toContain(OOXML_CONTENT_TYPE);
    expect(download.suggestedFilename()).toMatch(
      /^fintrack-libro-contable-\d{4}-\d{2}\.xlsx$/,
    );

    const xlsxFilePath = testInfo.outputPath(download.suggestedFilename());
    await download.saveAs(xlsxFilePath);

    const fileBytes = fs.readFileSync(xlsxFilePath);
    expect(fileBytes.length).toBeGreaterThan(500);
    // Firma binaria ZIP/OOXML ("PK\x03\x04")
    expect(fileBytes[0]).toBe(0x50);
    expect(fileBytes[1]).toBe(0x4b);
    expect(fileBytes[2]).toBe(0x03);
    expect(fileBytes[3]).toBe(0x04);
  });
});
