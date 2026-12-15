import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createRuntimeSession } from "../src/runtime/robloxRuntime.ts";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe("task scheduling in the runtime", () => {
  it("task.wait in the main chunk blocks the script for the requested time", async () => {
    const session = await createRuntimeSession();
    try {
      const started = performance.now();
      await session.run(`task.wait(0.1)`, "wait-main");
      assert.ok(performance.now() - started >= 90, "waited about 100 ms");
    } finally {
      session.destroy();
    }
  });

  it("task.spawn runs concurrently and returns control before the loop ends", async () => {
    const session = await createRuntimeSession();
    try {
      await session.run(
        `
        ticks = 0
        task.spawn(function()
          for i = 1, 5 do
            ticks += 1
            task.wait(0.02)
          end
        end)
        `,
        "spawn",
      );
      const [early] = await session.run(`return ticks`, "early");
      assert.equal(early, 1, "the first step runs before the call returns");
      await sleep(200);
      const [late] = await session.run(`return ticks`, "late");
      assert.equal(late, 5);
    } finally {
      session.destroy();
    }
  });

  it("task.delay calls its function only after the delay", async () => {
    const session = await createRuntimeSession();
    try {
      await session.run(
        `fired = false  task.delay(0.05, function() fired = true end)`,
        "delay",
      );
      const [immediately] = await session.run(`return fired`, "before");
      assert.equal(immediately, false);
      await sleep(150);
      const [afterward] = await session.run(`return fired`, "after");
      assert.equal(afterward, true);
    } finally {
      session.destroy();
    }
  });

  it("surfaces an error raised inside a spawned task", async () => {
    const session = await createRuntimeSession();
    try {
      await assert.rejects(
        session.run(`task.spawn(function() error("boom") end)`, "spawn-error"),
      );
    } finally {
      session.destroy();
    }
  });
});
