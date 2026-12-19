import type { CapitalTransaction } from "@/domain/entities/CapitalTransaction";
import { ValidationError } from "@/domain/errors/DomainError";
import { Money } from "@/domain/value-objects/Money";
import type { CloseAnomalyDto } from "@/shared/contracts/monthly-close.contract";
import { formatCentsToEur, formatRatioToPercent } from "@/shared/formatters";

export interface AnomalyDetectionConfig {
  readonly enabled: boolean;
  readonly thresholdPct: number;
}

export const DEFAULT_ANOMALY_CONFIG: AnomalyDetectionConfig = Object.freeze({
  enabled: true,
  thresholdPct: 25,
});

export interface AccountAnomalyInput {
  readonly accountId: string;
  readonly accountName: string;
  readonly openingBalanceCents: number;
  readonly closingBalanceCents: number;
}

export interface VehicleAnomalyInput {
  readonly vehicleId: string;
  readonly vehicleName: string;
  readonly previousValueCents: number;
  readonly netVehicleFlowsInMonthCents: number;
  readonly proposedValueCents: number;
}

export interface DetectAnomaliesInput {
  readonly config: AnomalyDetectionConfig;
  readonly accounts: readonly AccountAnomalyInput[];
  readonly vehicles: readonly VehicleAnomalyInput[];
}

function exceedsThresholdExact(
  absDiffCents: number,
  baselineCents: number,
  thresholdPct: number,
): boolean {
  return (
    BigInt(absDiffCents) * 100n >= BigInt(baselineCents) * BigInt(thresholdPct)
  );
}

export function calculateNetVehicleFlowsInMonthCents(
  vehicleId: string,
  transactions: readonly CapitalTransaction[],
  targetYearMonth: string,
): number {
  let net = Money.zero();

  for (const tx of transactions) {
    if (tx.yearMonth !== targetYearMonth) {
      continue;
    }
    const amount = Money.fromCents(tx.amountCents);
    if (
      (tx.type === "buy" || tx.type === "switch") &&
      tx.targetVehicleId === vehicleId
    ) {
      net = net.add(amount);
    }
    if (
      (tx.type === "sell" || tx.type === "switch") &&
      tx.sourceVehicleId === vehicleId
    ) {
      net = net.subtract(amount);
    }
  }

  return net.cents;
}

export class AnomalyDetector {
  static detect(input: DetectAnomaliesInput): CloseAnomalyDto[] {
    const { config, accounts, vehicles } = input;

    if (!config.enabled) {
      return [];
    }

    if (
      !Number.isSafeInteger(config.thresholdPct) ||
      config.thresholdPct <= 0
    ) {
      throw new ValidationError(
        "El umbral de detección de anomalías debe ser un entero positivo.",
        { thresholdPct: config.thresholdPct },
      );
    }

    const anomalies: CloseAnomalyDto[] = [];

    for (const account of accounts) {
      const opening = Money.fromCents(account.openingBalanceCents);
      if (!opening.isPositive()) {
        continue;
      }

      const closing = Money.fromCents(account.closingBalanceCents);
      const diff = closing.subtract(opening);
      const absDiff = diff.abs();

      if (
        !exceedsThresholdExact(absDiff.cents, opening.cents, config.thresholdPct)
      ) {
        continue;
      }

      const deviationRatio = diff.ratioTo(opening);
      if (deviationRatio === null) {
        continue;
      }

      const pctText = formatRatioToPercent(deviationRatio, { showSign: true });
      anomalies.push({
        code: "ACCOUNT_BALANCE_ANOMALY",
        entityId: account.accountId,
        entityName: account.accountName,
        baselineCents: opening.cents,
        proposedCents: closing.cents,
        deviationRatio,
        thresholdPct: config.thresholdPct,
        message: `La cuenta "${account.accountName}" varía un ${pctText} (de ${formatCentsToEur(opening.cents)} a ${formatCentsToEur(closing.cents)}). Revisa si hay una errata.`,
      });
    }

    for (const vehicle of vehicles) {
      const previous = Money.fromCents(vehicle.previousValueCents);
      const netFlows = Money.fromCents(vehicle.netVehicleFlowsInMonthCents);
      const expectedBaseline = previous.add(netFlows);

      if (!expectedBaseline.isPositive()) {
        continue;
      }

      const proposed = Money.fromCents(vehicle.proposedValueCents);
      const diff = proposed.subtract(expectedBaseline);
      const absDiff = diff.abs();

      if (
        !exceedsThresholdExact(
          absDiff.cents,
          expectedBaseline.cents,
          config.thresholdPct,
        )
      ) {
        continue;
      }

      const deviationRatio = diff.ratioTo(expectedBaseline);
      if (deviationRatio === null) {
        continue;
      }

      const pctText = formatRatioToPercent(deviationRatio, { showSign: true });
      anomalies.push({
        code: "VEHICLE_VALUATION_ANOMALY",
        entityId: vehicle.vehicleId,
        entityName: vehicle.vehicleName,
        baselineCents: expectedBaseline.cents,
        proposedCents: proposed.cents,
        deviationRatio,
        thresholdPct: config.thresholdPct,
        message: `La valoración de "${vehicle.vehicleName}" varía un ${pctText} respecto a la base esperada (${formatCentsToEur(expectedBaseline.cents)} → ${formatCentsToEur(proposed.cents)}). Revisa si hay una errata.`,
      });
    }

    return anomalies;
  }
}
