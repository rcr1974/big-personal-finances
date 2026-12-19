import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  DeleteValuationUseCase,
  type DeleteValuationRepositories,
} from "@/application/use-cases/valuations/DeleteValuation";
import {
  UpsertValuationUseCase,
  type UpsertValuationRepositories,
} from "@/application/use-cases/valuations/UpsertValuation";
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from "@/domain/errors/DomainError";
import { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import {
  createContainer,
  type AppContainer,
} from "@/infrastructure/di/container";
import { DrizzleValuationRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleValuationRepository";
import { DrizzleVehicleRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleVehicleRepository";
import { valuations } from "@/infrastructure/persistence/drizzle/schema";
import { DrizzleUnitOfWork } from "@/infrastructure/persistence/drizzle/unit-of-work";

const USER_ID = "user-valuations-s12";
const OTHER_USER_ID = "other-user-s12";

describe("Casos de uso de Valoraciones y DrizzleValuationRepository (S12 — SQLite :memory:)", () => {
  let container: AppContainer;
  let clock: FakeClock;

  beforeEach(async () => {
    clock = new FakeClock("2026-11-15T10:00:00.000Z");
    container = await createContainer({
      databaseUrl: ":memory:",
      clock,
    });
  });

  afterEach(async () => {
    await container.close();
  });

  async function createSampleVehicle(
    userId = USER_ID,
    overrides?: {
      name?: string;
      initialValueCents?: number;
      startMonth?: string;
      infoUnits?: string | null;
      infoUnitPriceCents?: number | null;
    },
  ) {
    return container.useCases.vehicles.create.execute(userId, {
      name: overrides?.name ?? "Vanguard Global Stock",
      isinOrTicker: "IE00B03HCZ61",
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: overrides?.initialValueCents ?? 100_000,
      startMonth: overrides?.startMonth ?? "2026-09",
      infoUnits: overrides?.infoUnits ?? null,
      infoUnitPriceCents: overrides?.infoUnitPriceCents ?? null,
    });
  }

  describe("UpsertValuationUseCase — sincronización informativa y reglas", () => {
    it("persiste valoración del mes más reciente y sincroniza infoUnits, infoUnitPriceCents e infoUpdatedAt en vehicles sin recalcular totalValueCents", async () => {
      const vehicle = await createSampleVehicle();

      clock.setIso("2026-11-30T18:30:00.000Z");

      const dto = await container.useCases.valuations.upsert.execute(
        USER_ID,
        vehicle.id,
        "2026-11",
        {
          totalValueCents: 160_000, // Distinto a 15.5 * 100,00 € = 1550,00 € -> nunca recalcula
          infoUnits: "15.5",
          infoUnitPriceCents: 10_000,
        },
      );

      expect(dto).toMatchObject({
        vehicleId: vehicle.id,
        yearMonth: "2026-11",
        totalValueCents: 160_000,
        infoUnits: "15.5",
        infoUnitPriceCents: 10_000,
        monthlyChangeCents: null,
        monthlyChangeRatio: null,
        updatedAt: "2026-11-30T18:30:00.000Z",
      });

      const persistedValuation =
        await container.repositories.valuations.findByVehicleAndMonth(
          USER_ID,
          vehicle.id,
          "2026-11",
        );
      expect(persistedValuation).toMatchObject({
        id: dto.id,
        userId: USER_ID,
        vehicleId: vehicle.id,
        yearMonth: "2026-11",
        totalValueCents: 160_000,
        infoUnits: "15.5",
        infoUnitPriceCents: 10_000,
        updatedAt: "2026-11-30T18:30:00.000Z",
      });

      const persistedVehicle = await container.repositories.vehicles.findById(
        USER_ID,
        vehicle.id,
      );
      expect(persistedVehicle).toMatchObject({
        infoUnits: "15.5",
        infoUnitPriceCents: 10_000,
        infoUpdatedAt: "2026-11-30T18:30:00.000Z",
        updatedAt: "2026-11-30T18:30:00.000Z",
      });
    });

    it("al actualizar la valoración más reciente conserva su id y limpia infoUpdatedAt en vehicles si ambos campos informativos son null", async () => {
      const vehicle = await createSampleVehicle();

      const first = await container.useCases.valuations.upsert.execute(
        USER_ID,
        vehicle.id,
        "2026-11",
        {
          totalValueCents: 155_000,
          infoUnits: "15.5",
          infoUnitPriceCents: 10_000,
        },
      );

      clock.setIso("2026-12-01T09:00:00.000Z");

      const updated = await container.useCases.valuations.upsert.execute(
        USER_ID,
        vehicle.id,
        "2026-11",
        {
          totalValueCents: 158_000,
          infoUnits: null,
          infoUnitPriceCents: null,
        },
      );

      expect(updated.id).toBe(first.id);
      expect(updated.totalValueCents).toBe(158_000);
      expect(updated.infoUnits).toBeNull();
      expect(updated.infoUnitPriceCents).toBeNull();
      expect(updated.updatedAt).toBe("2026-12-01T09:00:00.000Z");

      const persistedVehicle = await container.repositories.vehicles.findById(
        USER_ID,
        vehicle.id,
      );
      expect(persistedVehicle?.infoUnits).toBeNull();
      expect(persistedVehicle?.infoUnitPriceCents).toBeNull();
      expect(persistedVehicle?.infoUpdatedAt).toBeNull();
      expect(persistedVehicle?.updatedAt).toBe("2026-12-01T09:00:00.000Z");
    });

    it("valoración retroactiva (2026-09 cuando ya existe 2026-11) persiste en valuations pero NO sobrescribe los campos informativos actuales de vehicles", async () => {
      const vehicle = await createSampleVehicle();

      clock.setIso("2026-11-30T18:00:00.000Z");
      await container.useCases.valuations.upsert.execute(
        USER_ID,
        vehicle.id,
        "2026-11",
        {
          totalValueCents: 155_000,
          infoUnits: "15.5",
          infoUnitPriceCents: 10_000,
        },
      );

      clock.setIso("2026-12-02T12:00:00.000Z");
      const retroDto = await container.useCases.valuations.upsert.execute(
        USER_ID,
        vehicle.id,
        "2026-09",
        {
          totalValueCents: 120_000,
          infoUnits: "12",
          infoUnitPriceCents: 10_000,
        },
      );

      expect(retroDto.yearMonth).toBe("2026-09");
      expect(retroDto.totalValueCents).toBe(120_000);
      expect(retroDto.infoUnits).toBe("12");
      expect(retroDto.monthlyChangeCents).toBeNull();
      expect(retroDto.monthlyChangeRatio).toBeNull();

      // El vehículo mantiene exactamente los datos de 2026-11 sin sobrescribir
      const persistedVehicle = await container.repositories.vehicles.findById(
        USER_ID,
        vehicle.id,
      );
      expect(persistedVehicle).toMatchObject({
        infoUnits: "15.5",
        infoUnitPriceCents: 10_000,
        infoUpdatedAt: "2026-11-30T18:00:00.000Z",
        updatedAt: "2026-11-30T18:00:00.000Z",
      });

      // findByVehicle devuelve ordenado por yearMonth DESC
      const byVehicle = await container.repositories.valuations.findByVehicle(
        USER_ID,
        vehicle.id,
      );
      expect(byVehicle.map((v) => v.yearMonth)).toEqual(["2026-11", "2026-09"]);

      const latest =
        await container.repositories.valuations.findLatestByVehicle(
          USER_ID,
          vehicle.id,
        );
      expect(latest?.yearMonth).toBe("2026-11");
    });

    it("calcula monthlyChangeCents y monthlyChangeRatio frente a la valoración explícita previa (y null si la previa fue 0)", async () => {
      const vehicle = await createSampleVehicle();

      await container.useCases.valuations.upsert.execute(
        USER_ID,
        vehicle.id,
        "2026-09",
        { totalValueCents: 100_000 },
      );

      const oct = await container.useCases.valuations.upsert.execute(
        USER_ID,
        vehicle.id,
        "2026-10",
        { totalValueCents: 125_000 },
      );
      expect(oct.monthlyChangeCents).toBe(25_000);
      expect(oct.monthlyChangeRatio).toBe(0.25);

      const zeroMonth = await container.useCases.valuations.upsert.execute(
        USER_ID,
        vehicle.id,
        "2026-11",
        { totalValueCents: 0 },
      );
      expect(zeroMonth.monthlyChangeCents).toBe(-125_000);
      expect(zeroMonth.monthlyChangeRatio).toBe(-1);

      const afterZero = await container.useCases.valuations.upsert.execute(
        USER_ID,
        vehicle.id,
        "2026-12",
        { totalValueCents: 50_000 },
      );
      expect(afterZero.monthlyChangeCents).toBe(50_000);
      expect(afterZero.monthlyChangeRatio).toBeNull();
    });

    it("rechaza yearMonth anterior a vehicle.startMonth (ValidationError) y vehículo ajeno o inexistente (NotFoundError)", async () => {
      const vehicle = await createSampleVehicle(USER_ID, {
        startMonth: "2026-09",
      });

      await expect(
        container.useCases.valuations.upsert.execute(
          USER_ID,
          vehicle.id,
          "2026-08",
          { totalValueCents: 100_000 },
        ),
      ).rejects.toThrow(ValidationError);

      await expect(
        container.useCases.valuations.upsert.execute(
          USER_ID,
          vehicle.id,
          "2026-13",
          { totalValueCents: 100_000 },
        ),
      ).rejects.toThrow(ValidationError);

      await expect(
        container.useCases.valuations.upsert.execute(
          OTHER_USER_ID,
          vehicle.id,
          "2026-11",
          { totalValueCents: 100_000 },
        ),
      ).rejects.toThrow(NotFoundError);

      await expect(
        container.useCases.valuations.upsert.execute(
          USER_ID,
          "99999999-9999-4999-8999-999999999999",
          "2026-11",
          { totalValueCents: 100_000 },
        ),
      ).rejects.toThrow(NotFoundError);
    });

    it("rechaza con ConflictError registrar o editar valoraciones en un vehículo archivado (protege Zero-Balance Gate)", async () => {
      const vehicle = await createSampleVehicle(USER_ID, {
        initialValueCents: 0,
        startMonth: "2026-09",
      });
      await container.useCases.vehicles.archive.execute(USER_ID, vehicle.id);

      await expect(
        container.useCases.valuations.upsert.execute(
          USER_ID,
          vehicle.id,
          "2026-11",
          { totalValueCents: 50_000 },
        ),
      ).rejects.toThrow(ConflictError);

      expect(
        await container.repositories.valuations.findByVehicle(
          USER_ID,
          vehicle.id,
        ),
      ).toHaveLength(0);
    });
  });

  describe("UpsertValuationUseCase — Rollback real de UnitOfWork en SQLite", () => {
    it("ROLLBACK REAL (alta nueva): si falla repos.vehicles.update al sincronizar, revierte también el upsert en valuations", async () => {
      const vehicle = await createSampleVehicle(USER_ID, {
        infoUnits: "10",
        infoUnitPriceCents: 10_000,
      });

      let upsertExecuted = false;

      const failingUow = new DrizzleUnitOfWork<UpsertValuationRepositories>(
        container.db,
        (tx) => {
          const valRepo = new DrizzleValuationRepository(tx);
          const vehRepo = new DrizzleVehicleRepository(tx);

          return {
            valuations: {
              findByVehicle: (uid, vid) => valRepo.findByVehicle(uid, vid),
              findByVehicleAndMonth: (uid, vid, ym) =>
                valRepo.findByVehicleAndMonth(uid, vid, ym),
              findLatestByVehicle: (uid, vid) =>
                valRepo.findLatestByVehicle(uid, vid),
              upsert: async (uid, valuation) => {
                await valRepo.upsert(uid, valuation);
                upsertExecuted = true;
              },
            },
            vehicles: {
              findById: (uid, id) => vehRepo.findById(uid, id),
              update: async () => {
                throw new Error(
                  "Fallo controlado al sincronizar vehicles en UnitOfWork",
                );
              },
            },
          };
        },
      );

      const useCase = new UpsertValuationUseCase(failingUow, clock);

      await expect(
        useCase.execute(USER_ID, vehicle.id, "2026-11", {
          totalValueCents: 155_000,
          infoUnits: "15.5",
          infoUnitPriceCents: 10_000,
        }),
      ).rejects.toThrow(
        "Fallo controlado al sincronizar vehicles en UnitOfWork",
      );

      expect(upsertExecuted).toBe(true);

      // Verificar rollback total en SQLite
      const valRows = await container.db.select().from(valuations);
      expect(valRows).toHaveLength(0);

      const persistedVehicle = await container.repositories.vehicles.findById(
        USER_ID,
        vehicle.id,
      );
      expect(persistedVehicle?.infoUnits).toBe("10");
      expect(persistedVehicle?.infoUnitPriceCents).toBe(10_000);
    });

    it("ROLLBACK REAL (actualización sobre valoración previa): si falla la sincronización, conserva intacta la valoración anterior", async () => {
      const vehicle = await createSampleVehicle();

      const original = await container.useCases.valuations.upsert.execute(
        USER_ID,
        vehicle.id,
        "2026-11",
        {
          totalValueCents: 120_000,
          infoUnits: "12",
          infoUnitPriceCents: 10_000,
        },
      );

      const failingUow = new DrizzleUnitOfWork<UpsertValuationRepositories>(
        container.db,
        (tx) => {
          const valRepo = new DrizzleValuationRepository(tx);
          const vehRepo = new DrizzleVehicleRepository(tx);

          return {
            valuations: valRepo,
            vehicles: {
              findById: (uid, id) => vehRepo.findById(uid, id),
              update: async () => {
                throw new Error("Fallo al actualizar vehículo");
              },
            },
          };
        },
      );

      const useCase = new UpsertValuationUseCase(failingUow, clock);

      await expect(
        useCase.execute(USER_ID, vehicle.id, "2026-11", {
          totalValueCents: 199_000,
          infoUnits: "19.9",
          infoUnitPriceCents: 10_000,
        }),
      ).rejects.toThrow("Fallo al actualizar vehículo");

      const persistedVal =
        await container.repositories.valuations.findByVehicleAndMonth(
          USER_ID,
          vehicle.id,
          "2026-11",
        );
      expect(persistedVal).toMatchObject({
        id: original.id,
        totalValueCents: 120_000,
        infoUnits: "12",
        infoUnitPriceCents: 10_000,
      });

      const persistedVehicle = await container.repositories.vehicles.findById(
        USER_ID,
        vehicle.id,
      );
      expect(persistedVehicle?.infoUnits).toBe("12");
    });
  });

  describe("DeleteValuationUseCase y aislamiento de repositorio", () => {
    it("elimina la valoración y las lecturas posteriores recuperan el mes previo o initialValueCents", async () => {
      const vehicle = await createSampleVehicle(USER_ID, {
        initialValueCents: 100_000,
        startMonth: "2026-09",
      });

      await container.useCases.valuations.upsert.execute(
        USER_ID,
        vehicle.id,
        "2026-10",
        { totalValueCents: 110_000 },
      );
      await container.useCases.valuations.upsert.execute(
        USER_ID,
        vehicle.id,
        "2026-11",
        { totalValueCents: 130_000 },
      );

      expect(
        await container.repositories.vehicles.getCurrentValueCents(
          USER_ID,
          vehicle.id,
        ),
      ).toBe(130_000);

      await container.useCases.valuations.remove.execute(
        USER_ID,
        vehicle.id,
        "2026-11",
      );

      expect(
        await container.repositories.valuations.findByVehicleAndMonth(
          USER_ID,
          vehicle.id,
          "2026-11",
        ),
      ).toBeNull();
      expect(
        await container.repositories.vehicles.getCurrentValueCents(
          USER_ID,
          vehicle.id,
        ),
      ).toBe(110_000);

      await container.useCases.valuations.remove.execute(
        USER_ID,
        vehicle.id,
        "2026-10",
      );

      expect(
        await container.repositories.vehicles.getCurrentValueCents(
          USER_ID,
          vehicle.id,
        ),
      ).toBe(100_000);
    });

    it("lanza NotFoundError si el vehículo o la valoración no existen o pertenecen a otro userId, y ValidationError si yearMonth es inválido", async () => {
      const vehicle = await createSampleVehicle(USER_ID);
      await container.useCases.valuations.upsert.execute(
        USER_ID,
        vehicle.id,
        "2026-11",
        { totalValueCents: 120_000 },
      );

      // Otro usuario no puede ver ni borrar
      expect(
        await container.repositories.valuations.findAll(OTHER_USER_ID),
      ).toHaveLength(0);
      expect(
        await container.repositories.valuations.findAll(USER_ID),
      ).toHaveLength(1);

      await expect(
        container.useCases.valuations.remove.execute(
          OTHER_USER_ID,
          vehicle.id,
          "2026-11",
        ),
      ).rejects.toThrow(NotFoundError);

      await expect(
        container.useCases.valuations.remove.execute(
          USER_ID,
          "99999999-9999-4999-8999-999999999999",
          "2026-11",
        ),
      ).rejects.toThrow(NotFoundError);

      await expect(
        container.useCases.valuations.remove.execute(
          USER_ID,
          vehicle.id,
          "2026-10",
        ),
      ).rejects.toThrow(NotFoundError);

      await expect(
        container.useCases.valuations.remove.execute(
          USER_ID,
          vehicle.id,
          "2026-99",
        ),
      ).rejects.toThrow(ValidationError);

      // La valoración original sigue intacta tras el intento ajeno
      expect(
        await container.repositories.valuations.findByVehicleAndMonth(
          USER_ID,
          vehicle.id,
          "2026-11",
        ),
      ).not.toBeNull();
    });

    it("rechaza con ConflictError eliminar valoraciones de un vehículo archivado (mantiene valoración 0,00 €)", async () => {
      const vehicle = await createSampleVehicle(USER_ID, {
        initialValueCents: 100_000,
        startMonth: "2026-09",
      });
      await container.useCases.valuations.upsert.execute(
        USER_ID,
        vehicle.id,
        "2026-10",
        { totalValueCents: 0 },
      );
      await container.useCases.vehicles.archive.execute(USER_ID, vehicle.id);

      await expect(
        container.useCases.valuations.remove.execute(
          USER_ID,
          vehicle.id,
          "2026-10",
        ),
      ).rejects.toThrow(ConflictError);

      expect(
        await container.repositories.valuations.findByVehicleAndMonth(
          USER_ID,
          vehicle.id,
          "2026-10",
        ),
      ).not.toBeNull();
      expect(
        await container.repositories.vehicles.getCurrentValueCents(
          USER_ID,
          vehicle.id,
        ),
      ).toBe(0);
    });

    it("al borrar la valoración más reciente resincroniza info en vehicles con la valoración previa (o limpia a null si no quedan) y no toca vehicles si se borra un mes antiguo", async () => {
      const vehicle = await createSampleVehicle(USER_ID, {
        initialValueCents: 100_000,
        startMonth: "2026-09",
      });

      clock.setIso("2026-09-30T10:00:00.000Z");
      await container.useCases.valuations.upsert.execute(
        USER_ID,
        vehicle.id,
        "2026-09",
        {
          totalValueCents: 105_000,
          infoUnits: "10.5",
          infoUnitPriceCents: 10_000,
        },
      );

      clock.setIso("2026-10-31T10:00:00.000Z");
      await container.useCases.valuations.upsert.execute(
        USER_ID,
        vehicle.id,
        "2026-10",
        {
          totalValueCents: 112_000,
          infoUnits: "11.2",
          infoUnitPriceCents: 10_000,
        },
      );

      clock.setIso("2026-11-30T10:00:00.000Z");
      await container.useCases.valuations.upsert.execute(
        USER_ID,
        vehicle.id,
        "2026-11",
        {
          totalValueCents: 120_000,
          infoUnits: "12",
          infoUnitPriceCents: 10_000,
        },
      );

      // Borrar un mes antiguo (2026-09) NO sobrescribe la info actual de 2026-11
      clock.setIso("2026-12-01T10:00:00.000Z");
      await container.useCases.valuations.remove.execute(
        USER_ID,
        vehicle.id,
        "2026-09",
      );
      let persistedVehicle = await container.repositories.vehicles.findById(
        USER_ID,
        vehicle.id,
      );
      expect(persistedVehicle).toMatchObject({
        infoUnits: "12",
        infoUnitPriceCents: 10_000,
        infoUpdatedAt: "2026-11-30T10:00:00.000Z",
      });

      // Borrar la valoración más reciente (2026-11) resincroniza con 2026-10
      clock.setIso("2026-12-02T10:00:00.000Z");
      await container.useCases.valuations.remove.execute(
        USER_ID,
        vehicle.id,
        "2026-11",
      );
      persistedVehicle = await container.repositories.vehicles.findById(
        USER_ID,
        vehicle.id,
      );
      expect(persistedVehicle).toMatchObject({
        infoUnits: "11.2",
        infoUnitPriceCents: 10_000,
        infoUpdatedAt: "2026-12-02T10:00:00.000Z",
      });

      // Borrar la última valoración restante (2026-10) limpia info a null
      clock.setIso("2026-12-03T10:00:00.000Z");
      await container.useCases.valuations.remove.execute(
        USER_ID,
        vehicle.id,
        "2026-10",
      );
      persistedVehicle = await container.repositories.vehicles.findById(
        USER_ID,
        vehicle.id,
      );
      expect(persistedVehicle?.infoUnits).toBeNull();
      expect(persistedVehicle?.infoUnitPriceCents).toBeNull();
      expect(persistedVehicle?.infoUpdatedAt).toBeNull();
    });

    it("ROLLBACK REAL en DeleteValuationUseCase: si falla vehicles.update al resincronizar, conserva la valoración eliminada", async () => {
      const vehicle = await createSampleVehicle(USER_ID, {
        initialValueCents: 100_000,
        startMonth: "2026-09",
      });

      await container.useCases.valuations.upsert.execute(
        USER_ID,
        vehicle.id,
        "2026-11",
        {
          totalValueCents: 130_000,
          infoUnits: "13",
          infoUnitPriceCents: 10_000,
        },
      );

      const failingUow = new DrizzleUnitOfWork<DeleteValuationRepositories>(
        container.db,
        (tx) => {
          const valRepo = new DrizzleValuationRepository(tx);
          const vehRepo = new DrizzleVehicleRepository(tx);
          return {
            valuations: valRepo,
            vehicles: {
              findById: (uid, id) => vehRepo.findById(uid, id),
              update: async () => {
                throw new Error("Fallo controlado al resincronizar tras borrar");
              },
            },
          };
        },
      );

      const useCase = new DeleteValuationUseCase(failingUow, clock);

      await expect(
        useCase.execute(USER_ID, vehicle.id, "2026-11"),
      ).rejects.toThrow("Fallo controlado al resincronizar tras borrar");

      expect(
        await container.repositories.valuations.findByVehicleAndMonth(
          USER_ID,
          vehicle.id,
          "2026-11",
        ),
      ).not.toBeNull();
    });
  });
});
