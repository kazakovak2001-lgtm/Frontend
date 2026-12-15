import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { createRuntimeSession } from "../src/runtime/robloxRuntime.ts";

const MAP_SOURCE = readFileSync(
  new URL("./fixtures/MapBuilderServer.lua", import.meta.url),
  "utf8",
);

describe("MapBuilderServer from a generated game", () => {
  it("builds the platform chain, checkpoints and exit zone", async () => {
    const session = await createRuntimeSession();
    try {
      const [MAP] = await session.run(MAP_SOURCE, "MapBuilderServer");
      const buildAll = (MAP as Record<string, unknown>).buildAll as (
        self: unknown,
      ) => Promise<unknown>;
      await buildAll(MAP);

      const names = (await session.gameNodes()).map((node) => node.name);
      assert.equal(names.filter((name) => /^Platform\d/.test(name)).length, 11);
      assert.equal(names.filter((name) => /Checkpoint/.test(name)).length, 4);
      assert.ok(
        names.some((name) => /Exit/.test(name)),
        "exit zone exists",
      );
    } finally {
      session.destroy();
    }
  });
});
