import { expect, test, type Page } from "@playwright/test";
import { escapeRegExp } from "./helpers/regex";
import { resetAppState } from "./helpers/reset-db";

const CUSTOM_CRISIS_NAME = "Burbuja puntocom E2E (2000–2002)";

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

async function loadDemoDataAndOpenStressTest(page: Page): Promise<void> {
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

  await page.getByRole("link", { name: "Test de estrés", exact: true }).click();
  await expect(page).toHaveURL(/\/stress-test$/);
  await expect(
    page.getByRole("heading", {
      name: "Test de estrés histórico",
      level: 1,
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByText("Patrimonio analizado", { exact: true }),
  ).toBeVisible();
}

async function verifySensitivityAndRunwayControls(page: Page): Promise<void> {
  const lossAt20 = await readKpiValue(page, "Pérdida temporal estimada");

  await page.getByRole("button", { name: "-10%", exact: true }).click();
  await expect
    .poll(() => readKpiValue(page, "Pérdida temporal estimada"))
    .not.toBe(lossAt20);
  const lossAt10 = await readKpiValue(page, "Pérdida temporal estimada");

  await page.getByRole("button", { name: "-30%", exact: true }).click();
  await expect
    .poll(() => readKpiValue(page, "Pérdida temporal estimada"))
    .not.toBe(lossAt10);
  const lossAt30 = await readKpiValue(page, "Pérdida temporal estimada");

  const customShockInput = page.getByLabel(/Caída personalizada de MSCI World/i);
  await customShockInput.fill("-25");
  await expect
    .poll(() => readKpiValue(page, "Pérdida temporal estimada"))
    .not.toBe(lossAt30);

  await page.getByRole("button", { name: "-20%", exact: true }).click();
  await expect
    .poll(() => readKpiValue(page, "Pérdida temporal estimada"))
    .toBe(lossAt20);

  // Editar gasto mensual de referencia del colchón y restablecer
  const initialRunway = await readKpiValue(page, "Colchón de liquidez");
  const expenseInput = page.getByLabel(/Gasto mensual de referencia/i);
  await expenseInput.click();
  await expenseInput.fill("4000,00");
  await expect
    .poll(() => readKpiValue(page, "Colchón de liquidez"))
    .not.toBe(initialRunway);

  await page.getByRole("button", { name: "Restablecer", exact: true }).click();
  await expect
    .poll(() => readKpiValue(page, "Colchón de liquidez"))
    .toBe(initialRunway);
}

async function verifyManualVehicleAssumptionPersistence(
  page: Page,
): Promise<void> {
  const table = page.getByRole("table").first();
  const vanguardRow = table
    .locator("tbody tr")
    .filter({ hasText: "Vanguard Global Stock Index" })
    .first();
  await expect(vanguardRow).toBeVisible();

  await vanguardRow.getByRole("button", { name: "Configurar" }).click();
  const drawer = page.getByRole("dialog");
  await expect(drawer).toBeVisible();
  await expect(
    drawer.getByText("Configurar supuestos de estrés"),
  ).toBeVisible();

  await drawer.getByRole("radio", { name: /Estimación manual/i }).click();

  const sensitivityInput = drawer.getByLabel(/Sensibilidad a caídas de bolsa/i);
  const crisisInput = drawer.getByLabel(/Caída estimada en crisis histórica/i);
  await sensitivityInput.fill("120");
  await expect(
    drawer.getByText(/En -20% de bolsa caería -24,0%/i),
  ).toBeVisible();

  await crisisInput.fill("-42,0");
  await drawer
    .getByLabel(/Notas de este supuesto/i)
    .fill("Supuesto manual verificado en E2E.");
  await drawer.getByRole("button", { name: "Guardar supuesto" }).click();
  await expect(drawer).not.toBeVisible();

  await expect(vanguardRow.getByText("Manual", { exact: true })).toBeVisible();
  await expect(vanguardRow.getByText("120% · Estimación fija")).toBeVisible();

  // Recargar página y comprobar persistencia en SQLite
  await page.reload();
  await expect(
    page.getByRole("heading", {
      name: "Test de estrés histórico",
      level: 1,
      exact: true,
    }),
  ).toBeVisible();

  const reloadedRow = page
    .getByRole("table")
    .first()
    .locator("tbody tr")
    .filter({ hasText: "Vanguard Global Stock Index" })
    .first();
  await expect(reloadedRow.getByText("Manual", { exact: true })).toBeVisible();
  await expect(reloadedRow.getByText("120% · Estimación fija")).toBeVisible();
}

async function verifyCustomCrisisLifecycle(page: Page): Promise<void> {
  await page
    .getByRole("tab", { name: "Replay de crisis históricas" })
    .click();

  const selectorGroup = page.getByRole("group", {
    name: /Seleccionar episodio histórico/i,
  });
  await expect(selectorGroup).toBeVisible();

  await selectorGroup
    .getByRole("button", { name: /Shock de inflación y tipos/i })
    .click();
  await expect(
    page.getByText(
      "Impacto vehículo a vehículo en Shock de inflación y tipos (2022)",
    ),
  ).toBeVisible();

  // Abrir modal de alta y verificar bloqueo estricto mientras falten campos
  await page
    .getByRole("button", { name: /Añadir episodio histórico/i })
    .click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(
    dialog.getByText("0 de 10 datos obligatorios completos"),
  ).toBeVisible();

  const saveBtn = dialog.getByRole("button", { name: "Guardar episodio" });
  await expect(saveBtn).toBeDisabled();

  await dialog.getByLabel(/Nombre del episodio/i).fill(CUSTOM_CRISIS_NAME);
  await dialog.getByLabel(/Mes pico/i).fill("2000-08");
  await dialog.getByLabel(/Mes valle/i).fill("2002-09");
  await dialog.getByLabel(/Meses recuperación/i).fill("62");
  await dialog.getByLabel(/Caída MSCI World EUR/i).fill("+5,0");
  await dialog.getByLabel(/Caída Cartera 60\/40 global EUR/i).fill("-22,5");
  await dialog.getByLabel(/Renta fija agregada EUR/i).fill("+12,0");
  await dialog.getByLabel(/Monetario y liquidez EUR/i).fill("+7,5");
  await dialog.getByLabel(/Oro \/ materias primas EUR/i).fill("+14,0");

  // Con MSCI positivo y 1 campo vacío sigue estrictamente bloqueado
  await expect(saveBtn).toBeDisabled();

  await dialog.getByLabel(/Caída MSCI World EUR/i).fill("-44,0");
  await expect(
    dialog.getByText("9 de 10 datos obligatorios completos"),
  ).toBeVisible();
  await expect(saveBtn).toBeDisabled();

  // Completar 10/10
  await dialog.getByLabel(/Alternativos e ilíquidos/i).fill("-18,0");
  await dialog
    .getByLabel(/Nota descriptiva/i)
    .fill("Caída tecnológica en EUR con refugio en bonos y oro.");

  await expect(
    dialog.getByText("10 de 10 datos obligatorios completos"),
  ).toBeVisible();
  await expect(saveBtn).toBeEnabled();
  await saveBtn.click();
  await expect(dialog).not.toBeVisible();

  // Seleccionar el nuevo episodio en el selector y verificar replay
  const escapedCrisisName = escapeRegExp(CUSTOM_CRISIS_NAME);
  const customEpisodeCard = selectorGroup.getByRole("button", {
    name: new RegExp(escapedCrisisName),
  });
  await expect(customEpisodeCard).toBeVisible();
  await customEpisodeCard.click();
  await expect(
    page.getByText(`Impacto vehículo a vehículo en ${CUSTOM_CRISIS_NAME}`),
  ).toBeVisible();

  // Eliminar el episodio personalizado desde la tabla resumen con ConfirmDialog
  const summaryTable = page.getByRole("table", {
    name: /Resumen comparativo de episodios históricos/i,
  });
  await summaryTable
    .getByRole("button", { name: `Eliminar episodio ${CUSTOM_CRISIS_NAME}` })
    .click();

  const confirmDialog = page.getByRole("dialog");
  await expect(confirmDialog).toBeVisible();
  await confirmDialog
    .getByRole("button", { name: "Eliminar episodio" })
    .click();
  await expect(confirmDialog).not.toBeVisible();

  await expect(customEpisodeCard).not.toBeVisible();
}

test.describe("Escenario E2E 10 — Test de Estrés Histórico (/stress-test), Supuestos por Vehículo y Crisis Personalizadas", () => {
  test.beforeEach(async ({ request }) => {
    await resetAppState(request);
  });

  test("ejecuta sensibilidad (-10/-20/-30/-X% + colchón), persiste supuesto manual por vehículo y valida alta/replay/borrado de crisis personalizada 10/10", async ({
    page,
  }) => {
    await loadDemoDataAndOpenStressTest(page);
    await verifySensitivityAndRunwayControls(page);
    await verifyManualVehicleAssumptionPersistence(page);
    await verifyCustomCrisisLifecycle(page);
  });
});
