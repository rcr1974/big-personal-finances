import { expect, test, type Page } from "@playwright/test";
import { resetAppState } from "./helpers/reset-db";

async function importMonthlyYahooSeriesInDetail(
  page: Page,
  ticker: string,
  fromMonth: string,
  toMonth: string,
): Promise<void> {
  await page.getByRole("button", { name: /Importar Yahoo/i }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();

  const tickerInput = dialog.getByLabel(/Ticker Yahoo Finance/i);
  await tickerInput.fill(ticker);
  await dialog.getByLabel(/^Desde$/i).fill(fromMonth);
  await dialog.getByLabel(/^Hasta$/i).fill(toMonth);

  await dialog.getByRole("button", { name: /Consultar Yahoo/i }).click();
  await expect(dialog.getByText(/Divisa:\s*EUR/i)).toBeVisible();

  const applyButton = dialog.getByRole("button", {
    name: /Integrar \d+ registros/i,
  });
  await expect(applyButton).toBeEnabled();
  await applyButton.click();
  await expect(dialog).not.toBeVisible();
}

test.describe("Escenario E2E 7 — Buscador asistido Ticker Yahoo y Analítica Cuantitativa Avanzada (Spec 18)", () => {
  test.beforeEach(async ({ request }) => {
    await resetAppState(request);
  });

  test("busca ticker por ISIN IE00BK5BQT80 → VWCE.DE, importa series mensuales Fake y valida Riesgo/Benchmark, Correlación/Rolling y Detalle cuantitativo", async ({
    page,
  }) => {
    // 1. Crear vehículo en /portfolio usando el buscador asistido Yahoo por ISIN IE00BK5BQT80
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
      .fill("Vanguard FTSE All-World ETF");
    await vehicleDrawer.getByLabel("ISIN (opcional)").fill("IE00BK5BQT80");

    await vehicleDrawer
      .getByRole("button", { name: /Buscar en Yahoo/i })
      .click();
    const searchInput = vehicleDrawer.getByLabel(
      /Buscar ticker en Yahoo Finance/i,
    );
    await expect(searchInput).toHaveValue("IE00BK5BQT80");

    await vehicleDrawer
      .getByRole("button", { name: "Buscar", exact: true })
      .click();
    await expect(vehicleDrawer.getByText("VWCE.DE")).toBeVisible();

    // VWCE.DE (EUR) aparece priorizado primero frente a VWRA.L (USD)
    const candidateRows = vehicleDrawer.locator("ul li");
    await expect(candidateRows.first()).toContainText("VWCE.DE");
    await expect(candidateRows.first()).toContainText("EUR");
    await candidateRows
      .first()
      .getByRole("button", { name: "Usar" })
      .click();

    await expect(
      vehicleDrawer.getByLabel("Ticker Yahoo Finance (opcional)"),
    ).toHaveValue("VWCE.DE");

    await vehicleDrawer.locator("#vehicle-type").click();
    await page.getByRole("option", { name: "ETF", exact: true }).click();
    await vehicleDrawer.getByLabel("Entidad").fill("MyInvestor");
    await vehicleDrawer.getByLabel("Valor inicial").fill("5000,00");
    await vehicleDrawer.getByLabel("Mes de inicio").fill("2026-01");
    await vehicleDrawer
      .getByRole("button", { name: "Crear vehículo" })
      .click();
    await expect(vehicleDrawer).not.toBeVisible();

    // 2. Ir a /analysis y vincular el vehículo (hereda VWCE.DE)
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
    await analysisDrawer.locator("#analysis-instrument-vehicle").click();
    await page
      .getByRole("option", { name: /Vanguard FTSE All-World ETF/i })
      .click();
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

    // 3. Importar serie mensual Fake 2021-01..2026-12 para benchmark MSCI World (IWDA.AS)
    const analysisTable = page.getByRole("table").first();
    await analysisTable
      .getByRole("link", { name: /MSCI World/i })
      .first()
      .click();
    await expect(page).toHaveURL(/\/analysis\/[0-9a-f-]+$/);
    await importMonthlyYahooSeriesInDetail(page, "IWDA.AS", "2021-01", "2026-12");

    // 4. Volver a /analysis, abrir Vanguard FTSE All-World ETF (ya sincronizado en segundo plano por Spec 25)
    await page.getByRole("link", { name: /Volver a Análisis/i }).click();
    await expect(page).toHaveURL(/\/analysis$/);
    await page
      .getByRole("table")
      .first()
      .getByRole("link", { name: "Vanguard FTSE All-World ETF" })
      .click();
    await expect(page).toHaveURL(/\/analysis\/[0-9a-f-]+$/);
    await expect(page.getByText("Matriz mensual por año")).toBeVisible();
    await expect(
      page.locator("tbody tr").filter({ hasText: "2025" }).first(),
    ).toContainText("Compuesto 12m");

    // 5. Validar pestaña «Análisis cuantitativo» en /analysis/:id
    await page.getByRole("tab", { name: "Análisis cuantitativo" }).click();
    await expect(page.getByLabel(/Tasa libre de riesgo/i)).toHaveValue("2,00%");
    await expect(page.getByText("Máximo Drawdown")).toBeVisible();
    await expect(page.getByText("Volatilidad anualizada")).toBeVisible();
    await expect(page.getByText("Sharpe / Sortino")).toBeVisible();
    await expect(page.getByText("Ratio de Calmar")).toBeVisible();
    await expect(page.getByText("Beta", { exact: true })).toBeVisible();
    await expect(page.getByText("Alpha anualizado")).toBeVisible();
    await expect(page.getByText("R²", { exact: true })).toBeVisible();
    await expect(page.getByText("Captura Alcista / Bajista")).toBeVisible();
    await expect(
      page.getByText(/Base 100 mensual vs\. MSCI World/i),
    ).toBeVisible();
    await expect(
      page.getByText(/Drawdown \(Underwater\) vs\. MSCI World/i),
    ).toBeVisible();

    // Rolling 3A / 5A individual y tabla de crisis
    await expect(page.getByText("Rolling Returns 3A / 5A")).toBeVisible();
    await page.getByRole("button", { name: "5A", exact: true }).click();
    await expect(
      page.getByText("CAGR móvil en ventanas de 60 meses"),
    ).toBeVisible();
    await expect(
      page.getByText("Comportamiento en crisis del benchmark"),
    ).toBeVisible();

    // 6. Volver a /analysis y validar «Riesgo y Benchmark» y «Correlación y Rolling»
    await page.getByRole("link", { name: /Volver a Análisis/i }).click();
    await expect(page).toHaveURL(/\/analysis$/);

    await page.getByRole("button", { name: "Todo", exact: true }).click();

    await page.getByRole("tab", { name: "Riesgo y Benchmark" }).click();
    await expect(
      page.getByText("Evolución Base 100 mensual y regímenes de mercado"),
    ).toBeVisible();
    await expect(
      page.getByText("Drawdown comparativo (Underwater)"),
    ).toBeVisible();
    await expect(
      page.getByText("Métricas de riesgo y calidad frente a benchmark"),
    ).toBeVisible();
    await expect(page.getByText("Requiere serie mensual")).not.toBeVisible();

    const rf3Button = page.getByRole("button", { name: "3%", exact: true });
    await rf3Button.click();
    await expect(rf3Button).toHaveAttribute("aria-pressed", "true");

    await page.getByRole("tab", { name: "Correlación y Rolling" }).click();
    await expect(
      page.getByText("Matriz de correlación mensual (-1 a +1)"),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Instrumentos \(2 de 12\)/i }),
    ).toBeVisible();

    // Clic en celda de correlación entre MSCI World y Vanguard FTSE All-World ETF
    const crossCell = page.getByRole("button", {
      name: /MSCI World.*frente a Vanguard FTSE All-World ETF/i,
    });
    await crossCell.click();
    const detailStatus = page.getByRole("status", {
      name: /Detalle de correlación/i,
    });
    await expect(detailStatus).toContainText(/meses comunes/i);

    // Rolling comparativo 3A -> 5A
    await expect(
      page.getByText("Retornos móviles anualizados (Rolling Returns)"),
    ).toBeVisible();
    const toggle5y = page.getByRole("button", { name: "5 años (60 m)" });
    await toggle5y.click();
    await expect(toggle5y).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByText("Ventanas válidas")).toBeVisible();

    // 7. Verificar reutilización Nivel 2b en detalle de Watchlist (/watchlist/:id)
    await page.getByRole("link", { name: "Watchlist" }).click();
    await expect(
      page.getByRole("heading", {
        name: "Watchlist de instrumentos",
        level: 1,
        exact: true,
      }),
    ).toBeVisible();
    await page
      .getByRole("table")
      .first()
      .getByRole("link", { name: /MSCI World/i })
      .first()
      .click();
    await expect(page).toHaveURL(/\/watchlist\/[0-9a-f-]+$/);
    await page.getByRole("tab", { name: "Análisis cuantitativo" }).click();
    await expect(page.getByText("Máximo Drawdown")).toBeVisible();
  });
});
