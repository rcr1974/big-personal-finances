import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ConfirmDialog } from "@/ui/components/ConfirmDialog";

afterEach(() => {
  cleanup();
});

describe("ConfirmDialog", () => {
  it("renderiza título, descripción e invoca onConfirm al pulsar confirmar", async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    const onOpenChange = vi.fn();

    render(
      <ConfirmDialog
        open={true}
        onOpenChange={onOpenChange}
        title="Archivar cuenta"
        description="La cuenta dejará de aparecer en el listado principal."
        confirmLabel="Archivar"
        onConfirm={onConfirm}
      />,
    );

    expect(screen.getByText("Archivar cuenta")).toBeInTheDocument();
    expect(
      screen.getByText("La cuenta dejará de aparecer en el listado principal."),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Archivar" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("cierra sin invocar onConfirm al pulsar Cancelar", async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    const onOpenChange = vi.fn();

    render(
      <ConfirmDialog
        open={true}
        onOpenChange={onOpenChange}
        title="Eliminar cuenta"
        description="Esta acción no se puede deshacer."
        confirmLabel="Eliminar"
        variant="destructive"
        onConfirm={onConfirm}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(onConfirm).not.toHaveBeenCalled();
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("deshabilita los botones cuando isLoading es true", () => {
    const onConfirm = vi.fn();
    const onOpenChange = vi.fn();

    render(
      <ConfirmDialog
        open={true}
        onOpenChange={onOpenChange}
        title="Eliminar cuenta"
        description="Esta acción no se puede deshacer."
        confirmLabel="Eliminar"
        variant="destructive"
        isLoading={true}
        onConfirm={onConfirm}
      />,
    );

    expect(screen.getByRole("button", { name: "Cancelar" })).toBeDisabled();
    expect(
      screen.getByRole("button", { name: /Procesando/i }),
    ).toBeDisabled();
  });

  it("con confirmKeyword deshabilita confirmar hasta escribir la palabra exacta", async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    const onOpenChange = vi.fn();

    render(
      <ConfirmDialog
        open={true}
        onOpenChange={onOpenChange}
        title="Borrar todos los datos"
        description="Esta acción eliminará todo tu historial local."
        confirmLabel="Borrar todo"
        variant="destructive"
        confirmKeyword="BORRAR"
        onConfirm={onConfirm}
      />,
    );

    const confirmButton = screen.getByRole("button", { name: "Borrar todo" });
    const keywordInput = screen.getByLabelText(/Escribe BORRAR para confirmar/i);

    expect(confirmButton).toBeDisabled();

    await user.type(keywordInput, "borrar");
    expect(confirmButton).toBeDisabled();
    expect(onConfirm).not.toHaveBeenCalled();

    await user.clear(keywordInput);
    await user.type(keywordInput, "BORRA");
    expect(confirmButton).toBeDisabled();

    await user.type(keywordInput, "R");
    expect(confirmButton).toBeEnabled();

    await user.click(confirmButton);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("limpia el input de confirmKeyword al cerrar y volver a abrir el diálogo", async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    const onOpenChange = vi.fn();

    const { rerender } = render(
      <ConfirmDialog
        open={true}
        onOpenChange={onOpenChange}
        title="Borrar todos los datos"
        description="Esta acción eliminará todo tu historial local."
        confirmLabel="Borrar todo"
        variant="destructive"
        confirmKeyword="BORRAR"
        onConfirm={onConfirm}
      />,
    );

    const input = screen.getByLabelText(/Escribe BORRAR para confirmar/i);
    await user.type(input, "BORRAR");
    expect(screen.getByRole("button", { name: "Borrar todo" })).toBeEnabled();

    rerender(
      <ConfirmDialog
        open={false}
        onOpenChange={onOpenChange}
        title="Borrar todos los datos"
        description="Esta acción eliminará todo tu historial local."
        confirmLabel="Borrar todo"
        variant="destructive"
        confirmKeyword="BORRAR"
        onConfirm={onConfirm}
      />,
    );

    rerender(
      <ConfirmDialog
        open={true}
        onOpenChange={onOpenChange}
        title="Borrar todos los datos"
        description="Esta acción eliminará todo tu historial local."
        confirmLabel="Borrar todo"
        variant="destructive"
        confirmKeyword="BORRAR"
        onConfirm={onConfirm}
      />,
    );

    const reopenedInput = screen.getByLabelText(
      /Escribe BORRAR para confirmar/i,
    );
    expect(reopenedInput).toHaveValue("");
    expect(
      screen.getByRole("button", { name: "Borrar todo" }),
    ).toBeDisabled();
  });
});
