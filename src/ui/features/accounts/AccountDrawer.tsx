import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import {
  type AccountDto,
  type CreateAccountInput,
  CreateAccountInputSchema,
} from "@/shared/contracts/accounts.contract";
import { KidRiskLevelSchema } from "@/shared/contracts/buckets.contract";
import {
  type PatrimonialBucket,
  PatrimonialBucketSchema,
} from "@/shared/contracts/enums.contract";
import { PATRIMONIAL_BUCKET_OPTIONS } from "@/shared/formatters";
import { DrawerShell } from "@/ui/components/DrawerShell";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { KidRiskSelector } from "@/ui/components/KidRiskSelector";
import { MoneyInput } from "@/ui/components/MoneyInput";
import { Button } from "@/ui/components/ui/button";
import { Input } from "@/ui/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/components/ui/select";
import {
  ACCOUNT_TYPE_OPTIONS,
  getCurrentYearMonth,
} from "@/ui/features/accounts/account-labels";

const UNASSIGNED_BUCKET_VALUE = "__none__";

const AccountFormSchema = CreateAccountInputSchema.extend({
  initialBalanceCents: z
    .number({
      error: (issue) =>
        issue.input === undefined
          ? "El saldo inicial es obligatorio"
          : "Introduce un importe válido",
    })
    .int("El importe debe ser un entero en céntimos"),
  bucketKey: PatrimonialBucketSchema.nullable(),
  kidRiskLevel: KidRiskLevelSchema.nullable(),
});

type AccountFormValues = z.infer<typeof AccountFormSchema>;

const FORM_ID = "account-drawer-form";

function getDefaultValues(account: AccountDto | null | undefined): AccountFormValues {
  if (account !== null && account !== undefined) {
    return {
      name: account.name,
      institution: account.institution,
      type: account.type,
      initialBalanceCents: account.initialBalanceCents,
      startMonth: account.startMonth,
      bucketKey: account.bucketKey,
      kidRiskLevel: account.kidRiskLevel,
    };
  }

  return {
    name: "",
    institution: "",
    type: "checking",
    initialBalanceCents: 0,
    startMonth: getCurrentYearMonth(),
    bucketKey: null,
    kidRiskLevel: null,
  };
}

export interface AccountDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  account?: AccountDto | null;
  onSubmit: (values: CreateAccountInput) => Promise<void> | void;
  isSubmitting?: boolean;
  submitError?: string | null;
}

