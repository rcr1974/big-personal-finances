import fs from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { resetAppState } from "./helpers/reset-db";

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

test.describe("Escenario E2E 5 — Cubos Patrimoniales, Nivel KID, Rebalanceo y Backup v4", () => {
  test.beforeEach(async ({ request }) => {
    await resetAppState(request);
  });

  test("alta con Cubo y KID, vista /buckets, edición de objetivos, asignación rápida, persistencia y Backup v4", async ({
    page,
  }, testInfo) => {
    // 1. Alta en UI de 2 cuentas en /accounts: una con Cubo 1 + KID 0 (3.000 €) y otra sin asignar (2.000 €)
    await page.goto("/accounts");
    await expect(
      page.getByRole("heading", {
        name: "Cuentas y Flujo",
        level: 1,
        exact: true,
      }),
    ).toBeVisible();

    // Cuenta 1: con Cubo 1 y KID 0
    await page.getByRole("button", { name: "Nueva cuenta" }).click();
    const accountDialog1 = page.getByRole("dialog");
    await expect(accountDialog1).toBeVisible();
    await accountDialog1
      .getByLabel("Nombre de la cuenta")
      .fill("Cuenta Nómina Cubos");
    await accountDialog1.getByLabel("Entidad").fill("ING");
    const balanceInput1 = accountDialog1.getByLabel("Saldo inicial");
    await balanceInput1.fill("3000,00");

    await accountDialog1.getByLabel("Cubo patrimonial").click();
    await page
      .getByRole("option", { name: "Cubo 1: Seguridad y liquidez" })
      .click();
    await accountDialog1
      .getByRole("group", { name: "Nivel de riesgo KID (0 a 7)" })
      .getByRole("button", { name: "0", exact: true })
      .click();

    await accountDialog1.getByRole("button", { name: "Crear cuenta" }).click();
    await expect(accountDialog1).not.toBeVisible();

    // Cuenta 2: sin cubo ni KID (para probar banner warning y asignación rápida)
    await page.getByRole("button", { name: "Nueva cuenta" }).click();
    const accountDialog2 = page.getByRole("dialog");
    await expect(accountDialog2).toBeVisible();
    await accountDialog2
      .getByLabel("Nombre de la cuenta")
      .fill("Cuenta Ahorro Pendiente");
    await accountDialog2.getByLabel("Entidad").fill("MyInvestor");
    await accountDialog2.getByLabel("Saldo inicial").fill("2000,00");
    await accountDialog2.getByRole("button", { name: "Crear cuenta" }).click();
    await expect(accountDialog2).not.toBeVisible();

    // Comprobar badge KID 0 en el Catálogo de Cuentas
    await page.getByRole("tab", { name: "Catálogo de Cuentas" }).click();
    await expect(
      page.getByText("Cuenta Nómina Cubos", { exact: true }),
    ).toBeVisible();
    await expect(page.getByText("KID 0", { exact: true })).toBeVisible();

    // 2. Alta en UI de 1 vehículo en /portfolio con Cubo 3 + KID 5 (5.000 €)
    await page.getByRole("link", { name: "Cartera" }).click();
    await expect(
      page.getByRole("heading", {
        name: "Cartera de Inversiones",
        level: 1,
        exact: true,
      }),
    ).toBeVisible();

    await page.getByRole("button", { name: "Nuevo vehículo" }).click();
    const vehicleDialog = page.getByRole("dialog");
    await expect(vehicleDialog).toBeVisible();
    await vehicleDialog
      .getByLabel("Nombre del vehículo")
      .fill("Fidelity MSCI World E2E");
    await vehicleDialog.getByLabel("Entidad").fill("MyInvestor");
    await vehicleDialog.getByLabel("Valor inicial").fill("5000,00");

    await vehicleDialog.getByLabel("Cubo patrimonial").click();
    await page
      .getByRole("option", { name: "Cubo 3: Crecimiento líquido" })
      .click();
    await vehicleDialog
      .getByRole("group", { name: "Nivel de riesgo KID (0 a 7)" })
      .getByRole("button", { name: "5", exact: true })
      .click();

    await vehicleDialog.getByRole("button", { name: "Crear vehículo" }).click();
    await expect(vehicleDialog).not.toBeVisible();
    await expect(page.getByText("KID 5", { exact: true })).toBeVisible();

    // 3. Verificar Patrimonio neto en Dashboard (10.000,00 €)
    await page.getByRole("link", { name: "Dashboard" }).click();
    await expect(
      page.getByRole("heading", {
        name: "Resumen patrimonial",
        level: 1,
        exact: true,
      }),
    ).toBeVisible();
    const dashboardNetWorth = await readKpiValue(page, "Patrimonio neto");
    expect(dashboardNetWorth).toBe("10.000,00 €");

    // 4. Navegar a /buckets y validar cuadre, banner warning, fila desplegable, Gráfica 8 y tabla YTD
    await page.getByRole("link", { name: "Cubos" }).click();
    await expect(
      page.getByRole("heading", {
        name: "Cubos patrimoniales",
        level: 1,
        exact: true,
      }),
    ).toBeVisible();

    const bucketsTotal = await readKpiValue(page, "Patrimonio total");
    expect(bucketsTotal).toBe(dashboardNetWorth);
    await expect(
      page.getByText(/Tienes 1 activo sin cubo patrimonial/),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Sin asignar \(1 activo\)/ }),
    ).toBeVisible();

    // Expandir Cubo 1 y verificar cuenta + badge KID 0
    await page
      .getByRole("button", { name: /Cubo 1: Seguridad y liquidez/ })
      .click();
    await expect(
      page.getByText("Cuenta Nómina Cubos", { exact: true }),
    ).toBeVisible();
    await expect(page.getByText("KID 0", { exact: true })).toBeVisible();

    // Toggle Gráfica 8: Porcentaje (%) -> Importe (€)
    const eurToggle = page.getByRole("button", { name: "Importe (€)" });
    await eurToggle.click();
    await expect(eurToggle).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByText("Real (€)", { exact: true })).toBeVisible();

    // Tabla de rentabilidad anual con fila YTD
    await expect(page.getByText("Rentabilidad anual por cubo")).toBeVisible();
    await expect(page.getByText("YTD", { exact: true })).toBeVisible();

    // 5. Editar objetivos: comprobar rechazo cuando suma != 100%, luego guardar 50 / 0 / 50 / 0 (±5%)
    await page.getByRole("button", { name: "Editar objetivos" }).click();
    const targetsDialog = page.getByRole("dialog");
    await expect(targetsDialog).toBeVisible();

    const target1 = targetsDialog.getByLabel(
      "Objetivo (%) de Cubo 1: Seguridad y liquidez",
    );
    const target2 = targetsDialog.getByLabel(
      "Objetivo (%) de Cubo 2: Renta defensiva y generación de renta",
    );
    const target3 = targetsDialog.getByLabel(
      "Objetivo (%) de Cubo 3: Crecimiento líquido",
    );
    const target4 = targetsDialog.getByLabel(
      "Objetivo (%) de Cubo 4: Alternativos e ilíquidos",
    );
    const saveTargetsBtn = targetsDialog.getByRole("button", {
      name: "Guardar objetivos",
    });

    await target1.fill("50,00");
    await expect(
      targetsDialog.getByText(/Suma de objetivos: 135,00%/),
    ).toBeVisible();
    await expect(saveTargetsBtn).toBeDisabled();

    await target2.fill("0,00");
    await target3.fill("50,00");
    await target4.fill("0,00");
    await expect(
      targetsDialog.getByText(/Suma de objetivos: 100,00%/),
    ).toBeVisible();
    await expect(saveTargetsBtn).toBeEnabled();

    await saveTargetsBtn.click();
    await expect(targetsDialog).not.toBeVisible();

    // Recargar y verificar persistencia de los objetivos
    await page.reload();
    await expect(
      page.getByRole("heading", {
        name: "Cubos patrimoniales",
        level: 1,
        exact: true,
      }),
    ).toBeVisible();

    // 6. Asignar rápidamente la cuenta pendiente (2.000 €) a Cubo 1 con KID 1 -> todo queda 50% / 50% (En rango)
    await page.getByRole("button", { name: "Asignar ahora" }).click();
    const assignDialog = page.getByRole("dialog");
    await expect(assignDialog).toBeVisible();
    await expect(
      assignDialog.getByRole("button", { name: "Sin asignar (1)" }),
    ).toHaveAttribute("aria-pressed", "true");

    await assignDialog
      .getByLabel("Cubo patrimonial de Cuenta Ahorro Pendiente")
      .click();
    await page
      .getByRole("option", { name: "Cubo 1: Seguridad y liquidez" })
      .click();
    await assignDialog
      .getByRole("group", { name: "Nivel KID de Cuenta Ahorro Pendiente" })
      .getByRole("button", { name: "1", exact: true })
      .click();

    await expect(assignDialog.getByText("1 cambio pendiente")).toBeVisible();
    await assignDialog
      .getByRole("button", { name: "Guardar asignaciones" })
      .click();
    await expect(assignDialog).not.toBeVisible();

    // Desaparecen el banner warning y la fila Sin asignar; todos los cubos en rango (0 de 4 cubos)
    await expect(
      page.getByText(/sin cubo patrimonial/),
    ).not.toBeVisible();
    await expect(
      page.getByRole("button", { name: /Sin asignar/ }),
    ).not.toBeVisible();
    expect(await readKpiValue(page, "Estado de rebalanceo")).toBe(
      "0 de 4 cubos",
    );

    // Verificar persistencia tras recarga
    await page.reload();
    expect(await readKpiValue(page, "Estado de rebalanceo")).toBe(
      "0 de 4 cubos",
    );
    expect(await readKpiValue(page, "Patrimonio total")).toBe("10.000,00 €");

    // 7. Backup JSON schemaVersion: 4 -> Reset -> Restaurar -> verificar integridad en /buckets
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

    const parsedBackup = JSON.parse(
      fs.readFileSync(backupFilePath, "utf8"),
    ) as {
      schemaVersion: number;
      data: {
        bucketTargets: Array<{ bucketKey: string; targetBps: number }>;
        accounts: Array<{
          name: string;
          bucketKey: string | null;
          kidRiskLevel: number | null;
        }>;
        vehicles: Array<{
          name: string;
          bucketKey: string | null;
          kidRiskLevel: number | null;
        }>;
      };
    };

    expect(parsedBackup.schemaVersion).toBe(11);
    expect(parsedBackup.data.bucketTargets).toHaveLength(4);
    expect(
      parsedBackup.data.accounts.find((a) => a.name === "Cuenta Ahorro Pendiente"),
    ).toMatchObject({
      bucketKey: "safety_liquidity",
      kidRiskLevel: 1,
    });
    expect(
      parsedBackup.data.vehicles.find((v) => v.name === "Fidelity MSCI World E2E"),
    ).toMatchObject({
      bucketKey: "liquid_growth",
      kidRiskLevel: 5,
    });

    // Reset con BORRAR
    await page.getByRole("button", { name: "Borrar todos los datos" }).click();
    const resetDialog = page.getByRole("dialog");
    await expect(resetDialog).toBeVisible();
    await resetDialog.getByPlaceholder("BORRAR").fill("BORRAR");
    await resetDialog.getByRole("button", { name: "Borrar todo" }).click();
    await expect(resetDialog).not.toBeVisible();

    // Comprobar estado vacío en /buckets
    await page.getByRole("link", { name: "Cubos" }).click();
    await expect(
      page.getByText("Aún no tienes patrimonio positivo clasificado"),
    ).toBeVisible();

    // Restaurar Backup v4
    await page.getByRole("link", { name: "Ajustes y Datos" }).click();
    await page
      .getByLabel("Seleccionar archivo JSON")
      .setInputFiles(backupFilePath);
    await expect(page.getByText(/Archivo validado correctamente/)).toBeVisible();
    await page.getByRole("button", { name: "Restaurar copia" }).click();
    const restoreDialog = page.getByRole("dialog");
    await expect(restoreDialog).toBeVisible();
    await restoreDialog
      .getByRole("button", { name: "Sí, restaurar copia" })
      .click();
    await expect(restoreDialog).not.toBeVisible();

    // Verificar restauración exacta en /buckets
    await page.getByRole("link", { name: "Cubos" }).click();
    expect(await readKpiValue(page, "Patrimonio total")).toBe("10.000,00 €");
    expect(await readKpiValue(page, "Estado de rebalanceo")).toBe(
      "0 de 4 cubos",
    );
    await expect(
      page.getByText(/sin cubo patrimonial/),
    ).not.toBeVisible();
  });
});
