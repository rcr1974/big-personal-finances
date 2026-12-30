import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useId, useState } from "react";
import {
  type FieldErrors,
  type UseFormRegister,
  useForm,
} from "react-hook-form";
import { z } from "zod";
import {
  MAX_CATALOG_LABEL_LENGTH,
  MAX_CATALOG_SHORT_LABEL_LENGTH,
} from "@/shared/contracts/catalog-options.contract";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { Button } from "@/ui/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/ui/components/ui/dialog";
import { Input } from "@/ui/components/ui/input";
import type {
  CatalogOptionDialogState,
  CatalogOptionFormPayload,
} from "@/ui/features/settings/useCatalogOptionsController";
import { getSettingsErrorMessage } from "@/ui/features/settings/utils";

const CatalogOptionFormSchema = z.object({
  label: z
    .string()
    .trim()
    .min(1, "El nombre es obligatorio")
    .max(
      MAX_CATALOG_LABEL_LENGTH,
      `Máximo ${MAX_CATALOG_LABEL_LENGTH} caracteres`,
    ),
  shortLabel: z
    .string()
    .trim()
    .max(
      MAX_CATALOG_SHORT_LABEL_LENGTH,
      `Máximo ${MAX_CATALOG_SHORT_LABEL_LENGTH} caracteres`,
    ),
});

type CatalogOptionFormValues = z.infer<typeof CatalogOptionFormSchema>;

export interface CatalogOptionDialogProps {
  state: CatalogOptionDialogState;
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: (payload: CatalogOptionFormPayload) => Promise<void>;
}

function resolveDialogCopy(state: CatalogOptionDialogState) {
  const isEdit = state.open && state.mode === "edit";
  const catalogType = state.open
    ? state.mode === "create"
      ? state.catalogType
      : state.option.catalogType
    : "account_type";
  const catalogName =
    catalogType === "account_type" ? "tipo de cuenta" : "tipo de vehículo";

  return {
    title: isEdit ? `Editar ${catalogName}` : `Nuevo ${catalogName}`,
    description: isEdit
      ? "El nuevo nombre se reflejará en los selectores, tablas e informes."
      : "Añade una nueva opción disponible en los selectores del sistema.",
    submitLabel: isEdit ? "Guardar cambios" : "Crear tipo",
  };
}

interface CatalogOptionFormFieldsProps {
  isSubmitting: boolean;
  errors: FieldErrors<CatalogOptionFormValues>;
  register: UseFormRegister<CatalogOptionFormValues>;
}

function CatalogOptionFormFields({
  isSubmitting,
  errors,
  register,
}: CatalogOptionFormFieldsProps) {
  const labelId = useId();
  const shortLabelId = useId();

  return (
    <>
      <div className="space-y-1.5">
        <label
          htmlFor={labelId}
          className="block text-[13px] font-medium text-ink-primary"
        >
          Nombre del tipo
        </label>
        <Input
          id={labelId}
          placeholder="Ej. Cartera de fondos"
          maxLength={MAX_CATALOG_LABEL_LENGTH}
          disabled={isSubmitting}
          aria-invalid={errors.label !== undefined}
          {...register("label")}
        />
        {errors.label?.message !== undefined && (
          <p role="alert" className="text-xs font-medium text-negative">
            {errors.label.message}
          </p>
        )}
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor={shortLabelId}
          className="block text-[13px] font-medium text-ink-primary"
        >
          Etiqueta corta{" "}
          <span className="font-normal text-ink-muted">(opcional)</span>
        </label>
        <Input
          id={shortLabelId}
          placeholder="Ej. Cartera"
          maxLength={MAX_CATALOG_SHORT_LABEL_LENGTH}
          disabled={isSubmitting}
          aria-invalid={errors.shortLabel !== undefined}
          {...register("shortLabel")}
        />
        <p className="text-xs text-ink-muted">
          Se usa en badges y cabeceras compactas. Si la dejas vacía se derivará
          del nombre.
        </p>
        {errors.shortLabel?.message !== undefined && (
          <p role="alert" className="text-xs font-medium text-negative">
            {errors.shortLabel.message}
          </p>
        )}
      </div>
    </>
  );
}

export function CatalogOptionDialog({
  state,
  isSubmitting,
  onClose,
  onSubmit,
}: CatalogOptionDialogProps) {
  const [submitError, setSubmitError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CatalogOptionFormValues>({
    resolver: zodResolver(CatalogOptionFormSchema),
    defaultValues: { label: "", shortLabel: "" },
  });

  useEffect(() => {
    setSubmitError(null);
    if (!state.open) {
      return;
    }
    if (state.mode === "edit") {
      reset({
        label: state.option.label,
        shortLabel: state.option.shortLabel,
      });
    } else {
      reset({ label: "", shortLabel: "" });
    }
  }, [reset, state]);

  const copy = resolveDialogCopy(state);

  async function handleFormSubmit(values: CatalogOptionFormValues) {
    setSubmitError(null);
    try {
      await onSubmit({
        label: values.label.trim(),
        shortLabel:
          values.shortLabel.trim().length > 0
            ? values.shortLabel.trim()
            : null,
      });
    } catch (error) {
      setSubmitError(
        getSettingsErrorMessage(error, "No se pudo guardar el tipo."),
      );
    }
  }

  return (
    <Dialog
      open={state.open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !isSubmitting) {
          onClose();
        }
      }}
    >
      <DialogContent showCloseButton={!isSubmitting}>
        <DialogHeader>
          <DialogTitle>{copy.title}</DialogTitle>
          <DialogDescription>{copy.description}</DialogDescription>
        </DialogHeader>

        <form
          noValidate
          onSubmit={(event) => {
            void handleSubmit(handleFormSubmit)(event);
          }}
          className="space-y-4"
        >
          {submitError !== null && (
            <InlineBanner variant="error" message={submitError} />
          )}

          <CatalogOptionFormFields
            isSubmitting={isSubmitting}
            errors={errors}
            register={register}
          />

          <DialogFooter>
            <Button
              type="button"
              variant="secondary"
              disabled={isSubmitting}
              onClick={onClose}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Guardando..." : copy.submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
