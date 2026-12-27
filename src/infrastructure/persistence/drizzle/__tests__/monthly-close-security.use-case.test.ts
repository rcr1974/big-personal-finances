import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ConflictError, ValidationError } from "@/domain/errors/DomainError";
import { FakeClock } from "@/infrastructure/clock/__tests__/FakeClock";
import {
  createContainer,
  type AppContainer,
} from "@/infrastructure/di/container";

const USER_A = "user-a";

describe("Máquina de estados del Cierre Mensual — seguridad (SEC-12)", () => {
  let container: AppContainer;
  let clock: FakeClock;

  beforeEach(async () => {
    clock = new FakeClock("2026-06-15T10:00:00.000Z");
    container = await createContainer({
      databaseUrl: ":memory:",
      clock,
    });
  });

  afterEach(async () => {
    await container.close();
  });

  it("rechaza meses futuros en ExecuteMonthlyClose, CloseEmptyMonth, SaveMonthlyCloseDraft y PreviewMonthlyClose (ValidationError)", async () => {
    const account = await container.useCases.accounts.create.execute(USER_A, {
      name: "Cuenta",
      institution: "Banco",
      type: "checking",
      initialBalanceCents: 100_000,
      startMonth: "2026-01",
    });

    const futurePayload = {
      yearMonth: "2026-07",
      flows: [
        {
          accountId: account.id,
          incomeCents: 10_000,
          expenseCents: 0,
          adjustmentCents: 0,
        },
      ],
      valuations: [],
    };

    await expect(
      container.useCases.monthlyClose.preview.execute(USER_A, futurePayload),
    ).rejects.toBeInstanceOf(ValidationError);

    await expect(
      container.useCases.monthlyClose.saveDraft.execute(USER_A, futurePayload),
    ).rejects.toBeInstanceOf(ValidationError);

    await expect(
      container.useCases.monthlyClose.execute.execute(USER_A, futurePayload),
    ).rejects.toBeInstanceOf(ValidationError);

    await expect(
      container.useCases.monthlyClose.closeEmpty.execute(USER_A, {
        yearMonth: "2026-07",
      }),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it("rechaza re-cerrar un mes ya cerrado sin allowReclose: true (ConflictError) y permite actualizarlo cuando allowReclose es true", async () => {
    const account = await container.useCases.accounts.create.execute(USER_A, {
      name: "Cuenta",
      institution: "Banco",
      type: "checking",
      initialBalanceCents: 100_000,
      startMonth: "2026-01",
    });

    // Primer cierre de 2026-05 -> OK
    await container.useCases.monthlyClose.execute.execute(USER_A, {
      yearMonth: "2026-05",
      flows: [
        {
          accountId: account.id,
          incomeCents: 200_000,
          expenseCents: 50_000,
          adjustmentCents: 0,
        },
      ],
      valuations: [],
    });

    // Re-cierre silencioso sin allowReclose -> ConflictError
    await expect(
      container.useCases.monthlyClose.execute.execute(USER_A, {
        yearMonth: "2026-05",
        flows: [
          {
            accountId: account.id,
            incomeCents: 210_000,
            expenseCents: 50_000,
            adjustmentCents: 0,
          },
        ],
        valuations: [],
      }),
    ).rejects.toBeInstanceOf(ConflictError);

    // CloseEmptyMonth sobre mes ya cerrado sin allowReclose -> ConflictError
    await expect(
      container.useCases.monthlyClose.closeEmpty.execute(USER_A, {
        yearMonth: "2026-05",
      }),
    ).rejects.toBeInstanceOf(ConflictError);

    // Re-cierre explícito con allowReclose: true -> OK
    const reclosed = await container.useCases.monthlyClose.execute.execute(
      USER_A,
      {
        yearMonth: "2026-05",
        allowReclose: true,
        flows: [
          {
            accountId: account.id,
            incomeCents: 210_000,
            expenseCents: 50_000,
            adjustmentCents: 0,
          },
        ],
        valuations: [],
      },
    );
    expect(reclosed.yearMonth).toBe("2026-05");
    expect(reclosed.summary.after.liquidityCents).toBe(260_000);
  });
});