export function AccountDrawer({
  open,
  onOpenChange,
  account = null,
  onSubmit,
  isSubmitting = false,
  submitError = null,
}: AccountDrawerProps) {
  const isEditing = account !== null;

  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<AccountFormValues>({
    resolver: zodResolver(AccountFormSchema),
    defaultValues: getDefaultValues(account),
  });

  useEffect(() => {
    if (open) {
      reset(getDefaultValues(account));
    }
  }, [open, account, reset]);

  function handleOpenChange(nextOpen: boolean) {
    if (isSubmitting && !nextOpen) {
      return;
    }
    onOpenChange(nextOpen);
  }

  async function handleFormSubmit(values: AccountFormValues) {
    await onSubmit(values);
  }

  return (
    <DrawerShell
      open={open}
      onOpenChange={handleOpenChange}
      title={isEditing ? "Editar cuenta" : "Nueva cuenta"}
      description={
        isEditing
          ? "Actualiza los datos de la cuenta bancaria o de efectivo."
          : "Añade una cuenta bancaria, remunerada o de efectivo a tu catálogo."
      }
      footer={
        <>
          <Button
            type="button"
            variant="secondary"
            disabled={isSubmitting}
            onClick={() => handleOpenChange(false)}
          >
            Cancelar
          </Button>
          <Button type="submit" form={FORM_ID} disabled={isSubmitting}>
            {isSubmitting
              ? "Guardando..."
              : isEditing
                ? "Guardar cambios"
                : "Crear cuenta"}
          </Button>
        </>
      }
    >
      <form
        id={FORM_ID}
        noValidate
        onSubmit={(event) => {
          void handleSubmit(handleFormSubmit)(event);
        }}
        className="space-y-5"
      >
        {submitError !== null && submitError.length > 0 && (
          <InlineBanner variant="error" message={submitError} />
        )}

        <div className="space-y-1.5">
          <label
            htmlFor="account-name"
            className="block text-[13px] font-medium text-ink-primary"
          >
            Nombre de la cuenta
          </label>
          <Input
            id="account-name"
            placeholder="Ej. Cuenta Nómina"
            maxLength={80}
            aria-invalid={errors.name !== undefined ? "true" : undefined}
            aria-describedby={
              errors.name !== undefined ? "account-name-error" : undefined
            }
            {...register("name")}
          />
          {errors.name?.message !== undefined && (
            <p
              id="account-name-error"
              role="alert"
              className="text-xs text-negative"
            >
              {errors.name.message}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="account-institution"
            className="block text-[13px] font-medium text-ink-primary"
          >
            Entidad
          </label>
          <Input
            id="account-institution"
            placeholder="Ej. ING, MyInvestor, Efectivo"
            maxLength={80}
            aria-invalid={errors.institution !== undefined ? "true" : undefined}
            aria-describedby={
              errors.institution !== undefined
                ? "account-institution-error"
                : undefined
            }
            {...register("institution")}
          />
          {errors.institution?.message !== undefined && (
            <p
              id="account-institution-error"
              role="alert"
              className="text-xs text-negative"
            >
              {errors.institution.message}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="account-type"
            className="block text-[13px] font-medium text-ink-primary"
          >
            Tipo de cuenta
          </label>
          <Controller
            name="type"
            control={control}
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger
                  id="account-type"
                  aria-invalid={errors.type !== undefined ? "true" : undefined}
                >
                  <SelectValue placeholder="Selecciona un tipo" />
                </SelectTrigger>
                <SelectContent>
                  {ACCOUNT_TYPE_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
          {errors.type?.message !== undefined && (
            <p role="alert" className="text-xs text-negative">
              {errors.type.message}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="account-initial-balance"
            className="block text-[13px] font-medium text-ink-primary"
          >
            Saldo inicial
          </label>
          <Controller
            name="initialBalanceCents"
            control={control}
            render={({ field }) => (
              <MoneyInput
                id="account-initial-balance"
                valueCents={
                  typeof field.value === "number" ? field.value : null
                }
                onChangeCents={(cents) => field.onChange(cents)}
                onBlur={field.onBlur}
                allowNegative={true}
                placeholder="0,00"
                {...(errors.initialBalanceCents?.message !== undefined
                  ? { error: errors.initialBalanceCents.message }
                  : {})}
              />
            )}
          />
          <p className="text-xs text-ink-muted">
            Admite saldos negativos en caso de descubierto inicial.
          </p>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="account-start-month"
            className="block text-[13px] font-medium text-ink-primary"
          >
            Mes de inicio
          </label>
          <Input
            id="account-start-month"
            type="text"
            inputMode="numeric"
            placeholder="2026-01"
            maxLength={7}
            className="tabular-nums"
            aria-invalid={errors.startMonth !== undefined ? "true" : undefined}
            aria-describedby={
              errors.startMonth !== undefined
                ? "account-start-month-error"
                : undefined
            }
            {...register("startMonth")}
          />
          {errors.startMonth?.message !== undefined ? (
            <p
              id="account-start-month-error"
              role="alert"
              className="text-xs text-negative"
            >
              {errors.startMonth.message}
            </p>
          ) : (
            <p className="text-xs text-ink-muted">Formato AAAA-MM (ej. 2026-01).</p>
          )}
        </div>

        <div className="space-y-4 rounded-card border border-border bg-surface-subtle/30 p-4">
          <div className="space-y-0.5">
            <p className="text-[13px] font-semibold text-ink-primary">
              Clasificación patrimonial (opcional)
            </p>
            <p className="text-xs text-ink-muted">
              Asocia esta cuenta a un cubo y a su nivel de riesgo KID para el seguimiento en Cubos.
            </p>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="account-bucket"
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
                  <SelectTrigger id="account-bucket">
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
                  id="account-kid-risk"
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
      </form>
    </DrawerShell>
  );
}
