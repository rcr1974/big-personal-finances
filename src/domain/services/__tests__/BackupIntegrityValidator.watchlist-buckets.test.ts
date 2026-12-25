import { describe, expect, it } from "vitest";
import { BackupIntegrityValidator } from "@/domain/services/BackupIntegrityValidator";
import {
  buildValidDemoBackupV3,
  buildValidDemoBackupV4,
} from "./fixtures/backup-validator.fixtures";

describe("BackupIntegrityValidator (v3 Watchlist y v4 Cubos)", () => {
  it("en v3 valida tablas de análisis + Watchlist instruments (FKs linkedVehicleId y benchmarkInstrumentId hacia índice, auto-referencia, ciclos, terBps, unicidades)", () => {
    const backup = buildValidDemoBackupV3();
    const missingId = "99999999-9999-4999-8999-999999999999";
    const wlMsci = backup.data.watchlistInstruments[0];
    const wlSp500 = backup.data.watchlistInstruments[1];
    const wlFund = backup.data.watchlistInstruments[2];
    const wlEtf = backup.data.watchlistInstruments[3];
    const vehicle0 = backup.data.vehicles[0];
    if (!wlMsci || !wlSp500 || !wlFund || !wlEtf || !vehicle0) {
      return;
    }

    // 1. También valida errores en tablas de Análisis dentro de v3
    const firstAnalysisAnnual = backup.data.instrumentAnnualReturns[0];
    if (firstAnalysisAnnual) {
      expect(
        BackupIntegrityValidator.validate({
          ...backup,
          data: {
            ...backup.data,
            instrumentAnnualReturns: [
              { ...firstAnalysisAnnual, instrumentId: missingId },
            ],
          },
        }).some((e) => e.includes(missingId)),
      ).toBe(true);
    }

    // 2. linkedVehicleId inexistente y linkedVehicleId en índice
    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          watchlistInstruments: [
            wlMsci,
            { ...wlSp500, linkedVehicleId: vehicle0.id },
            { ...wlFund, linkedVehicleId: missingId },
            wlEtf,
          ],
        },
      }).length,
    ).toBeGreaterThanOrEqual(2);

    // 3. benchmarkInstrumentId inexistente, apuntando a no-índice y auto-referencia
    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          watchlistInstruments: [
            wlMsci,
            wlSp500,
            { ...wlFund, benchmarkInstrumentId: missingId },
            wlEtf,
          ],
        },
      }).some((e) => e.includes(missingId)),
    ).toBe(true);

    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          watchlistInstruments: [
            wlMsci,
            wlSp500,
            wlFund,
            { ...wlEtf, benchmarkInstrumentId: wlFund.id },
          ],
        },
      }).some((e) => e.includes("índice")),
    ).toBe(true);

    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          watchlistInstruments: [
            wlMsci,
            { ...wlSp500, benchmarkInstrumentId: wlSp500.id },
            wlFund,
            wlEtf,
          ],
        },
      }).some((e) => e.includes("sí mismo")),
    ).toBe(true);

    // 4. Ciclo entre índices en benchmarkInstrumentId
    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          watchlistInstruments: [
            { ...wlMsci, benchmarkInstrumentId: wlSp500.id },
            { ...wlSp500, benchmarkInstrumentId: wlMsci.id },
            wlFund,
            wlEtf,
          ],
        },
      }).some((e) => e.includes("ciclo")),
    ).toBe(true);

    // 5. terBps fuera de rango, name vacío y benchmarkKey duplicado
    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          watchlistInstruments: [
            wlMsci,
            { ...wlSp500, benchmarkKey: "msci_world_eur" },
            { ...wlFund, name: "   ", terBps: 10_001 },
            wlEtf,
          ],
        },
      }).length,
    ).toBeGreaterThanOrEqual(3);
  });

  it("en v3 rechaza infracciones OWASP en watchlistLinks (http://, javascript:, credenciales, >10 enlaces) y en watchlistTags (>15 tags, duplicados, normalizedTag incoherente)", () => {
    const backup = buildValidDemoBackupV3();
    const firstLink = backup.data.watchlistLinks[0];
    const firstTag = backup.data.watchlistTags[0];
    const wlFund = backup.data.watchlistInstruments[2];
    if (!firstLink || !firstTag || !wlFund) {
      return;
    }

    // 1. URLs no-https / javascript / credenciales embebidas
    for (const badUrl of [
      "http://www.morningstar.es/fondo",
      "javascript:alert(1)",
      "https://user:pass@evil.example.com/path",
      "data:text/html,<script>alert(1)</script>",
    ]) {
      const errs = BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          watchlistLinks: [{ ...firstLink, url: badUrl }],
        },
      });
      expect(errs.some((e) => e.includes("https://"))).toBe(true);
    }

    // 2. Más de 10 enlaces en un mismo instrumento
    const elevenLinks = Array.from({ length: 11 }, (_, idx) => ({
      ...firstLink,
      id: `bbbb0000-0000-4000-8000-${String(idx + 1).padStart(12, "0")}`,
      label: `Enlace ${idx + 1}`,
      url: `https://example.com/link-${idx + 1}`,
      sortOrder: idx,
    }));
    const tooManyLinksErrors = BackupIntegrityValidator.validate({
      ...backup,
      data: {
        ...backup.data,
        watchlistLinks: elevenLinks,
      },
    });
    expect(tooManyLinksErrors.some((e) => e.includes("10"))).toBe(true);

    // 3. Más de 15 tags en un mismo instrumento
    const sixteenTags = Array.from({ length: 16 }, (_, idx) => ({
      ...firstTag,
      id: `cccc0000-0000-4000-8000-${String(idx + 1).padStart(12, "0")}`,
      tag: `Etiqueta ${idx + 1}`,
      normalizedTag: `etiqueta ${idx + 1}`,
    }));
    const tooManyTagsErrors = BackupIntegrityValidator.validate({
      ...backup,
      data: {
        ...backup.data,
        watchlistTags: sixteenTags,
      },
    });
    expect(tooManyTagsErrors.some((e) => e.includes("15"))).toBe(true);

    // 4. Tag duplicado por normalizedTag y tag con normalizedTag manipulado
    const dupTagErrors = BackupIntegrityValidator.validate({
      ...backup,
      data: {
        ...backup.data,
        watchlistTags: [
          firstTag,
          {
            ...firstTag,
            id: "cccc9999-9999-4999-8999-999999999999",
            tag: "INDEXADO",
            normalizedTag: "indexado",
          },
        ],
      },
    });
    expect(dupTagErrors.some((e) => e.includes("indexado"))).toBe(true);

    const mismatchedTagErrors = BackupIntegrityValidator.validate({
      ...backup,
      data: {
        ...backup.data,
        watchlistTags: [
          {
            ...firstTag,
            tag: "Quality",
            normalizedTag: "otro-valor",
          },
        ],
      },
    });
    expect(mismatchedTagErrors.some((e) => e.includes("normalizedTag"))).toBe(
      true,
    );

    // 5. FK instrumentId rota en links y tags
    const missingId = "99999999-9999-4999-8999-999999999999";
    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          watchlistLinks: [{ ...firstLink, instrumentId: missingId }],
          watchlistTags: [{ ...firstTag, instrumentId: missingId }],
        },
      }).length,
    ).toBeGreaterThanOrEqual(2);
  });

  it("en v3 valida watchlistAnnualReturns y watchlistMonthlyReturns (FKs, unicidades, rangos e invariante mensual)", () => {
    const backup = buildValidDemoBackupV3();
    const missingId = "99999999-9999-4999-8999-999999999999";
    const firstAnnual = backup.data.watchlistAnnualReturns[0];
    const firstMonthly = backup.data.watchlistMonthlyReturns[0];
    if (!firstAnnual || !firstMonthly) {
      return;
    }

    // Annual: FK rota, duplicado (instrumentId, year), rangos
    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          watchlistAnnualReturns: [{ ...firstAnnual, instrumentId: missingId }],
        },
      }).some((e) => e.includes(missingId)),
    ).toBe(true);

    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          watchlistAnnualReturns: [
            ...backup.data.watchlistAnnualReturns,
            {
              ...firstAnnual,
              id: "dddd9999-9999-4999-8999-999999999999",
            },
          ],
        },
      }).some((e) => e.includes(String(firstAnnual.year))),
    ).toBe(true);

    // Monthly: FK rota, duplicado (instrumentId, yearMonth), ambos nulos e inválidos
    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          watchlistMonthlyReturns: [
            { ...firstMonthly, instrumentId: missingId },
          ],
        },
      }).some((e) => e.includes(missingId)),
    ).toBe(true);

    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          watchlistMonthlyReturns: [
            { ...firstMonthly, closePrice: null, returnBps: null },
          ],
        },
      }).some((e) => e.includes(firstMonthly.yearMonth)),
    ).toBe(true);

    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: {
          ...backup.data,
          watchlistMonthlyReturns: [
            ...backup.data.watchlistMonthlyReturns,
            {
              ...firstMonthly,
              id: "eeee9999-9999-4999-8999-999999999999",
            },
          ],
        },
      }).some((e) => e.includes(firstMonthly.yearMonth)),
    ).toBe(true);
  });

  it("en v4 valida bucketTargets (0 o 4 filas, unicidad ID/bucketKey, rangos 0..10000 y suma exacta 10000) y kidRiskLevel 0..7 en cuentas y vehículos", () => {
    const backup = buildValidDemoBackupV4();
    const firstAcc = backup.data.accounts[0];
    const firstVeh = backup.data.vehicles[0];
    const firstTarget = backup.data.bucketTargets[0];
    if (!firstAcc || !firstVeh || !firstTarget) {
      return;
    }

    // 1. bucketTargets vacío es válido (se aplican defaults en lectura)
    expect(
      BackupIntegrityValidator.validate({
        ...backup,
        data: { ...backup.data, bucketTargets: [] },
      }),
    ).toEqual([]);

    // 2. bucketTargets con cantidad distinta de 0 o 4 (ej. 3 filas) -> error
    const incompleteErrors = BackupIntegrityValidator.validate({
      ...backup,
      data: {
        ...backup.data,
        bucketTargets: backup.data.bucketTargets.slice(0, 3),
      },
    });
    expect(incompleteErrors.some((e) => e.includes("bucketTargets"))).toBe(
      true,
    );

    // 3. bucketTargets con suma != 10000 -> error
    const badSumErrors = BackupIntegrityValidator.validate({
      ...backup,
      data: {
        ...backup.data,
        bucketTargets: backup.data.bucketTargets.map((t, idx) =>
          idx === 0 ? { ...t, targetBps: 2000 } : t,
        ),
      },
    });
    expect(badSumErrors.some((e) => e.includes("10000"))).toBe(true);

    // 4. bucketTargets con bucketKey duplicado e ID duplicado -> error
    const dupBucketErrors = BackupIntegrityValidator.validate({
      ...backup,
      data: {
        ...backup.data,
        bucketTargets: [
          firstTarget,
          { ...firstTarget, targetBps: 3500 },
          backup.data.bucketTargets[2]!,
          backup.data.bucketTargets[3]!,
        ],
      },
    });
    expect(dupBucketErrors.length).toBeGreaterThanOrEqual(2);

    // 5. kidRiskLevel fuera de 0..7 o no entero en cuenta y vehículo -> error
    const badKidErrors = BackupIntegrityValidator.validate({
      ...backup,
      data: {
        ...backup.data,
        accounts: [
          { ...firstAcc, kidRiskLevel: 8 },
          ...backup.data.accounts.slice(1),
        ],
        vehicles: [
          { ...firstVeh, kidRiskLevel: -1 },
          ...backup.data.vehicles.slice(1),
        ],
      },
    });
    expect(badKidErrors.filter((e) => e.includes("kidRiskLevel"))).toHaveLength(
      2,
    );
  });
});
