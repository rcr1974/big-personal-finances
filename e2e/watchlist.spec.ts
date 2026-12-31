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
      name: "Cuenta Principal Watchlist E2E",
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
      name: "Fidelity World Cartera",
      isinOrTicker: "IE00BYX5NX33",
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 500_000, // 5.000,00 €
      startMonth: "2026-01",
    },
  });
  expect(vehicleRes.ok()).toBe(true);
}

function buildYahooFinanceCsvSample(): string {
  // 16 meses válidos (Dic 2024 + 12 meses 2025 + Ene-Mar 2026) + 2 filas N/D ignoradas.
  // Adj Close difiere de Close para verificar que se prioriza Adj Close.
  return [
    "Date,Open,High,Low,Close,Adj Close,Volume",
    "2024-12-01,98.00,101.00,97.50,99.00,100.000,0",
    "2025-01-01,100.00,102.50,99.00,100.50,102.000,0",
    "2025-02-01,102.00,103.50,100.50,101.00,103.020,0",
    "2025-03-01,103.00,104.00,101.00,101.20,102.505,0",
    "2025-04-01,102.50,105.00,102.00,103.00,104.555,0",
    "2025-05-01,104.50,106.50,104.00,104.20,106.123,0",
    "2025-06-01,106.00,108.00,105.50,105.50,107.184,0",
    "2025-07-01,107.00,109.00,106.50,106.80,108.792,0",
    "2025-08-01,108.50,109.50,107.00,107.10,108.248,0",
    "2025-09-01,108.20,110.20,108.00,108.50,109.872,0",
    "2025-10-01,109.80,111.50,109.00,109.20,110.971,0",
    "2025-11-01,110.90,112.50,110.00,110.50,112.081,0",
    "2025-12-01,112.00,114.00,111.50,111.00,113.202,0",
    "2026-01-01,113.20,116.00,112.50,113.00,115.466,0",
    "2026-02-01,115.40,116.50,113.00,112.50,114.311,0",
    "2026-03-01,114.30,118.00,114.00,115.00,117.169,0",
    "2026-04-01,null,null,null,null,null,0",
    "2026-05-01,-,-,-,-,-,0",
  ].join("\n");
}

