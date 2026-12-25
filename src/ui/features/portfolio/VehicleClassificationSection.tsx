import { type Control, Controller, type FieldErrors } from "react-hook-form";
import type { PatrimonialBucket } from "@/shared/contracts/enums.contract";
import { PATRIMONIAL_BUCKET_OPTIONS } from "@/shared/formatters";
import { KidRiskSelector } from "@/ui/components/KidRiskSelector";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/components/ui/select";
import type { VehicleFormValues } from "@/ui/features/portfolio/vehicle-form.helpers";

const UNASSIGNED_BUCKET_VALUE = "__none__";

export interface VehicleClassificationSectionProps {
  control: Control<VehicleFormValues>;
  errors: FieldErrors<VehicleFormValues>;
  isSubmitting: boolean;
}

export function VehicleClassificationSection({
  control,
  errors,
  isSubmitting,
}: VehicleClassificationSectionProps) {
  return (
    <div className="space-y-4 rounded-card border border-border bg-surface-subtle/30 p-4">
      <div className="space-y-0.5">
        <p className="text-[13px] font-semibold text-ink-primary">
          Clasificación patrimonial (opcional)
        </p>
        <p className="text-xs text-ink-muted">
          Asocia este vehículo a un cubo y a su nivel de riesgo KID para el
          seguimiento en Cubos.
        </p>
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="vehicle-bucket"
          className="block text-[13px] font-medium text-ink-primary"
        >
          Cubo patrimonial
        </label>
        <Controller
          name="bucketKey"
          control={control}
          render={({ field }) => (
            <Select
              value={field.value ?? UNASSIGNED_BUCKET_VALUE}
              onValueChange={(val) => {
                field.onChange(
                  val === UNASSIGNED_BUCKET_VALUE
                    ? null
                    : (val as PatrimonialBucket),
                );
              }}
            >
              <SelectTrigger id="vehicle-bucket">
                <SelectValue placeholder="Sin asignar" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={UNASSIGNED_BUCKET_VALUE}>
                  Sin asignar
                </SelectItem>
                {PATRIMONIAL_BUCKET_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        />
      </div>

      <div className="space-y-1.5">
        <span className="block text-[13px] font-medium text-ink-primary">
          Nivel de riesgo KID (0–7)
        </span>
        <Controller
          name="kidRiskLevel"
          control={control}
          render={({ field }) => (
            <KidRiskSelector
              id="vehicle-kid-risk"
              value={field.value}
              onChange={field.onChange}
              showClearButton={true}
              disabled={isSubmitting}
              {...(errors.kidRiskLevel?.message !== undefined
                ? { error: errors.kidRiskLevel.message }
                : {})}
            />
          )}
        />
        <p className="text-xs text-ink-muted">
          0 = liquidez sin riesgo de mercado; 1–7 escala PRIIPs.
        </p>
      </div>
    </div>
  );
}
