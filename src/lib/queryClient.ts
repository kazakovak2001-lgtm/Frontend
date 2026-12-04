import { QueryClient } from "@tanstack/react-query";

/**
 * QueryClient nastavení pro aplikaci.
 *
 * Vhodné nastavení pro desktopovou aplikaci:
 * - Deduplication: požadavek pro stejné query se odesílá jen jednou (interní mechanismus v5)
 * - Refetch: automatické znovu načtení při fokusu/znovuaktivování okna
 * - Stale time: udržovat data aktuální po restartech komponent
 * - Optimistic updates: podpora pro optimistické aktualizace
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Stale time: 5 minut - data jsou "fresh"
      staleTime: 5 * 60 * 1000,
      refetchOnWindowFocus: true, // Znovu načíst při návratu do okna
      refetchOnReconnect: true, // Znovu načíst při obnově spojení
      refetchOnMount: "always", // Vždy zkontrolovat při mountu (ale použij staleTime)
      retry: 1, // Obarvení chyb
      retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 30000), // Exponential backoff
    },
    mutations: {
      // Retry pro mutace při network chybách
      retry: 1,
      retryDelay: 1000,
    },
  },
});
