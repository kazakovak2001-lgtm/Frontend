/**
 * Replaces luau-web's Asyncify build in the production bundle (see vite.config.ts).
 * The runtime targets browsers with WebAssembly JSPI (Chrome and Edge 137 and later),
 * so the 1.3 MB Asyncify build is not shipped. Loading it fails loudly instead.
 */
export default function unsupportedAsyncify() {
  throw new Error(
    "The Luau runtime needs WebAssembly JSPI (Chrome or Edge 137 and later).",
  );
}
