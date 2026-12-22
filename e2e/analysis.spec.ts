import fs from "node:fs";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { resetAppState } from "./helpers/reset-db";

const BASE_ORIGIN = "http://127.0.0.1:3457";

function normalizeNbsp(text: string): string {
  return text.replace(/\u00a0/g, " ").trim();
}

async function readKpiValue(page: Page, title: string): Promise<string> {
  const card = page
    .locator("article")
    .filter({ has: page.getByText(title, { exact: true }) })
    .first();
  await expect(card).toBeVisible();
  const valueLocator = card.locator("p.tabular-nums").first();
  await expect(valueLocator).toBeVisible();
  return normalizeNbsp(await valueLocator.innerText());
}

async function seedBaselineWealth(request: APIRequestContext): Promise<void> {
  const headers = {
    Origin: BASE_ORIGIN,
    "X-Cierre-Client": "web",
    "Content-Type": "application/json",
  };

  const accountRes = await request.post("/api/accounts", {
    headers,
    data: {
      name: "Cuenta Principal E2E",
      type: "checking",
      institution: "ING",
      initialBalanceCents: 1_000_000, // 10.000,00 €
      startMonth: "2026-01",
    },
  });
  expect(accountRes.ok()).toBe(true);

  const vehicleRes = await request.post("/api/vehicles", {
    headers,
    data: {
      name: "Vanguard S&P 500 Cartera",
      isinOrTicker: "IE00B3XXRP09",
      type: "etf",
      institution: "MyInvestor",
      initialValueCents: 500_000, // 5.000,00 €
      startMonth: "2026-01",
    },
  });
  expect(vehicleRes.ok()).toBe(true);
}

function buildInvestingCsvSample(): string {
  return [
    'Fecha,"Último","Apertura","Máximo","Mínimo","% var."',
    'Dic 2026,"217,572","224,260","225,100","216,000","-2,98%"',
    'Nov 2026,"224,260","224,967","226,500","223,100","-0,31%"',
    'Oct 2026,"224,967","226,188","227,000","222,400","-0,54%"',
    'Sep 2026,"226,188","227,210","228,000","224,000","-0,45%"',
    'Ago 2026,"227,210","225,183","228,500","224,000","+0,90%"',
    'Jul 2026,"225,183","221,093","226,000","220,000","+1,85%"',
    'Jun 2026,"","","","-","N/D"',
    'May 2026,"","","","-","N/D"',
    'Abr 2026,"221,093","214,237","222,000","213,000","+3,20%"',
    'Mar 2026,"214,237","216,620","217,000","212,000","-1,10%"',
    'Feb 2026,"216,620","213,629","218,000","213,000","+1,40%"',
    'Ene 2026,"213,629","209,130","215,000","209,000","+2,15%"',
    'Dic 2025,"209,130","212,750","213,000","208,000","-1,70%"',
    'Nov 2025,"212,750","210,750","213,500","210,000","+0,95%"',
    'Oct 2025,"210,750","208,150","211,000","207,000","+1,25%"',
    'Sep 2025,"208,150","207,320","209,000","206,000","+0,40%"',
    'Ago 2025,"207,320","208,680","209,500","206,500","-0,65%"',
    'Jul 2025,"208,680","206,410","209,000","205,000","+1,10%"',
    'Jun 2025,"206,410","201,770","207,000","201,000","+2,30%"',
    'May 2025,"201,770","197,910","202,500","197,000","+1,95%"',
    'Abr 2025,"197,910","196,340","198,500","195,000","+0,80%"',
    'Mar 2025,"196,340","191,640","197,000","191,000","+2,45%"',
    'Feb 2025,"191,640","193,970","194,500","190,500","-1,20%"',
    'Ene 2025,"193,970","188,140","195,000","188,000","+3,10%"',
  ].join("\n");
}

