import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useProjectWorkspaceData } from "../src/hooks/useProjectWorkspaceData";
import * as workspaceReadModel from "../src/services/workspaceReadModel";
import * as projectRequestGuard from "../src/services/projectRequestGuard";

// Vitest potřebuje React pro JSX v test souborech
/// <reference types="react" />

describe("useProjectWorkspaceData", () => {
  let queryClient: QueryClient;

  const mockWorkspaceData = {
    projectId: "test-project-1",
    files: [
      { path: "src/main.lua", type: "Script", status: "synced" },
      { path: "src/config.lua", type: "ModuleScript", status: "modified" },
    ],
    agents: [
      {
        id: "agent-1",
        status: "idle",
        currentTask: null,
      },
    ],
    degradedSources: [],
    lastSync: "2024-01-01T00:00:00.000Z",
  };

  beforeEach(() => {
    vi.clearAllMocks();
    queryClient = new QueryClient({
      defaultOptions: {
        queries: {
          retry: false,
          staleTime: 0,
        },
      },
    });
  });

  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );

  it("když je k dispozici projectId, načte workspace data", async () => {
    const loadSpy = vi
      .spyOn(workspaceReadModel, "loadWorkspaceReadModel")
      .mockResolvedValue(mockWorkspaceData);

    vi.spyOn(projectRequestGuard, "createProjectRequestGuard").mockReturnValue({
      begin: vi.fn().mockReturnValue("token-1"),
      isActive: vi.fn().mockReturnValue(true),
      isCurrent: vi.fn().mockReturnValue(true),
      setActiveProject: vi.fn(),
      invalidate: vi.fn(),
    });

    const { result } = renderHook(
      () => useProjectWorkspaceData("test-project-1"),
      { wrapper },
    );

    // Během načítání
    expect(result.current.loading).toBe(true);
    expect(result.current.data).toBeUndefined();

    // Po načítání
    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.data).toEqual(mockWorkspaceData);
    expect(result.current.error).toBeUndefined();

    loadSpy.mockRestore();
  });

  it("když je projectId prázdný, ne-načítá data", () => {
    const { result } = renderHook(() => useProjectWorkspaceData(""), {
      wrapper,
    });

    expect(result.current.loading).toBe(false);
    expect(result.current.data).toBeUndefined();
  });

  it("když dojde k chybě, nastaví error", async () => {
    const errorMessage = "Network error";
    const loadSpy = vi
      .spyOn(workspaceReadModel, "loadWorkspaceReadModel")
      .mockRejectedValue(new Error(errorMessage));

    vi.spyOn(projectRequestGuard, "createProjectRequestGuard").mockReturnValue({
      begin: vi.fn().mockReturnValue("token-1"),
      isActive: vi.fn().mockReturnValue(true),
      isCurrent: vi.fn().mockReturnValue(true),
      setActiveProject: vi.fn(),
      invalidate: vi.fn(),
    });

    // Vytvořit nový QueryClient s retry: false pro tento test
    const errorTestQueryClient = new QueryClient({
      defaultOptions: {
        queries: {
          retry: false,
          staleTime: 0,
        },
      },
    });

    const errorWrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={errorTestQueryClient}>
        {children}
      </QueryClientProvider>
    );

    const { result } = renderHook(
      () => useProjectWorkspaceData("error-test-project"),
      { wrapper: errorWrapper },
    );

    // Po chybě by mělo být error nastaven
    await waitFor(
      () => {
        expect(result.current.error).toBe(errorMessage);
      },
      { timeout: 5000 },
    );

    expect(result.current.loading).toBe(false);

    errorTestQueryClient.clear();
    loadSpy.mockRestore();
  });

  it("refresh() znovu načte data", async () => {
    const loadSpy = vi
      .spyOn(workspaceReadModel, "loadWorkspaceReadModel")
      .mockResolvedValue(mockWorkspaceData);

    vi.spyOn(projectRequestGuard, "createProjectRequestGuard").mockReturnValue({
      begin: vi.fn().mockReturnValue("token-1"),
      isActive: vi.fn().mockReturnValue(true),
      isCurrent: vi.fn().mockReturnValue(true),
      setActiveProject: vi.fn(),
      invalidate: vi.fn(),
    });

    const { result } = renderHook(
      () => useProjectWorkspaceData("test-project-1"),
      { wrapper },
    );

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    // Reset mocks pro nový fetch
    loadSpy.mockClear();
    loadSpy.mockResolvedValue(mockWorkspaceData);

    // Zavoláme refresh
    await result.current.refresh();

    expect(workspaceReadModel.loadWorkspaceReadModel).toHaveBeenCalledWith(
      "test-project-1",
    );

    loadSpy.mockRestore();
  });

  it("invalidate guard při změně projectId", async () => {
    vi.spyOn(workspaceReadModel, "loadWorkspaceReadModel").mockResolvedValue(
      mockWorkspaceData,
    );

    const mockGuard = {
      begin: vi.fn().mockReturnValue("token-1"),
      isActive: vi.fn().mockReturnValue(true),
      isCurrent: vi.fn().mockReturnValue(true),
      setActiveProject: vi.fn(),
      invalidate: vi.fn(),
    };

    vi.spyOn(projectRequestGuard, "createProjectRequestGuard").mockReturnValue(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      mockGuard as any,
    );

    const { result, rerender } = renderHook(
      ({ projectId }) => useProjectWorkspaceData(projectId),
      {
        wrapper,
        initialProps: { projectId: "project-1" },
      },
    );

    // Změna projectId
    rerender({ projectId: "project-2" });

    expect(mockGuard.setActiveProject).toHaveBeenCalledWith("project-2");
    expect(mockGuard.invalidate).toHaveBeenCalled();
  });

  it("refreshing je true během refetch", async () => {
    const loadSpy = vi
      .spyOn(workspaceReadModel, "loadWorkspaceReadModel")
      .mockImplementation(
        () =>
          new Promise((resolve) => {
            // Resolve bude volán ručně
          }),
      );

    vi.spyOn(projectRequestGuard, "createProjectRequestGuard").mockReturnValue({
      begin: vi.fn().mockReturnValue("token-1"),
      isActive: vi.fn().mockReturnValue(true),
      isCurrent: vi.fn().mockReturnValue(true),
      setActiveProject: vi.fn(),
      invalidate: vi.fn(),
    });

    type ResolvePromise = (value: typeof mockWorkspaceData) => void;
    let resolveFetch: ResolvePromise | undefined;

    loadSpy.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveFetch = resolve;
        }),
    );

    const { result } = renderHook(
      () => useProjectWorkspaceData("refresh-test-project"),
      { wrapper },
    );

    // Načítáme první fetch - je to promise, takže loading je true
    expect(result.current.loading).toBe(true);

    // Dokončíme první fetch
    await act(() => resolveFetch!(mockWorkspaceData));

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    // Teď mock opět vrátí promise
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    resolveFetch = undefined as any;
    loadSpy.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveFetch = resolve;
        }),
    );

    // Zavoláme refresh
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let refreshPromise: Promise<any>;
    await act(() => {
      refreshPromise = result.current.refresh();
    });

    // Během refetch by mělo být refreshing=true
    // Potřebujeme počkat, až se React Query aktualizuje
    await waitFor(
      () => {
        expect(result.current.refreshing).toBe(true);
      },
      { timeout: 5000 },
    );

    // Dokončíme fetch
    await act(() => resolveFetch!(mockWorkspaceData));

    // Po dokončení fetch by refreshing měl být opět false
    await waitFor(() => {
      expect(result.current.refreshing).toBe(false);
    });

    // Ujistíme se že refresh promise dokončil
    await act(() => refreshPromise);
  });
});
