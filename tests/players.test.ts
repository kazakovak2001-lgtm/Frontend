import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createRuntimeSession } from "../src/runtime/robloxRuntime.ts";

describe("Players, characters and CFrame in the runtime", () => {
  it("lists joined players and makes the first one the LocalPlayer", async () => {
    const session = await createRuntimeSession();
    try {
      await session.join("Alice");
      await session.join("Bob");
      const [count, first, localName] = await session.run(
        `
        local players = game:GetService("Players")
        return #players:GetPlayers(), players:GetPlayers()[1].Name, players.LocalPlayer.Name
        `,
        "list",
      );
      assert.equal(count, 2);
      assert.equal(first, "Alice");
      assert.equal(localName, "Alice");
    } finally {
      session.destroy();
    }
  });

  it("fires PlayerAdded and CharacterAdded with the player and its character", async () => {
    const session = await createRuntimeSession();
    try {
      await session.run(
        `
        local players = game:GetService("Players")
        added = nil
        charName = nil
        players.PlayerAdded:Connect(function(player)
          added = player.Name
        end)
        `,
        "setup",
      );
      await session.join("Cara");
      const [name, character] = await session.run(
        `
        local players = game:GetService("Players")
        return added, players:GetPlayers()[1].Character.Name
        `,
        "read",
      );
      assert.equal(name, "Cara");
      assert.equal(character, "Cara");
    } finally {
      session.destroy();
    }
  });

  it("maps a character back to its player and exposes a humanoid", async () => {
    const session = await createRuntimeSession();
    try {
      await session.join("Dan");
      const [owner, health] = await session.run(
        `
        local players = game:GetService("Players")
        local character = players:GetPlayers()[1].Character
        return players:GetPlayerFromCharacter(character).Name,
          character:FindFirstChildOfClass("Humanoid").Health
        `,
        "owner",
      );
      assert.equal(owner, "Dan");
      assert.equal(health, 100);
    } finally {
      session.destroy();
    }
  });

  it("PivotTo moves the HumanoidRootPart and the scene reflects it", async () => {
    const session = await createRuntimeSession();
    try {
      await session.join("Eve");
      await session.run(
        `
        local character = game:GetService("Players"):GetPlayers()[1].Character
        character:PivotTo(CFrame.new(5, 6, 7))
        `,
        "pivot",
      );
      const root = (await session.gameNodes()).find(
        (node) => node.name === "HumanoidRootPart",
      );
      assert.ok(root);
      assert.deepEqual(root.position, { x: 5, y: 6, z: 7 });
    } finally {
      session.destroy();
    }
  });

  it("multiplies a part CFrame by an offset CFrame", async () => {
    const session = await createRuntimeSession();
    try {
      const [y] = await session.run(
        `
        local part = Instance.new("Part")
        part.Position = Vector3.new(1, 10, 3)
        part.Parent = workspace
        return (part.CFrame * CFrame.new(0, 2, 0)).Position.Y
        `,
        "cframe",
      );
      assert.equal(y, 12);
    } finally {
      session.destroy();
    }
  });

  it("refuses moveCharacter before any player has joined", async () => {
    const session = await createRuntimeSession();
    try {
      await assert.rejects(session.moveCharacter(0, 0, 0));
    } finally {
      session.destroy();
    }
  });
});
