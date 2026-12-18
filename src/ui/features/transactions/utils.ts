import type { TransactionType } from "@/shared/contracts/enums.contract";
import type { TransactionDto } from "@/shared/contracts/transactions.contract";

export const TRANSACTION_TYPE_LABELS: Record<TransactionType, string> = {
  transfer: "Transferencia",
  buy: "Compra",
  sell: "Venta",
  switch: "Traspaso",
};

export const TRANSACTION_TYPE_OPTIONS: ReadonlyArray<{
  value: TransactionType;
  label: string;
}> = [
  { value: "transfer", label: "Transferencia" },
  { value: "buy", label: "Compra" },
  { value: "sell", label: "Venta" },
  { value: "switch", label: "Traspaso" },
];

export function formatIsoDateToEs(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (
    match === null ||
    match[1] === undefined ||
    match[2] === undefined ||
    match[3] === undefined
  ) {
    return isoDate;
  }
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.length > 0) {
    return error.message;
  }
  return fallback;
}

export function getTransactionSourceName(tx: TransactionDto): string {
  return tx.sourceAccountName ?? tx.sourceVehicleName ?? "—";
}

export function getTransactionTargetName(tx: TransactionDto): string {
  return tx.targetAccountName ?? tx.targetVehicleName ?? "—";
}
