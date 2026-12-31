import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ConflictError } from "@/domain/errors/DomainError";
import { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import {
  createContainer,
  type AppContainer,
} from "@/infrastructure/di/container";
import {
  VEHICLE_DUPLICATE_ACTIVE_CODE,
  VEHICLE_DUPLICATE_ARCHIVED_CODE,
} from "@/shared/contracts/vehicles.contract";

const USER_A = "user-a";
const USER_B = "user-b";

async function expectConflictCode(
  promise: Promise<unknown>,
  expectedCode: string,
): Promise<ConflictError> {
  try {
    await promise;
  } catch (err) {
    expect(err).toBeInstanceOf(ConflictError);
    const conflict = err as ConflictError;
    expect(conflict.code).toBe(expectedCode);
    return conflict;
  }
  throw new Error(`Se esperaba ConflictError (${expectedCode}), pero resolvió.`);
}

describe("Validación de duplicados de Vehículos por ISIN y Ticker Yahoo", () => {
  let container: AppContainer;
  let clock: FakeClock;

  beforeEach(async () => {
    clock = new FakeClock("2026-03-01T10:00:00.000Z");
    container = await createContainer({
      databaseUrl: ":memory:",
      clock,
    });
  });

  afterEach(async () => {
    await container.close();
  });

  it("CreateVehicle bloquea si ya existe un vehículo activo con el mismo ISIN o ticker Yahoo (sin importar entidad ni mayúsculas/espacios)", async () => {
    await container.useCases.vehicles.create.execute(USER_A, {
      name: "Azvalor Internacional",
      isinOrTicker: "ES0112611001",
      yahooTicker: "0P000171H9.F",
      type: "fund",
      institution: "Azvalor",
      initialValueCents: 100_000,
      startMonth: "2026-01",
    });

    // Duplicado solo por ticker Yahoo en otra entidad y en minúsculas
    const tickerConflict = await expectConflictCode(
      container.useCases.vehicles.create.execute(USER_A, {
        name: "Azvalor Internacional Duplicado",
        yahooTicker: "  0p000171h9.f  ",
        type: "fund",
        institution: "MyInvestor",
        initialValueCents: 50_000,
        startMonth: "2026-02",
        allowArchivedDuplicate: true,
      }),
      VEHICLE_DUPLICATE_ACTIVE_CODE,
    );
    expect(tickerConflict.message).toContain("activo");
    expect(tickerConflict.message).toContain("0P000171H9.F");
    expect(tickerConflict.message).toContain("Azvalor Internacional");

    // Duplicado solo por ISIN en otra entidad
    const isinConflict = await expectConflictCode(
      container.useCases.vehicles.create.execute(USER_A, {
        name: "Azvalor Duplicado ISIN",
        isinOrTicker: " es0112611001 ",
        type: "fund",
        institution: "Renta 4",
        initialValueCents: 50_000,
        startMonth: "2026-02",
      }),
      VEHICLE_DUPLICATE_ACTIVE_CODE,
    );
    expect(isinConflict.message).toContain("activo");
    expect(isinConflict.message).toContain("ES0112611001");
    expect(isinConflict.message).toContain("Azvalor Internacional");

    // Duplicado por ambos identificadores en el mismo vehículo activo
    const bothConflict = await expectConflictCode(
      container.useCases.vehicles.create.execute(USER_A, {
        name: "Azvalor Ambos",
        isinOrTicker: "ES0112611001",
        yahooTicker: "0P000171H9.F",
        type: "fund",
        institution: "MyInvestor",
        initialValueCents: 50_000,
        startMonth: "2026-02",
      }),
      VEHICLE_DUPLICATE_ACTIVE_CODE,
    );
    expect(bothConflict.message).toContain("ES0112611001");
    expect(bothConflict.message).toContain("0P000171H9.F");

    // Otro usuario puede crear el mismo ISIN y ticker sin conflicto
    const otherUser = await container.useCases.vehicles.create.execute(USER_B, {
      name: "Azvalor Otro Usuario",
      isinOrTicker: "ES0112611001",
      yahooTicker: "0P000171H9.F",
      type: "fund",
      institution: "Azvalor",
      initialValueCents: 100_000,
      startMonth: "2026-01",
    });
    expect(otherUser.yahooTicker).toBe("0P000171H9.F");

    // Múltiples vehículos sin ISIN ni ticker Yahoo se permiten sin conflicto
    const noId1 = await container.useCases.vehicles.create.execute(USER_A, {
      name: "Plan Pensiones Sin Código 1",
      type: "pension_plan",
      institution: "Indexa",
      initialValueCents: 10_000,
      startMonth: "2026-01",
    });
    const noId2 = await container.useCases.vehicles.create.execute(USER_A, {
      name: "Plan Pensiones Sin Código 2",
      type: "pension_plan",
      institution: "MyInvestor",
      initialValueCents: 20_000,
      startMonth: "2026-01",
    });
    expect(noId1.id).not.toBe(noId2.id);
  });

  it("CreateVehicle avisa cuando el ISIN o ticker Yahoo solo existe en un vehículo archivado y permite continuar si se confirma", async () => {
    const original = await container.useCases.vehicles.create.execute(USER_A, {
      name: "Azvalor Internacional Antiguo",
      isinOrTicker: "ES0112611001",
      yahooTicker: "0P000171H9.F",
      type: "fund",
      institution: "Azvalor",
      initialValueCents: 0,
      startMonth: "2025-01",
    });
    await container.useCases.vehicles.archive.execute(USER_A, original.id);

    // Sin confirmar -> VEHICLE_DUPLICATE_ARCHIVED
    const archivedConflict = await expectConflictCode(
      container.useCases.vehicles.create.execute(USER_A, {
        name: "Azvalor Internacional Nuevo",
        yahooTicker: "0P000171H9.F",
        type: "fund",
        institution: "MyInvestor",
        initialValueCents: 100_000,
        startMonth: "2026-03",
      }),
      VEHICLE_DUPLICATE_ARCHIVED_CODE,
    );
    expect(archivedConflict.message).toContain("archivado");
    expect(archivedConflict.message).toContain("0P000171H9.F");
    expect(archivedConflict.message).toContain("Azvalor Internacional Antiguo");

    // Con confirmación explícita -> permite crear
    const created = await container.useCases.vehicles.create.execute(USER_A, {
      name: "Azvalor Internacional Nuevo",
      yahooTicker: "0P000171H9.F",
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 100_000,
      startMonth: "2026-03",
      allowArchivedDuplicate: true,
    });
    expect(created.yahooTicker).toBe("0P000171H9.F");

    // Si ahora intenta crear un tercero (ya hay uno activo), bloquea como activo incluso con allowArchivedDuplicate: true
    await expectConflictCode(
      container.useCases.vehicles.create.execute(USER_A, {
        name: "Azvalor Tercero",
        yahooTicker: "0P000171H9.F",
        type: "fund",
        institution: "Renta 4",
        initialValueCents: 50_000,
        startMonth: "2026-03",
        allowArchivedDuplicate: true,
      }),
      VEHICLE_DUPLICATE_ACTIVE_CODE,
    );
  });

  it("UpdateVehicle bloquea duplicado con otro activo, pide confirmación con archivado y permite editar otros campos propios", async () => {
    const activeA = await container.useCases.vehicles.create.execute(USER_A, {
      name: "Vanguard Global Stock",
      isinOrTicker: "IE00B03HD191",
      yahooTicker: "0P00000RQC.F",
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 200_000,
      startMonth: "2026-01",
    });

    const archivedB = await container.useCases.vehicles.create.execute(USER_A, {
      name: "Azvalor Archivado",
      isinOrTicker: "ES0112611001",
      yahooTicker: "0P000171H9.F",
      type: "fund",
      institution: "Azvalor",
      initialValueCents: 0,
      startMonth: "2025-01",
    });
    await container.useCases.vehicles.archive.execute(USER_A, archivedB.id);

    const editable = await container.useCases.vehicles.create.execute(USER_A, {
      name: "Fondo Editable",
      type: "fund",
      institution: "Renta 4",
      initialValueCents: 100_000,
      startMonth: "2026-02",
    });

    // Editar otros campos de activeA sin cambiar sus identificadores no da falso conflicto
    const renamed = await container.useCases.vehicles.update.execute(
      USER_A,
      activeA.id,
      { name: "Vanguard Global Stock Renombrado" },
    );
    expect(renamed.name).toBe("Vanguard Global Stock Renombrado");

    // Intentar poner el ticker Yahoo de activeA en editable -> VEHICLE_DUPLICATE_ACTIVE
    await expectConflictCode(
      container.useCases.vehicles.update.execute(USER_A, editable.id, {
        yahooTicker: "0p00000rqc.f",
      }),
      VEHICLE_DUPLICATE_ACTIVE_CODE,
    );

    // Intentar poner el ISIN de archivedB en editable sin confirmar -> VEHICLE_DUPLICATE_ARCHIVED
    await expectConflictCode(
      container.useCases.vehicles.update.execute(USER_A, editable.id, {
        isinOrTicker: "ES0112611001",
      }),
      VEHICLE_DUPLICATE_ARCHIVED_CODE,
    );

    // Con allowArchivedDuplicate: true -> permitido
    const updatedWithArchived =
      await container.useCases.vehicles.update.execute(USER_A, editable.id, {
        isinOrTicker: "ES0112611001",
        allowArchivedDuplicate: true,
      });
    expect(updatedWithArchived.isinOrTicker).toBe("ES0112611001");
  });

  it("UnarchiveVehicle impide reactivar un vehículo si ya existe otro activo con el mismo ISIN o ticker Yahoo", async () => {
    const archived = await container.useCases.vehicles.create.execute(USER_A, {
      name: "Azvalor Archivado",
      isinOrTicker: "ES0112611001",
      yahooTicker: "0P000171H9.F",
      type: "fund",
      institution: "Azvalor",
      initialValueCents: 0,
      startMonth: "2025-01",
    });
    await container.useCases.vehicles.archive.execute(USER_A, archived.id);

    // Creamos uno nuevo activo confirmando el duplicado archivado
    const active = await container.useCases.vehicles.create.execute(USER_A, {
      name: "Azvalor Activo",
      yahooTicker: "0P000171H9.F",
      type: "fund",
      institution: "MyInvestor",
      initialValueCents: 100_000,
      startMonth: "2026-03",
      allowArchivedDuplicate: true,
    });

    // Intentar reactivar el archivado mientras existe el activo -> bloqueado
    const conflict = await expectConflictCode(
      container.useCases.vehicles.unarchive.execute(USER_A, archived.id),
      VEHICLE_DUPLICATE_ACTIVE_CODE,
    );
    expect(conflict.message).toContain("activo");
    expect(conflict.message).toContain("Azvalor Activo");

    // Si limpiamos el ticker del activo y volvemos a intentar reactivar -> permitido
    await container.useCases.vehicles.update.execute(USER_A, active.id, {
      yahooTicker: null,
    });
    const reactivated = await container.useCases.vehicles.unarchive.execute(
      USER_A,
      archived.id,
    );
    expect(reactivated.archivedAt).toBeNull();
  });
});
