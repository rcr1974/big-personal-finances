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

async function seedCheckingAccount(request: APIRequestContext): Promise<void> {
  const res = await request.post("/api/accounts", {
    headers: {
      Origin: BASE_ORIGIN,
      "X-Cierre-Client": "web",
      "Content-Type": "application/json",
    },
    data: {
      name: "Cuenta Principal Yahoo E2E",
      type: "checking",
      institution: "ING",
      initialBalanceCents: 1_000_000, // 10.000,00 €
      startMonth: "2026-01",
    },
  });
  expect(res.ok()).toBe(true);
}

test.describe("Escenario E2E 6 — Yahoo Finance bajo demanda, ISIN vs. Ticker, rango con conflictos, lote mensual y Backup v5", () => {
  test.beforeEach(async ({ request }) => {
    await resetAppState(request);
  });

  test("alta ISIN + Ticker Yahoo, rango con selección parcial y conflicto, lote mensual Análisis/Watchlist, Backup v5 roundtrip y aislamiento patrimonial", async ({
    page,
    request,
  }, testInfo) => {
    // 1. Sembrar cuenta líquida (10.000 €) y crear vehículo en /portfolio con ISIN + Ticker Yahoo Finance
    await seedCheckingAccount(request);

    await page.goto("/portfolio");
    await expect(
      page.getByRole("heading", {
        name: "Cartera de Inversiones",
        level: 1,
        exact: true,
      }),
    ).toBeVisible();

    await page.getByRole("button", { name: /Nuevo vehículo/i }).click();
    const vehicleDrawer = page.getByRole("dialog");
    await expect(vehicleDrawer).toBeVisible();

    await vehicleDrawer
      .getByLabel("Nombre del vehículo")
      .fill("Vanguard FTSE All-World Cartera");
    await vehicleDrawer.getByLabel("ISIN (opcional)").fill("IE00BK5BQT80");
    await vehicleDrawer
      .getByLabel("Ticker Yahoo Finance (opcional)")
      .fill("VWCE.DE");
    await vehicleDrawer.locator("#vehicle-type").click();
    await page.getByRole("option", { name: "ETF", exact: true }).click();
    await vehicleDrawer.getByLabel("Entidad").fill("Interactive Brokers");
    await vehicleDrawer.getByLabel("Valor inicial").fill("5000,00");
    await vehicleDrawer.getByLabel("Mes de inicio").fill("2026-01");

    await vehicleDrawer.getByRole("button", { name: "Crear vehículo" }).click();
    await expect(vehicleDrawer).not.toBeVisible();

    // Tabla de /portfolio muestra SOLO ISIN (nunca el ticker Yahoo Finance)
    const portfolioTable = page.getByRole("table").first();
    await expect(portfolioTable.getByText("IE00BK5BQT80")).toBeVisible();
    await expect(portfolioTable.getByText("VWCE.DE")).not.toBeVisible();

    // Ficha /portfolio/:id muestra tanto ISIN como Ticker Yahoo
    await portfolioTable
      .getByRole("link", { name: "Vanguard FTSE All-World Cartera" })
      .click();
    await expect(page).toHaveURL(/\/portfolio\/[0-9a-f-]+$/);
    await expect(page.getByText("IE00BK5BQT80")).toBeVisible();
    await expect(page.getByText("Yahoo: VWCE.DE")).toBeVisible();

    // Capturar KPIs patrimoniales de referencia (10.000 € cuenta + 5.000 € cartera = 15.000 €)
    await page.getByRole("link", { name: "Dashboard" }).click();
    await expect(
      page.getByRole("heading", {
        name: "Resumen patrimonial",
        level: 1,
        exact: true,
      }),
    ).toBeVisible();
    const initialNetWorth = await readKpiValue(page, "Patrimonio neto");
    expect(initialNetWorth).toBe("15.000,00 €");

    // 2. Ir a /analysis y crear instrumento vinculado al vehículo comprobando auto-relleno de VWCE.DE
    await page.getByRole("link", { name: "Análisis" }).click();
    await expect(
      page.getByRole("heading", {
        name: "Análisis de instrumentos",
        level: 1,
        exact: true,
      }),
    ).toBeVisible();

    await page
      .getByRole("button", { name: /Añadir instrumento/i })
      .first()
      .click();
    const analysisDrawer = page.getByRole("dialog");
    await expect(analysisDrawer).toBeVisible();

    await analysisDrawer.locator("#analysis-instrument-vehicle").click();
    await page
      .getByRole("option", { name: /Vanguard FTSE All-World Cartera/i })
      .click();

    await expect(
      analysisDrawer.getByLabel(/Nombre del instrumento/i),
    ).toHaveValue("Vanguard FTSE All-World Cartera");
    await expect(analysisDrawer.getByLabel(/^ISIN/i)).toHaveValue(
      "IE00BK5BQT80",
    );
    await expect(
      analysisDrawer.getByLabel(/Ticker Yahoo Finance/i),
    ).toHaveValue("VWCE.DE");

    const vwceSyncPromise = page.waitForResponse(
      (res) =>
        res.url().includes("/api/market-data/yahoo/fund-sheet/sync") &&
        res.request().method() === "POST",
    );
    await analysisDrawer
      .getByRole("button", { name: "Crear instrumento" })
      .click();
    await expect(analysisDrawer).not.toBeVisible();
    const vwceSyncRes = await vwceSyncPromise;
    expect(vwceSyncRes.ok()).toBe(true);

    // Crear también un índice en USD (^GSPC) en Análisis para validar alerta no bloqueante USD en lote
    await page
      .getByRole("button", { name: /Añadir instrumento/i })
      .first()
      .click();
    const indexDrawer = page.getByRole("dialog");
    await indexDrawer
      .getByRole("button", { name: /Índice de referencia/i })
      .click();
    await indexDrawer.getByLabel(/Nombre del índice/i).fill("S&P 500 USD");
    await indexDrawer.getByLabel(/^ISIN/i).fill("SPX");
    await indexDrawer.getByLabel(/Ticker Yahoo Finance/i).fill("^GSPC");
    await indexDrawer.getByRole("button", { name: "Crear instrumento" }).click();
    await expect(indexDrawer).not.toBeVisible();

    // Tabla de /analysis muestra SOLO ISIN (sin VWCE.DE ni ^GSPC)
    const analysisTable = page.getByRole("table").first();
    await expect(analysisTable.getByText("IE00BK5BQT80")).toBeVisible();
    await expect(analysisTable.getByText("VWCE.DE")).not.toBeVisible();
    await expect(analysisTable.getByText("^GSPC")).not.toBeVisible();

    // 3. Abrir detalle /analysis/:id de Vanguard, pre-sembrar 1 mes manual (2025-10 = +5,55%) y probar rango Yahoo con conflicto y selección parcial
    await analysisTable
      .getByRole("link", { name: "Vanguard FTSE All-World Cartera" })
      .click();
    await expect(page).toHaveURL(/\/analysis\/[0-9a-f-]+$/);
    const analysisInstrumentId = page.url().split("/").pop() ?? "";
    expect(analysisInstrumentId.length).toBeGreaterThan(10);

    await expect(page.getByText("Yahoo: VWCE.DE")).toBeVisible();

    // Sembrar dato manual en 2025-10 y limpiar meses auto-sincronizados de 2025-2026 (Política 2.B) para probar rango (3 nuevos + 1 conflicto) y lote mensual
    const monthsToClear = [
      ...Array.from(
        { length: 12 },
        (_, i) => `2025-${String(i + 1).padStart(2, "0")}`,
      ).filter((m) => m !== "2025-10"),
      ...Array.from(
        { length: 12 },
        (_, i) => `2026-${String(i + 1).padStart(2, "0")}`,
      ),
    ];
    const seedManualRes = await request.put(
      `/api/instruments/${analysisInstrumentId}/monthly-returns`,
      {
        headers: {
          Origin: BASE_ORIGIN,
          "X-Cierre-Client": "web",
          "Content-Type": "application/json",
        },
        data: {
          entries: [
            { yearMonth: "2025-10", closePrice: null, returnBps: 555 },
          ],
          deletions: monthsToClear,
        },
      },
    );
    expect(seedManualRes.ok()).toBe(true);
    await page.reload();
    await expect(page.getByText("Yahoo: VWCE.DE")).toBeVisible();

    await page.getByRole("button", { name: /Importar Yahoo/i }).click();
    const yahooDialog = page.getByRole("dialog");
    await expect(yahooDialog).toBeVisible();

    await expect(
      yahooDialog.getByLabel(/Ticker Yahoo Finance/i),
    ).toHaveValue("VWCE.DE");

    const fromInput = yahooDialog.getByLabel(/^Desde$/i);
    const toInput = yahooDialog.getByLabel(/^Hasta$/i);
    await fromInput.fill("2025-09");
    await toInput.fill("2025-12");

    await yahooDialog
      .getByRole("button", { name: /Consultar Yahoo/i })
      .click();

    await expect(yahooDialog.getByText(/Divisa:\s*EUR/i)).toBeVisible();
    await expect(yahooDialog.getByText("3 nuevos")).toBeVisible();
    await expect(yahooDialog.getByText("1 conflicto")).toBeVisible();

    const rangeTable = yahooDialog.getByRole("table", {
      name: /Vista previa histórica de Yahoo Finance/i,
    });
    await expect(rangeTable.getByText("+5,55% · Manual")).toBeVisible();
    await expect(rangeTable.getByText("Conflicto")).toBeVisible();

    // Selección parcial: desmarcar Septiembre 2025 (quedan solo Noviembre y Diciembre 2025; Octubre 2025 conflicto sigue desmarcado)
    await rangeTable.getByLabel("Seleccionar Septiembre 2025").uncheck();
    const applyRangeBtn = yahooDialog.getByRole("button", {
      name: "Integrar 2 registros",
    });
    await expect(applyRangeBtn).toBeEnabled();
    await applyRangeBtn.click();
    await expect(yahooDialog).not.toBeVisible();

    // Verificar en la matriz mensual 2025 que Octubre conserva +5,55% (manual) y Noviembre/Diciembre se integraron
    const matrixTable = page.getByRole("table").first();
    const row2025 = matrixTable.locator("tbody tr").filter({ hasText: "2025" });
    await expect(row2025.getByText("+5,55%")).toBeVisible();
    await expect(row2025.getByText("3/12 m")).toBeVisible();

    // 4. Ir a /watchlist y crear un fondo sin ticker Yahoo inicialmente (solo ISIN) para editarlo inline en el lote mensual
    await page.getByRole("link", { name: "Watchlist" }).click();
    await expect(
      page.getByRole("heading", {
        name: "Watchlist de instrumentos",
        level: 1,
        exact: true,
      }),
    ).toBeVisible();

    await page
      .getByRole("button", { name: /Nuevo instrumento/i })
      .first()
      .click();
    const watchlistDrawer = page.getByRole("dialog");
    await watchlistDrawer
      .getByLabel(/Nombre del instrumento/i)
      .fill("Vanguard Global Stock Index EUR");
    await watchlistDrawer.getByLabel(/^ISIN$/i).fill("IE00B03HD191");
    await watchlistDrawer
      .getByRole("button", { name: "Crear instrumento" })
      .click();
    await expect(watchlistDrawer).not.toBeVisible();

    // 5. Abrir Importar Yahoo -> pestaña Actualización mensual (lote) desde /watchlist
    await page.getByRole("button", { name: /Importar Yahoo/i }).click();
    const batchDialog = page.getByRole("dialog");
    await expect(batchDialog).toBeVisible();

    await batchDialog
      .getByRole("tab", { name: /Actualización mensual \(lote\)/i })
      .click();

    // Editar inline el ticker de Watchlist (0P00000RQC.F)
    const inlineWatchlistTicker = batchDialog.getByLabel(
      "Ticker Yahoo de Vanguard Global Stock Index EUR",
    );
    await expect(inlineWatchlistTicker).toBeVisible();
    await inlineWatchlistTicker.fill("0P00000RQC.F");

    // Consultar mes (3 con ticker: VWCE.DE, ^GSPC en Análisis y 0P00000RQC.F en Watchlist)
    await batchDialog
      .getByRole("button", { name: /Consultar mes \(3 con ticker\)/i })
      .click();

    // Aviso amarillo no bloqueante de divisa USD (^GSPC desmarcado por defecto)
    await expect(
      batchDialog.getByText(/devuelve cotización en divisa distinta de EUR/i),
    ).toBeVisible();
    await expect(batchDialog.getByText("Divisa USD")).toBeVisible();
    await expect(
      batchDialog.getByText(/1 en Análisis, 1 en Watchlist/i),
    ).toBeVisible();

    await batchDialog
      .getByRole("button", { name: "Integrar 2 seleccionados" })
      .click();
    await expect(batchDialog).not.toBeVisible();

    // Verificar en /watchlist/:id que el ticker 0P00000RQC.F se guardó en el dossier y hay dato mensual
    await page
      .getByRole("link", { name: "Vanguard Global Stock Index EUR" })
      .click();
    await expect(page).toHaveURL(/\/watchlist\/[0-9a-f-]+$/);
    const dossier = page.getByLabel("Ficha descriptiva del instrumento");
    await expect(dossier.getByText("IE00B03HD191")).toBeVisible();
    await expect(dossier.getByText("0P00000RQC.F")).toBeVisible();
    await expect(page.getByText("1/12 m")).toBeVisible();

    // 6. Ir a /settings -> exportar Backup JSON v5, validar contenido y ejecutar roundtrip completo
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
        vehicles: Array<{ yahooTicker: string | null }>;
        analysisInstruments: Array<{ yahooTicker: string | null }>;
        watchlistInstruments: Array<{ yahooTicker: string | null }>;
        instrumentMonthlyReturns: Array<{ source: string }>;
        watchlistMonthlyReturns: Array<{ source: string }>;
      };
    };

    expect(parsedBackup.schemaVersion).toBe(11);
    expect(
      parsedBackup.data.vehicles.some((v) => v.yahooTicker === "VWCE.DE"),
    ).toBe(true);
    expect(
      parsedBackup.data.analysisInstruments.some(
        (i) => i.yahooTicker === "VWCE.DE",
      ),
    ).toBe(true);
    expect(
      parsedBackup.data.watchlistInstruments.some(
        (i) => i.yahooTicker === "0P00000RQC.F",
      ),
    ).toBe(true);
    expect(
      parsedBackup.data.instrumentMonthlyReturns.some(
        (r) => r.source === "yahoo_finance",
      ),
    ).toBe(true);
    expect(
      parsedBackup.data.watchlistMonthlyReturns.some(
        (r) => r.source === "yahoo_finance",
      ),
    ).toBe(true);

    // Roundtrip: importar el mismo backup v5 y confirmar restauración
    await page
      .getByLabel("Seleccionar archivo JSON")
      .setInputFiles(backupFilePath);
    await expect(
      page.getByText(/Archivo validado correctamente/),
    ).toBeVisible();
    await page.getByRole("button", { name: "Restaurar copia" }).click();
    const restoreDialog = page.getByRole("dialog");
    await expect(restoreDialog).toBeVisible();
    await restoreDialog
      .getByRole("button", { name: "Sí, restaurar copia" })
      .click();
    await expect(restoreDialog).not.toBeVisible();

    // 7. Verificar aislamiento patrimonial estricto tras Yahoo + Backup v5 roundtrip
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
      "5.000,00 €",
    );
  });
});
