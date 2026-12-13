import assert from "node:assert/strict";
import { test } from "node:test";
import { createDesignSaveQueue } from "../src/services/designSaveQueue.ts";

function deferred() {
  let resolve!: () => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

test("saves are sent one after another in submission order", async () => {
  const sent: string[] = [];
  const first = deferred();
  const queue = createDesignSaveQueue<string>(async (patch) => {
    sent.push(`start ${patch}`);
    if (patch === "A") await first.promise;
    sent.push(`end ${patch}`);
  });
  const a = queue.enqueue("A");
  const b = queue.enqueue("B");
  await Promise.resolve();
  assert.deepEqual(sent, ["start A"]);
  first.resolve();
  assert.deepEqual(await Promise.all([a, b]), [true, true]);
  assert.deepEqual(sent, ["start A", "end A", "start B", "end B"]);
});

test("a save queued behind a failed one is not sent", async () => {
  const sent: string[] = [];
  const aborted: string[] = [];
  const first = deferred();
  const queue = createDesignSaveQueue<string>(
    async (patch) => {
      sent.push(patch);
      if (patch === "A") await first.promise;
    },
    { onAborted: (patch) => aborted.push(patch) },
  );
  const a = queue.enqueue("A");
  const b = queue.enqueue("B");
  first.reject(new Error("offline"));
  assert.deepEqual(await Promise.all([a, b]), [false, false]);
  assert.deepEqual(sent, ["A"]);
  assert.deepEqual(aborted, ["B"]);
  assert.equal(await queue.settled(), false);
});

test("a retry after a failure is sent because nothing is pending", async () => {
  let fail = true;
  const sent: string[] = [];
  const queue = createDesignSaveQueue<string>(async (patch) => {
    sent.push(patch);
    if (fail) throw new Error("offline");
  });
  assert.equal(await queue.enqueue("A"), false);
  fail = false;
  assert.equal(await queue.enqueue("A+B"), true);
  assert.deepEqual(sent, ["A", "A+B"]);
});
