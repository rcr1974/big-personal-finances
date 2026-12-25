import type { BackupFileV1Dto } from "@/shared/contracts/backup.contract";
import {
  validateMoneyField,
  validateNonBlankText,
  validateYearMonthField,
} from "./field-validators";

type BackupAccount = BackupFileV1Dto["data"]["accounts"][number];
type BackupMonthlyFlow = BackupFileV1Dto["data"]["monthlyFlows"][number];

export function validateAccounts(
  errors: string[],
  accounts: readonly BackupAccount[],
): Set<string> {
  const accountIds = new Set<string>();

  for (const account of accounts) {
    if (accountIds.has(account.id)) {
      errors.push(`Cuenta duplicada con id "${account.id}".`);
    } else {
      accountIds.add(account.id);
    }

    validateNonBlankText(errors, `Cuenta "${account.id}" (name)`, account.name);
    validateNonBlankText(
      errors,
      `Cuenta "${account.id}" (institution)`,
      account.institution,
    );
    validateMoneyField(
      errors,
      `Cuenta "${account.id}" (initialBalanceCents)`,
      account.initialBalanceCents,
      "any",
    );
    validateYearMonthField(
      errors,
      `Cuenta "${account.id}" (startMonth)`,
      account.startMonth,
    );
  }

  return accountIds;
}

export function validateMonthlyFlows(
  errors: string[],
  monthlyFlows: readonly BackupMonthlyFlow[],
  accountIds: ReadonlySet<string>,
): void {
  const flowIds = new Set<string>();
  const flowCompositeKeys = new Set<string>();

  for (const flow of monthlyFlows) {
    if (flowIds.has(flow.id)) {
      errors.push(`Flujo mensual duplicado con id "${flow.id}".`);
    } else {
      flowIds.add(flow.id);
    }

    const compositeKey = `${flow.accountId}::${flow.yearMonth}`;
    if (flowCompositeKeys.has(compositeKey)) {
      errors.push(
        `Flujo mensual duplicado para la cuenta "${flow.accountId}" en el mes "${flow.yearMonth}".`,
      );
    } else {
      flowCompositeKeys.add(compositeKey);
    }

    if (!accountIds.has(flow.accountId)) {
      errors.push(
        `Flujo mensual "${flow.id}" referencia una cuenta inexistente ("${flow.accountId}").`,
      );
    }

    validateYearMonthField(
      errors,
      `Flujo mensual "${flow.id}" (yearMonth)`,
      flow.yearMonth,
    );
    validateMoneyField(
      errors,
      `Flujo mensual "${flow.id}" (incomeCents)`,
      flow.incomeCents,
      "non_negative",
    );
    validateMoneyField(
      errors,
      `Flujo mensual "${flow.id}" (expenseCents)`,
      flow.expenseCents,
      "non_negative",
    );
    validateMoneyField(
      errors,
      `Flujo mensual "${flow.id}" (adjustmentCents)`,
      flow.adjustmentCents,
      "any",
    );
  }
}
