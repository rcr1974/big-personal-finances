import fs from "node:fs";
import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { resetAppState } from "./helpers/reset-db";

async function createCustomCatalogTypesInSettings(page: Page) {
  await page.goto("/settings");
  await expect(
    page.getByRole("heading", {
      name: "Ajustes y Portabilidad",
      level: 1,
      exact: true,
    }),
  ).toBeVisible();

  // 1. Crear tipo de cuenta personalizado ("Cuenta Conjunta")
  await expect(page.getByText("Catálogos de tipos")).toBeVisible();
  await page.getByRole("button", { name: "Nuevo tipo" }).click();
  const accountTypeDialog = page.getByRole("dialog");
  await expect(accountTypeDialog).toBeVisible();
  await accountTypeDialog.getByLabel("Nombre del tipo").fill("Cuenta Conjunta");
  await accountTypeDialog.getByLabel(/Etiqueta corta/i).fill("Conjunta");
  await accountTypeDialog.getByRole("button", { name: "Crear tipo" }).click();
  await expect(accountTypeDialog).not.toBeVisible();
  await expect(page.getByText("Cuenta Conjunta", { exact: true })).toBeVisible();

  // 2. Pasar a Tipos de vehículo, verificar semilla "Cartera de fondos" y crear "Roboadvisor"
  await page.getByRole("tab", { name: /Tipos de vehículo/i }).click();
  await expect(
    page.getByText("Cartera de fondos", { exact: true }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Nuevo tipo" }).click();
  const vehicleTypeDialog = page.getByRole("dialog");
  await expect(vehicleTypeDialog).toBeVisible();
  await vehicleTypeDialog.getByLabel("Nombre del tipo").fill("Roboadvisor");
  await vehicleTypeDialog.getByLabel(/Etiqueta corta/i).fill("Robo");
  await vehicleTypeDialog.getByRole("button", { name: "Crear tipo" }).click();
  await expect(vehicleTypeDialog).not.toBeVisible();
  await expect(page.getByText("Roboadvisor", { exact: true })).toBeVisible();
}

async function createAccountAndVehiclesWithCustomTypes(page: Page) {
  // Alta de cuenta usando "Cuenta Conjunta"
  await page.getByRole("link", { name: "Cuentas y Flujo" }).click();
  await page.getByRole("button", { name: "Nueva cuenta" }).click();
  const accountDialog = page.getByRole("dialog");
  await expect(accountDialog).toBeVisible();
  await accountDialog.getByLabel("Nombre de la cuenta").fill("Hogar Común");
  await accountDialog.getByLabel("Entidad").fill("ING");
  await accountDialog.getByLabel("Tipo de cuenta").click();
  await page.getByRole("option", { name: "Cuenta Conjunta" }).click();
  await accountDialog.getByLabel("Saldo inicial").fill("2500,00");
  await accountDialog.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(accountDialog).not.toBeVisible();

  await page.getByRole("tab", { name: "Catálogo de Cuentas" }).click();
  await expect(page.getByText("Cuenta Conjunta", { exact: true })).toBeVisible();

  // Alta de 2 vehículos en /portfolio: "Cartera de fondos" y "Roboadvisor"
  await page.getByRole("link", { name: "Cartera" }).click();
  await expect(
    page.getByRole("heading", { name: "Cartera de Inversiones", level: 1 }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Nuevo vehículo" }).click();
  const vehDialog1 = page.getByRole("dialog");
  await vehDialog1.getByLabel("Nombre del vehículo").fill("Cartera Indexa 8/10");
  await vehDialog1.getByLabel("Tipo de vehículo").click();
  await page.getByRole("option", { name: "Cartera de fondos" }).click();
  await vehDialog1.getByLabel("Entidad").fill("Indexa Capital");
  await vehDialog1.getByLabel("Valor inicial").fill("5000,00");
  await vehDialog1.getByRole("button", { name: "Crear vehículo" }).click();
  await expect(vehDialog1).not.toBeVisible();

  await page.getByRole("button", { name: "Nuevo vehículo" }).click();
  const vehDialog2 = page.getByRole("dialog");
  await vehDialog2.getByLabel("Nombre del vehículo").fill("Finizens Perfil 4");
  await vehDialog2.getByLabel("Tipo de vehículo").click();
  await page.getByRole("option", { name: "Roboadvisor" }).click();
  await vehDialog2.getByLabel("Entidad").fill("Finizens");
  await vehDialog2.getByLabel("Valor inicial").fill("3000,00");
  await vehDialog2.getByRole("button", { name: "Crear vehículo" }).click();
  await expect(vehDialog2).not.toBeVisible();

  // Verificar badges y filtro pill dinámico "Robo"
  await expect(
    page.getByRole("link", { name: "Cartera Indexa 8/10" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Finizens Perfil 4" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Robo", exact: true }).click();
  await expect(
    page.getByRole("link", { name: "Finizens Perfil 4" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Cartera Indexa 8/10" }),
  ).not.toBeVisible();
  await page.getByRole("button", { name: "Todos", exact: true }).click();
}

async function verifyCustomTypesInGoalsAndWatchlist(page: Page) {
  // Objetivos: ámbito "Tipos de vehículo" muestra "Cartera de fondos" y "Roboadvisor"
  await page.getByRole("link", { name: "Objetivos" }).click();
  await page.getByRole("button", { name: /Nuevo objetivo/i }).click();
  const goalDialog = page.getByRole("dialog");
  await expect(goalDialog).toBeVisible();
  await goalDialog.getByLabel("Ámbito").click();
  await page.getByRole("option", { name: "Tipos de vehículo" }).click();
  await expect(
    goalDialog.getByRole("checkbox", { name: /Cartera de fondos/i }),
  ).toBeVisible();
  await expect(
    goalDialog.getByRole("checkbox", { name: /Roboadvisor/i }),
  ).toBeVisible();
  await goalDialog.getByRole("button", { name: "Cancelar" }).click();
  await expect(goalDialog).not.toBeVisible();

  // Watchlist: selector incluye "Índice de referencia" protegido + "Cartera de fondos" + "Roboadvisor"
  await page.getByRole("link", { name: "Watchlist" }).click();
  await page.getByRole("button", { name: "Nuevo instrumento" }).first().click();
  const wlDialog = page.getByRole("dialog");
  await expect(wlDialog).toBeVisible();
  await wlDialog.getByLabel(/Tipo de instrumento/i).click();
  await expect(
    page.getByRole("option", { name: "Índice de referencia" }),
  ).toBeVisible();
  await expect(
    page.getByRole("option", { name: "Cartera de fondos" }),
  ).toBeVisible();
  await expect(page.getByRole("option", { name: "Roboadvisor" })).toBeVisible();
  await page.keyboard.press("Escape");
  await wlDialog.getByRole("button", { name: "Cancelar" }).click();
  await expect(wlDialog).not.toBeVisible();
}

async function renameHideAndVerifyInPortfolio(page: Page) {
  await page.getByRole("link", { name: "Ajustes y Datos" }).click();
  await page.getByRole("tab", { name: /Tipos de vehículo/i }).click();

  // "Roboadvisor" tiene 1 uso y su botón Eliminar está deshabilitado
  await expect(
    page.getByRole("button", { name: "Eliminar Roboadvisor" }),
  ).toBeDisabled();

  // Renombrar a "Gestión Automatizada"
  await page.getByRole("button", { name: "Editar Roboadvisor" }).click();
  const editDialog = page.getByRole("dialog");
  await editDialog.getByLabel("Nombre del tipo").fill("Gestión Automatizada");
  await editDialog.getByLabel(/Etiqueta corta/i).fill("Auto");
  await editDialog.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(editDialog).not.toBeVisible();
  await expect(
    page.getByText("Gestión Automatizada", { exact: true }),
  ).toBeVisible();

  // Ocultar "Gestión Automatizada"
  await page
    .getByRole("button", { name: "Ocultar Gestión Automatizada" })
    .click();
  await expect(page.getByText("Oculto", { exact: true })).toBeVisible();

  // En /portfolio: badge actualizado, oculto en altas nuevas, preservado como "(Oculto)" al editar
  await page.getByRole("link", { name: "Cartera" }).click();
  await expect(
    page.getByRole("table").getByText("Gestión Automatizada", { exact: true }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Nuevo vehículo" }).click();
  const newVehDialog = page.getByRole("dialog");
  await newVehDialog.getByLabel("Tipo de vehículo").click();
  await expect(
    page.getByRole("option", { name: /Gestión Automatizada/ }),
  ).not.toBeVisible();
  await page.keyboard.press("Escape");
  await newVehDialog.getByRole("button", { name: "Cancelar" }).click();
  await expect(newVehDialog).not.toBeVisible();

  await page
    .getByRole("button", { name: "Acciones de Finizens Perfil 4" })
    .click();
  await page.getByRole("menuitem", { name: "Editar" }).click();
  const editVehDialog = page.getByRole("dialog");
  await expect(editVehDialog).toBeVisible();
  await editVehDialog.getByLabel("Tipo de vehículo").click();
  await expect(
    page.getByRole("option", { name: "Gestión Automatizada (Oculto)" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await editVehDialog.getByRole("button", { name: "Cancelar" }).click();
  await expect(editVehDialog).not.toBeVisible();
}

async function verifyBackupV8RoundTrip(page: Page, testInfo: TestInfo) {
  await page.getByRole("link", { name: "Ajustes y Datos" }).click();

  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exportar copia JSON" }).click();
  const download = await downloadPromise;
  const backupFilePath = testInfo.outputPath(download.suggestedFilename());
  await download.saveAs(backupFilePath);

  const parsedBackup = JSON.parse(fs.readFileSync(backupFilePath, "utf8")) as {
    schemaVersion: number;
    data: {
      catalogOptions: Array<{
        catalogType: string;
        key: string;
        label: string;
        isActive: boolean;
      }>;
    };
  };

  expect(parsedBackup.schemaVersion).toBe(10);
  expect(
    parsedBackup.data.catalogOptions.some(
      (opt) =>
        opt.catalogType === "vehicle_type" && opt.key === "fund_portfolio",
    ),
  ).toBe(true);
  expect(
    parsedBackup.data.catalogOptions.some(
      (opt) =>
        opt.catalogType === "vehicle_type" &&
        opt.label === "Gestión Automatizada" &&
        opt.isActive === false,
    ),
  ).toBe(true);

  // Reset destructivo con BORRAR
  await page.getByRole("button", { name: "Borrar todos los datos" }).click();
  const resetDialog = page.getByRole("dialog");
  await resetDialog.getByPlaceholder("BORRAR").fill("BORRAR");
  await resetDialog.getByRole("button", { name: "Borrar todo" }).click();
  await expect(resetDialog).not.toBeVisible();

  await expect(
    page.getByText("Cuenta Conjunta", { exact: true }),
  ).not.toBeVisible();

  // Restaurar Backup v8
  await page.getByLabel("Seleccionar archivo JSON").setInputFiles(backupFilePath);
  await expect(page.getByText(/Archivo validado correctamente/)).toBeVisible();
  await page.getByRole("button", { name: "Restaurar copia" }).click();
  const restoreDialog = page.getByRole("dialog");
  await restoreDialog
    .getByRole("button", { name: "Sí, restaurar copia" })
    .click();
  await expect(restoreDialog).not.toBeVisible();

  // Verificar catálogos restaurados intactos
  await expect(page.getByText("Cuenta Conjunta", { exact: true })).toBeVisible();
  await page.getByRole("tab", { name: /Tipos de vehículo/i }).click();
  await expect(
    page.getByText("Gestión Automatizada", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Oculto", { exact: true })).toBeVisible();
}

test.describe("Escenario E2E 10 — Catálogos configurables (Tipos de cuenta y vehículo) y Backup v8", () => {
  test.beforeEach(async ({ request }) => {
    await resetAppState(request);
  });

  test("permite crear, usar, renombrar, ocultar tipos de cuenta/vehículo y preservarlos en Backup v8", async ({
    page,
  }, testInfo) => {
    await createCustomCatalogTypesInSettings(page);
    await createAccountAndVehiclesWithCustomTypes(page);
    await verifyCustomTypesInGoalsAndWatchlist(page);
    await renameHideAndVerifyInPortfolio(page);
    await verifyBackupV8RoundTrip(page, testInfo);
  });
});
