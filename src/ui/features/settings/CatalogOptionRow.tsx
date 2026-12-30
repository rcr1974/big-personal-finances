import { ArrowDown, ArrowUp, Eye, EyeOff, Pencil, Trash2 } from "lucide-react";
import type { CatalogOptionDto } from "@/shared/contracts/catalog-options.contract";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import { formatCatalogUsageCount } from "@/shared/formatters/catalog-labels";
import { cn } from "@/ui/lib/utils";

export interface CatalogOptionRowProps {
  option: CatalogOptionDto;
  isFirst: boolean;
  isLast: boolean;
  activeCount: number;
  isBusy: boolean;
  onMove: (option: CatalogOptionDto, direction: "up" | "down") => void;
  onEdit: (option: CatalogOptionDto) => void;
  onToggleActive: (option: CatalogOptionDto) => void;
  onRequestDelete: (option: CatalogOptionDto) => void;
}

function getDeleteDisabledReason(option: CatalogOptionDto): string | undefined {
  if (option.isSystem) {
    return "Los tipos base del sistema no se pueden eliminar; puedes ocultarlos";
  }
  if (option.usageCount > 0) {
    return "No se puede eliminar porque tiene registros asociados; puedes ocultarlo";
  }
  return undefined;
}

export function CatalogOptionRow({
  option,
  isFirst,
  isLast,
  activeCount,
  isBusy,
  onMove,
  onEdit,
  onToggleActive,
  onRequestDelete,
}: CatalogOptionRowProps) {
  const isLastActive = option.isActive && activeCount <= 1;
  const deleteReason = getDeleteDisabledReason(option);
  const canDelete = deleteReason === undefined;

  const toggleTitle = isLastActive
    ? "Debe permanecer al menos un tipo activo en este catálogo"
    : option.isActive
      ? "Ocultar en nuevos registros"
      : "Volver a mostrar en selectores";

  return (
    <li
      className={cn(
        "flex flex-col gap-3 rounded-control border border-border bg-surface px-4 py-3 transition-colors sm:flex-row sm:items-center sm:justify-between",
        !option.isActive && "bg-surface-subtle/70 opacity-75",
      )}
    >
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="truncate text-sm font-medium text-ink-primary">
            {option.label}
          </span>
          {option.shortLabel !== option.label && (
            <Badge variant="neutral" title="Etiqueta corta">
              {option.shortLabel}
            </Badge>
          )}
          <Badge variant={option.isSystem ? "brand" : "neutral"}>
            {option.isSystem ? "Sistema" : "Personalizado"}
          </Badge>
          {!option.isActive && <Badge variant="warning">Oculto</Badge>}
        </div>
        <p className="text-xs text-ink-secondary tabular-nums">
          {formatCatalogUsageCount(option.usageCount)}
        </p>
      </div>

      <div className="flex shrink-0 items-center gap-1">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          disabled={isFirst || isBusy}
          aria-label={`Subir ${option.label}`}
          title="Subir orden"
          onClick={() => onMove(option, "up")}
        >
          <ArrowUp className="h-4 w-4" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          disabled={isLast || isBusy}
          aria-label={`Bajar ${option.label}`}
          title="Bajar orden"
          onClick={() => onMove(option, "down")}
        >
          <ArrowDown className="h-4 w-4" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          disabled={isBusy}
          aria-label={`Editar ${option.label}`}
          title="Editar nombre y etiqueta corta"
          onClick={() => onEdit(option)}
        >
          <Pencil className="h-4 w-4" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          disabled={isLastActive || isBusy}
          aria-label={
            option.isActive
              ? `Ocultar ${option.label}`
              : `Mostrar ${option.label}`
          }
          title={toggleTitle}
          onClick={() => onToggleActive(option)}
        >
          {option.isActive ? (
            <EyeOff className="h-4 w-4" />
          ) : (
            <Eye className="h-4 w-4" />
          )}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          disabled={!canDelete || isBusy}
          aria-label={`Eliminar ${option.label}`}
          title={deleteReason ?? "Eliminar tipo personalizado"}
          className={cn(
            canDelete && "text-negative hover:bg-negative-soft hover:text-negative-ink",
          )}
          onClick={() => onRequestDelete(option)}
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>
    </li>
  );
}
