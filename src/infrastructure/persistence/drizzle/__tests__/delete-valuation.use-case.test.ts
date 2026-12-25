import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import {
  createContainer,
  type AppContainer,
} from "@/infrastructure/di/container";
import {
  DeleteValuationUseCase,
  type DeleteValuationRepositories,
} from "@/application/use-cases/valuations/DeleteValuation";
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from "@/domain/errors/DomainError";
import { DrizzleValuationRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleValuationRepository";
import { DrizzleVehicleRepository } from "@/infrastructure/persistence/drizzle/repositories/DrizzleVehicleRepository";
import { DrizzleUnitOfWork } from "@/infrastructure/persistence/drizzle/unit-of-work";

const USER_ID = "user-valuations-s12";
const OTHER_USER_ID = "other-user-s12";

describe("DeleteValuationUseCase sobre SQLite :memory:", () => {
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