test.describe("Escenario E2E 3 — Análisis histórico, CSV Investing.com, Detalle Mensual y Backup v2", () => {
  test.beforeEach(async ({ request }) => {
    await resetAppState(request);
  });

  test("verifica MSCI World, alta/edición, importación CSV Investing.com con N/D, detalle mensual, Backup v2 e inmutabilidad patrimonial", async ({
    page,
    request,
  }, testInfo) => {
    // 1. Sembrar patrimonio base (10.000 € cuenta + 5.000 € cartera = 15.000 €) y capturar KPIs exactos
    await seedBaselineWealth(request);

    await page.goto("/");
    await expect(
      page.getByRole("heading", {
        name: "Resumen patrimonial",
        level: 1,
        exact: true,
      }),
    ).toBeVisible();
    const initialNetWorth = await readKpiValue(page, "Patrimonio neto");
    expect(initialNetWorth).toBe("15.000,00 €");

    await page.getByRole("link", { name: "Cartera" }).click();
    await expect(
      page.getByRole("heading", {
        name: "Cartera de Inversiones",
        level: 1,
        exact: true,
      }),
    ).toBeVisible();
    const initialPortfolioValue = await readKpiValue(
      page,
      "Valor actual de cartera",
    );
    expect(initialPortfolioValue).toBe("5.000,00 €");

    // 2. Ir a /analysis y verificar MSCI World precargado
    await page.getByRole("link", { name: "Análisis" }).click();
    await expect(
      page.getByRole("heading", {
        name: "Análisis de instrumentos",
        level: 1,
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "MSCI World (EUR, Acumulación)" }),
    ).toBeVisible();

    // 3. Crear instrumento nuevo vinculado al vehículo de cartera
    await page
      .getByRole("button", { name: /Añadir instrumento/i })
      .first()
      .click();
    await page
      .getByLabel("Nombre del instrumento")
      .fill("Vanguard S&P 500 UCITS ETF");
    await page.getByLabel(/ISIN o Ticker/i).fill("IE00B3XXRP09");
    await page.locator("#analysis-instrument-type").click();
    await page.getByRole("option", { name: "ETF", exact: true }).click();
    await page.locator("#analysis-instrument-vehicle").click();
    await page
      .getByRole("option", { name: /Vanguard S&P 500 Cartera/i })
      .click();
    await page.getByRole("button", { name: "Crear instrumento" }).click();

    await expect(
      page.getByRole("link", { name: "Vanguard S&P 500 UCITS ETF" }),
    ).toBeVisible();

    // 4. Editar celda inline 2024 de Vanguard (+32,85%)
    await page
      .getByRole("button", {
        name: "Editar rentabilidad de Vanguard S&P 500 UCITS ETF en 2024",
      })
      .click();
    const popover = page.getByRole("dialog");
    await expect(popover).toBeVisible();
    await popover.getByLabel("Rentabilidad anual (%)").fill("+32,85");
    await popover.getByRole("button", { name: "Guardar" }).click();
    await expect(popover).not.toBeVisible();
    await expect(
      page.getByRole("button", {
        name: "Editar rentabilidad de Vanguard S&P 500 UCITS ETF en 2024",
      }),
    ).toHaveText("+32,85%");

    // 5. Usar "+ Añadir año" para registrar 2026 en MSCI World (+8,40%)
    await page.getByRole("button", { name: /Añadir año/i }).click();
    const batchDialog = page.getByRole("dialog");
    await expect(batchDialog).toBeVisible();
    const batchYearInput = batchDialog.getByLabel(/^Año$/i);
    await batchYearInput.fill("2026");
    await batchDialog
      .getByLabel("Rentabilidad de MSCI World (EUR, Acumulación)")
      .fill("+8,40");
    await batchDialog.getByRole("button", { name: "Guardar año" }).click();
    await expect(batchDialog).not.toBeVisible();
    await expect(
      page.getByRole("button", {
        name: "Editar rentabilidad de MSCI World (EUR, Acumulación) en 2026",
      }),
    ).toHaveText("+8,40%");

    // 6. Abrir modal "Importar CSV", abrir ayuda de formato e importar CSV Investing.com ES con N/D
    await page.getByRole("button", { name: /Importar CSV/i }).click();
    const csvDialog = page.getByRole("dialog");
    await expect(csvDialog).toBeVisible();

    // Verificar bloque de ayuda desplegable de formato CSV
    const helpBtn = csvDialog.getByRole("button", {
      name: /¿Cómo debe ser el formato del CSV\?/i,
    });
    await helpBtn.click();
    await expect(helpBtn).toHaveAttribute("aria-expanded", "true");
    await expect(
      csvDialog.getByText(
        /Fecha,"Último","Apertura","Máximo","Mínimo","% var\."/,
      ),
    ).toBeVisible();

    // Seleccionar instrumento destino Vanguard S&P 500 UCITS ETF
    await csvDialog.locator("#csv-target-instrument").click();
    await page
      .getByRole("option", { name: /Vanguard S&P 500 UCITS ETF/i })
      .click();

    // Subir archivo CSV real en formato Investing.com ES
    const csvFilePath = testInfo.outputPath("vanguard_sp500_investing.csv");
    fs.writeFileSync(csvFilePath, buildInvestingCsvSample(), "utf8");
    await csvDialog
      .getByLabel("Seleccionar archivo CSV")
      .setInputFiles(csvFilePath);

    await expect(
      csvDialog.getByText(/22 meses válidos · 2 N\/D ignorados/i),
    ).toBeVisible();
    await expect(
      csvDialog.getByRole("table", { name: /Vista previa de validación CSV/i }),
    ).toBeVisible();

    const importBtn = csvDialog.getByRole("button", {
      name: "Importar 22 registros",
    });
    await expect(importBtn).toBeEnabled();
    await importBtn.click();
    await expect(csvDialog).not.toBeVisible();

    // 7. Entrar en /analysis/:id haciendo clic en el nombre del instrumento
    await page
      .getByRole("link", { name: "Vanguard S&P 500 UCITS ETF" })
      .click();
    await expect(page).toHaveURL(/\/analysis\/[0-9a-f-]+$/);
    await expect(
      page.getByRole("heading", {
        name: "Vanguard S&P 500 UCITS ETF",
        level: 1,
      }),
    ).toBeVisible();

    // Cabecera con pill Vinculado en Cartera y 4 KPIs
    await expect(
      page.getByRole("link", { name: /Vinculado en Cartera/i }),
    ).toBeVisible();
    await expect(page.getByText("CAGR (años con datos)")).toBeVisible();
    await expect(page.getByText("Mejor año")).toBeVisible();
    await expect(page.getByText("Peor año")).toBeVisible();
    await expect(page.getByText("Años positivos")).toBeVisible();

    // Gráfica 7: Detalle mensual · 2026 con N/D en May/Jun y toggle Precio cierre
    await expect(page.getByText("Detalle mensual · 2026")).toBeVisible();
    await expect(page.getByText("Sin dato (N/D) en: May, Jun")).toBeVisible();
    await page.getByRole("button", { name: "Precio cierre (Último)" }).click();
    await expect(
      page.getByText("Precio de cierre mensual (Último)"),
    ).toBeVisible();
    await page.getByRole("button", { name: "Variación (%)" }).click();

    // Matriz mensual: 2026 con 10/12 m y N/D, 2025 Compuesto 12m, 2024 Manual (+32,85%)
    const matrixTable = page.getByRole("table").first();
    await expect(matrixTable).toBeVisible();
    const row2026 = matrixTable.locator("tbody tr").filter({ hasText: "2026" });
    await expect(row2026.getByText("10/12 m")).toBeVisible();
    await expect(row2026.getByText("N/D").first()).toBeVisible();
    await expect(row2026.getByText("-2,98%")).toBeVisible();

    const row2025 = matrixTable.locator("tbody tr").filter({ hasText: "2025" });
    await expect(row2025.getByText("Compuesto 12m")).toBeVisible();

    const row2024 = matrixTable.locator("tbody tr").filter({ hasText: "2024" });
    await expect(row2024.getByText("+32,85%")).toBeVisible();
    await expect(row2024.getByText("Manual")).toBeVisible();

    // Toggle Mostrar Último: muestra precios sin inventar ceros
    await page.getByRole("button", { name: "Mostrar Último" }).click();
    await expect(row2026.getByText("217,572")).toBeVisible();
    await expect(row2026.getByText("N/D").first()).toBeVisible();

    // 8. Ir a /settings -> exportar Backup v2 y comprobar preview de importación
    await page.getByRole("link", { name: "Ajustes y Datos" }).click();
    await expect(
      page.getByRole("heading", {
        name: "Ajustes y Portabilidad",
        level: 1,
        exact: true,
      }),
    ).toBeVisible();

    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: "Exportar copia JSON" }).click();
    const download = await downloadPromise;
    const backupFilePath = testInfo.outputPath(download.suggestedFilename());
    await download.saveAs(backupFilePath);

    const parsedBackup = JSON.parse(fs.readFileSync(backupFilePath, "utf8")) as {
      schemaVersion: number;
      data: {
        analysisInstruments: unknown[];
        instrumentAnnualReturns: unknown[];
        instrumentMonthlyReturns: unknown[];
      };
    };
    expect(parsedBackup.schemaVersion).toBe(2);
    expect(parsedBackup.data.analysisInstruments.length).toBeGreaterThanOrEqual(
      2,
    );
    expect(
      parsedBackup.data.instrumentAnnualReturns.length,
    ).toBeGreaterThanOrEqual(27);
    expect(parsedBackup.data.instrumentMonthlyReturns.length).toBe(22);

    // Previsualizar el backup v2 exportado
    await page
      .getByLabel("Seleccionar archivo JSON")
      .setInputFiles(backupFilePath);
    await expect(
      page.getByText(/Archivo validado correctamente/),
    ).toBeVisible();
    const previewBackupTable = page.getByRole("table", {
      name: "Comparativa de datos del backup",
    });
    await expect(
      previewBackupTable.getByText("Instrumentos de análisis"),
    ).toBeVisible();
    await expect(
      previewBackupTable.getByText("Rentabilidades anuales"),
    ).toBeVisible();
    await expect(
      previewBackupTable.getByText("Registros mensuales"),
    ).toBeVisible();

    // 9. Comprobar explícitamente que el patrimonio en / y /portfolio no ha cambiado
    await page.getByRole("link", { name: "Dashboard" }).click();
    await expect(
      page.getByRole("heading", {
        name: "Resumen patrimonial",
        level: 1,
        exact: true,
      }),
    ).toBeVisible();
    expect(await readKpiValue(page, "Patrimonio neto")).toBe(initialNetWorth);

    await page.getByRole("link", { name: "Cartera" }).click();
    await expect(
      page.getByRole("heading", {
        name: "Cartera de Inversiones",
        level: 1,
        exact: true,
      }),
    ).toBeVisible();
    expect(await readKpiValue(page, "Valor actual de cartera")).toBe(
      initialPortfolioValue,
    );
  });
});
