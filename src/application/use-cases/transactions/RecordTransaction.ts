import { toTransactionDto } from "@/application/use-cases/transactions/transaction-dto.mapper";
import { createCapitalTransaction } from "@/domain/entities/CapitalTransaction";
import { createValuation } from "@/domain/entities/Valuation";
import {
  liquidateAndArchiveVehicle,
  type Vehicle,
} from "@/domain/entities/Vehicle";
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from "@/domain/errors/DomainError";
import type { Clock } from "@/domain/ports/Clock";
import type {
  AccountRepository,
  CapitalTransactionRepository,
  ValuationRepository,
  VehicleRepository,
} from "@/domain/ports/repositories";
import type { UnitOfWork } from "@/domain/ports/UnitOfWork";
import { Money } from "@/domain/value-objects/Money";
import {
  RecordTransactionInputSchema,
  type RecordTransactionInput,
  type TransactionDto,
} from "@/shared/contracts/transactions.contract";

export interface RecordTransactionRepositories {
  readonly accounts: Pick<AccountRepository, "findById">;
  readonly vehicles: Pick<VehicleRepository, "findById" | "update">;
  readonly transactions: Pick<CapitalTransactionRepository, "save" | "findById">;
  readonly valuations: Pick<
    ValuationRepository,
    "upsert" | "findLatestByVehicle"
  >;
}

async function resolveActiveAccountName(params: {
  readonly accountRepo: RecordTransactionRepositories["accounts"];
  readonly userId: string;
  readonly accountId: string | null;
  readonly transactionYearMonth: string;
  readonly roleLabel: "origen" | "destino";
}): Promise<string | null> {
  const { accountRepo, userId, accountId, transactionYearMonth, roleLabel } =
    params;
  if (accountId === null) {
    return null;
  }
  const account = await accountRepo.findById(userId, accountId);
  if (account === null) {
    throw new NotFoundError(`Cuenta ${roleLabel} no encontrada.`, {
      accountId,
    });
  }
  if (account.archivedAt !== null) {
    throw new ConflictError(
      `La cuenta ${roleLabel} está archivada; debe reactivarse antes de registrar un movimiento.`,
      { accountId: account.id },
    );
  }
  if (transactionYearMonth < account.startMonth) {
    throw new ValidationError(
      `No se puede registrar un movimiento anterior al mes de inicio de la cuenta ${roleLabel}.`,
      {
        accountId: account.id,
        yearMonth: transactionYearMonth,
        startMonth: account.startMonth,
      },
    );
  }
  return account.name;
}

async function resolveActiveVehicle(params: {
  readonly vehicleRepo: RecordTransactionRepositories["vehicles"];
  readonly userId: string;
  readonly vehicleId: string | null;
  readonly transactionYearMonth: string;
  readonly roleLabel: "origen" | "destino";
}): Promise<Vehicle | null> {
  const { vehicleRepo, userId, vehicleId, transactionYearMonth, roleLabel } =
    params;
  if (vehicleId === null) {
    return null;
  }
  const vehicle = await vehicleRepo.findById(userId, vehicleId);
  if (vehicle === null) {
    throw new NotFoundError(`Vehículo ${roleLabel} no encontrado.`, {
      vehicleId,
    });
  }
  if (vehicle.archivedAt !== null) {
    throw new ConflictError(
      `El vehículo ${roleLabel} está archivado; debe reactivarse antes de registrar un movimiento.`,
      { vehicleId: vehicle.id },
    );
  }
  if (transactionYearMonth < vehicle.startMonth) {
    throw new ValidationError(
      `No se puede registrar un movimiento anterior al mes de inicio del vehículo ${roleLabel}.`,
      {
        vehicleId: vehicle.id,
        yearMonth: transactionYearMonth,
        startMonth: vehicle.startMonth,
      },
    );
  }
  return vehicle;
}

