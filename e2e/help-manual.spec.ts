import { expect, test, type Page } from "@playwright/test";
import { resetAppState } from "./helpers/reset-db";

async function verifyContextualHeaderLinksAndRetirementDrawer(
  page: Page,
): Promise<void> {
  // 1. Acceso contextual desde Dashboard (/)
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Resumen patrimonial", level: 1 }),
  ).toBeVisible();

  await page
    .getByRole("link", { name: "Abrir manual de Dashboard", exact: true })
    .click();
  await expect(page).toHaveURL(/\/help\/dashboard$/);
  await expect(
    page.getByRole("heading", { name: "Manual de usuario", level: 1 }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Resumen patrimonial", level: 2 }),
  ).toBeVisible();

  await page.getByRole("link", { name: /Ir a Dashboard/i }).click();
  await expect(page).toHaveURL(/\/$/);

  // 2. Convivencia en Plan de jubilación (/retirement) con RetirementHelpDrawer
  await page.goto("/retirement");
  await expect(
    page.getByRole("heading", { name: "Plan de jubilación", level: 1 }),
  ).toBeVisible();

  const retirementHelpLink = page.getByRole("link", {
    name: "Abrir manual de Plan de jubilación",
    exact: true,
  });
  const retirementDrawerButton = page.getByRole("button", {
    name: "¿De dónde saco estos datos?",
  });
  await expect(retirementHelpLink).toBeVisible();
  await expect(retirementDrawerButton).toBeVisible();

  await retirementDrawerButton.click();
  const drawer = page.getByRole("dialog");
  await expect(drawer).toBeVisible();
  await expect(
    drawer.getByText(/Conversor rápido: 14 pagas brutas/i),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(drawer).not.toBeVisible();

  await retirementHelpLink.click();
  await expect(page).toHaveURL(/\/help\/retirement$/);
  await expect(
    page.getByRole("heading", { name: "Plan de jubilación", level: 2 }),
  ).toBeVisible();
  await page.getByRole("link", { name: /Ir a Plan de jubilación/i }).click();
  await expect(page).toHaveURL(/\/retirement$/);

  // 3. Acceso contextual desde Análisis (/analysis)
  await page.goto("/analysis");
  await expect(
    page.getByRole("heading", { name: "Análisis de instrumentos", level: 1 }),
  ).toBeVisible();

  await page
    .getByRole("link", { name: "Abrir manual de Análisis", exact: true })
    .click();
  await expect(page).toHaveURL(/\/help\/analysis$/);
  await expect(
    page.getByRole("heading", { name: "Análisis de instrumentos", level: 2 }),
  ).toBeVisible();
}

async function verifyCalculationDetailModals(page: Page): Promise<void> {
  const calculationsSection = page
    .locator("section")
    .filter({ hasText: "Cálculos técnicos de esta sección" });

  // Correlación mensual de Pearson
  const correlationRow = calculationsSection
    .locator("div.flex.flex-col")
    .filter({ hasText: "Matriz de correlación mensual de Pearson" })
    .first();
  await correlationRow
    .getByRole("button", { name: /Ver cálculo detallado/i })
    .click();

  await expect(page).toHaveURL(/\/help\/analysis\?calc=correlation-matrix$/);
  const correlationDialog = page.getByRole("dialog");
  await expect(correlationDialog).toBeVisible();
  await expect(
    correlationDialog.getByRole("heading", {
      name: /Matriz de correlación mensual de Pearson/i,
    }),
  ).toBeVisible();
  await expect(correlationDialog.getByText(/Fórmula aplicada/i)).toBeVisible();
  await expect(
    correlationDialog.getByText(/Ejemplo numérico guiado/i),
  ).toBeVisible();

  await correlationDialog.getByRole("button", { name: "Entendido" }).click();
  await expect(correlationDialog).not.toBeVisible();
  await expect(page).toHaveURL(/\/help\/analysis$/);

  // Solapamiento X-Ray con cierre mediante Escape
  const xrayRow = calculationsSection
    .locator("div.flex.flex-col")
    .filter({ hasText: "Radiografía X-Ray híbrida y Detector de solapamiento" })
    .first();
  await xrayRow
    .getByRole("button", { name: /Ver cálculo detallado/i })
    .click();

  await expect(page).toHaveURL(/\/help\/analysis\?calc=xray-overlap$/);
  const xrayDialog = page.getByRole("dialog");
  await expect(xrayDialog).toBeVisible();
  await expect(
    xrayDialog.getByRole("heading", {
      name: /Radiografía X-Ray híbrida y Detector de solapamiento/i,
    }),
  ).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(xrayDialog).not.toBeVisible();
  await expect(page).toHaveURL(/\/help\/analysis$/);
}

async function verifyInstantSearchAndCalculationsDirectory(
  page: Page,
): Promise<void> {
  const searchInput = page.getByRole("searchbox", {
    name: /Buscar en el manual de usuario/i,
  });

  // Búsqueda sin tilde: "correlacion"
  await searchInput.fill("correlacion");
  const resultsRegion = page.getByRole("region", {
    name: "Resultados de búsqueda",
  });
  await expect(resultsRegion).toBeVisible();
  await expect(resultsRegion.getByText(/Cálculos técnicos/i)).toBeVisible();
  await expect(resultsRegion.getByText(/Secciones y campos/i)).toBeVisible();
  await expect(
    resultsRegion.getByText(/Matriz de correlación mensual de Pearson/i),
  ).toBeVisible();

  // Limpiar y buscar "solapamiento" -> abrir ventana técnica directa
  await page.getByRole("button", { name: "Limpiar búsqueda" }).click();
  await expect(searchInput).toHaveValue("");

  await searchInput.fill("solapamiento");
  await expect(resultsRegion).toBeVisible();
  await resultsRegion
    .getByRole("button", { name: /Abrir ventana técnica/i })
    .first()
    .click();

  await expect(page).toHaveURL(/calc=xray-overlap/);
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(
    dialog.getByRole("heading", {
      name: /Radiografía X-Ray híbrida y Detector de solapamiento/i,
    }),
  ).toBeVisible();
  await dialog.getByRole("button", { name: "Entendido" }).click();
  await expect(dialog).not.toBeVisible();

  // Directorio completo de 19 cálculos y filtro por categoría
  const manualNav = page.getByRole("navigation", {
    name: "Índice del manual de usuario",
  });
  await manualNav
    .getByRole("button", { name: /Índice de cálculos técnicos/i })
    .click();

  await expect(page).toHaveURL(/\/help\?view=calculations$/);
  await expect(
    page.getByRole("heading", {
      name: "Índice de cálculos y metodología (19)",
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Ver fórmula y ejemplo/i }),
  ).toHaveCount(19);

  await page
    .getByRole("button", { name: /Patrimonio y flujo \(5\)/i })
    .click();
  await expect(
    page.getByRole("button", { name: /Ver fórmula y ejemplo/i }),
  ).toHaveCount(5);
}

async function verifySidebarNavigationAndReturnLink(page: Page): Promise<void> {
  await page.goto("/settings");
  await expect(
    page.getByRole("link", {
      name: "Abrir manual de Ajustes y Datos",
      exact: true,
    }),
  ).toBeVisible();

  await page
    .locator("aside")
    .getByRole("link", { name: "Ayuda", exact: true })
    .click();
  await expect(page).toHaveURL(/\/help$/);
  await expect(
    page.getByRole("heading", { name: "Resumen patrimonial", level: 2 }),
  ).toBeVisible();

  const manualNav = page.getByRole("navigation", {
    name: "Índice del manual de usuario",
  });
  await manualNav.getByRole("button", { name: "Cartera", exact: true }).click();
  await expect(page).toHaveURL(/\/help\/portfolio$/);
  await expect(
    page.getByRole("heading", { name: "Cartera de Inversiones", level: 2 }),
  ).toBeVisible();

  await page.getByRole("link", { name: /Ir a Cartera/i }).click();
  await expect(page).toHaveURL(/\/portfolio$/);
  await expect(
    page.getByRole("heading", { name: "Cartera de Inversiones", level: 1 }),
  ).toBeVisible();
}

test.describe("Escenario E2E 14 — Manual de Usuario Integrado (/help), Ventana Técnica y Ayuda Contextual", () => {
  test.beforeEach(async ({ request }) => {
    await resetAppState(request);
  });

  test("valida enlaces contextuales en cabeceras, convivencia con RetirementHelpDrawer, ventanas técnicas con ?calc, buscador sin tildes, directorio de 19 cálculos y navegación desde sidebar", async ({
    page,
  }) => {
    await verifyContextualHeaderLinksAndRetirementDrawer(page);
    await verifyCalculationDetailModals(page);
    await verifyInstantSearchAndCalculationsDirectory(page);
    await verifySidebarNavigationAndReturnLink(page);
  });
});
