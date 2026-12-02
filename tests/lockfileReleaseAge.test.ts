import assert from "node:assert/strict";
import { test } from "node:test";
import {
  MIN_RELEASE_AGE_MS,
  RELEASE_AGE_EXCLUDES,
  findTooYoung,
  fetchPublishTimes,
  lockedVersions,
  newlyLockedVersions,
  // @ts-expect-error plain ESM script without declarations
} from "../scripts/ci/check-lockfile-release-age.mjs";

const NOW = Date.parse("2026-12-02T12:00:00Z");
const HOURS = 3_600_000;

function lock(packages: Record<string, { version: string; link?: boolean }>) {
  return { lockfileVersion: 3, packages: { "": { name: "app" }, ...packages } };
}

test("lockedVersions reads scoped and nested node_modules keys", () => {
  const map = lockedVersions(
    lock({
      "node_modules/a": { version: "1.0.0" },
      "node_modules/@scope/b": { version: "2.0.0" },
      "node_modules/a/node_modules/c": { version: "3.0.0" },
      "node_modules/local": { version: "0.0.1", link: true },
    }),
  );
  assert.deepEqual([...map.keys()].sort(), [
    "@scope/b@2.0.0",
    "a@1.0.0",
    "c@3.0.0",
  ]);
});

test("newlyLockedVersions reports only versions the base did not pin", () => {
  const base = lock({ "node_modules/a": { version: "1.0.0" } });
  const head = lock({
    "node_modules/a": { version: "1.0.0" },
    "node_modules/a2": { version: "1.0.0" },
  });
  const added = newlyLockedVersions(base, head);
  assert.deepEqual(added, [{ name: "a2", version: "1.0.0" }]);
});

test("a version published under 24 hours ago is a violation", () => {
  const times = { fresh: { "1.0.0": new Date(NOW - 2 * HOURS).toISOString() } };
  const v = findTooYoung([{ name: "fresh", version: "1.0.0" }], times, NOW);
  assert.equal(v.length, 1);
  assert.match(v[0].reason, /published 2 h ago/);
});

test("a version published at least 24 hours ago passes", () => {
  const times = { old: { "1.0.0": new Date(NOW - 25 * HOURS).toISOString() } };
  assert.deepEqual(
    findTooYoung([{ name: "old", version: "1.0.0" }], times, NOW),
    [],
  );
});

test("the boundary is inclusive: exactly 24 hours old passes", () => {
  const times = {
    edge: { "1.0.0": new Date(NOW - MIN_RELEASE_AGE_MS).toISOString() },
  };
  assert.deepEqual(
    findTooYoung([{ name: "edge", version: "1.0.0" }], times, NOW),
    [],
  );
});

test("an unknown publish time fails closed", () => {
  const v = findTooYoung([{ name: "ghost", version: "9.9.9" }], {}, NOW);
  assert.equal(v.length, 1);
  assert.equal(v[0].reason, "publish time unknown");
});

test("the four @lovable.dev exemptions bypass the check, as bunfig did", () => {
  assert.deepEqual(RELEASE_AGE_EXCLUDES.slice().sort(), [
    "@lovable.dev/mcp-js",
    "@lovable.dev/vite-plugin-dev-server-bridge",
    "@lovable.dev/vite-plugin-hmr-gate",
    "@lovable.dev/vite-tanstack-config",
  ]);
  const v = findTooYoung(
    [{ name: "@lovable.dev/mcp-js", version: "1.0.0" }],
    {},
    NOW,
  );
  assert.deepEqual(v, []);
});

test("fetchPublishTimes encodes scoped names and fails on a registry error", async () => {
  const requested: string[] = [];
  const ok = (async (url: string) => {
    requested.push(url);
    return new Response(
      JSON.stringify({ time: { "1.0.0": "2020-01-01T00:00:00Z" } }),
      { status: 200 },
    );
  }) as unknown as typeof fetch;
  const times = await fetchPublishTimes("@scope/pkg", ok);
  assert.equal(requested[0], "https://registry.npmjs.org/@scope%2Fpkg");
  assert.equal(times["@scope/pkg"]["1.0.0"], "2020-01-01T00:00:00Z");

  const bad = (async () =>
    new Response("nope", { status: 503 })) as unknown as typeof fetch;
  await assert.rejects(fetchPublishTimes("x", bad), /registry returned 503/);
});
