import assert from "node:assert/strict";
import { describe, it } from "node:test";
import * as THREE from "three";
import { createRuntimeSession } from "../src/runtime/robloxRuntime.ts";
import { buildScene } from "../src/runtime/threeScene.ts";
import { DEMO_SCENE } from "../src/runtime/demoScene.ts";

describe("threeScene (runtime nodes to Three.js meshes)", () => {
  it("creates one mesh per Part with the Luau position, size and colour", async () => {
    const session = await createRuntimeSession();
    try {
      await session.run(
        `
        local part = Instance.new("Part")
        part.Name = "Block"
        part.Size = Vector3.new(2, 3, 4)
        part.Position = Vector3.new(5, 6, 7)
        part.Color = Color3.fromRGB(255, 0, 0)
        part.Parent = workspace
        local folder = Instance.new("Folder")
        folder.Parent = workspace
        `,
        "scene",
      );
      const scene = buildScene(await session.gameNodes());
      const meshes = scene.children.filter(
        (child): child is THREE.Mesh => child instanceof THREE.Mesh,
      );
      assert.equal(meshes.length, 1, "the Folder adds no mesh");
      const [mesh] = meshes;
      assert.equal(mesh.name, "Block");
      assert.deepEqual(mesh.position.toArray(), [5, 6, 7]);
      const box = mesh.geometry.parameters as {
        width: number;
        height: number;
        depth: number;
      };
      assert.deepEqual([box.width, box.height, box.depth], [2, 3, 4]);
      const material = mesh.material as THREE.MeshStandardMaterial;
      assert.equal(material.color.r, 1);
      assert.equal(material.color.g, 0);
    } finally {
      session.destroy();
    }
  });

  it("builds the demo scene with its platforms and crystal", async () => {
    const session = await createRuntimeSession();
    try {
      await session.join("Player");
      await session.run(DEMO_SCENE, "demo");
      const scene = buildScene(await session.gameNodes());
      const names = scene.children
        .filter((child): child is THREE.Mesh => child instanceof THREE.Mesh)
        .map((mesh) => mesh.name)
        .sort();
      assert.deepEqual(names, [
        "Crystal",
        "HumanoidRootPart",
        "Platform0",
        "Platform1",
        "Platform2",
        "Platform3",
        "Platform4",
      ]);
    } finally {
      session.destroy();
    }
  });
});