test.describe("Escenario E2E 4 — Watchlist, CSV Yahoo Adj Close, Detalle /watchlist/:id, Copia a Análisis y Backup v3", () => {
  test.beforeEach(async ({ request }) => {
    await resetAppState(request);
  });

  test("flujo completo de Watchlist con validación URL https://, CSV Yahoo, filtros, detalle, copia atómica a Análisis, Backup v3 y aislamiento patrimonial", async ({
    page,
    request,
  }, testInfo) => {
    // 1. Sembrar patrimonio base (10.000 € cuenta + 5.000 € cartera = 15.000 €) y capturar KPIs iniciales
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

    // 2. Ir a /watchlist y verificar MSCI World precargado
    await page.getByRole("link", { name: "Watchlist" }).click();
    await expect(
      page.getByRole("heading", {
        name: "Watchlist de instrumentos",
        level: 1,
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "MSCI World (EUR, Acumulación)" }),
    ).toBeVisible();

    // 3. Crear instrumento con ficha completa + validar rechazo de URL insegura antes de guardar URL https://
    await page
      .getByRole("button", { name: /Nuevo instrumento/i })
      .first()
      .click();
    const drawer = page.getByRole("dialog");
    await expect(drawer).toBeVisible();

    await drawer
      .getByLabel(/Nombre del instrumento/i)
      .fill("Fidelity MSCI World Index Fund");
    await drawer.getByLabel(/Gestora \/ Emisor/i).fill("Fidelity International");
    await drawer.getByLabel(/^ISIN$/i).fill("IE00BYX5NX33");
    await drawer.getByLabel(/^Ticker$/i).fill("FMWI");
    await drawer.getByLabel(/ID de Morningstar/i).fill("F00000X06T");
    await drawer.getByLabel(/TER anual/i).fill("0,12");
    await drawer
      .getByLabel(/^Descripción$/i)
      .fill("Fondo indexado global de réplica física en EUR acumulación.");
    await drawer
      .getByLabel(/Notas personales/i)
      .fill("Candidato core por TER mínimo.");

    // Añadir etiquetas personales
    const tagInput = drawer.getByLabel("Añadir etiqueta");
    await tagInput.fill("RV Global");
    await drawer.getByRole("button", { name: "Añadir", exact: true }).click();
    await tagInput.fill("Bajo TER");
    await drawer.getByRole("button", { name: "Añadir", exact: true }).click();

    // Añadir enlace externo probando primero rechazo de URL insegura (javascript:)
    await drawer.getByRole("button", { name: /Añadir enlace/i }).click();
    await drawer.getByLabel("Etiqueta del enlace 1").fill("Morningstar");
    await drawer.getByLabel("URL del enlace 1").fill("javascript:alert(1)");
    await drawer.getByRole("button", { name: "Crear instrumento" }).click();

    await expect(
      drawer.getByText(/Debe ser una URL válida que empiece por https:\/\//i),
    ).toBeVisible();
    await expect(drawer).toBeVisible();

    // Corregir a URL https:// segura y guardar
    await drawer
      .getByLabel("URL del enlace 1")
      .fill(
        "https://www.morningstar.es/es/funds/snapshot/snapshot.aspx?id=F00000X06T",
      );
    await drawer.getByRole("button", { name: "Crear instrumento" }).click();
    await expect(drawer).not.toBeVisible();

    await expect(
      page.getByRole("link", { name: "Fidelity MSCI World Index Fund" }),
    ).toBeVisible();
    const watchlistTable = page.getByRole("table").first();
    await expect(watchlistTable.getByText("En cartera")).toBeVisible();
    await expect(watchlistTable.getByText("TER 0,12%")).toBeVisible();

    // 4. Cargar dato anual inline para 2024 (+26,41%)
    await page
      .getByRole("button", {
        name: "Editar rentabilidad de Fidelity MSCI World Index Fund en 2024",
      })
      .click();
    const popover = page.getByRole("dialog");
    await expect(popover).toBeVisible();
    await popover.getByLabel("Rentabilidad anual (%)").fill("+26,41");
    await popover.getByRole("button", { name: "Guardar" }).click();
    await expect(popover).not.toBeVisible();
    await expect(
      page.getByRole("button", {
        name: "Editar rentabilidad de Fidelity MSCI World Index Fund en 2024",
      }),
    ).toHaveText("+26,41%");

    // 5. Importar CSV mensual formato Yahoo Finance (Adj Close) desde cabecera /watchlist
    await page.getByRole("button", { name: /Importar CSV/i }).click();
    const csvDialog = page.getByRole("dialog");
    await expect(csvDialog).toBeVisible();

    // Verificar ayuda de formato CSV mencionando Yahoo Finance y Adj Close
    const helpBtn = csvDialog.getByRole("button", {
      name: /¿Cómo debe ser el formato del CSV\?/i,
    });
    await helpBtn.click();
    await expect(helpBtn).toHaveAttribute("aria-expanded", "true");
    await expect(
      csvDialog.getByText(/Date,Open,High,Low,Close,Adj Close,Volume/),
    ).toBeVisible();

    // Seleccionar instrumento destino Fidelity MSCI World Index Fund
    await csvDialog.locator("#csv-target-instrument").click();
    await page
      .getByRole("option", { name: /Fidelity MSCI World Index Fund/i })
      .click();

    const csvFilePath = testInfo.outputPath("fidelity_yahoo_adj_close.csv");
    fs.writeFileSync(csvFilePath, buildYahooFinanceCsvSample(), "utf8");
    await csvDialog
      .getByLabel("Seleccionar archivo CSV")
      .setInputFiles(csvFilePath);

    await expect(
      csvDialog.getByText(/16 meses válidos · 2 N\/D ignorados/i),
    ).toBeVisible();
    const previewTable = csvDialog.getByRole("table", {
      name: /Vista previa de validación CSV/i,
    });
    // Verificar que se priorizó Adj Close (117,169) frente a Close (115,00)
    await expect(previewTable.getByText("117,169")).toBeVisible();

    const importBtn = csvDialog.getByRole("button", {
      name: "Importar 16 registros",
    });
    await expect(importBtn).toBeEnabled();
    await importBtn.click();
    await expect(csvDialog).not.toBeVisible();

    // 6. Filtrar por etiqueta (#RV Global) y tipo (Fondo)
    const filterSection = page.getByLabel("Filtros de la Watchlist");
    await filterSection.getByRole("button", { name: "#RV Global" }).click();
    await filterSection
      .getByRole("button", { name: "Fondo", exact: true })
      .click();

    await expect(
      page.getByRole("link", { name: "Fidelity MSCI World Index Fund" }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "MSCI World (EUR, Acumulación)" }),
    ).not.toBeVisible();

    await filterSection.getByRole("button", { name: /Limpiar filtros/i }).click();
    await expect(
      page.getByRole("link", { name: "MSCI World (EUR, Acumulación)" }),
    ).toBeVisible();

    // 7. Abrir /watchlist/:id y comprobar dossier, enlace seguro, 4 KPIs (sin Drawdown), Gráfica 7 y matriz
    await page
      .getByRole("link", { name: "Fidelity MSCI World Index Fund" })
      .click();
    await expect(page).toHaveURL(/\/watchlist\/[0-9a-f-]+$/);
    await expect(
      page.getByRole("heading", {
        name: "Fidelity MSCI World Index Fund",
        level: 1,
      }),
    ).toBeVisible();

    await expect(
      page.getByRole("link", { name: /Volver a Watchlist/i }),
    ).toBeVisible();
    await expect(page.getByText("En cartera")).toBeVisible();

    // Dossier y enlace externo seguro
    const dossier = page.getByLabel("Ficha descriptiva del instrumento");
    await expect(dossier.getByText("IE00BYX5NX33")).toBeVisible();
    await expect(dossier.getByText("FMWI")).toBeVisible();
    await expect(dossier.getByText("F00000X06T")).toBeVisible();
    await expect(dossier.getByText("Fidelity International")).toBeVisible();
    await expect(dossier.getByText("0,12%")).toBeVisible();
    await expect(dossier.getByText("#RV Global")).toBeVisible();
    await expect(dossier.getByText("#Bajo TER")).toBeVisible();

    const extLink = dossier.getByRole("link", { name: "Morningstar" });
    await expect(extLink).toHaveAttribute(
      "href",
      "https://www.morningstar.es/es/funds/snapshot/snapshot.aspx?id=F00000X06T",
    );
    await expect(extLink).toHaveAttribute("target", "_blank");
    await expect(extLink).toHaveAttribute("rel", "noopener noreferrer");

    // 4 KPIs exactos (sin Máximo Drawdown)
    await expect(page.getByText("CAGR (años con datos)")).toBeVisible();
    await expect(page.getByText("Mejor año")).toBeVisible();
    await expect(page.getByText("Peor año")).toBeVisible();
    await expect(page.getByText("Años positivos")).toBeVisible();
    await expect(page.getByText(/Drawdown/i)).not.toBeVisible();

    // Gráfica 7 y Matriz mensual (2025 Compuesto 12m, 2024 Explícito +26,41%)
    await expect(page.getByText("Detalle mensual · 2026")).toBeVisible();
    const matrixTable = page.getByRole("table").first();
    const row2025 = matrixTable.locator("tbody tr").filter({ hasText: "2025" });
    await expect(row2025.getByText("Compuesto 12m")).toBeVisible();
    const row2024 = matrixTable.locator("tbody tr").filter({ hasText: "2024" });
    await expect(row2024.getByText("+26,41%")).toBeVisible();

    // 8. Ejecutar «Copiar histórico a Análisis»
    await page.getByRole("button", { name: /Copiar a Análisis/i }).click();
    const copyDialog = page.getByRole("dialog");
    await expect(copyDialog).toBeVisible();
    await expect(
      copyDialog.getByText(/El instrumento permanecerá en tu Watchlist/i),
    ).toBeVisible();
    await expect(
      copyDialog.getByText(/Coincidencia detectada con vehículo en Cartera/i),
    ).toBeVisible();

    await copyDialog.getByRole("button", { name: "Copiar histórico" }).click();
    await expect(copyDialog).not.toBeVisible();

    // Comprobar que permanece en /watchlist
    await page.getByRole("link", { name: /Volver a Watchlist/i }).click();
    await expect(
      page.getByRole("link", { name: "Fidelity MSCI World Index Fund" }),
    ).toBeVisible();

    // 9. Ir a /analysis -> comprobar que aparece el vehículo copiado con su histórico y que /analysis está acotado a Cartera + índices
    await page.getByRole("link", { name: "Análisis" }).click();
    await expect(
      page.getByRole("heading", {
        name: "Análisis de instrumentos",
        level: 1,
        exact: true,
      }),
    ).toBeVisible();

    await expect(
      page.getByRole("link", { name: "Fidelity World Cartera" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", {
        name: "Editar rentabilidad de Fidelity World Cartera en 2024",
      }),
    ).toHaveText("+26,41%");

    // Verificar acotación de /analysis: solo vehículos de Cartera sin análisis o índices
    await page
      .getByRole("button", { name: /Añadir instrumento/i })
      .first()
      .click();
    const analysisDrawer = page.getByRole("dialog");
    await expect(analysisDrawer).toBeVisible();
    await expect(
      analysisDrawer.getByRole("button", { name: "Vehículo de tu Cartera" }),
    ).toBeVisible();
    await expect(
      analysisDrawer.getByRole("button", { name: "Índice de referencia" }),
    ).toBeVisible();
    await expect(
      analysisDrawer.getByText(
        /no hay vehículos disponibles sin análisis en tu Cartera/i,
      ),
    ).toBeVisible();
    await analysisDrawer.getByRole("button", { name: "Cancelar" }).click();
    await expect(analysisDrawer).not.toBeVisible();

    // 10. Ir a /settings -> exportar Backup v3 y comprobar las 5 colecciones de Watchlist en la vista previa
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
        watchlistInstruments: unknown[];
        watchlistLinks: unknown[];
        watchlistTags: unknown[];
        watchlistAnnualReturns: unknown[];
        watchlistMonthlyReturns: unknown[];
      };
    };
    expect(parsedBackup.schemaVersion).toBe(11);
    expect(parsedBackup.data.watchlistInstruments.length).toBeGreaterThanOrEqual(
      2,
    );
    expect(parsedBackup.data.watchlistLinks.length).toBe(1);
    expect(parsedBackup.data.watchlistTags.length).toBe(2);
    expect(
      parsedBackup.data.watchlistAnnualReturns.length,
    ).toBeGreaterThanOrEqual(26);
    expect(parsedBackup.data.watchlistMonthlyReturns.length).toBe(16);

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
      previewBackupTable.getByText("Watchlist · Instrumentos"),
    ).toBeVisible();
    await expect(
      previewBackupTable.getByText("Watchlist · Enlaces"),
    ).toBeVisible();
    await expect(
      previewBackupTable.getByText("Watchlist · Etiquetas"),
    ).toBeVisible();
    await expect(
      previewBackupTable.getByText("Watchlist · Retornos anuales"),
    ).toBeVisible();
    await expect(
      previewBackupTable.getByText("Watchlist · Series mensuales"),
    ).toBeVisible();

    // 11. Confirmar aislamiento patrimonial estricto en Dashboard y Cartera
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
