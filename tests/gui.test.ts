import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createRuntimeSession } from "../src/runtime/robloxRuntime.ts";

describe("GUI objects in the runtime", () => {
  it("builds a HUD under the player's PlayerGui with UDim2 positions", async () => {
    const session = await createRuntimeSession();
    try {
      await session.join("Gina");
      const [text, width, scale, offset, reset, size] = await session.run(
        `
        local gui = Instance.new("ScreenGui")
        gui.Name = "HUD"
        gui.Parent = game:GetService("Players"):GetPlayers()[1]:WaitForChild("PlayerGui")
        local label = Instance.new("TextLabel")
        label.Text = "Crystals: 0"
        label.Size = UDim2.new(0, 200, 0, 60)
        label.Position = UDim2.new(1, -220, 0, 20)
        label.Parent = gui
        return label.Text, label.Size.X.Offset, label.Position.X.Scale, label.Position.X.Offset, gui.ResetOnSpawn, label.TextSize
        `,
        "hud",
      );
      assert.equal(text, "Crystals: 0");
      assert.equal(width, 200);
      assert.equal(scale, 1);
      assert.equal(offset, -220);
      assert.equal(reset, true);
      assert.equal(size, 14);
    } finally {
      session.destroy();
    }
  });

  it("gives frames and labels Roblox defaults and resolves enums", async () => {
    const session = await createRuntimeSession();
    try {
      const [transparency, visible, font, align] = await session.run(
        `
        local frame = Instance.new("Frame")
        local label = Instance.new("TextLabel")
        return label.BackgroundTransparency, frame.Visible, label.Font, Enum.TextXAlignment.Right
        `,
        "defaults",
      );
      assert.equal(transparency, 1);
      assert.equal(visible, true);
      assert.equal(font, "SourceSans");
      assert.equal(align, "Right");
    } finally {
      session.destroy();
    }
  });

  it("keeps GUI positions numeric in the node view", async () => {
    const session = await createRuntimeSession();
    try {
      await session.join("Hal");
      await session.run(
        `
        local gui = Instance.new("ScreenGui")
        gui.Parent = game:GetService("Players"):GetPlayers()[1]:WaitForChild("PlayerGui")
        local frame = Instance.new("Frame")
        frame.Position = UDim2.new(0, 10, 0, 10)
        frame.Parent = gui
        `,
        "gui-view",
      );
      for (const node of await session.nodes()) {
        assert.ok(
          Number.isFinite(node.position.x),
          `${node.className} x is finite`,
        );
        assert.ok(
          Number.isFinite(node.position.y),
          `${node.className} y is finite`,
        );
      }
    } finally {
      session.destroy();
    }
  });
});
