import { ExternalLink, Plus, Trash2 } from "lucide-react";
import {
  type Control,
  Controller,
  type FieldErrors,
  useFieldArray,
  type UseFormRegister,
} from "react-hook-form";
import { isSafeHttpsUrl } from "@/shared/contracts/watchlist.contract";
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
  MAX_LINKS,
  WATCHLIST_LINK_PROVIDER_OPTIONS,
  type WatchlistFormValues,
} from "@/ui/features/watchlist/watchlist-form/watchlist-form.schema";

export interface WatchlistLinksEditorProps {
  readonly control: Control<WatchlistFormValues>;
  readonly register: UseFormRegister<WatchlistFormValues>;
  readonly errors: FieldErrors<WatchlistFormValues>;
  readonly watchedLinks: WatchlistFormValues["links"];
}

export function WatchlistLinksEditor({
  control,
  register,
  errors,
  watchedLinks,
}: WatchlistLinksEditorProps) {
  const {
    fields: linkFields,
    append: appendLink,
    remove: removeLink,
  } = useFieldArray({
    control,
    name: "links",
  });

  function handleAddLink() {
    if (linkFields.length >= MAX_LINKS) {
      return;
    }
    appendLink({
      provider: "morningstar",
      label: "",
      url: "",
    });
  }

  return (
    <section className="space-y-3 border-t border-border pt-5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-[13px] font-semibold text-ink-primary">
            Enlaces externos (https://)
          </h3>
          <p className="text-xs text-ink-muted">
            Fichas de Morningstar, Finect, JustETF o folleto KID.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-ink-muted tabular-nums">
            {linkFields.length}/{MAX_LINKS}
          </span>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={linkFields.length >= MAX_LINKS}
            onClick={handleAddLink}
          >
            <Plus className="h-3.5 w-3.5" />
            Añadir enlace
          </Button>
        </div>
      </div>

      {linkFields.length === 0 ? (
        <p className="rounded-control border border-dashed border-border bg-surface-subtle/40 px-3 py-3 text-xs text-ink-muted">
          Aún no has guardado enlaces externos para este instrumento.
        </p>
      ) : (
        <div className="space-y-3">
          {linkFields.map((field, index) => {
            const labelError = errors.links?.[index]?.label?.message;
            const urlError = errors.links?.[index]?.url?.message;
            const currentUrl = watchedLinks[index]?.url?.trim() ?? "";
            const canPreviewLink = isSafeHttpsUrl(currentUrl);

            return (
              <div
                key={field.id}
                className="space-y-2.5 rounded-control border border-border bg-surface-subtle/30 p-3"
              >
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-[150px_1fr_auto]">
                  <Controller
                    name={`links.${index}.provider`}
                    control={control}
                    render={({ field: providerField }) => (
                      <Select
                        value={providerField.value}
                        onValueChange={providerField.onChange}
                      >
                        <SelectTrigger
                          aria-label={`Proveedor del enlace ${index + 1}`}
                          className="h-8 text-xs"
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {WATCHLIST_LINK_PROVIDER_OPTIONS.map((option) => (
                            <SelectItem key={option.value} value={option.value}>
                              {option.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  />

                  <div>
                    <Input
                      placeholder="Ej. Ficha Morningstar"
                      maxLength={60}
                      aria-label={`Etiqueta del enlace ${index + 1}`}
                      aria-invalid={
                        labelError !== undefined ? "true" : undefined
                      }
                      className="h-8 text-xs"
                      {...register(`links.${index}.label`)}
                    />
                    {labelError !== undefined && (
                      <p role="alert" className="mt-1 text-xs text-negative">
                        {labelError}
                      </p>
                    )}
                  </div>

                  <div className="flex items-start justify-end gap-1">
                    {canPreviewLink && (
                      <a
                        href={currentUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Abrir enlace ${index + 1} en nueva pestaña`}
                        title="Abrir en nueva pestaña"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-control text-ink-muted transition-colors hover:bg-surface-hover hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-ink-muted hover:text-negative"
                      aria-label={`Eliminar enlace ${index + 1}`}
                      onClick={() => removeLink(index)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>

                <div>
                  <Input
                    type="url"
                    placeholder="https://www.morningstar.es/..."
                    maxLength={500}
                    aria-label={`URL del enlace ${index + 1}`}
                    aria-invalid={urlError !== undefined ? "true" : undefined}
                    className="h-8 font-mono text-xs"
                    {...register(`links.${index}.url`)}
                  />
                  {urlError !== undefined && (
                    <p role="alert" className="mt-1 text-xs text-negative">
                      {urlError}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
