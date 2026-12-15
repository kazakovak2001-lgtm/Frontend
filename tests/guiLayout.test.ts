import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { layoutGui, type GuiElement } from "../src/runtime/guiLayout.ts";
import { createRuntimeSession } from "../src/runtime/robloxRuntime.ts";

function element(
  partial: Partial<GuiElement> &
    Pick<GuiElement, "id" | "className" | "parentId">,
): GuiElement {
  return {
    text: "",
    textColor: { r: 1, g: 1, b: 1 },
    textSize: 14,
    font: "SourceSans",
    textXAlignment: "Center",
    textYAlignment: "Center",
    background: { r: 1, g: 1, b: 1 },
    backgroundTransparency: 0,
    visible: true,
    size: { xScale: 0, xOffset: 0, yScale: 0, yOffset: 0 },
    position: { xScale: 0, xOffset: 0, yScale: 0, yOffset: 0 },
    ...partial,
  };
}

describe("layoutGui", () => {
  it("resolves scale and offset against the parent box", () => {
    const gui = element({ id: 1, className: "ScreenGui", parentId: null });
    const frame = element({
      id: 2,
      className: "Frame",
      parentId: 1,
      size: { xScale: 0, xOffset: 200, yScale: 0, yOffset: 60 },
      position: { xScale: 1, xOffset: -220, yScale: 0, yOffset: 20 },
    });
    const label = element({
      id: 3,
      className: "TextLabel",
      parentId: 2,
      size: { xScale: 1, xOffset: 0, yScale: 1, yOffset: 0 },
    });
    const [frameBox, labelBox] = layoutGui([gui, frame, label], {
      width: 1000,
      height: 500,
    });
    assert.deepEqual(
      [frameBox.left, frameBox.top, frameBox.width, frameBox.height],
      [780, 20, 200, 60],
    );
    assert.deepEqual(
      [labelBox.left, labelBox.top, labelBox.width, labelBox.height],
      [780, 20, 200, 60],
    );
  });

  it("hides a hidden element together with its children", () => {
    const gui = element({ id: 1, className: "ScreenGui", parentId: null });
    const panel = element({
      id: 2,
      className: "Frame",
      parentId: 1,
      visible: false,
    });
    const child = element({ id: 3, className: "TextLabel", parentId: 2 });
    assert.deepEqual(
      layoutGui([gui, panel, child], { width: 100, height: 100 }),
      [],
    );
  });
});

describe("session.gui", () => {
  it("reports the HUD built under PlayerGui with its UDim2 values", async () => {
    const session = await createRuntimeSession();
    try {
      await session.join("Ivy");
      await session.run(
        `
        local gui = Instance.new("ScreenGui")
        gui.Parent = game:GetService("Players"):GetPlayers()[1]:WaitForChild("PlayerGui")
        local label = Instance.new("TextLabel")
        label.Text = "Crystals: 3"
        label.Size = UDim2.new(0, 200, 0, 60)
        label.Position = UDim2.new(0, 20, 0, 20)
        label.Parent = gui
        `,
        "hud",
      );
      const elements = await session.gui();
      const label = elements.find((el) => el.className === "TextLabel");
      assert.ok(label);
      assert.equal(label.text, "Crystals: 3");
      assert.deepEqual(label.size, {
        xScale: 0,
        xOffset: 200,
        yScale: 0,
        yOffset: 60,
      });
      assert.deepEqual(label.position, {
        xScale: 0,
        xOffset: 20,
        yScale: 0,
        yOffset: 20,
      });
      assert.equal(label.textColor.r, 1);
      const boxes = layoutGui(elements, { width: 800, height: 600 });
      const box = boxes.find((b) => b.id === label.id);
      assert.deepEqual(
        [box?.left, box?.top, box?.width, box?.height],
        [20, 20, 200, 60],
      );
    } finally {
      session.destroy();
    }
  });
});
