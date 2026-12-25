import { X } from "lucide-react";
import { type KeyboardEvent, useEffect, useMemo, useState } from "react";
import { WatchlistTagInputSchema } from "@/shared/contracts/watchlist.contract";
import { Button } from "@/ui/components/ui/button";
import { Input } from "@/ui/components/ui/input";
import { MAX_TAGS } from "@/ui/features/watchlist/watchlist-form/watchlist-form.schema";

export interface WatchlistTagsEditorProps {
  readonly open: boolean;
  readonly instrumentId: string | null;
  readonly tags: readonly string[];
  readonly availableTags: readonly string[];
  readonly onChangeTags: (nextTags: string[]) => void;
}

export function WatchlistTagsEditor({
  open,
  instrumentId,
  tags,
  availableTags,
  onChangeTags,
}: WatchlistTagsEditorProps) {
  const [tagDraft, setTagDraft] = useState("");
  const [tagError, setTagError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setTagDraft("");
      setTagError(null);
    }
  }, [open, instrumentId]);

  const suggestedTags = useMemo(() => {
    const existingNormalized = new Set(
      tags.map((t) => t.toLocaleLowerCase("es-ES")),
    );
    return availableTags.filter(
      (tag) => !existingNormalized.has(tag.toLocaleLowerCase("es-ES")),
    );
  }, [availableTags, tags]);

  function handleAddTag(rawTag?: string) {
    const source = rawTag ?? tagDraft;
    const parsed = WatchlistTagInputSchema.safeParse(source);
    if (!parsed.success) {
      setTagError(parsed.error.issues[0]?.message ?? "Etiqueta no válida");
      return;
    }

    if (tags.length >= MAX_TAGS) {
      setTagError("Máximo 15 etiquetas por instrumento.");
      return;
    }

    const normalizedNew = parsed.data.toLocaleLowerCase("es-ES");
    const alreadyExists = tags.some(
      (existing) => existing.toLocaleLowerCase("es-ES") === normalizedNew,
    );
    if (alreadyExists) {
      setTagError(`La etiqueta «${parsed.data}» ya está añadida.`);
      return;
    }

    onChangeTags([...tags, parsed.data]);
    setTagDraft("");
    setTagError(null);
  }

  function handleTagKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      event.preventDefault();
      handleAddTag();
    }
  }

  function handleRemoveTag(tagToRemove: string) {
    onChangeTags(tags.filter((tag) => tag !== tagToRemove));
    setTagError(null);
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor="watchlist-tag-input"
          className="block text-[13px] font-medium text-ink-primary"
        >
          Etiquetas personales
        </label>
        <span className="text-xs text-ink-muted tabular-nums">
          {tags.length}/{MAX_TAGS}
        </span>
      </div>

      {tags.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {tags.map((tag) => (
            <span
              key={tag}
              className="inline-flex items-center gap-1 rounded-full border border-brand/20 bg-brand-soft px-2.5 py-0.5 text-xs font-medium text-brand"
            >
              <span>#{tag}</span>
              <button
                type="button"
                aria-label={`Quitar etiqueta ${tag}`}
                onClick={() => handleRemoveTag(tag)}
                className="inline-flex h-4 w-4 cursor-pointer items-center justify-center rounded-full text-brand/70 transition-colors hover:bg-brand/10 hover:text-brand"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      <div className="flex items-center gap-2">
        <Input
          id="watchlist-tag-input"
          aria-label="Añadir etiqueta"
          value={tagDraft}
          onChange={(event) => {
            setTagDraft(event.target.value);
            if (tagError !== null) {
              setTagError(null);
            }
          }}
          onKeyDown={handleTagKeyDown}
          placeholder="Ej. RV Global, Bajo TER, Quality..."
          maxLength={40}
          aria-invalid={tagError !== null ? "true" : undefined}
        />
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => handleAddTag()}
        >
          Añadir
        </Button>
      </div>

      {tagError !== null && (
        <p role="alert" className="text-xs text-negative">
          {tagError}
        </p>
      )}

      {suggestedTags.length > 0 && tags.length < MAX_TAGS && (
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
          <span className="text-[11px] text-ink-muted">Sugerencias:</span>
          {suggestedTags.slice(0, 6).map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => handleAddTag(tag)}
              className="cursor-pointer rounded-full border border-border bg-surface-subtle px-2 py-0.5 text-[11px] text-ink-secondary transition-colors hover:border-brand/30 hover:bg-brand-soft hover:text-brand"
            >
              + #{tag}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
