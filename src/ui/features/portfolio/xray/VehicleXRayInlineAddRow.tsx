import { Plus } from "lucide-react";
import { type KeyboardEvent, useMemo, useState } from "react";
import type { KnownXRayHoldingDto } from "@/shared/contracts/xray.contract";
import { filterKnownHoldingsSuggestions } from "@/ui/components/domain/historical/xray/editor/xray-editor.helpers";
import { XRayHoldingAutocompleteList } from "@/ui/components/domain/historical/xray/editor/XRayHoldingAutocompleteList";
import { Button } from "@/ui/components/ui/button";
import { Input } from "@/ui/components/ui/input";

export interface VehicleXRayInlineAddRowProps {
  readonly name: string;
  readonly symbol: string;
  readonly weight: string;
  readonly error: string | null;
  readonly disabled: boolean;
  readonly canAddMore: boolean;
  readonly knownHoldings: readonly KnownXRayHoldingDto[];
  readonly onChangeName: (value: string) => void;
  readonly onChangeSymbol: (value: string) => void;
  readonly onChangeWeight: (value: string) => void;
  readonly onSelectKnown: (holding: KnownXRayHoldingDto) => void;
  readonly onAdd: () => void;
}

export function VehicleXRayInlineAddRow({
  name,
  symbol,
  weight,
  error,
  disabled,
  canAddMore,
  knownHoldings,
  onChangeName,
  onChangeSymbol,
  onChangeWeight,
  onSelectKnown,
  onAdd,
}: VehicleXRayInlineAddRowProps) {
  const [isNameFocused, setIsNameFocused] = useState(false);

  const suggestions = useMemo(
    () => filterKnownHoldingsSuggestions(knownHoldings, name),
    [knownHoldings, name],
  );

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>): void {
    if (event.key === "Enter") {
      event.preventDefault();
      event.stopPropagation();
      onAdd();
    }
  }

  return (
    <div className="space-y-1.5 pt-1">
      <div className="grid grid-cols-[minmax(0,1.5fr)_74px_74px_34px] items-center gap-1.5">
        <div className="relative">
          <Input
            aria-label="Nueva posición"
            value={name}
            disabled={disabled || !canAddMore}
            onFocus={() => setIsNameFocused(true)}
            onBlur={() => setIsNameFocused(false)}
            onKeyDown={handleKeyDown}
            onChange={(event) => onChangeName(event.target.value)}
            placeholder="Nombre o buscar conocida..."
            className="h-8 text-[12px]"
          />
          {isNameFocused && suggestions.length > 0 && (
            <XRayHoldingAutocompleteList
              suggestions={suggestions}
              onSelect={(item) => {
                onSelectKnown(item);
                setIsNameFocused(false);
              }}
            />
          )}
        </div>

        <Input
          aria-label="Ticker de nueva posición"
          value={symbol}
          disabled={disabled || !canAddMore}
          onKeyDown={handleKeyDown}
          onChange={(event) => onChangeSymbol(event.target.value.toUpperCase())}
          placeholder="Ticker"
          className="h-8 font-mono text-[11px] uppercase"
        />

        <Input
          aria-label="Peso porcentual de nueva posición"
          value={weight}
          disabled={disabled || !canAddMore}
          onKeyDown={handleKeyDown}
          onChange={(event) => onChangeWeight(event.target.value)}
          placeholder="Peso %"
          className="h-8 text-right text-[12px] tabular-nums"
        />

        <Button
          type="button"
          size="icon"
          disabled={disabled || !canAddMore}
          onClick={onAdd}
          aria-label="Añadir posición"
          className="h-8 w-8 shrink-0"
        >
          <Plus className="h-4 w-4" />
        </Button>
      </div>

      {error !== null && (
        <p role="alert" className="text-[11px] text-negative">
          {error}
        </p>
      )}
    </div>
  );
}
