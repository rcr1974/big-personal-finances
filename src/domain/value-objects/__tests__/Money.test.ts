import { describe, expect, it } from "vitest";
import { ValidationError } from "@/domain/errors/DomainError";
import { Money } from "@/domain/value-objects/Money";

describe("Money (Value Object)", () => {
  it("acepta enteros seguros positivos, cero y negativos y normaliza -0 a 0", () => {
    expect(Money.fromCents(125_050).cents).toBe(125_050);
    expect(Money.fromCents(0).cents).toBe(0);
    expect(Money.zero().cents).toBe(0);
    expect(Money.fromCents(-4_599).cents).toBe(-4_599);
    expect(Object.is(Money.fromCents(-0).cents, 0)).toBe(true);
  });

  it("rechaza decimales, NaN, Infinity y enteros fuera de rango seguro con ValidationError", () => {
    expect(() => Money.fromCents(12.5)).toThrow(ValidationError);
    expect(() => Money.fromCents(Number.NaN)).toThrow(ValidationError);
    expect(() => Money.fromCents(Number.POSITIVE_INFINITY)).toThrow(
      ValidationError,
    );
    expect(() => Money.fromCents(Number.NEGATIVE_INFINITY)).toThrow(
      ValidationError,
    );
    expect(() => Money.fromCents(Number.MAX_SAFE_INTEGER + 1)).toThrow(
      ValidationError,
    );
  });

  it("ejecuta operaciones aritméticas puras, inmutables y exactas", () => {
    const a = Money.fromCents(10_050);
    const b = Money.fromCents(2_525);

    const sum = a.add(b);
    const diff = a.subtract(b);
    const negated = a.negate();
    const zeroNegated = Money.zero().negate();

    expect(sum.cents).toBe(12_575);
    expect(diff.cents).toBe(7_525);
    expect(negated.cents).toBe(-10_050);
    expect(Object.is(zeroNegated.cents, 0)).toBe(true);
    expect(negated.abs().cents).toBe(10_050);
    expect(a.abs().cents).toBe(10_050);

    // Inmutabilidad
    expect(a.cents).toBe(10_050);
    expect(b.cents).toBe(2_525);
  });

  it("evalúa signos, igualdad y ordenación correctamente", () => {
    const negative = Money.fromCents(-100);
    const zero = Money.zero();
    const positive = Money.fromCents(100);

    expect(negative.isNegative()).toBe(true);
    expect(negative.isZero()).toBe(false);
    expect(negative.isPositive()).toBe(false);

    expect(zero.isZero()).toBe(true);
    expect(zero.isPositive()).toBe(false);
    expect(zero.isNegative()).toBe(false);

    expect(positive.isPositive()).toBe(true);
    expect(positive.isZero()).toBe(false);
    expect(positive.isNegative()).toBe(false);

    expect(positive.equals(Money.fromCents(100))).toBe(true);
    expect(positive.equals(negative)).toBe(false);

    expect(negative.compareTo(zero)).toBe(-1);
    expect(zero.compareTo(Money.fromCents(0))).toBe(0);
    expect(positive.compareTo(zero)).toBe(1);
  });

  it("calcula ratioTo de forma segura y devuelve null cuando el denominador es cero", () => {
    const gain = Money.fromCents(25_000);
    const base = Money.fromCents(100_000);
    const loss = Money.fromCents(-12_500);

    expect(gain.ratioTo(base)).toBe(0.25);
    expect(loss.ratioTo(base)).toBe(-0.125);
    expect(Object.is(Money.zero().ratioTo(Money.fromCents(-100)), 0)).toBe(
      true,
    );
    expect(gain.ratioTo(Money.zero())).toBeNull();
    expect(Money.zero().ratioTo(Money.zero())).toBeNull();
  });

  it("lanza ValidationError si una suma o resta desborda MAX_SAFE_INTEGER", () => {
    const max = Money.fromCents(Number.MAX_SAFE_INTEGER);
    expect(() => max.add(Money.fromCents(1))).toThrow(ValidationError);
  });
});
