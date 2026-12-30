import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AppShell } from "@/ui/layout/AppShell";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function createJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function renderAppShell() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/"]}>
        <AppShell>
          <div>Contenido principal</div>
        </AppShell>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("AppShell — marca y flujo de apagado seguro", () => {
  it("muestra la marca FinTrack manteniendo el CTA funcional Cierre Mensual", () => {
    const fetchMock = vi.fn(async () =>
      createJsonResponse({
        app: "cierre-personal-finances",
        status: "ok",
        version: "1.0.0",
        timestamp: "2026-12-19T19:00:00.000Z",
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    renderAppShell();

    expect(screen.getAllByText("FinTrack").length).toBeGreaterThanOrEqual(2);
    expect(screen.queryByText(/^Cierre$/)).not.toBeInTheDocument();
    expect(
      screen.getAllByRole("link", { name: /cierre mensual/i }).length,
    ).toBeGreaterThanOrEqual(2);
  });

  it("muestra el 11.º enlace Plan de jubilación (/retirement) entre Test de estrés y Watchlist", () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        createJsonResponse({
          app: "cierre-personal-finances",
          status: "ok",
          version: "1.0.0",
          timestamp: "2026-12-29T19:00:00.000Z",
        }),
      ),
    );

    renderAppShell();

    const nav = screen.getByRole("navigation", {
      name: "Navegación principal",
    });
    const links = within(nav).getAllByRole("link");
    const labels = links.map((link) => link.textContent?.trim());

    expect(links).toHaveLength(11);
    expect(labels.indexOf("Test de estrés")).toBe(
      labels.indexOf("Análisis") + 1,
    );
    expect(labels.indexOf("Plan de jubilación")).toBe(
      labels.indexOf("Test de estrés") + 1,
    );
    expect(labels.indexOf("Watchlist")).toBe(
      labels.indexOf("Plan de jubilación") + 1,
    );

    const stressLink = within(nav).getByRole("link", {
      name: "Test de estrés",
    });
    expect(stressLink).toHaveAttribute("href", "/stress-test");

    const retirementLink = within(nav).getByRole("link", {
      name: "Plan de jubilación",
    });
    expect(retirementLink).toHaveAttribute("href", "/retirement");
  });

  it("abre ConfirmDialog al pulsar 'Apagar aplicación' sin llamar todavía a POST /api/shutdown", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url === "/api/health") {
        return createJsonResponse({
          app: "cierre-personal-finances",
          status: "ok",
          version: "1.0.0",
          timestamp: "2026-12-19T19:00:00.000Z",
        });
      }
      return createJsonResponse({ code: "NOT_FOUND", message: "No encontrada" }, 404);
    });
    vi.stubGlobal("fetch", fetchMock);

    renderAppShell();

    const shutdownTrigger = screen.getByRole("button", {
      name: /apagar aplicación/i,
    });
    await user.click(shutdownTrigger);

    const dialog = screen.getByRole("dialog");
    expect(
      within(dialog).getByText("¿Apagar la aplicación?"),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(
        "El servidor local y la base de datos se cerrarán de forma segura.",
      ),
    ).toBeInTheDocument();

    const shutdownCalls = fetchMock.mock.calls.filter(([input]) =>
      String(input).includes("/api/shutdown"),
    );
    expect(shutdownCalls).toHaveLength(0);

    await user.click(within(dialog).getByRole("button", { name: "Cancelar" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
  });

  it("al confirmar invoca POST /api/shutdown y muestra ShutdownScreen", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url === "/api/health") {
        return createJsonResponse({
          app: "cierre-personal-finances",
          status: "ok",
          version: "1.0.0",
          timestamp: "2026-12-19T19:00:00.000Z",
        });
      }
      if (url === "/api/shutdown" && init?.method === "POST") {
        return createJsonResponse({ shuttingDown: true }, 200);
      }
      return createJsonResponse({ code: "NOT_FOUND", message: "No encontrada" }, 404);
    });
    vi.stubGlobal("fetch", fetchMock);

    renderAppShell();

    await user.click(
      screen.getByRole("button", { name: /apagar aplicación/i }),
    );
    const dialog = screen.getByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Apagar" }));

    expect(
      await screen.findByText("Aplicación cerrada de forma segura"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Todos tus datos locales están guardados. Ya puedes cerrar esta ventana del navegador.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText("Contenido principal")).not.toBeInTheDocument();

    const shutdownCalls = fetchMock.mock.calls.filter(([input]) =>
      String(input).includes("/api/shutdown"),
    );
    expect(shutdownCalls).toHaveLength(1);
  });

  it("maneja un error de red al apagar sin bloquear la pantalla", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url === "/api/health") {
        return createJsonResponse({
          app: "cierre-personal-finances",
          status: "ok",
          version: "1.0.0",
          timestamp: "2026-12-19T19:00:00.000Z",
        });
      }
      if (url === "/api/shutdown") {
        throw new TypeError("Failed to fetch");
      }
      return createJsonResponse({ code: "NOT_FOUND", message: "No encontrada" }, 404);
    });
    vi.stubGlobal("fetch", fetchMock);

    renderAppShell();

    await user.click(
      screen.getByRole("button", { name: /apagar aplicación/i }),
    );
    const dialog = screen.getByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Apagar" }));

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(screen.getByText("Contenido principal")).toBeInTheDocument();
  });
});