async function assertNoLaterValuationForLiquidation(
  valuationsRepo: RecordTransactionRepositories["valuations"],
  userId: string,
  sourceVehicleId: string,
  yearMonth: string,
): Promise<void> {
  const latestValuation = await valuationsRepo.findLatestByVehicle(
    userId,
    sourceVehicleId,
  );
  if (latestValuation !== null && latestValuation.yearMonth > yearMonth) {
    throw new ConflictError(
      "No se puede registrar una venta total con fecha anterior a una valoración ya existente del vehículo.",
      {
        vehicleId: sourceVehicleId,
        transactionYearMonth: yearMonth,
        latestValuationYearMonth: latestValuation.yearMonth,
      },
    );
  }
}

async function applyFullLiquidation(params: {
  readonly repos: RecordTransactionRepositories;
  readonly userId: string;
  readonly sourceVehicle: Vehicle;
  readonly yearMonth: string;
  readonly nowIso: string;
}): Promise<void> {
  const { repos, userId, sourceVehicle, yearMonth, nowIso } = params;
  const zeroValuation = createValuation({
    id: crypto.randomUUID(),
    userId,
    vehicleId: sourceVehicle.id,
    yearMonth,
    totalValueCents: Money.zero().cents,
    infoUnits: null,
    infoUnitPriceCents: null,
    nowIso,
  });
  await repos.valuations.upsert(userId, zeroValuation);

  const archivedVehicle = liquidateAndArchiveVehicle(sourceVehicle, nowIso);
  await repos.vehicles.update(userId, archivedVehicle);
}

export class RecordTransactionUseCase {
  private readonly unitOfWork: UnitOfWork<RecordTransactionRepositories>;
  private readonly clock: Clock;

  constructor(
    unitOfWork: UnitOfWork<RecordTransactionRepositories>,
    clock: Clock,
  ) {
    this.unitOfWork = unitOfWork;
    this.clock = clock;
  }

  async execute(
    userId: string,
    input: RecordTransactionInput,
  ): Promise<TransactionDto> {
    const parsed = RecordTransactionInputSchema.parse(input);
    const nowIso = this.clock.nowIso();

    const transaction = createCapitalTransaction({
      id: crypto.randomUUID(),
      userId,
      date: parsed.date,
      type: parsed.type,
      sourceAccountId: parsed.sourceAccountId,
      targetAccountId: parsed.targetAccountId,
      sourceVehicleId: parsed.sourceVehicleId,
      targetVehicleId: parsed.targetVehicleId,
      amountCents: parsed.amountCents,
      isFullLiquidation: parsed.isFullLiquidation,
      notes: parsed.notes,
      nowIso,
    });

    return this.unitOfWork.run(async (repos) => {
      const sourceAccountName = await resolveActiveAccountName({
        accountRepo: repos.accounts,
        userId,
        accountId: transaction.sourceAccountId,
        transactionYearMonth: transaction.yearMonth,
        roleLabel: "origen",
      });
      const targetAccountName = await resolveActiveAccountName({
        accountRepo: repos.accounts,
        userId,
        accountId: transaction.targetAccountId,
        transactionYearMonth: transaction.yearMonth,
        roleLabel: "destino",
      });
      const sourceVehicle = await resolveActiveVehicle({
        vehicleRepo: repos.vehicles,
        userId,
        vehicleId: transaction.sourceVehicleId,
        transactionYearMonth: transaction.yearMonth,
        roleLabel: "origen",
      });
      const targetVehicle = await resolveActiveVehicle({
        vehicleRepo: repos.vehicles,
        userId,
        vehicleId: transaction.targetVehicleId,
        transactionYearMonth: transaction.yearMonth,
        roleLabel: "destino",
      });

      const isFullSell =
        transaction.type === "sell" &&
        transaction.isFullLiquidation &&
        sourceVehicle !== null;

      if (isFullSell) {
        await assertNoLaterValuationForLiquidation(
          repos.valuations,
          userId,
          sourceVehicle.id,
          transaction.yearMonth,
        );
      }

      await repos.transactions.save(userId, transaction);

      if (isFullSell) {
        await applyFullLiquidation({
          repos,
          userId,
          sourceVehicle,
          yearMonth: transaction.yearMonth,
          nowIso,
        });
      }

      return toTransactionDto(transaction, {
        sourceAccountName,
        targetAccountName,
        sourceVehicleName: sourceVehicle?.name ?? null,
        targetVehicleName: targetVehicle?.name ?? null,
      });
    });
  }
}
