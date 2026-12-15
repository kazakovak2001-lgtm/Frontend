import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildGameProgram,
  isEmptyProgram,
} from "../src/runtime/gameProgram.ts";

describe("buildGameProgram", () => {
  it("groups generated Luau by the kind in its header and orders the load", () => {
    const program = buildGameProgram([
      {
        path: "Scripts/Client/HUD.client.lua",
        content: "-- LocalScript: HUD (StarterGui > HUD)\nprint('hud')",
      },
      {
        path: "Scripts/Server/GameSetupServer.server.lua",
        content:
          "-- ServerScript: GameSetup (Workspace > GameSetup)\nrequire(x)",
      },
      {
        path: "Scripts/Server/CrystalCollectorServer.server.lua",
        content:
          "-- ModuleScript: CrystalCollectorServer (ReplicatedStorage)\nreturn {}",
      },
      {
        path: "README.md",
        content: "-- not Luau",
      },
    ]);

    assert.deepEqual(
      program.modules.map((script) => script.name),
      ["CrystalCollectorServer"],
    );
    assert.deepEqual(
      program.serverScripts.map((script) => script.name),
      ["GameSetup"],
    );
    assert.deepEqual(
      program.clientScripts.map((script) => script.name),
      ["HUD"],
    );
    assert.equal(isEmptyProgram(program), false);
  });

  it("falls back to the file name when there is no header", () => {
    const program = buildGameProgram([
      { path: "Scripts/Server/Loose.server.lua", content: "print(1)" },
      { path: "Scripts/Client/Other.client.luau", content: "print(2)" },
    ]);

    assert.deepEqual(
      program.serverScripts.map((script) => script.name),
      ["Loose"],
    );
    assert.deepEqual(
      program.clientScripts.map((script) => script.name),
      ["Other"],
    );
  });

  it("reports an empty program when no Luau is present", () => {
    assert.equal(
      isEmptyProgram(buildGameProgram([{ path: "README.md", content: "x" }])),
      true,
    );
  });
});
