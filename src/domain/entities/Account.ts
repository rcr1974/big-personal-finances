import {
  normalizeOptionalBucketKey,
  normalizeOptionalKidRiskLevel,
} from "@/domain/entities/BucketTarget";
import {
  ValidationError,
  ZeroBalanceRequiredError,
} from "@/domain/errors/DomainError";
import { Money } from "@/domain/value-objects/Money";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import {
  AccountTypeSchema,
  type AccountType,
  type PatrimonialBucket,
} from "@/shared/contracts/enums.contract";

const MAX_ACCOUNT_TEXT_LENGTH = 80;

export interface Account {
  readonly id: string;
  readonly userId: string;
  readonly name: string;
  readonly institution: string;
  readonly type: AccountType;
  readonly initialBalanceCents: number;
  readonly startMonth: string;
  readonly bucketKey: PatrimonialBucket | null;
  readonly kidRiskLevel: number | null;
  readonly archivedAt: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface CreateAccountParams {
  readonly id: string;
  readonly userId: string;
  readonly name: string;
  readonly institution: string;
  readonly type: AccountType;
  readonly initialBalanceCents: number;
  readonly startMonth: string;
  readonly bucketKey?: PatrimonialBucket | null | undefined;
  readonly kidRiskLevel?: number | null | undefined;
  readonly nowIso: string;
}

export interface UpdateAccountChanges {
  readonly name?: string | undefined;
  readonly institution?: string | undefined;
  readonly type?: AccountType | undefined;
  readonly initialBalanceCents?: number | undefined;
  readonly startMonth?: string | undefined;
  readonly bucketKey?: PatrimonialBucket | null | undefined;
  readonly kidRiskLevel?: number | null | undefined;
}

function normalizeRequiredText(
  raw: string,
  field: "name" | "institution",
  emptyMessage: string,
): string {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    throw new ValidationError(emptyMessage, { field });
  }
  if (trimmed.length > MAX_ACCOUNT_TEXT_LENGTH) {
    throw new ValidationError(
      `Máximo ${MAX_ACCOUNT_TEXT_LENGTH} caracteres.`,
      { field, maxLength: MAX_ACCOUNT_TEXT_LENGTH },
    );
  }
  return trimmed;
}

function validateAccountType(type: AccountType): AccountType {
  const parsed = AccountTypeSchema.safeParse(type);
  if (!parsed.success) {
    throw new ValidationError("Tipo de cuenta no válido.", {
      field: "type",
      value: type,
    });
  }
  return parsed.data;
}

export function createAccount(params: CreateAccountParams): Account {
  const name = normalizeRequiredText(
    params.name,
    "name",
    "El nombre es obligatorio.",
  );
  const institution = normalizeRequiredText(
    params.institution,
    "institution",
    "La entidad es obligatoria.",
  );
  const type = validateAccountType(params.type);
  const initialBalance = Money.fromCents(params.initialBalanceCents);
  const startMonth = YearMonth.parse(params.startMonth);
  const bucketKey = normalizeOptionalBucketKey(params.bucketKey);
  const kidRiskLevel = normalizeOptionalKidRiskLevel(params.kidRiskLevel);

  return {
    id: params.id,
    userId: params.userId,
    name,
    institution,
    type,
    initialBalanceCents: initialBalance.cents,
    startMonth: startMonth.toString(),
    bucketKey,
    kidRiskLevel,
    archivedAt: null,
    createdAt: params.nowIso,
    updatedAt: params.nowIso,
  };
}

export function updateAccount(
  account: Account,
  changes: UpdateAccountChanges,
  nowIso: string,
): Account {
  const hasAnyChange =
    changes.name !== undefined ||
    changes.institution !== undefined ||
    changes.type !== undefined ||
    changes.initialBalanceCents !== undefined ||
    changes.startMonth !== undefined ||
    changes.bucketKey !== undefined ||
    changes.kidRiskLevel !== undefined;

  if (!hasAnyChange) {
    throw new ValidationError(
      "Debe proporcionar al menos un campo para actualizar.",
    );
  }

  const name =
    changes.name !== undefined
      ? normalizeRequiredText(changes.name, "name", "El nombre es obligatorio.")
      : account.name;

  const institution =
    changes.institution !== undefined
      ? normalizeRequiredText(
          changes.institution,
          "institution",
          "La entidad es obligatoria.",
        )
      : account.institution;

  const type =
    changes.type !== undefined
      ? validateAccountType(changes.type)
      : account.type;

  const initialBalanceCents =
    changes.initialBalanceCents !== undefined
      ? Money.fromCents(changes.initialBalanceCents).cents
      : account.initialBalanceCents;

  const startMonth =
    changes.startMonth !== undefined
      ? YearMonth.parse(changes.startMonth).toString()
      : account.startMonth;

  const bucketKey =
    changes.bucketKey !== undefined
      ? normalizeOptionalBucketKey(changes.bucketKey)
      : account.bucketKey;

  const kidRiskLevel =
    changes.kidRiskLevel !== undefined
      ? normalizeOptionalKidRiskLevel(changes.kidRiskLevel)
      : account.kidRiskLevel;

  return {
    ...account,
    name,
    institution,
    type,
    initialBalanceCents,
    startMonth,
    bucketKey,
    kidRiskLevel,
    updatedAt: nowIso,
  };
}

export function archiveAccount(
  account: Account,
  currentBalance: Money,
  nowIso: string,
): Account {
  if (!currentBalance.isZero()) {
    throw new ZeroBalanceRequiredError(
      "No se puede archivar la cuenta porque su saldo actual debe ser 0,00 €.",
      { currentBalanceCents: currentBalance.cents },
    );
  }

  if (account.archivedAt !== null) {
    return account;
  }

  return {
    ...account,
    archivedAt: nowIso,
    updatedAt: nowIso,
  };
}

export function unarchiveAccount(account: Account, nowIso: string): Account {
  if (account.archivedAt === null) {
    return account;
  }

  return {
    ...account,
    archivedAt: null,
    updatedAt: nowIso,
  };
}
