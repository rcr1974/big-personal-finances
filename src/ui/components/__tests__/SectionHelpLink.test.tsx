import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it } from "vitest";
import { SectionHelpLink } from "@/ui/components/SectionHelpLink";

afterEach(() => {
  cleanup();
});

describe("SectionHelpLink", () => {
  it("enlaza a /help/<sectionId> con etiqueta por defecto y aria-label accesible", () => {
    render(
      <MemoryRouter>
        <SectionHelpLink sectionId="analysis" />
      </MemoryRouter>,
    );

    const link = screen.getByRole("link", {
      name: "Abrir manual de Análisis",
    });
    expect(link).toHaveAttribute("href", "/help/analysis");
    expect(link).toHaveTextContent("Ayuda");
  });

  it("incluye ?calc=<calculationId> cuando se indica un cálculo concreto", () => {
    render(
      <MemoryRouter>
        <SectionHelpLink
          sectionId="analysis"
          calculationId="correlation-matrix"
        />
      </MemoryRouter>,
    );

    const link = screen.getByRole("link", {
      name: "Abrir manual de Análisis",
    });
    expect(link).toHaveAttribute(
      "href",
      "/help/analysis?calc=correlation-matrix",
    );
  });

  it("permite personalizar la etiqueta visible y clases adicionales", () => {
    render(
      <MemoryRouter>
        <SectionHelpLink
          sectionId="retirement"
          label="Ver guía"
          className="ml-2"
        />
      </MemoryRouter>,
    );

    const link = screen.getByRole("link", {
      name: "Abrir manual de Plan de jubilación",
    });
    expect(link).toHaveAttribute("href", "/help/retirement");
    expect(link).toHaveTextContent("Ver guía");
    expect(link).toHaveClass("ml-2");
  });
});
