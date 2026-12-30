import { ValidationError } from "@/domain/errors/DomainError";
import { MAX_SAFE_CENTS } from "@/shared/contracts/common.contract";
import {
  RETIREMENT_IRPF_MAX_BPS,
  RETIREMENT_IRPF_MIN_BPS,
  type ConvertRetirementPensionInput,
  type ConvertRetirementPensionResponseDto,
} from "@/shared/contracts/retirement.contract";
import { normalizeZero } from "@/shared/formatters";
import { BPS_SCALE_BIGINT, roundHalfAwayFromZero } from "./retirement-math";

const ANNUAL_PAYMENTS_14 = 14n;
const ANNUAL_PAYMENTS_12 = 12n;
const MAX_GROSS_MONTHLY_14_CENTS = Math.floor(MAX_SAFE_CENTS / 14);

export class PensionConverter {
  static convert(
    input: ConvertRetirementPensionInput,
  ): ConvertRetirementPensionResponseDto {
    const { grossMonthly14PaymentsCents, estimatedIrpfBps } = input;

    if (
      !Number.isSafeInteger(grossMonthly14PaymentsCents) ||
      grossMonthly14PaymentsCents < 1 ||
      grossMonthly14PaymentsCents > MAX_GROSS_MONTHLY_14_CENTS
    ) {
      throw new ValidationError(
        "La pensión bruta mensual en 14 pagas debe ser un entero positivo dentro del rango seguro permitido.",
        {
          field: "grossMonthly14PaymentsCents",
          value: grossMonthly14PaymentsCents,
        },
      );
    }

    if (
      !Number.isSafeInteger(estimatedIrpfBps) ||
      estimatedIrpfBps < RETIREMENT_IRPF_MIN_BPS ||
      estimatedIrpfBps > RETIREMENT_IRPF_MAX_BPS
    ) {
      throw new ValidationError(
        `El IRPF estimado debe estar entre ${RETIREMENT_IRPF_MIN_BPS} y ${RETIREMENT_IRPF_MAX_BPS} bps.`,
        {
          field: "estimatedIrpfBps",
          value: estimatedIrpfBps,
        },
      );
    }

    const grossAnnualBigInt =
      BigInt(grossMonthly14PaymentsCents) * ANNUAL_PAYMENTS_14;
    const netAnnualBigInt = roundHalfAwayFromZero(
      grossAnnualBigInt * (BPS_SCALE_BIGINT - BigInt(estimatedIrpfBps)),
      BPS_SCALE_BIGINT,
    );
    const netMonthly12BigInt = roundHalfAwayFromZero(
      netAnnualBigInt,
      ANNUAL_PAYMENTS_12,
    );

    return {
      grossAnnualCents: normalizeZero(Number(grossAnnualBigInt)),
      netAnnualCents: normalizeZero(Number(netAnnualBigInt)),
      netMonthly12PaymentsCents: normalizeZero(Number(netMonthly12BigInt)),
    };
  }
}
