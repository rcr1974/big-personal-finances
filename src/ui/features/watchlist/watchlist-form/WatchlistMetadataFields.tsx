import type { ReactNode } from "react";
import {
  type Control,
  Controller,
  type FieldErrors,
  type UseFormRegister,
} from "react-hook-form";
import type { WatchlistInstrumentDto } from "@/shared/contracts/watchlist.contract";
import { Input } from "@/ui/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/components/ui/select";
import { Textarea } from "@/ui/components/ui/textarea";
import {
  NO_SELECTION,
  type WatchlistFormValues,
} from "@/ui/features/watchlist/watchlist-form/watchlist-form.schema";
import { WatchlistMarketProfileFields } from "@/ui/features/watchlist/watchlist-form/WatchlistMarketProfileFields";

export interface WatchlistMetadataFieldsProps {
  readonly register: UseFormRegister<WatchlistFormValues>;
  readonly control: Control<WatchlistFormValues>;
  readonly errors: FieldErrors<WatchlistFormValues>;
  readonly selectableBenchmarks: readonly WatchlistInstrumentDto[];
  readonly children: ReactNode;
}

export function WatchlistMetadataFields({
  register,
  control,
  errors,
  selectableBenchmarks,
  children,
}: WatchlistMetadataFieldsProps) {
  return (
    <>
      <WatchlistMarketProfileFields register={register} errors={errors} />

      <section className="space-y-4 border-t border-border pt-5">
        <h3 className="text-[13px] font-semibold text-ink-primary">
          Benchmark de referencia
        </h3>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="min-w-0 space-y-1.5">
            <label
              htmlFor="watchlist-benchmark-id"
              className="block text-[13px] font-medium text-ink-primary"
            >
              Índice de referencia
            </label>
            <Controller
              name="benchmarkInstrumentId"
              control={control}
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger
                    id="watchlist-benchmark-id"
                    className="min-w-0 [&>span]:truncate"
                  >
                    <SelectValue placeholder="Sin índice seleccionado" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NO_SELECTION}>
                      Sin índice seleccionado
                    </SelectItem>
                    {selectableBenchmarks.map((benchmark) => (
                      <SelectItem key={benchmark.id} value={benchmark.id}>
                        {benchmark.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="watchlist-benchmark-label"
              className="block text-[13px] font-medium text-ink-primary"
            >
              Benchmark alternativo (opcional)
            </label>
            <Input
              id="watchlist-benchmark-label"
              placeholder="Ej. MSCI World Small Cap Net EUR"
              maxLength={120}
              aria-invalid={
                errors.benchmarkLabel !== undefined ? "true" : undefined
              }
              {...register("benchmarkLabel")}
            />
            {errors.benchmarkLabel?.message !== undefined && (
              <p role="alert" className="text-xs text-negative">
                {errors.benchmarkLabel.message}
              </p>
            )}
          </div>
        </div>
      </section>

      <section className="space-y-4 border-t border-border pt-5">
        <h3 className="text-[13px] font-semibold text-ink-primary">
          Tesis, notas y etiquetas
        </h3>

        <div className="space-y-1.5">
          <label
            htmlFor="watchlist-description"
            className="block text-[13px] font-medium text-ink-primary"
          >
            Descripción
          </label>
          <Textarea
            id="watchlist-description"
            placeholder="Ej. Fondo indexado de acumulación que replica renta variable de países desarrollados."
            maxLength={2000}
            rows={3}
            aria-invalid={errors.description !== undefined ? "true" : undefined}
            {...register("description")}
          />
          {errors.description?.message !== undefined && (
            <p role="alert" className="text-xs text-negative">
              {errors.description.message}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="watchlist-notes"
            className="block text-[13px] font-medium text-ink-primary"
          >
            Notas personales
          </label>
          <Textarea
            id="watchlist-notes"
            placeholder="Ej. Candidato principal por bajas comisiones y excelente réplica frente al índice."
            maxLength={2000}
            rows={3}
            aria-invalid={errors.notes !== undefined ? "true" : undefined}
            {...register("notes")}
          />
          {errors.notes?.message !== undefined && (
            <p role="alert" className="text-xs text-negative">
              {errors.notes.message}
            </p>
          )}
        </div>

        {children}
      </section>
    </>
  );
}
