import { describe, expect, it } from "vitest";
import {
  archiveAccount,
  createAccount,
  unarchiveAccount,
  updateAccount,
} from "@/domain/entities/Account";
import {
  ValidationError,
  ZeroBalanceRequiredError,
} from "@/domain/errors/DomainError";
import { Money } from "@/domain/value-objects/Money";

describe("Account entity — factorías y reglas puras de dominio", () => {
  const NOW = "2026-03-01T10:00:00.000Z";
  const LATER = "2026-03-15T12:30:00.000Z";

  it("crea una cuenta válida normalizando espacios y validando Money y YearMonth", () => {
    const account = createAccount({
      id: "550e8400-e29b-41d4-a716-446655440000",
      userId: "user-1",
      name: "  Cuenta Corriente  ",
      institution: "  Openbank  ",
      type: "checking",
      initialBalanceCents: 50_000,
      startMonth: "2026-01",
      nowIso: NOW,
    });

    expect(account).toEqual({
      id: "550e8400-e29b-41d4-a716-446655440000",
      userId: "user-1",
      name: "Cuenta Corriente",
      institution: "Openbank",
      type: "checking",
      initialBalanceCents: 50_000,
      startMonth: "2026-01",
      bucketKey: null,
      kidRiskLevel: null,
      archivedAt: null,
      createdAt: NOW,
      updatedAt: NOW,
    });
  });

  it("permite asignar, actualizar y limpiar bucketKey y kidRiskLevel validando rango 0..7", () => {
    const account = createAccount({
      id: "550e8400-e29b-41d4-a716-446655440000",
      userId: "user-1",
      name: "Cuenta Remunerada",
      institution: "MyInvestor",
      type: "savings",
      initialBalanceCents: 100_000,
      startMonth: "2026-01",
      bucketKey: "safety_liquidity",
      kidRiskLevel: 0,
      nowIso: NOW,
    });

    expect(account.bucketKey).toBe("safety_liquidity");
    expect(account.kidRiskLevel).toBe(0);

    const updated = updateAccount(
      account,
      { bucketKey: "defensive_income", kidRiskLevel: 2 },
      LATER,
    );
    expect(updated.bucketKey).toBe("defensive_income");
    expect(updated.kidRiskLevel).toBe(2);
    expect(updated.updatedAt).toBe(LATER);

    const cleared = updateAccount(
      updated,
      { bucketKey: null, kidRiskLevel: null },
      "2026-03-20T10:00:00.000Z",
    );
    expect(cleared.bucketKey).toBeNull();
    expect(cleared.kidRiskLevel).toBeNull();

    expect(() =>
      createAccount({
        id: "550e8400-e29b-41d4-a716-446655440000",
        userId: "user-1",
        name: "Cuenta",
        institution: "Openbank",
        type: "checking",
        initialBalanceCents: 0,
        startMonth: "2026-01",
        kidRiskLevel: 8,
        nowIso: NOW,
      }),
    ).toThrow(ValidationError);

    expect(() =>
      updateAccount(account, { kidRiskLevel: -1 }, LATER),
    ).toThrow(ValidationError);

    expect(() =>
      updateAccount(account, { kidRiskLevel: 2.5 }, LATER),
    ).toThrow(ValidationError);
  });

  it("lanza ValidationError ante nombre vacío, >80 chars, startMonth inválido o importe decimal", () => {
    expect(() =>
      createAccount({
        id: "550e8400-e29b-41d4-a716-446655440000",
        userId: "user-1",
        name: "   ",
        institution: "Openbank",
        type: "checking",
        initialBalanceCents: 0,
        startMonth: "2026-01",
        nowIso: NOW,
      }),
    ).toThrow(ValidationError);

    expect(() =>
      createAccount({
        id: "550e8400-e29b-41d4-a716-446655440000",
        userId: "user-1",
        name: "a".repeat(81),
        institution: "Openbank",
        type: "checking",
        initialBalanceCents: 0,
        startMonth: "2026-01",
        nowIso: NOW,
      }),
    ).toThrow(ValidationError);

    expect(() =>
      createAccount({
        id: "550e8400-e29b-41d4-a716-446655440000",
        userId: "user-1",
        name: "Cuenta",
        institution: "Openbank",
        type: "checking",
        initialBalanceCents: 12.34,
        startMonth: "2026-01",
        nowIso: NOW,
      }),
    ).toThrow(ValidationError);

    expect(() =>
      createAccount({
        id: "550e8400-e29b-41d4-a716-446655440000",
        userId: "user-1",
        name: "Cuenta",
        institution: "Openbank",
        type: "checking",
        initialBalanceCents: 0,
        startMonth: "2026-13",
        nowIso: NOW,
      }),
    ).toThrow(ValidationError);
  });

  it("actualiza campos válidos y refresca updatedAt, rechazando actualizaciones vacías", () => {
    const base = createAccount({
      id: "550e8400-e29b-41d4-a716-446655440000",
      userId: "user-1",
      name: "Cuenta A",
      institution: "Banco A",
      type: "checking",
      initialBalanceCents: 10_000,
      startMonth: "2026-01",
      nowIso: NOW,
    });

    const updated = updateAccount(
      base,
      { name: "  Cuenta Renombrada  ", initialBalanceCents: 25_000 },
      LATER,
    );

    expect(updated.name).toBe("Cuenta Renombrada");
    expect(updated.institution).toBe("Banco A");
    expect(updated.initialBalanceCents).toBe(25_000);
    expect(updated.createdAt).toBe(NOW);
    expect(updated.updatedAt).toBe(LATER);

    expect(() => updateAccount(base, {}, LATER)).toThrow(ValidationError);
  });

  it("impone Zero-Balance Gate al archivar y es idempotente si ya estaba archivada", () => {
    const account = createAccount({
      id: "550e8400-e29b-41d4-a716-446655440000",
      userId: "user-1",
      name: "Cuenta",
      institution: "Banco",
      type: "cash",
      initialBalanceCents: 0,
      startMonth: "2026-01",
      nowIso: NOW,
    });

    try {
      archiveAccount(account, Money.fromCents(5_000), LATER);
      expect.unreachable("Debe lanzar ZeroBalanceRequiredError");
    } catch (error) {
      expect(error).toBeInstanceOf(ZeroBalanceRequiredError);
      expect((error as ZeroBalanceRequiredError).code).toBe(
        "ZERO_BALANCE_REQUIRED",
      );
      expect((error as ZeroBalanceRequiredError).details).toEqual({
        currentBalanceCents: 5_000,
      });
    }

    const archived = archiveAccount(account, Money.zero(), LATER);
    expect(archived.archivedAt).toBe(LATER);
    expect(archived.updatedAt).toBe(LATER);

    const archivedAgain = archiveAccount(
      archived,
      Money.zero(),
      "2026-04-01T00:00:00.000Z",
    );
    expect(archivedAgain).toEqual(archived);
  });

  it("desarchiva restableciendo archivedAt a null y es idempotente si ya está activa", () => {
    const active = createAccount({
      id: "550e8400-e29b-41d4-a716-446655440000",
      userId: "user-1",
      name: "Cuenta",
      institution: "Banco",
      type: "broker_cash",
      initialBalanceCents: 0,
      startMonth: "2026-01",
      nowIso: NOW,
    });

    const stillActive = unarchiveAccount(active, LATER);
    expect(stillActive).toEqual(active);

    const archived = archiveAccount(active, Money.zero(), LATER);
    const reactivated = unarchiveAccount(
      archived,
      "2026-04-01T00:00:00.000Z",
    );
    expect(reactivated.archivedAt).toBeNull();
    expect(reactivated.updatedAt).toBe("2026-04-01T00:00:00.000Z");
  });
});
