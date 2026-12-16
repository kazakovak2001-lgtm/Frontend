import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createRuntimeSession } from "../src/runtime/robloxRuntime.ts";

describe("CanCollide", () => {
  it("defaults to true and follows the script", async () => {
    const session = await createRuntimeSession();
    try {
      await session.run(
        `
          local solid = Instance.new("Part")
          solid.Name = "Solid"
          solid.Parent = workspace

          local ghost = Instance.new("Part")
          ghost.Name = "Ghost"
          ghost.CanCollide = false
          ghost.Parent = workspace
        `,
        "collide",
      );

      const nodes = await session.gameNodes();
      const byName = new Map(nodes.map((node) => [node.name, node]));
      assert.equal(byName.get("Solid")?.canCollide, true);
      assert.equal(byName.get("Ghost")?.canCollide, false);
    } finally {
      session.destroy();
    }
  });

  it("lets a character standing on a part touch a part just below its feet", async () => {
    const session = await createRuntimeSession();
    try {
      await session.join("Tess");
      await session.run(
        `
          touched = 0
          local pad = Instance.new("Part")
          pad.Name = "Pad"
          pad.Position = Vector3.new(0, 0.5, 0)
          pad.Size = Vector3.new(4, 1, 4)
          pad.Parent = workspace
          pad.Touched:Connect(function() touched += 1 end)
        `,
        "pad",
      );

      // Standing on the pad: the root is 3 studs above the feet, which rest on its top.
      await session.moveCharacter(0, 4, 0);
      const [touched] = await session.run("return touched", "read");

      assert.equal(touched, 1);
    } finally {
      session.destroy();
    }
  });
});
