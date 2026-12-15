import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createRuntimeSession } from "../src/runtime/robloxRuntime.ts";

async function withCoin<T>(
  body: (
    session: Awaited<ReturnType<typeof createRuntimeSession>>,
  ) => Promise<T>,
): Promise<T> {
  const session = await createRuntimeSession();
  try {
    await session.join("Alice");
    await session.run(
      `
      coin = Instance.new("Part")
      coin.Name = "Coin"
      coin.Size = Vector3.new(4, 4, 4)
      coin.Position = Vector3.new(10, 0, 0)
      coin.Parent = workspace
      hits = 0
      owner = nil
      connection = coin.Touched:Connect(function(what)
        hits += 1
        owner = what:FindFirstAncestorOfClass("Model").Name
      end)
      `,
      "coin",
    );
    return await body(session);
  } finally {
    session.destroy();
  }
}

describe("Touched events driven by the simulated character", () => {
  it("fires once when the character starts overlapping a part", () =>
    withCoin(async (session) => {
      await session.moveCharacter(10, 0, 0);
      await session.moveCharacter(10.5, 0, 0);
      const [hits] = await session.run(`return hits`, "read");
      assert.equal(hits, 1);
    }));

  it("fires again only after the character leaves and re-enters", () =>
    withCoin(async (session) => {
      await session.moveCharacter(10, 0, 0);
      await session.moveCharacter(100, 0, 0);
      await session.moveCharacter(10, 0, 0);
      const [hits] = await session.run(`return hits`, "read");
      assert.equal(hits, 2);
    }));

  it("gives the handler the character model through FindFirstAncestorOfClass", () =>
    withCoin(async (session) => {
      await session.moveCharacter(10, 0, 0);
      const [owner] = await session.run(`return owner`, "read");
      assert.equal(owner, "Alice");
    }));

  it("stops firing after Disconnect", () =>
    withCoin(async (session) => {
      await session.run(`connection:Disconnect()`, "disconnect");
      await session.moveCharacter(10, 0, 0);
      const [hits] = await session.run(`return hits`, "read");
      assert.equal(hits, 0);
    }));
});
