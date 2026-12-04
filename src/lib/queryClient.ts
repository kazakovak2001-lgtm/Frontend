import { QueryClient } from "@tanstack/react-query";

/**
 * QueryClient nastavení pro aplikaci.
 *
 * Vhodné nastavení pro desktopovou aplikaci:
 * - Dedupe: chceme odeslat pouze jedinou žádost pro stejné query do 5 sekund dozadu
 * - Refetch: automatické znovu načtení při fokusu/znovuaktivování okna
 * - Stale time: udržovat data aktuální po restartech komponent
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Dedupe: kolidující požadavky jsou deduplikovány do 5 sekund
      staleTime: 5 * 60 * 1000, // 5 minut - data jsou "fresh"
      refetchTime: 30 * 1000, // 30 sekund - debounce mezi fetchy

      // Refetch strategie podle stavu okna
      refetchOnWindowFocus: true, // Znovu načíst při návratu do okna
      refetchOnReconnect: true, // Znovu načíst při obnově spojení
      refetchOnMount: "always", // Vždy zkontrolovat při mountu (ale použij staleTime)

      // Cache timeouty
      cacheTime: 5 * 60 * 1000, // 5 minut - udržovat v cache po ignorování komponenty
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