import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef } from "react";
import {
  loadWorkspaceReadModel,
  type WorkspaceReadModel,
} from "@/services/workspaceReadModel";
import {
  createProjectRequestGuard,
  type ProjectRequestGuard,
  type ProjectRequestToken,
} from "@/services/projectRequestGuard";

/**
 * React Query klíč pro workspace data.
 * Každý project má svůj vlastní klíč.
 */
function workspaceQueryKey(projectId: string) {
  return ["workspace", projectId] as const;
}

export interface ProjectWorkspaceDataState {
  data?: WorkspaceReadModel;
  loading: boolean;
  refreshing: boolean;
  error?: string;
  refresh: () => Promise<WorkspaceReadModel | undefined>;
}

/**
 * Hook pro načítání workspace dat pomocí React Query.
 *
 * Využívá:
 * - QueryClient pro caching a dedupe
 * - Request guard pro ochranu proti zastaralým odpovědám při změně projectu
 * - Optimistic updates pro mutace (přes refreshMutation)
 */
export function useProjectWorkspaceData(
  projectId: string,
): ProjectWorkspaceDataState {
  // Guard je inicializován jednou a stabilní kvůli useRef
  const guardRef = useRef<ProjectRequestGuard | null>(null);
  if (guardRef.current === null) {
    guardRef.current = createProjectRequestGuard(projectId);
  }

  const queryClient = useQueryClient();

  // Query pro načítání dat
  const {
    data,
    isLoading: loading,
    error: queryError,
    refetch,
    isFetching: refreshingRaw,
  } = useQuery({
    queryKey: workspaceQueryKey(projectId),
    queryFn: async () => {
      return loadWorkspaceReadModel(projectId);
    },
    // Data jsou fresh po 5 minutách
    staleTime: 5 * 60 * 1000,
    // Disable retry for cleaner error handling in tests
    retry: false,
    // Přerušit fetch při změně projectu
    enabled: !!projectId,
  });

  // Extrahování chyby - handle both Error objects and string errors
  const error = queryError
    ? queryError instanceof Error
      ? queryError.message
      : String(queryError)
    : undefined;

  // Reset guardu při změně projectId
  const guard = guardRef.current;
  useEffect(() => {
    guard.setActiveProject(projectId);
    return () => {
      guard.invalidate();
    };
  }, [projectId, guard]);

  // Refresh metoda - manuální refresh nebo po mutaci
  const refresh = useCallback(async () => {
    const token = guardRef.current!.begin(projectId);

    try {
      const result = await queryClient.fetchQuery({
        queryKey: workspaceQueryKey(projectId),
        queryFn: async () => {
          const next = await loadWorkspaceReadModel(projectId);
          if (!guardRef.current!.isCurrent(token)) {
            return data; // Nepoužít zastaralé data
          }
          return next;
        },
        // Vynutit fresh fetch
        staleTime: 0,
      });

      if (guardRef.current!.isCurrent(token)) {
        return result;
      }
      return data;
    } catch (cause) {
      if (guardRef.current!.isCurrent(token)) {
        const message =
          cause instanceof Error
            ? cause.message
            : "Workspace data is unavailable";
        // Vyčistit chybový stav v query clientu
        queryClient.setQueryData(workspaceQueryKey(projectId), (old) => ({
          ...(old as WorkspaceReadModel),
          degradedSources: [
            ...((old as WorkspaceReadModel)?.degradedSources ?? []),
            message,
          ],
        })) as WorkspaceReadModel;
      }
      return undefined;
    }
  }, [projectId, queryClient, data]);

  // Vymazání workspace dat - užitečné při změně projectu
  const resetOnError = useCallback(() => {
    if (error) {
      queryClient.removeQueries({
        queryKey: workspaceQueryKey(projectId),
        exact: true,
      });
    }
  }, [error, queryClient, projectId]);

  // Automatické vymazání chybových stavů
  useEffect(() => {
    if (error) {
      resetOnError();
    }
  }, [error, resetOnError]);

  const refreshing = refreshingRaw;

  return {
    data,
    loading,
    refreshing,
    error,
    refresh: async () => {
      guardRef.current!.invalidate(); // Invalidiovat guard před novým fetch
      return refresh();
    },
  };
}
