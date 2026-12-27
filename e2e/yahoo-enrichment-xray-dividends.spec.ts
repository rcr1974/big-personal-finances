import {
  expect,
  test,
  type APIRequestContext,
  type Page,
} from "@playwright/test";
import { resetAppState } from "./helpers/reset-db";

const BASE_ORIGIN = "http://127.0.0.1:3457";

const MUTATION_HEADERS = {
  Origin: BASE_ORIGIN,
  "X-Cierre-Client": "web",
  "Content-Type": "application/json",
};

function normalizeNbsp(text: string): string {
  return text.replace(/\u00a0/g, " ").trim();
}

async function seedAccount(request: APIRequestContext): Promise<void> {
  const res = await request.post("/api/accounts", {
    headers: MUTATION_HEADERS,
    data: {
      name: "Cuenta Principal Spec 19",
      type: "checking",
      institution: "ING",
      initialBalanceCents: 1_000_000,
      startMonth: "2026-01",
    },
  });
  expect(res.ok()).toBe(true);
}

async function seedVehicle(
  request: APIRequestContext,
  input: {
    readonly name: string;
    readonly isinOrTicker: string;
    readonly yahooTicker: string;
    readonly type: "etf" | "fund";
    readonly initialValueCents: number;
    readonly infoUnits?: string;
  },
): Promise<{ id: string }> {
  const res = await request.post("/api/vehicles", {
    headers: MUTATION_HEADERS,
    data: {
      name: input.name,
      isinOrTicker: input.isinOrTicker,
      yahooTicker: input.yahooTicker,
      type: input.type,
      institution: "Interactive Brokers",
      initialValueCents: input.initialValueCents,
      startMonth: "2026-01",
      ...(input.infoUnits !== undefined ? { infoUnits: input.infoUnits } : {}),
    },
  });
  expect(res.ok()).toBe(true);
  return (await res.json()) as { id: string };
}

