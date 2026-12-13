import * as assert from "node:assert/strict";
import path from "node:path";
import { after, beforeEach, test } from "node:test";
import { fileURLToPath } from "node:url";
import { createServer, type ViteDevServer } from "vite";

let vite: ViteDevServer | undefined;
const originalFetch = globalThis.fetch;
const repositoryRoot = fileURLToPath(new URL("..", import.meta.url));

after(async () => {
  globalThis.fetch = originalFetch;
  await vite?.close();
});

beforeEach(async () => {
  if (!vite) {
    vite = await createServer({
      root: repositoryRoot,
      configFile: false,
      appType: "custom",
      logLevel: "silent",
      resolve: { alias: { "@": path.resolve(repositoryRoot, "src") } },
      server: { middlewareMode: true },
    });
  }
});

interface ForgotPasswordResponse {
  accepted: boolean;
  deliveryConfigured: boolean;
}

async function loadBackendApi(caseName: string) {
  return vite!.ssrLoadModule(
    `/src/services/backendApi.ts?forgot-password-test=${encodeURIComponent(caseName)}`,
  ) as Promise<{
    BackendApiError: new (
      message: string,
      status: number,
      details?: unknown,
    ) => Error & { status: number };
    backendApi: {
      auth: {
        forgotPassword: (email: string) => Promise<ForgotPasswordResponse>;
      };
    };
  }>;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

test("forgotPassword returns deliveryConfigured: false when EMAIL_PROVIDER is not set", async () => {
  const calls: Array<{ url: string; init?: RequestInit }> = [];

  globalThis.fetch = async (input, init) => {
    const url = String(input);
    calls.push({ url, init });

    if (url.endsWith("/platform/auth/forgot-password")) {
      return jsonResponse({
        success: true,
        data: {
          accepted: true,
          deliveryConfigured: false,
        },
      });
    }

    throw new Error(`Unexpected request: ${url}`);
  };

  const { backendApi } = await loadBackendApi("delivery-not-configured");
  const result = await backendApi.auth.forgotPassword("test@example.com");

  assert.equal(result.accepted, true);
  assert.equal(result.deliveryConfigured, false);
});

test("forgotPassword returns deliveryConfigured: true when EMAIL_PROVIDER is set", async () => {
  globalThis.fetch = async (input, init) => {
    const url = String(input);

    if (url.endsWith("/platform/auth/forgot-password")) {
      return jsonResponse({
        success: true,
        data: {
          accepted: true,
          deliveryConfigured: true,
        },
      });
    }

    throw new Error(`Unexpected request: ${url}`);
  };

  const { backendApi } = await loadBackendApi("delivery-configured");
  const result = await backendApi.auth.forgotPassword("test@example.com");

  assert.equal(result.accepted, true);
  assert.equal(result.deliveryConfigured, true);
});

test("forgotPassword sends POST request with email in body", async () => {
  const calls: Array<{ url: string; init?: RequestInit }> = [];

  globalThis.fetch = async (input, init) => {
    const url = String(input);
    calls.push({ url, init });

    if (url.endsWith("/platform/auth/forgot-password")) {
      return jsonResponse({
        success: true,
        data: {
          accepted: true,
          deliveryConfigured: false,
        },
      });
    }

    throw new Error(`Unexpected request: ${url}`);
  };

  const { backendApi } = await loadBackendApi("post-request");
  await backendApi.auth.forgotPassword("user@example.com");

  const passwordCall = calls.find((c) =>
    c.url.endsWith("/platform/auth/forgot-password"),
  );
  assert.ok(
    passwordCall,
    "forgotPassword should make a request to the correct endpoint",
  );
  assert.equal(passwordCall.init?.method, "POST");
  const body = JSON.parse(passwordCall.init?.body as string);
  assert.equal(body.email, "user@example.com");
});

test("forgotPassword handles server error gracefully", async () => {
  globalThis.fetch = async (input) => {
    const url = String(input);

    if (url.endsWith("/platform/auth/forgot-password")) {
      return jsonResponse(
        { success: false, error: "Internal server error" },
        500,
      );
    }

    throw new Error(`Unexpected request: ${url}`);
  };

  const { backendApi, BackendApiError } = await loadBackendApi("server-error");

  await assert.rejects(
    () => backendApi.auth.forgotPassword("test@example.com"),
    (error: unknown) =>
      error instanceof BackendApiError && error.status === 500,
  );
});

test("forgotPassword handles validation error for missing email", async () => {
  globalThis.fetch = async (input) => {
    const url = String(input);

    if (url.endsWith("/platform/auth/forgot-password")) {
      return jsonResponse({ success: false, error: "email required" }, 400);
    }

    throw new Error(`Unexpected request: ${url}`);
  };

  const { backendApi, BackendApiError } = await loadBackendApi("missing-email");

  await assert.rejects(
    () => backendApi.auth.forgotPassword(""),
    (error: unknown) =>
      error instanceof BackendApiError && error.status === 400,
  );
});

test("forgotPassword accepts 202 response for forgot password request", async () => {
  globalThis.fetch = async (input) => {
    const url = String(input);

    if (url.endsWith("/platform/auth/forgot-password")) {
      return jsonResponse(
        {
          success: true,
          data: {
            accepted: true,
            deliveryConfigured: false,
          },
        },
        202,
      );
    }

    throw new Error(`Unexpected request: ${url}`);
  };

  const { backendApi } = await loadBackendApi("accepted-202");
  const result = await backendApi.auth.forgotPassword("test@example.com");

  assert.equal(result.accepted, true);
  assert.equal(result.deliveryConfigured, false);
});
