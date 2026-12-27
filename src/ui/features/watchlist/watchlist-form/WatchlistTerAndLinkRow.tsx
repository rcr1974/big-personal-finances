import {
  type Control,
  Controller,
  type FieldErrors,
  type UseFormRegister,
} from "react-hook-form";
import type { VehicleDto } from "@/shared/contracts/vehicles.contract";
import { Input } from "@/ui/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/components/ui/select";
import {
  NO_SELECTION,
  type WatchlistFormValues,
} from "@/ui/features/watchlist/watchlist-form/watchlist-form.schema";

export interface WatchlistTerAndLinkRowProps {
  readonly register: UseFormRegister<WatchlistFormValues>;
  readonly control: Control<WatchlistFormValues>;
  readonly errors: FieldErrors<WatchlistFormValues>;
  readonly isIndexType: boolean;
  readonly vehicles: readonly VehicleDto[];
}

export function WatchlistTerAndLinkRow({
  register,
  control,
  errors,
  isIndexType,
  vehicles,
}: WatchlistTerAndLinkRowProps) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <div className="space-y-1.5">
        <label
          htmlFor="watchlist-ter"
          className="block text-[13px] font-medium text-ink-primary"
        >
          TER anual (%)
        </label>
        <div className="relative">
          <Input
            id="watchlist-ter"
            type="text"
            inputMode="decimal"
            placeholder="Ej. 0,12"
            aria-invalid={errors.terInput !== undefined ? "true" : undefined}
            aria-describedby={
              errors.terInput !== undefined ? "watchlist-ter-error" : undefined
            }
            className="pr-8 text-right tabular-nums"
            {...register("terInput")}
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-ink-muted"
          >
            %
          </span>
        </div>
        {errors.terInput?.message !== undefined && (
          <p
            id="watchlist-ter-error"
            role="alert"
            className="text-xs text-negative"
          >
            {errors.terInput.message}
          </p>
        )}
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="watchlist-linked-vehicle"
          className="block text-[13px] font-medium text-ink-primary"
        >
          Vínculo informativo con Cartera
        </label>
        <Controller
          name="linkedVehicleId"
          control={control}
          render={({ field }) => (
            <Select
              value={field.value}
              onValueChange={field.onChange}
              disabled={isIndexType}
            >
              <SelectTrigger
                id="watchlist-linked-vehicle"
                className="min-w-0 [&>span]:truncate"
              >
                <SelectValue placeholder="Sin vincular (solo seguimiento)" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NO_SELECTION}>
                  Sin vincular (solo seguimiento)
                </SelectItem>
                {vehicles.map((vehicle) => (
                  <SelectItem key={vehicle.id} value={vehicle.id}>
                    {vehicle.name} · {vehicle.institution}
                    {vehicle.archivedAt !== null ? " (Archivado)" : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        />
      </div>
    </div>
  );
}
