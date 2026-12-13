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

async function loadBackendApi(caseName: string) {
  return vite!.ssrLoadModule(
    `/src/services/backendApi.ts?account-deletion-test=${encodeURIComponent(caseName)}`,
  ) as Promise<{
    BackendApiError: new (
      message: string,
      status: number,
      details?: unknown,
    ) => Error & { status: number };
    backendApi: {
      users: {
        delete: (
          id: string,
          confirmationCode: string,
          password?: string,
        ) => Promise<{ deleted: boolean; apiKeysRevoked: number }>;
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

test("users.delete sends DELETE request with confirmationCode", async () => {
  const calls: Array<{ url: string; init?: RequestInit }> = [];

  globalThis.fetch = async (input, init) => {
    const url = String(input);
    calls.push({ url, init });

    if (url.endsWith("/platform/users/test-user-id")) {
      return jsonResponse({
        success: true,
        data: { deleted: true, apiKeysRevoked: 2 },
      });
    }

    throw new Error(`Unexpected request: ${url}`);
  };

  const { backendApi } = await loadBackendApi("delete-request");
  const result = await backendApi.users.delete(
    "test-user-id",
    "DELETE-MY-ACCOUNT",
  );

  const deleteCall = calls.find((c) =>
    c.url.endsWith("/platform/users/test-user-id"),
  );
  assert.ok(
    deleteCall,
    "users.delete should make a request to the correct endpoint",
  );
  assert.equal(deleteCall.init?.method, "DELETE");
  const body = JSON.parse(deleteCall.init?.body as string);
  assert.equal(body.confirmationCode, "DELETE-MY-ACCOUNT");
  assert.equal(result.deleted, true);
  assert.equal(result.apiKeysRevoked, 2);
});

test("users.delete handles server error gracefully", async () => {
  globalThis.fetch = async (input) => {
    const url = String(input);

    if (url.endsWith("/platform/users/test-user-id")) {
      return jsonResponse({ success: false, error: "User not found" }, 404);
    }

    throw new Error(`Unexpected request: ${url}`);
  };

  const { backendApi, BackendApiError } = await loadBackendApi("server-error");

  await assert.rejects(
    () => backendApi.users.delete("test-user-id", "DELETE-MY-ACCOUNT"),
    (error: unknown) =>
      error instanceof BackendApiError && error.status === 404,
  );
});

test("users.delete handles validation error for missing confirmation code", async () => {
  globalThis.fetch = async (input) => {
    const url = String(input);

    if (url.endsWith("/platform/users/test-user-id")) {
      return jsonResponse(
        {
          success: false,
          error: "Confirmation code required for account deletion",
        },
        400,
      );
    }

    throw new Error(`Unexpected request: ${url}`);
  };

  const { backendApi, BackendApiError } = await loadBackendApi(
    "missing-confirmation",
  );

  await assert.rejects(
    () => backendApi.users.delete("test-user-id", ""),
    (error: unknown) =>
      error instanceof BackendApiError && error.status === 400,
  );
});

test("users.delete handles invalid confirmation code", async () => {
  globalThis.fetch = async (input) => {
    const url = String(input);

    if (url.endsWith("/platform/users/test-user-id")) {
      return jsonResponse(
        {
          success: false,
          error:
            "Invalid confirmation code. Type 'DELETE-MY-ACCOUNT' to confirm.",
        },
        400,
      );
    }

    throw new Error(`Unexpected request: ${url}`);
  };

  const { backendApi, BackendApiError } = await loadBackendApi(
    "invalid-confirmation",
  );

  await assert.rejects(
    () => backendApi.users.delete("test-user-id", "WRONG-CODE"),
    (error: unknown) =>
      error instanceof BackendApiError && error.status === 400,
  );
});

test("users.delete sends the password in the body only, never in the URL", async () => {
  const calls: Array<{ url: string; init?: RequestInit }> = [];

  globalThis.fetch = async (input, init) => {
    const url = String(input);
    calls.push({ url, init });
    return jsonResponse({
      success: true,
      data: { deleted: true, apiKeysRevoked: 0 },
    });
  };

  const { backendApi } = await loadBackendApi("delete-with-password");
  await backendApi.users.delete(
    "test-user-id",
    "DELETE-MY-ACCOUNT",
    "s3cret pass&word",
  );

  const deleteCall = calls.find((c) =>
    c.url.endsWith("/platform/users/test-user-id"),
  );
  assert.ok(deleteCall, "the DELETE request must target the user endpoint");
  assert.equal(deleteCall.init?.method, "DELETE");
  assert.equal(
    deleteCall.url.includes("s3cret"),
    false,
    "the password must not appear in the URL",
  );
  const body = JSON.parse(deleteCall.init?.body as string);
  assert.equal(body.confirmationCode, "DELETE-MY-ACCOUNT");
  assert.equal(body.password, "s3cret pass&word");
});

test("users.delete omits the password field when none is given", async () => {
  const calls: Array<{ url: string; init?: RequestInit }> = [];

  globalThis.fetch = async (input, init) => {
    calls.push({ url: String(input), init });
    return jsonResponse({
      success: true,
      data: { deleted: true, apiKeysRevoked: 0 },
    });
  };

  const { backendApi } = await loadBackendApi("delete-without-password");
  await backendApi.users.delete("test-user-id", "DELETE-MY-ACCOUNT");

  const body = JSON.parse(calls[0]?.init?.body as string);
  assert.equal(
    Object.prototype.hasOwnProperty.call(body, "password"),
    false,
    "an absent password must not be sent as an empty or undefined field",
  );
});
