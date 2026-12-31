import { expect, test, type Page } from "@playwright/test";
import { escapeRegExp } from "./helpers/regex";
import { resetAppState } from "./helpers/reset-db";

function normalizeNbsp(text: string): string {
  return text.replace(/\u00a0/g, " ").trim();
}

function parseDisplayedEurToCents(text: string): number {
  const cleaned = normalizeNbsp(text)
    .replace(/€/g, "")
    .replace(/\s+/g, "");
  const match = /^([+-]?)(\d+(?:\.\d{3})*),(\d{2})$/.exec(cleaned);
  if (match === null) {
    throw new Error(`Formato EUR inesperado: "${text}"`);
  }
  const sign = match[1] === "-" ? -1 : 1;
  const wholePart = (match[2] ?? "0").replace(/\./g, "");
  const centsPart = match[3] ?? "00";
  return sign * (Number.parseInt(wholePart, 10) * 100 + Number.parseInt(centsPart, 10));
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

async function editInlineMoneyCell(
  page: Page,
  ariaLabel: string,
  rawInput: string,
): Promise<void> {
  await page.getByRole("button", { name: ariaLabel }).click();
  const input = page.getByRole("textbox", { name: ariaLabel });
  await expect(input).toBeVisible();
  await input.fill(rawInput);
  await input.press("Enter");
  await expect(page.getByRole("button", { name: ariaLabel })).toBeVisible();
}

async function selectRadixOption(
  page: Page,
  triggerId: string,
  optionLabel: string,
): Promise<void> {
  await page.locator(`#${triggerId}`).click();
  const escapedLabel = escapeRegExp(optionLabel);
  await page
    .getByRole("option", { name: new RegExp(escapedLabel, "i") })
    .first()
    .click();
}

test.describe("Escenario E2E 1 — Ciclo financiero completo", () => {
  test.beforeEach(async ({ request }) => {
    await resetAppState(request);
  });

  test("recorre el ciclo completo desde estado vacío hasta cierre mensual, dashboard y venta total", async ({
    page,
  }) => {
    // 1. Abrir / -> comprobar estado vacío de bienvenida
    await page.goto("/");
    await expect(
      page.getByText("Empieza a construir tu foto patrimonial"),
    ).toBeVisible();

    // 2. Ir a /accounts -> crear 2 cuentas (Cuenta Nómina 5.000,00 € y Cuenta Ahorro 10.000,00 €)
    await page.getByRole("link", { name: "Cuentas y Flujo" }).click();
    await expect(
      page.getByRole("heading", {
        name: "Cuentas y Flujo",
        level: 1,
        exact: true,
      }),
    ).toBeVisible();

    await page.getByRole("button", { name: "Nueva cuenta" }).click();
    await page.locator("#account-name").fill("Cuenta Nómina");
    await page.locator("#account-institution").fill("ING");
    await page.locator("#account-initial-balance").fill("5000,00");
    await page.getByRole("button", { name: "Crear cuenta" }).click();
    await expect(
      page.getByRole("heading", { name: "Nueva cuenta", exact: true }),
    ).not.toBeVisible();

    await page.getByRole("button", { name: "Nueva cuenta" }).click();
    await page.locator("#account-name").fill("Cuenta Ahorro");
    await page.locator("#account-institution").fill("MyInvestor");
    await selectRadixOption(page, "account-type", "Remunerada");
    await page.locator("#account-initial-balance").fill("10000,00");
    await page.getByRole("button", { name: "Crear cuenta" }).click();
    await expect(
      page.getByRole("heading", { name: "Nueva cuenta", exact: true }),
    ).not.toBeVisible();

    await page.getByRole("tab", { name: "Catálogo de Cuentas" }).click();
    await expect(
      page.getByText("Cuenta Nómina", { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText("Cuenta Ahorro", { exact: true }),
    ).toBeVisible();

    // 3. Ir a /portfolio -> crear 2 vehículos (Fondo MSCI World 0,00 € y ETF S&P 500 0,00 €)
    await page.getByRole("link", { name: "Cartera" }).click();
    await expect(
      page.getByRole("heading", {
        name: "Cartera de Inversiones",
        level: 1,
        exact: true,
      }),
    ).toBeVisible();

    await page.getByRole("button", { name: "Nuevo vehículo" }).first().click();
    await page.locator("#vehicle-name").fill("Fondo MSCI World");
    await page.locator("#vehicle-institution").fill("MyInvestor");
    await page.locator("#vehicle-initial-value").fill("0,00");
    await page.getByRole("button", { name: "Crear vehículo" }).click();
    await expect(
      page.getByRole("heading", { name: "Nuevo vehículo", exact: true }),
    ).not.toBeVisible();

    await page.getByRole("button", { name: "Nuevo vehículo" }).first().click();
    await page.locator("#vehicle-name").fill("ETF S&P 500");
    await selectRadixOption(page, "vehicle-type", "ETF");
    await page.locator("#vehicle-institution").fill("Interactive Brokers");
    await page.locator("#vehicle-initial-value").fill("0,00");
    await page.getByRole("button", { name: "Crear vehículo" }).click();
    await expect(
      page.getByRole("heading", { name: "Nuevo vehículo", exact: true }),
    ).not.toBeVisible();

    await expect(
      page.getByText("Fondo MSCI World", { exact: true }),
    ).toBeVisible();
    await expect(page.getByText("ETF S&P 500", { exact: true })).toBeVisible();

    // 4. Ir a /transactions -> compra 2.000,00 € (Cuenta Nómina -> Fondo MSCI World)
    //    y traspaso 500,00 € (Fondo MSCI World -> ETF S&P 500)
    await page.getByRole("link", { name: "Transacciones" }).click();
    await expect(
      page.getByRole("heading", {
        name: "Movimientos de Capital",
        level: 1,
        exact: true,
      }),
    ).toBeVisible();

    await page.getByRole("button", { name: "Nuevo movimiento" }).click();
    await page
      .getByRole("group", { name: "Tipo de operación" })
      .getByRole("button", { name: "Compra" })
      .click();
    await page.locator("#tx-amount").fill("2000,00");
    await selectRadixOption(page, "tx-source-account", "Cuenta Nómina");
    await selectRadixOption(page, "tx-target-vehicle", "Fondo MSCI World");
    await page.getByRole("button", { name: "Guardar movimiento" }).click();
    await expect(
      page.getByRole("heading", { name: "Nueva Transacción", exact: true }),
    ).not.toBeVisible();

    await page.getByRole("button", { name: "Nuevo movimiento" }).click();
    await page
      .getByRole("group", { name: "Tipo de operación" })
      .getByRole("button", { name: "Traspaso" })
      .click();
    await page.locator("#tx-amount").fill("500,00");
    await selectRadixOption(page, "tx-source-vehicle", "Fondo MSCI World");
    await selectRadixOption(page, "tx-target-vehicle", "ETF S&P 500");
    await page.getByRole("button", { name: "Guardar movimiento" }).click();
    await expect(
      page.getByRole("heading", { name: "Nueva Transacción", exact: true }),
    ).not.toBeVisible();

    // 5. Ir a /monthly-close -> completar los 4 pasos disparando alerta ±25% no bloqueante
    await page.getByRole("link", { name: "Cierre Mensual" }).first().click();
    await expect(
      page.getByRole("heading", { name: /Cierre Mensual/, level: 1 }),
    ).toBeVisible();

    // Paso 1 -> Paso 2
    await page
      .getByRole("button", { name: "Siguiente: Cuentas bancarias" })
      .click();
    await expect(
      page.getByText("Cuentas bancarias y liquidez"),
    ).toBeVisible();

    // Introducir ingresos (3.000,00 €) y gastos (1.200,00 €) en Cuenta Nómina
    await editInlineMoneyCell(page, "Ingresos de Cuenta Nómina", "3000,00");
    await editInlineMoneyCell(page, "Gastos de Cuenta Nómina", "1200,00");

    // Paso 2 -> Paso 3
    await page
      .getByRole("button", { name: "Siguiente: Valorar cartera" })
      .click();
    await expect(
      page.getByText("Valoración de cartera e inversiones"),
    ).toBeVisible();

    // Valorar Fondo MSCI World en 2.000,00 € (+33,33% sobre base 1.500,00 € -> alerta ±25%)
    // Valorar ETF S&P 500 en 550,00 € (+10,00% sobre base 500,00 €)
    await editInlineMoneyCell(page, "Valoración de Fondo MSCI World", "2000,00");
    await editInlineMoneyCell(page, "Valoración de ETF S&P 500", "550,00");

    // Paso 3 -> Paso 4
    await page
      .getByRole("button", { name: "Siguiente: Revisar y cerrar" })
      .click();

    // Verificar alerta ±25% no bloqueante en Paso 4
    const alertsSection = page.getByRole("region", {
      name: "Alertas del detector de erratas",
    });
    await expect(alertsSection.getByText(/Alertas de revisión/)).toBeVisible();
    await expect(
      alertsSection.getByText(/Revisión: Fondo MSCI World/),
    ).toBeVisible();

    // Confirmar y cerrar mes
    await page
      .getByRole("button", { name: "Confirmar y cerrar mes" })
      .click();
    const closeDialog = page.getByRole("dialog");
    await closeDialog.getByRole("button", { name: "Sí, cerrar mes" }).click();
    await expect(closeDialog).not.toBeVisible();
    await expect(page.getByText("Cerrado", { exact: true })).toBeVisible();

    // 6. Ir a /goals -> crear objetivo anual de ahorro y verificar barra de progreso con ritmo esperado
    await page.getByRole("link", { name: "Objetivos" }).click();
    await expect(
      page.getByRole("heading", {
        name: "Objetivos y Previsiones",
        level: 1,
        exact: true,
      }),
    ).toBeVisible();

    await page.getByRole("button", { name: "Nuevo objetivo" }).click();
    await page.locator("#goal-name").fill("Ahorro anual E2E");
    await page.locator("#goal-target").fill("10000,00");
    await page.getByRole("button", { name: "Crear objetivo" }).click();
    await expect(
      page.getByRole("heading", { name: "Nuevo objetivo anual", exact: true }),
    ).not.toBeVisible();

    await expect(
      page.getByText("Ahorro anual E2E", { exact: true }),
    ).toBeVisible();
    await expect(page.getByRole("progressbar").first()).toBeVisible();
    await expect(page.getByTestId("pace-marker").first()).toBeVisible();

    // 7. Ir a / (Dashboard) -> comprobar 4 KPIs, consistencia Patrimonio Neto = Liquidez + Cartera,
    //    cuentas activas y pulso de objetivos
    await page.getByRole("link", { name: "Dashboard" }).click();
    await expect(
      page.getByRole("heading", {
        name: "Resumen patrimonial",
        level: 1,
        exact: true,
      }),
    ).toBeVisible();

    const netWorthText = await readKpiValue(page, "Patrimonio neto");
    const liquidityText = await readKpiValue(page, "Liquidez");
    const portfolioText = await readKpiValue(page, "Cartera");
    const savingsText = await readKpiValue(page, "Ahorro del mes");

    const netWorthCents = parseDisplayedEurToCents(netWorthText);
    const liquidityCents = parseDisplayedEurToCents(liquidityText);
    const portfolioCents = parseDisplayedEurToCents(portfolioText);
    const savingsCents = parseDisplayedEurToCents(savingsText);

    expect(liquidityCents).toBe(1_480_000); // 4.800 + 10.000 = 14.800,00 €
    expect(portfolioCents).toBe(255_000); // 2.000 + 550 = 2.550,00 €
    expect(netWorthCents).toBe(liquidityCents + portfolioCents); // 17.350,00 €
    expect(savingsCents).toBe(180_000); // +1.800,00 €

    await expect(
      page.getByText("Cuenta Nómina", { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText("Cuenta Ahorro", { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText("Ahorro anual E2E", { exact: true }),
    ).toBeVisible();

    // 8. Ir a /transactions -> Venta Total (isFullLiquidation) sobre ETF S&P 500
    //    -> verificar en /portfolio que quedó archivado y a 0,00 €
    await page.getByRole("link", { name: "Transacciones" }).click();
    await expect(
      page.getByRole("heading", {
        name: "Movimientos de Capital",
        level: 1,
        exact: true,
      }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Nuevo movimiento" }).click();
    await page
      .getByRole("group", { name: "Tipo de operación" })
      .getByRole("button", { name: "Venta" })
      .click();
    await page.locator("#tx-amount").fill("550,00");
    await selectRadixOption(page, "tx-source-vehicle", "ETF S&P 500");
    await selectRadixOption(page, "tx-target-account", "Cuenta Nómina");
    await page.getByRole("switch", { name: "Liquidación total" }).click();
    await page.getByRole("button", { name: "Guardar movimiento" }).click();

    const liquidationDialog = page.getByRole("dialog", {
      name: "¿Confirmar liquidación total?",
    });
    await expect(liquidationDialog).toBeVisible();
    await liquidationDialog
      .getByRole("button", { name: "Confirmar venta total" })
      .click();
    await expect(liquidationDialog).not.toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Nueva Transacción", exact: true }),
    ).not.toBeVisible();

    await page.getByRole("link", { name: "Cartera" }).click();
    await expect(
      page.getByRole("heading", {
        name: "Cartera de Inversiones",
        level: 1,
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      page.getByText("Fondo MSCI World", { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText("ETF S&P 500", { exact: true }),
    ).not.toBeVisible();

    await page.getByRole("switch", { name: "Mostrar archivados" }).click();
    const etfRow = page.getByRole("row").filter({ hasText: "ETF S&P 500" });
    await expect(etfRow).toBeVisible();
    await expect(etfRow.getByText("Archivado")).toBeVisible();
    await expect(etfRow.getByText(/0,00\s€/).first()).toBeVisible();
  });
});
