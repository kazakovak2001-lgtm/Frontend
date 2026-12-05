export interface RuntimeEndpointEnvironment {
  VITE_API_URL?: string;
  VITE_SOCKET_URL?: string;
}

export interface RuntimeEndpoints {
  apiBaseUrl: string;
  socketBaseUrl: string;
}

// In development, use relative path /api which goes through Vite proxy to :5000/api
// In production, use the full backend URL from env or default
const DEFAULT_API_URL = "http://localhost:5000/api";
const DEV_API_PATH = "/api";

function normalizeHttpUrl(value: string, variableName: string): string {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`${variableName} must be an absolute HTTP(S) URL`);
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error(`${variableName} must use HTTP or HTTPS`);
  }

  url.hash = "";
  url.search = "";
  return url.toString().replace(/\/$/, "");
}

function getDefaultApiBaseUrl(): string {
  // In development, use relative path that goes through Vite proxy
  if (import.meta.env.DEV) {
    return DEV_API_PATH;
  }
  // In production, use the full backend URL
  return DEFAULT_API_URL;
}

function isAbsoluteUrl(value: string): boolean {
  try {
    new URL(value);
    return true;
  } catch {
    return false;
  }
}

export function resolveRuntimeEndpoints(
  environment: RuntimeEndpointEnvironment,
): RuntimeEndpoints {
  const rawApiBaseUrl = environment.VITE_API_URL ?? getDefaultApiBaseUrl();

  // Allow relative paths (e.g., "/api" in dev) to pass through without normalization
  // Only normalize if it's an absolute URL
  const apiBaseUrl = isAbsoluteUrl(rawApiBaseUrl)
    ? normalizeHttpUrl(rawApiBaseUrl, "VITE_API_URL")
    : rawApiBaseUrl;

  // Socket URL always uses the direct backend origin (WebSockets don't go through Vite proxy)
  // In dev, default to localhost:5000; in prod, derive from apiBaseUrl or VITE_SOCKET_URL
  let socketBaseUrl: string;
  if (environment.VITE_SOCKET_URL) {
    socketBaseUrl = normalizeHttpUrl(environment.VITE_SOCKET_URL, "VITE_SOCKET_URL");
  } else if (import.meta.env.DEV) {
    // In development, WebSocket connects directly to backend on port 5000
    socketBaseUrl = "http://localhost:5000";
  } else {
    // In production, derive from apiBaseUrl origin
    socketBaseUrl = new URL(apiBaseUrl).origin;
  }

  return { apiBaseUrl, socketBaseUrl };
}

const viteEnvironment =
  (import.meta as ImportMeta & { env?: RuntimeEndpointEnvironment }).env ?? {};

export const runtimeEndpoints = resolveRuntimeEndpoints(viteEnvironment);
