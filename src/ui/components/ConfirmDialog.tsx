import { useEffect, useId, useState } from "react";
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

export interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "default" | "destructive";
  confirmKeyword?: string;
  isLoading?: boolean;
  onConfirm: () => void | Promise<void>;
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = "Confirmar",
  cancelLabel = "Cancelar",
  variant = "default",
  confirmKeyword,
  isLoading = false,
  onConfirm,
}: ConfirmDialogProps) {
  const [typedKeyword, setTypedKeyword] = useState("");
  const keywordInputId = useId();

  useEffect(() => {
    if (!open) {
      setTypedKeyword("");
    }
  }, [open]);

  function handleOpenChange(nextOpen: boolean) {
    if (isLoading && !nextOpen) {
      return;
    }
    if (!nextOpen) {
      setTypedKeyword("");
    }
    onOpenChange(nextOpen);
  }

  const requiresKeyword =
    confirmKeyword !== undefined && confirmKeyword.length > 0;
  const isKeywordMatch =
    !requiresKeyword || typedKeyword.trim() === confirmKeyword;
  const isConfirmDisabled = isLoading || !isKeywordMatch;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent showCloseButton={!isLoading}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {requiresKeyword && (
          <div className="space-y-1.5">
            <label
              htmlFor={keywordInputId}
              className="block text-[13px] font-medium text-ink-primary"
            >
              Escribe{" "}
              <span className="font-semibold text-negative">
                {confirmKeyword}
              </span>{" "}
              para confirmar
            </label>
            <Input
              id={keywordInputId}
              value={typedKeyword}
              onChange={(event) => setTypedKeyword(event.target.value)}
              placeholder={confirmKeyword}
              autoComplete="off"
              spellCheck={false}
              disabled={isLoading}
            />
          </div>
        )}
        <DialogFooter>
          <Button
            type="button"
            variant="secondary"
            disabled={isLoading}
            onClick={() => handleOpenChange(false)}
          >
            {cancelLabel}
          </Button>
          <Button
            type="button"
            variant={variant === "destructive" ? "destructive" : "default"}
            disabled={isConfirmDisabled}
            onClick={() => {
              if (!isConfirmDisabled) {
                void onConfirm();
              }
            }}
          >
            {isLoading ? "Procesando..." : confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
