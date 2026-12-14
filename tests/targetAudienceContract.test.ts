import assert from "node:assert/strict";
import path from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { createServer, type ViteDevServer } from "vite";

/**
 * TARGET-AUDIENCE-CONTRACT-1.
 *
 * The client used to replace a missing `targetAudience` with the invented
 * value "Everyone", so the Define window showed an audience the user never
 * stated, and every save looked like it had stored one. The backend reports
 * an unset audience as null. The client must map null/absent to "" and pass a
 * stored value through unchanged.
 */

let vite: ViteDevServer | undefined;
const repositoryRoot = fileURLToPath(new URL("..", import.meta.url));

after(async () => {
  await vite?.close();
});

async function loadModule<T>(specifier: string): Promise<T> {
  vite ??= await createServer({
    root: repositoryRoot,
    configFile: false,
    appType: "custom",
    logLevel: "silent",
    resolve: { alias: { "@": path.resolve(repositoryRoot, "src") } },
    server: { middlewareMode: true },
  });
  return vite.ssrLoadModule(specifier) as Promise<T>;
}

type Api = {
  backendApi: {
    projects: { list: () => Promise<Array<{ targetAudience: string }>> };
  };
};

async function listWithProject(
  raw: Record<string, unknown>,
  tag: string,
): Promise<string> {
  const { backendApi } = await loadModule<Api>(
    `/src/services/backendApi.ts?target-audience-${tag}`,
  );
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response(JSON.stringify({ success: true, data: [raw] }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  try {
    const [project] = await backendApi.projects.list();
    return project.targetAudience;
  } finally {
    globalThis.fetch = originalFetch;
  }
}

const base = {
  id: "proj-audience",
  name: "Obby",
  description: "Checkpoint obby.",
  genre: "Adventure",
  status: "draft",
  createdAt: "2026-12-14T00:00:00.000Z",
  updatedAt: "2026-12-14T00:00:00.000Z",
};

test("a stored audience is passed through unchanged", async () => {
  assert.equal(
    await listWithProject(
      { ...base, targetAudience: "Teens (13-17)" },
      "stored",
    ),
    "Teens (13-17)",
  );
});

test("an audience the backend reports as null is not replaced by an invented value", async () => {
  const value = await listWithProject(
    { ...base, targetAudience: null },
    "null",
  );
  assert.equal(value, "");
  assert.notEqual(value, "Everyone");
});

test("an absent audience maps to an empty string, not an invented value", async () => {
  const value = await listWithProject(base, "absent");
  assert.equal(value, "");
  assert.notEqual(value, "Everyone");
});
