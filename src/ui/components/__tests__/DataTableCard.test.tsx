import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import {
  DataTable,
  DataTableBody,
  DataTableCard,
  DataTableCell,
  DataTableHead,
  DataTableHeader,
  DataTableRow,
} from "@/ui/components/DataTableCard";

afterEach(() => {
  cleanup();
});

describe("DataTableCard", () => {
  it("muestra TableSkeleton cuando isLoading es true", () => {
    render(
      <DataTableCard isLoading={true} skeletonRows={3} skeletonColumns={4}>
        <div>Tabla</div>
      </DataTableCard>,
    );

    expect(screen.getByLabelText("Cargando datos")).toBeInTheDocument();
    expect(screen.queryByText("Tabla")).not.toBeInTheDocument();
  });

  it("muestra emptyState cuando isEmpty es true y no está cargando", () => {
    render(
      <DataTableCard
        isLoading={false}
        isEmpty={true}
        emptyState={<div>Sin resultados</div>}
      >
        <div>Tabla</div>
      </DataTableCard>,
    );

    expect(screen.getByText("Sin resultados")).toBeInTheDocument();
    expect(screen.queryByText("Tabla")).not.toBeInTheDocument();
  });

  it("renderiza cabecera, filas de tabla y pie cuando hay datos", () => {
    render(
      <DataTableCard
        title="Listado de cuentas"
        headerRight={<span>2 activas</span>}
        footer={<div>Total: 1.000,00 €</div>}
      >
        <DataTable>
          <DataTableHeader>
            <DataTableRow hoverable={false}>
              <DataTableHead>Cuenta</DataTableHead>
              <DataTableHead align="right">Saldo</DataTableHead>
            </DataTableRow>
          </DataTableHeader>
          <DataTableBody>
            <DataTableRow>
              <DataTableCell>Cuenta Nómina</DataTableCell>
              <DataTableCell align="right">1.000,00 €</DataTableCell>
            </DataTableRow>
          </DataTableBody>
        </DataTable>
      </DataTableCard>,
    );

    expect(screen.getByText("Listado de cuentas")).toBeInTheDocument();
    expect(screen.getByText("2 activas")).toBeInTheDocument();
    expect(screen.getByText("Cuenta Nómina")).toBeInTheDocument();
    expect(screen.getByText("Total: 1.000,00 €")).toBeInTheDocument();

    const scrollWrapper = screen.getByRole("table").parentElement;
    expect(scrollWrapper?.className).toContain("relative");
    expect(scrollWrapper?.className).toContain("overflow-x-auto");
  });
});