async function seedAnalysisInstrument(
  request: APIRequestContext,
  input: {
    readonly name: string;
    readonly isinOrTicker: string;
    readonly yahooTicker: string;
    readonly type: "etf" | "fund";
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

async function seedWatchlistInstrument(
  request: APIRequestContext,
  input: {
    readonly name: string;
    readonly isin: string;
    readonly yahooTicker: string;
    readonly type: "etf" | "fund";
  },
): Promise<{ id: string }> {
  const res = await request.post("/api/watchlist", {
    headers: MUTATION_HEADERS,
    data: input,
  });
  expect(res.ok()).toBe(true);
  return (await res.json()) as { id: string };
}

async function advanceMonthlyCloseStep(page: Page): Promise<void> {
  const nextBtn = page.getByRole("button", { name: /^Siguiente:/i });
  await expect(nextBtn).toBeEnabled();
  await nextBtn.click();
}

test.describe("Escenario E2E 8 — Spec 19: Autocompletado Watchlist, X-Ray, Solapamiento, Dividendos/Splits y Asistencia Cierre Mensual", () => {
  test.beforeEach(async ({ request }) => {
    await resetAppState(request);
  });

  test("Flujo 1: autocompletado de ficha Watchlist en 2 fases protegiendo campo manual previo", async ({
    page,
  }) => {
    await page.goto("/watchlist");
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
    const drawer = page.getByRole("dialog");
    await expect(drawer).toBeVisible();

    await drawer.locator("#watchlist-name").fill("Vanguard FTSE All-World E2E");
    await drawer.locator("#watchlist-isin").fill("IE00BK5BQT80");
    await drawer.locator("#watchlist-yahoo-ticker").fill("VWCE.DE");
    // Valor manual previo en Gestora para provocar Conflicto desmarcado por defecto
    await drawer.locator("#watchlist-asset-manager").fill("Gestora Manual Propia");

    await drawer
      .getByRole("button", { name: /Completar ficha desde Yahoo/i })
      .click();

    const profileDialog = page.getByRole("dialog", {
      name: /Completar ficha desde Yahoo/i,
    });
    await expect(profileDialog).toBeVisible();
    await expect(
      profileDialog.getByText(
        /Solo se premarcan los campos vacíos/i,
      ),
    ).toBeVisible();

    const gestoraRow = profileDialog
      .locator("tbody tr")
      .filter({ hasText: "Gestora" })
      .first();
    await expect(gestoraRow.getByText("Conflicto")).toBeVisible();
    await expect(gestoraRow.getByRole("checkbox")).not.toBeChecked();

    const categoryRow = profileDialog
      .locator("tbody tr")
      .filter({ hasText: "Categoría" })
      .first();
    await expect(categoryRow.getByText("Nuevo")).toBeVisible();
    await expect(categoryRow.getByRole("checkbox")).toBeChecked();

    await profileDialog
      .getByRole("button", { name: /Aplicar 5 campos seleccionados/i })
      .click();
    await expect(profileDialog).not.toBeVisible();

    // Gestora manual intacta; Categoría rellenada desde Yahoo
    await expect(drawer.locator("#watchlist-asset-manager")).toHaveValue(
      "Gestora Manual Propia",
    );
    await expect(drawer.locator("#watchlist-category")).toHaveValue(
      "Renta Variable Global",
    );

    await drawer
      .getByRole("button", { name: "Crear instrumento" })
      .click();
    await expect(drawer).not.toBeVisible();

    // Abrir detalle /watchlist/:id y validar WatchlistDossierCard enriquecido
    await page
      .getByRole("link", { name: "Vanguard FTSE All-World E2E" })
      .first()
      .click();
    await expect(page).toHaveURL(/\/watchlist\/[0-9a-f-]+$/);
    await expect(page.getByText("Gestora Manual Propia")).toBeVisible();
    await expect(page.getByText("Renta Variable Global")).toBeVisible();
    await expect(page.getByText(/29\.450\s*M€/)).toBeVisible();
    await expect(page.getByText("1,65%")).toBeVisible();
  });

  test("Flujo 2: Radiografía X-Ray individual y Detector de solapamiento con cobertura parcial UCITS", async ({
    page,
    request,
  }) => {
    const vVwce = await seedVehicle(request, {
      name: "Vanguard FTSE All-World",
      isinOrTicker: "IE00BK5BQT80",
      yahooTicker: "VWCE.DE",
      type: "etf",
      initialValueCents: 600_000,
    });
    const vIwda = await seedVehicle(request, {
      name: "iShares Core MSCI World",
      isinOrTicker: "IE00B4L5Y983",
      yahooTicker: "IWDA.AS",
      type: "etf",
      initialValueCents: 400_000,
    });
    const vUcits = await seedVehicle(request, {
      name: "Vanguard Global Stock UCITS",
      isinOrTicker: "IE00B03HD191",
      yahooTicker: "0P00000RQC.F",
      type: "fund",
      initialValueCents: 200_000,
    });

    const instVwce = await seedAnalysisInstrument(request, {
      name: "Vanguard FTSE All-World",
      isinOrTicker: "IE00BK5BQT80",
      yahooTicker: "VWCE.DE",
      type: "etf",
      linkedVehicleId: vVwce.id,
    });
    await seedAnalysisInstrument(request, {
      name: "iShares Core MSCI World",
      isinOrTicker: "IE00B4L5Y983",
      yahooTicker: "IWDA.AS",
      type: "etf",
      linkedVehicleId: vIwda.id,
    });
    await seedAnalysisInstrument(request, {
      name: "Vanguard Global Stock UCITS",
      isinOrTicker: "IE00B03HD191",
      yahooTicker: "0P00000RQC.F",
      type: "fund",
      linkedVehicleId: vUcits.id,
    });

    // 1. Detalle /analysis/:id -> Radiografía (X-Ray) individual
    await page.goto(`/analysis/${instVwce.id}`);
    await page.getByRole("tab", { name: "Radiografía (X-Ray)" }).click();
    await page
      .getByRole("button", { name: /Consultar X-Ray en Yahoo/i })
      .click();

    await expect(page.getByText("Cobertura completa")).toBeVisible();
    await expect(page.getByText("Reparto por clase de activo")).toBeVisible();
    await expect(page.getByText("21,45x")).toBeVisible();
    await expect(page.getByText("Apple Inc.")).toBeVisible();

    // 2. Comparador /analysis -> 4.ª pestaña Solapamiento (X-Ray) + refresco por lote
    await page.goto("/analysis");
    await page.getByRole("tab", { name: "Solapamiento (X-Ray)" }).click();
    await page.getByRole("button", { name: "Actualizar X-Ray" }).click();

    // Banner transparente de cobertura parcial (83,33% = 10.000 / 12.000 €) excluyendo UCITS + límite inferior Top 10
    const warningBanner = page
      .getByRole("status")
      .filter({ hasText: /Cobertura X-Ray:/i })
      .first();
    await expect(warningBanner).toBeVisible();
    await expect(warningBanner).toContainText("83,33%");
    await expect(warningBanner).toContainText("Vanguard Global Stock UCITS");
    await expect(warningBanner).toContainText("sin desglose en Yahoo");
    await expect(warningBanner).toContainText(
      "límite inferior basado en el Top 10",
    );

    // Empresas repetidas, sectores agregados y solapamiento por pares
    await expect(
      page.getByRole("heading", {
        name: "Empresas repetidas y concentración oculta",
      }),
    ).toBeVisible();
    await expect(page.getByText("Apple Inc. (AAPL)")).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Exposición sectorial agregada" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", {
        name: "Solapamiento por pares (sobre Top 10)",
      }),
    ).toBeVisible();
    await expect(
      page.getByText("Vanguard FTSE All-World ↔ iShares Core MSCI World"),
    ).toBeVisible();
    await expect(page.getByText("Solapamiento alto")).toBeVisible();

    // Cambiar a modo Comparativa equitativa
    await page
      .getByRole("button", { name: "Comparativa equitativa" })
      .click();
    await expect(warningBanner).toContainText("66,67%");
    await expect(warningBanner).toContainText("comparativa equitativa");
  });

  test("Flujo 3: Dividendos y splits en ETF de distribución (VUSA.AS)", async ({
    page,
    request,
  }) => {
    const vusa = await seedWatchlistInstrument(request, {
      name: "Vanguard S&P 500 UCITS Dist",
      isin: "IE00B3XXRP09",
      yahooTicker: "VUSA.AS",
      type: "etf",
    });

    await page.goto(`/watchlist/${vusa.id}`);
    await page.getByRole("tab", { name: "Dividendos y splits" }).click();
    await page
      .getByRole("button", { name: /Consultar dividendos en Yahoo/i })
      .click();

    await expect(page.getByText("Divisa: EUR")).toBeVisible();
    await expect(
      page.getByText(/sin retenciones ni cálculo de IRPF/i),
    ).toBeVisible();
    await expect(
      page.getByText(/Dividendo último año completo/i),
    ).toBeVisible();
    await expect(
      page.getByText("Crecimiento anual compuesto (5A)"),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", {
        name: "Evolución anual de dividendos por participación",
      }),
    ).toBeVisible();

    // Expandir fila del año 2025 para verificar pagos individuales ex-dividendo
    const row2025Button = page
      .locator("table button")
      .filter({ hasText: "2025" })
      .first();
    await expect(row2025Button).toBeVisible();
    await row2025Button.click();
    await expect(page.getByText("18 dic 2025")).toBeVisible();

    // Tarjeta Historial de splits
    await expect(
      page.getByRole("heading", { name: "Historial de splits" }),
    ).toBeVisible();
    await expect(page.getByText("2:1")).toBeVisible();
    await expect(page.getByText(/^0?6 jun 2022$/i)).toBeVisible();
  });

  test("Flujo 4: Asistencia en /monthly-close Paso 3 (EUR incluido / USD excluido) hasta cierre persistido", async ({
    page,
    request,
  }) => {
    await seedAccount(request);
    await seedVehicle(request, {
      name: "Vanguard FTSE All-World EUR",
      isinOrTicker: "IE00BK5BQT80",
      yahooTicker: "VWCE.DE",
      type: "etf",
      initialValueCents: 600_000,
      infoUnits: "45.2",
    });
    await seedVehicle(request, {
      name: "SPDR S&P 500 USD",
      isinOrTicker: "US78462F1030",
      yahooTicker: "SPY",
      type: "etf",
      initialValueCents: 400_000,
      infoUnits: "10",
    });

    await page.goto("/monthly-close");
    await expect(
      page.getByRole("heading", { name: /Cierre Mensual/i, level: 1 }),
    ).toBeVisible();

    // Paso 1 -> Paso 2 -> Paso 3 (Valoraciones)
    await advanceMonthlyCloseStep(page);
    await advanceMonthlyCloseStep(page);

    const suggestBtn = page.getByRole("button", {
      name: /Sugerir valoraciones desde Yahoo/i,
    });
    await expect(suggestBtn).toBeVisible();
    await suggestBtn.click();

    const suggestDialog = page.getByRole("dialog", {
      name: /Sugerir valoraciones desde Yahoo/i,
    });
    await expect(suggestDialog).toBeVisible();

    // Elegible EUR (VWCE.DE) + Excluido USD (SPY)
    await expect(
      suggestDialog.getByText("Vehículos elegibles en EUR (1)"),
    ).toBeVisible();
    await expect(
      suggestDialog.getByText("Vanguard FTSE All-World EUR"),
    ).toBeVisible();
    await expect(
      suggestDialog.getByText("Vehículos excluidos automáticamente (1)"),
    ).toBeVisible();
    await expect(suggestDialog.getByText("SPDR S&P 500 USD")).toBeVisible();
    await expect(
      suggestDialog.getByText("Excluido: cotiza en USD"),
    ).toBeVisible();

    // Leer el valor sugerido exacto en EUR para comprobar su persistencia final en /portfolio
    const eligibleRow = suggestDialog
      .locator("tbody tr")
      .filter({ hasText: "Vanguard FTSE All-World EUR" })
      .first();
    const suggestedValueText = normalizeNbsp(
      await eligibleRow.locator("td").last().locator("p").first().innerText(),
    );
    expect(suggestedValueText).toMatch(/€$/);

    await suggestDialog
      .getByRole("button", { name: /Aplicar 1 sugerencia al borrador/i })
      .click();
    await expect(suggestDialog).not.toBeVisible();

    // Badge Sugerencia Yahoo en la fila del borrador del Paso 3
    await expect(page.getByText("Sugerencia Yahoo")).toBeVisible();

    // Paso 3 -> Paso 4 (Revisar y cerrar)
    await advanceMonthlyCloseStep(page);
    const confirmCloseBtn = page.getByRole("button", {
      name: /Confirmar y cerrar mes/i,
    });
    await expect(confirmCloseBtn).toBeEnabled();
    await confirmCloseBtn.click();

    const confirmDialog = page.getByRole("dialog");
    await expect(confirmDialog).toBeVisible();
    await confirmDialog
      .getByRole("button", { name: /Sí, cerrar mes/i })
      .click();
    await expect(
      page.getByText(/Mes cerrado correctamente/i),
    ).toBeVisible();

    // Comprobar persistencia real tras recargar en /portfolio
    await page.goto("/portfolio");
    await page.reload();
    const vwcePortfolioRow = page
      .locator("tbody tr")
      .filter({ hasText: "Vanguard FTSE All-World EUR" })
      .first();
    await expect(vwcePortfolioRow).toBeVisible();
    const rowText = normalizeNbsp(await vwcePortfolioRow.innerText());
    expect(rowText).toContain(suggestedValueText);
  });
});
