import { ValidationError } from "@/domain/errors/DomainError";

export class Money {
  readonly cents: number;

  private constructor(cents: number) {
    this.cents = Object.is(cents, -0) ? 0 : cents;
    Object.freeze(this);
  }

  static fromCents(cents: number): Money {
    if (!Number.isSafeInteger(cents)) {
      throw new ValidationError(
        "El importe monetario debe ser un entero seguro en céntimos.",
        { cents },
      );
    }
    return new Money(cents);
  }

  static zero(): Money {
    return new Money(0);
  }

  add(other: Money): Money {
    return Money.fromCents(this.cents + other.cents);
  }

  subtract(other: Money): Money {
    return Money.fromCents(this.cents - other.cents);
  }

  negate(): Money {
    return Money.fromCents(-this.cents);
  }

  abs(): Money {
    return Money.fromCents(Math.abs(this.cents));
  }

  isZero(): boolean {
    return this.cents === 0;
  }

  isPositive(): boolean {
    return this.cents > 0;
  }

  isNegative(): boolean {
    return this.cents < 0;
  }

  equals(other: Money): boolean {
    return this.cents === other.cents;
  }

  compareTo(other: Money): -1 | 0 | 1 {
    if (this.cents < other.cents) {
      return -1;
    }
    if (this.cents > other.cents) {
      return 1;
    }
    return 0;
  }

  ratioTo(denominator: Money): number | null {
    if (denominator.isZero()) {
      return null;
    }
    const result = this.cents / denominator.cents;
    return Object.is(result, -0) ? 0 : result;
  }
}
