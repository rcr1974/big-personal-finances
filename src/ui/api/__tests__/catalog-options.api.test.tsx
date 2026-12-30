import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  CatalogOptionDto,
  ListCatalogOptionsResponseDto,
} from "@/shared/contracts/catalog-options.contract";
import {
  catalogOptionKeys,
  useCatalogOptions,
  useCreateCatalogOption,
  useDeleteCatalogOption,
  useUpdateCatalogOption,
} from "@/ui/api/catalog-options.api";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const SAMPLE_OPTION: CatalogOptionDto = {
  id: "33333333-3333-4333-8333-333333333301",
  catalogType: "vehicle_type",
  key: "cartera_banco",
  label: "Cartera gestionada",
  shortLabel: "Cartera",
  sortOrder: 5,
  isSystem: false,
  isActive: true,
  usageCount: 0,
  createdAt: "2026-12-20T10:00:00.000Z",
  updatedAt: "2026-12-20T10:00:00.000Z",
};

const SAMPLE_LIST: ListCatalogOptionsResponseDto = {
  accountTypes: [
    {
      id: "11111111-1111-4111-8111-111111111101",
      catalogType: "account_type",
      key: "checking",
      label: "Corriente",
      shortLabel: "Corriente",
      sortOrder: 0,
      isSystem: true,
      isActive: true,
      usageCount: 2,
      createdAt: "2026-12-20T10:00:00.000Z",
      updatedAt: "2026-12-20T10:00:00.000Z",
    },
  ],
  vehicleTypes: [SAMPLE_OPTION],
};

function createJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });

  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
  }

  return { queryClient, Wrapper };
}

describe("catalog-options.api", () => {
  it("useCatalogOptions consulta GET /api/settings/catalog-options y valida con Zod", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      createJsonResponse(SAMPLE_LIST),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { Wrapper } = createWrapper();
    const { result } = renderHook(() => useCatalogOptions(), {
      wrapper: Wrapper,
    });

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/settings/catalog-options",
      expect.objectContaining({ credentials: "same-origin" }),
    );
    expect(result.current.data).toEqual(SAMPLE_LIST);
  });

  it("useCreateCatalogOption invoca POST /api/settings/catalog-options e invalida catálogos y vistas consumidoras", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      createJsonResponse(SAMPLE_OPTION, 201),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { queryClient, Wrapper } = createWrapper();
    queryClient.setQueryData(catalogOptionKeys.all, SAMPLE_LIST);
    queryClient.setQueryData(["dashboard"], { cached: true });
    queryClient.setQueryData(["goals"], { cached: true });

    const { result } = renderHook(() => useCreateCatalogOption(), {
      wrapper: Wrapper,
    });

    await act(async () => {
      const created = await result.current.mutateAsync({
        catalogType: "vehicle_type",
        label: "Cartera gestionada",
        shortLabel: "Cartera",
      });
      expect(created.key).toBe("cartera_banco");
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/settings/catalog-options",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          catalogType: "vehicle_type",
          label: "Cartera gestionada",
          shortLabel: "Cartera",
        }),
      }),
    );
    expect(
      queryClient.getQueryState(catalogOptionKeys.all)?.isInvalidated,
    ).toBe(true);
    expect(queryClient.getQueryState(["dashboard"])?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(["goals"])?.isInvalidated).toBe(true);
  });

  it("useUpdateCatalogOption invoca PATCH /api/settings/catalog-options/:id e invalida caché", async () => {
    const updatedOption: CatalogOptionDto = {
      ...SAMPLE_OPTION,
      label: "Cartera indexada",
      isActive: false,
    };
    const fetchMock = vi.fn<typeof fetch>(async () =>
      createJsonResponse(updatedOption),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { queryClient, Wrapper } = createWrapper();
    queryClient.setQueryData(catalogOptionKeys.all, SAMPLE_LIST);
    queryClient.setQueryData(["reports"], { cached: true });

    const { result } = renderHook(() => useUpdateCatalogOption(), {
      wrapper: Wrapper,
    });

    await act(async () => {
      const updated = await result.current.mutateAsync({
        id: SAMPLE_OPTION.id,
        input: { label: "Cartera indexada", isActive: false },
      });
      expect(updated.label).toBe("Cartera indexada");
    });

    expect(fetchMock).toHaveBeenCalledWith(
      `/api/settings/catalog-options/${SAMPLE_OPTION.id}`,
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({ label: "Cartera indexada", isActive: false }),
      }),
    );
    expect(
      queryClient.getQueryState(catalogOptionKeys.all)?.isInvalidated,
    ).toBe(true);
    expect(queryClient.getQueryState(["reports"])?.isInvalidated).toBe(true);
  });

  it("useDeleteCatalogOption invoca DELETE /api/settings/catalog-options/:id e invalida caché", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      createJsonResponse({ deleted: true }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { queryClient, Wrapper } = createWrapper();
    queryClient.setQueryData(catalogOptionKeys.all, SAMPLE_LIST);
    queryClient.setQueryData(["vehicles"], { cached: true });

    const { result } = renderHook(() => useDeleteCatalogOption(), {
      wrapper: Wrapper,
    });

    await act(async () => {
      const response = await result.current.mutateAsync(SAMPLE_OPTION.id);
      expect(response.deleted).toBe(true);
    });

    expect(fetchMock).toHaveBeenCalledWith(
      `/api/settings/catalog-options/${SAMPLE_OPTION.id}`,
      expect.objectContaining({ method: "DELETE" }),
    );
    expect(
      queryClient.getQueryState(catalogOptionKeys.all)?.isInvalidated,
    ).toBe(true);
    expect(queryClient.getQueryState(["vehicles"])?.isInvalidated).toBe(true);
  });
});
