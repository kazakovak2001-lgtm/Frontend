import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createRuntimeSession, isPart } from "../src/runtime/robloxRuntime.ts";

describe("robloxRuntime (Luau through luau-web)", () => {
  it("builds a parent tree from Luau and keeps both sides consistent", async () => {
    const session = await createRuntimeSession();
    try {
      await session.run(
        `
        local folder = Instance.new("Folder")
        folder.Name = "Map"
        folder.Parent = workspace
        local floor = Instance.new("Part")
        floor.Name = "Floor"
        floor.Parent = folder
        `,
        "tree",
      );
      const nodes = await session.gameNodes();
      const map = nodes.find((n) => n.name === "Map");
      const floor = nodes.find((n) => n.name === "Floor");
      assert.ok(map && floor, "both nodes exist");
      assert.equal(floor.parentId, map.id);
      assert.deepEqual(map.childIds, [floor.id]);
      const all = await session.nodes();
      const workspaceNode = all.find((n) => n.className === "Workspace");
      assert.ok(workspaceNode);
      assert.deepEqual(workspaceNode.childIds, [map.id]);
    } finally {
      session.destroy();
    }
  });

  it("applies Vector3 and Color3 values written from Luau", async () => {
    const session = await createRuntimeSession();
    try {
      await session.run(
        `
        local part = Instance.new("Part")
        part.Name = "Crystal"
        part.Position = Vector3.new(4, 5, 6)
        part.Size = Vector3.new(2, 2, 2)
        part.Color = Color3.fromRGB(255, 0, 0)
        part.Parent = workspace
        `,
        "values",
      );
      const [crystal] = await session.gameNodes();
      assert.deepEqual(crystal.position, { x: 4, y: 5, z: 6 });
      assert.equal(crystal.size.x, 2);
      assert.equal(crystal.color.r, 1);
      assert.equal(crystal.color.g, 0);
      assert.equal(isPart(crystal), true);
    } finally {
      session.destroy();
    }
  });

  it("removes a destroyed node from the live tree", async () => {
    const session = await createRuntimeSession();
    try {
      const [message] = await session.run(
        `
        local part = Instance.new("Part")
        part.Name = "Trap"
        part.Parent = workspace
        return part:Destroy()
        `,
        "destroy",
      );
      assert.equal(message, "destroyed:Trap");
      assert.equal((await session.gameNodes()).length, 0);
    } finally {
      session.destroy();
    }
  });

  it("fails loudly on an API outside the supported surface", async () => {
    const session = await createRuntimeSession();
    try {
      await assert.rejects(
        session.run(
          `return game:GetService("CollectionService")`,
          "unsupported",
        ),
      );
    } finally {
      session.destroy();
    }
  });

  it("resolves supported services and rejects unknown ones", async () => {
    const session = await createRuntimeSession();
    try {
      const [sameWorkspace, players] = await session.run(
        `return game:GetService("Workspace"), game:GetService("Players")`,
        "services",
      );
      assert.ok(sameWorkspace && players);
      await assert.rejects(
        session.run(`return game:GetService("Debris")`, "unknown-service"),
      );
    } finally {
      session.destroy();
    }
  });

  it("finds, lists and classifies children from Luau", async () => {
    const session = await createRuntimeSession();
    try {
      const [count, found, missing, isPart, isBasePart, isFolder] =
        await session.run(
          `
        local folder = Instance.new("Folder")
        folder.Name = "Holder"
        folder.Parent = workspace
        local a = Instance.new("Part")
        a.Name = "A"
        a.Parent = folder
        local b = Instance.new("Part")
        b.Name = "B"
        b.Parent = folder
        local holder = workspace:FindFirstChild("Holder")
        return #holder:GetChildren(), holder:FindFirstChild("B") ~= nil, holder:FindFirstChild("Z"), a:IsA("Part"), a:IsA("BasePart"), a:IsA("Folder")
        `,
          "children",
        );
      assert.equal(count, 2);
      assert.equal(found, true);
      assert.equal(missing, null);
      assert.equal(isPart, true);
      assert.equal(isBasePart, true);
      assert.equal(isFolder, false);
    } finally {
      session.destroy();
    }
  });

  it("fails loudly when WaitForChild finds nothing, because nothing can wait", async () => {
    const session = await createRuntimeSession();
    try {
      await assert.rejects(
        session.run(`return workspace:WaitForChild("Missing")`, "wait"),
      );
    } finally {
      session.destroy();
    }
  });

  it("exposes the Enum values used by generated maps", async () => {
    const session = await createRuntimeSession();
    try {
      const [material, partType] = await session.run(
        `return Enum.Material.Neon, Enum.PartType.Ball`,
        "enum",
      );
      assert.equal(material, "Neon");
      assert.equal(partType, "Ball");
    } finally {
      session.destroy();
    }
  });
});
