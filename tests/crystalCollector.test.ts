import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { createRuntimeSession } from "../src/runtime/robloxRuntime.ts";

const fixture = (path: string) =>
  readFileSync(
    new URL(`./fixtures/crystal-collector/Scripts/${path}`, import.meta.url),
    "utf8",
  );

describe("Crystal Collector running in the runtime", () => {
  it("loads the modules, starts the game, and collects a crystal on contact", async () => {
    const session = await createRuntimeSession();
    try {
      await session.join("Player");
      await session.addModule(
        "CrystalCollectorServer",
        fixture("Server/CrystalCollectorServer.server.lua"),
      );
      await session.addModule(
        "MapBuilderServer",
        fixture("Server/MapBuilderServer.server.lua"),
      );
      await session.addModule(
        "TrapControllerServer",
        fixture("Server/TrapControllerServer.server.lua"),
      );
      await session.run(fixture("Server/GameSetupServer.server.lua"), "setup");
      await session.run(
        fixture("Client/PlayerController.client.lua"),
        "client-player",
      );
      await session.run(fixture("Client/HUD.client.lua"), "client-hud");

      const all = await session.gameNodes();
      const byId = new Map(all.map((node) => [node.id, node]));
      const core = all.find(
        (node) =>
          node.name === "Core" &&
          node.parentId !== null &&
          /^Crystal\d/.test(byId.get(node.parentId)?.name ?? ""),
      );
      assert.ok(core, "a crystal exists in the world");

      await session.moveCharacter(
        core.position.x,
        core.position.y,
        core.position.z,
      );
      await new Promise((resolve) => setTimeout(resolve, 300));

      const texts = (await session.gui()).map((element) => element.text);
      assert.ok(
        texts.includes("Crystals: 1 / 10"),
        `HUD shows one crystal: ${texts}`,
      );
      assert.ok(
        texts.some((text) => text.startsWith("Time: ")),
        "HUD shows the timer",
      );
    } finally {
      session.destroy();
    }
  });
});
