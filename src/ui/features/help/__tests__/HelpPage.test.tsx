import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, describe, expect, it } from "vitest";
import { HelpPage } from "@/ui/features/help/HelpPage";

afterEach(() => {
  cleanup();
});

function LocationProbe() {
  const location = useLocation();
  return (
    <div data-testid="location-probe">
      {location.pathname}
      {location.search}
    </div>
  );
}

function renderHelpRoute(initialEntry: string) {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route
          path="/help"
          element={
            <>
              <HelpPage />
              <LocationProbe />
            </>
          }
        />
        <Route
          path="/help/:sectionId"
          element={
            <>
              <HelpPage />
              <LocationProbe />
            </>
          }
        />
      </Routes>
    </MemoryRouter>,
  );
}

describe("HelpPage", () => {
  it("muestra Dashboard por defecto en /help junto al índice lateral completo", () => {
    renderHelpRoute("/help");

    expect(
      screen.getByRole("heading", { name: "Manual de usuario", level: 1 }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Resumen patrimonial", level: 2 }),
    ).toBeInTheDocument();

    const nav = screen.getByRole("navigation", {
      name: "Índice del manual de usuario",
    });
    expect(within(nav).getByText("Vista global")).toBeInTheDocument();
    expect(within(nav).getByText("Patrimonio diario")).toBeInTheDocument();
    expect(within(nav).getByText("Planificación")).toBeInTheDocument();
    expect(within(nav).getByText("Mercado")).toBeInTheDocument();
    expect(within(nav).getByText("Salidas y sistema")).toBeInTheDocument();
    expect(
      within(nav).getByRole("button", { name: /Índice de cálculos técnicos/i }),
    ).toBeInTheDocument();
  });

  it("carga /help/analysis con enlace operativo, opciones, campos, cálculos y consejos", () => {
    renderHelpRoute("/help/analysis");

    expect(
      screen.getByRole("heading", {
        name: "Análisis de instrumentos",
        level: 2,
      }),
    ).toBeInTheDocument();

    const goLink = screen.getByRole("link", { name: /Ir a Análisis/i });
    expect(goLink).toHaveAttribute("href", "/analysis");

    expect(
      screen.getByRole("heading", { name: "Opciones y pestañas principales" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Campos y conceptos clave" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Cálculos técnicos de esta sección" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Consejos prácticos y casos borde" }),
    ).toBeInTheDocument();
  });

  it("muestra InlineBanner informativo y fallback a Dashboard ante sección inexistente", () => {
    renderHelpRoute("/help/seccion-inventada");

    expect(screen.getByRole("status")).toHaveTextContent(/seccion-inventada/i);
    expect(
      screen.getByRole("heading", { name: "Resumen patrimonial", level: 2 }),
    ).toBeInTheDocument();
  });

  it("abre CalculationDetailDialog con deep-link ?calc=... y limpia la query al cerrar", async () => {
    const user = userEvent.setup();
    renderHelpRoute("/help/analysis?calc=xray-overlap");

    const dialog = screen.getByRole("dialog");
    expect(
      within(dialog).getByText(/Radiografía X-Ray/i),
    ).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "Entendido" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByTestId("location-probe")).toHaveTextContent(
      "/help/analysis",
    );
    expect(screen.getByTestId("location-probe").textContent).not.toContain(
      "calc=",
    );
  });

  it("permite abrir un cálculo desde la tarjeta de sección y sincroniza ?calc en la URL", async () => {
    const user = userEvent.setup();
    renderHelpRoute("/help/analysis");

    const detailButtons = screen.getAllByRole("button", {
      name: /Ver cálculo detallado/i,
    });
    const firstDetailButton = detailButtons[0];
    expect(firstDetailButton).toBeDefined();
    if (firstDetailButton === undefined) {
      return;
    }

    await user.click(firstDetailButton);

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByTestId("location-probe").textContent).toContain(
      "/help/analysis?calc=",
    );
  });

  it("filtra en el buscador instantáneo sin acentos, abre el cálculo y soporta Escape y limpiar", async () => {
    const user = userEvent.setup();
    renderHelpRoute("/help/dashboard");

    const searchInput = screen.getByRole("searchbox", {
      name: /Buscar en el manual de usuario/i,
    });
    await user.type(searchInput, "correlacion");

    const resultsRegion = screen.getByRole("region", {
      name: "Resultados de búsqueda",
    });
    expect(
      within(resultsRegion).getByText(/Cálculos técnicos/i),
    ).toBeInTheDocument();
    expect(
      within(resultsRegion).getByText(/Secciones y campos/i),
    ).toBeInTheDocument();

    await user.keyboard("{Escape}");
    expect(
      screen.queryByRole("region", { name: "Resultados de búsqueda" }),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Limpiar búsqueda" }));
    expect(searchInput).toHaveValue("");

    await user.type(searchInput, "solapamiento");
    const popover = screen.getByRole("region", {
      name: "Resultados de búsqueda",
    });
    const calcButton = within(popover).getByRole("button", {
      name: /Abrir ventana técnica/i,
    });
    await user.click(calcButton);

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByTestId("location-probe").textContent).toContain(
      "calc=xray-overlap",
    );
  });

  it("muestra el directorio de los 19 cálculos y filtra por categoría", async () => {
    const user = userEvent.setup();
    renderHelpRoute("/help?view=calculations");

    expect(
      screen.getByRole("heading", {
        name: "Índice de cálculos y metodología (19)",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getAllByRole("button", { name: /Ver fórmula y ejemplo/i }),
    ).toHaveLength(19);

    await user.click(
      screen.getByRole("button", { name: /Patrimonio y flujo \(5\)/i }),
    );
    const filteredButtons = screen.getAllByRole("button", {
      name: /Ver fórmula y ejemplo/i,
    });
    expect(filteredButtons).toHaveLength(5);

    const firstFilteredButton = filteredButtons[0];
    expect(firstFilteredButton).toBeDefined();
    if (firstFilteredButton === undefined) {
      return;
    }

    await user.click(firstFilteredButton);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByTestId("location-probe").textContent).toContain(
      "view=calculations",
    );
  });

  it("permite navegar entre secciones desde el índice lateral y desde un resultado del buscador", async () => {
    const user = userEvent.setup();
    renderHelpRoute("/help/dashboard");

    const nav = screen.getByRole("navigation", {
      name: "Índice del manual de usuario",
    });
    await user.click(within(nav).getByRole("button", { name: "Cubos" }));

    expect(screen.getByTestId("location-probe")).toHaveTextContent(
      "/help/buckets",
    );
    expect(
      screen.getByRole("heading", { name: "Cubos patrimoniales", level: 2 }),
    ).toBeInTheDocument();

    const searchInput = screen.getByRole("searchbox", {
      name: /Buscar en el manual de usuario/i,
    });
    await user.type(searchInput, "watchlist");
    const popover = screen.getByRole("region", {
      name: "Resultados de búsqueda",
    });
    await user.click(
      within(popover).getByRole("button", { name: /Watchlist/i }),
    );

    expect(screen.getByTestId("location-probe")).toHaveTextContent(
      "/help/watchlist",
    );
  });

  it("ignora silenciosamente un parámetro ?calc inválido sin abrir el diálogo", () => {
    renderHelpRoute("/help/analysis?calc=calculo-inventado");

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", {
        name: "Análisis de instrumentos",
        level: 2,
      }),
    ).toBeInTheDocument();
  });

  it("permite navegar desde el selector móvil a una sección y al índice de cálculos", async () => {
    const user = userEvent.setup();
    renderHelpRoute("/help/dashboard");

    const mobileSelect = screen.getByLabelText("Elegir sección del manual");
    await user.selectOptions(mobileSelect, "goals");

    expect(screen.getByTestId("location-probe")).toHaveTextContent(
      "/help/goals",
    );
    expect(
      screen.getByRole("heading", {
        name: "Objetivos y Previsiones",
        level: 2,
      }),
    ).toBeInTheDocument();

    await user.selectOptions(mobileSelect, "__calculations__");

    expect(screen.getByTestId("location-probe").textContent).toContain(
      "view=calculations",
    );
    expect(
      screen.getByRole("heading", {
        name: "Índice de cálculos y metodología (19)",
      }),
    ).toBeInTheDocument();
  });

  it("navega a una sección relacionada desde CalculationDetailDialog y cierra la modal", async () => {
    const user = userEvent.setup();
    renderHelpRoute("/help/analysis?calc=xray-overlap");

    const dialog = screen.getByRole("dialog");
    await user.click(
      within(dialog).getByRole("button", { name: "Watchlist" }),
    );

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByTestId("location-probe")).toHaveTextContent(
      "/help/watchlist",
    );
    expect(screen.getByTestId("location-probe").textContent).not.toContain(
      "calc=",
    );
    expect(
      screen.getByRole("heading", {
        name: "Watchlist de instrumentos",
        level: 2,
      }),
    ).toBeInTheDocument();
  });
});
