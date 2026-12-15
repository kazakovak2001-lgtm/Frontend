import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import * as THREE from "three";
import { createRuntimeSession } from "../src/runtime/robloxRuntime.ts";
import { callLuaMethod } from "./luaTable.ts";
import { buildScene } from "../src/runtime/threeScene.ts";

const MAP_SOURCE = readFileSync(
  new URL("./fixtures/MapBuilderServer.lua", import.meta.url),
  "utf8",
);

describe("generated map in the Three.js scene", () => {
  it("renders the parts inside trap Models as well as loose parts", async () => {
    const session = await createRuntimeSession();
    try {
      const [MAP] = await session.run(MAP_SOURCE, "MapBuilderServer");
      callLuaMethod(MAP, "buildAll");
      const nodes = await session.gameNodes();
      const parts = nodes.filter((node) => node.className === "Part");
      const models = nodes.filter((node) => node.className === "Model");
      assert.ok(models.length > 0, "the map contains Models");

      const scene = buildScene(nodes);
      const meshes = scene.children.filter(
        (child): child is THREE.Mesh => child instanceof THREE.Mesh,
      );
      assert.equal(
        meshes.length,
        parts.length,
        "one mesh per Part at any depth",
      );
    } finally {
      session.destroy();
    }
  });
});
