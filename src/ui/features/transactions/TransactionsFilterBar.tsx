import { RotateCcw } from "lucide-react";
import type { AccountDto } from "@/shared/contracts/accounts.contract";
import {
  type TransactionType,
  TransactionTypeSchema,
} from "@/shared/contracts/enums.contract";
import type { VehicleDto } from "@/shared/contracts/vehicles.contract";
import { Button } from "@/ui/components/ui/button";
import { Input } from "@/ui/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/components/ui/select";
import { TRANSACTION_TYPE_OPTIONS } from "@/ui/features/transactions/utils";

const ALL_VALUE = "__all__";

export interface TransactionsFilterBarProps {
  fromDateInput: string;
  onFromDateChange: (value: string) => void;
  toDateInput: string;
  onToDateChange: (value: string) => void;
  selectedType: TransactionType | undefined;
  onTypeChange: (value: TransactionType | undefined) => void;
  selectedAccountId: string | undefined;
  onAccountChange: (value: string | undefined) => void;
  selectedVehicleId: string | undefined;
  onVehicleChange: (value: string | undefined) => void;
  accounts: readonly AccountDto[];
  vehicles: readonly VehicleDto[];
  hasActiveFilters: boolean;
  onClearFilters: () => void;
}

export function TransactionsFilterBar({
  fromDateInput,
  onFromDateChange,
  toDateInput,
  onToDateChange,
  selectedType,
  onTypeChange,
  selectedAccountId,
  onAccountChange,
  selectedVehicleId,
  onVehicleChange,
  accounts,
  vehicles,
  hasActiveFilters,
  onClearFilters,
}: TransactionsFilterBarProps) {
  return (
    <div className="flex flex-wrap items-end gap-3 rounded-card border border-border bg-surface p-4 shadow-card">
      <div className="w-full sm:w-40">
        <label
          htmlFor="filter-from-date"
          className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.04em] text-ink-muted"
        >
          Desde
        </label>
        <Input
          id="filter-from-date"
          type="date"
          aria-label="Fecha desde"
          value={fromDateInput}
          onChange={(event) => onFromDateChange(event.target.value)}
          className="tabular-nums"
        />
      </div>

      <div className="w-full sm:w-40">
        <label
          htmlFor="filter-to-date"
          className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.04em] text-ink-muted"
        >
          Hasta
        </label>
        <Input
          id="filter-to-date"
          type="date"
          aria-label="Fecha hasta"
          value={toDateInput}
          onChange={(event) => onToDateChange(event.target.value)}
          className="tabular-nums"
        />
      </div>

      <div className="w-full sm:w-48">
        <label
          htmlFor="filter-tx-type"
          className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.04em] text-ink-muted"
        >
          Tipo
        </label>
        <Select
          value={selectedType ?? ALL_VALUE}
          onValueChange={(value) => {
            if (value === ALL_VALUE) {
              onTypeChange(undefined);
              return;
            }
            const parsed = TransactionTypeSchema.safeParse(value);
            onTypeChange(parsed.success ? parsed.data : undefined);
          }}
        >
          <SelectTrigger
            id="filter-tx-type"
            aria-label="Filtrar por tipo de operación"
          >
            <SelectValue placeholder="Tipo de operación: Todos" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_VALUE}>Todos los tipos</SelectItem>
            {TRANSACTION_TYPE_OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="w-full sm:w-52">
        <label
          htmlFor="filter-tx-account"
          className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.04em] text-ink-muted"
        >
          Cuenta
        </label>
        <Select
          value={selectedAccountId ?? ALL_VALUE}
          onValueChange={(value) => {
            onAccountChange(value === ALL_VALUE ? undefined : value);
          }}
        >
          <SelectTrigger id="filter-tx-account" aria-label="Filtrar por cuenta">
            <SelectValue placeholder="Todas las cuentas" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_VALUE}>Todas las cuentas</SelectItem>
            {accounts.map((account) => (
              <SelectItem key={account.id} value={account.id}>
                {account.archivedAt !== null
                  ? `${account.name} (archivada)`
                  : account.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="w-full sm:w-52">
        <label
          htmlFor="filter-tx-vehicle"
          className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.04em] text-ink-muted"
        >
          Vehículo
        </label>
        <Select
          value={selectedVehicleId ?? ALL_VALUE}
          onValueChange={(value) => {
            onVehicleChange(value === ALL_VALUE ? undefined : value);
          }}
        >
          <SelectTrigger
            id="filter-tx-vehicle"
            aria-label="Filtrar por vehículo"
          >
            <SelectValue placeholder="Todos los vehículos" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_VALUE}>Todos los vehículos</SelectItem>
            {vehicles.map((vehicle) => (
              <SelectItem key={vehicle.id} value={vehicle.id}>
                {vehicle.archivedAt !== null
                  ? `${vehicle.name} (archivado)`
                  : vehicle.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {hasActiveFilters && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onClearFilters}
          className="h-9 text-ink-secondary"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Limpiar filtros
        </Button>
      )}
    </div>
  );
}
