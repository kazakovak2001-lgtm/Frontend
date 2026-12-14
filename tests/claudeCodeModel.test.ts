import test from "node:test";
import assert from "node:assert/strict";
import {
  buildFileTree,
  canRetryTask,
  canStartBuild,
  describeTaskStatus,
  latestTask,
  type ClaudeCodeStatus,
  type ClaudeCodeTask,
} from "../src/components/workspace/claudeCodeModel.ts";

function task(overrides: Partial<ClaudeCodeTask>): ClaudeCodeTask {
  return {
    taskId: "t1",
    projectId: "p1",
    mode: "create",
    status: "succeeded",
    createdAt: "2026-12-14T10:00:00.000Z",
    updatedAt: "2026-12-14T10:00:00.000Z",
    startedAt: "2026-12-14T10:00:00.000Z",
    finishedAt: null,
    exitCode: 0,
    error: null,
    summary: null,
    files: [],
    filesTruncated: false,
    logPath: ".generation/logs/t1.log",
    progress: [],
    retryOf: null,
    ...overrides,
  };
}

const READY: ClaudeCodeStatus = {
  enabled: true,
  model: "sonnet",
  state: "ready",
  authMethod: "claude.ai",
};

test("an unrecognized task status is never shown as success", () => {
  const described = describeTaskStatus("mystery");
  assert.notEqual(described.tone, "success");
  assert.match(described.label, /Unknown status/);
});

test("a restart-interrupted task is labelled as interrupted, not failed", () => {
  assert.equal(
    describeTaskStatus("interrupted").label,
    "Interrupted by restart",
  );
  assert.equal(describeTaskStatus("interrupted").tone, "warning");
});

test("only non-successful terminal tasks can be retried", () => {
  assert.equal(canRetryTask(task({ status: "failed" })), true);
  assert.equal(canRetryTask(task({ status: "interrupted" })), true);
  assert.equal(canRetryTask(task({ status: "timed_out" })), true);
  assert.equal(canRetryTask(task({ status: "succeeded" })), false);
  assert.equal(canRetryTask(task({ status: "running" })), false);
});

test("the latest task is the newest by creation time", () => {
  const older = task({ taskId: "old", createdAt: "2026-12-14T09:00:00.000Z" });
  const newer = task({ taskId: "new", createdAt: "2026-12-14T11:00:00.000Z" });
  assert.equal(latestTask([older, newer])?.taskId, "new");
  assert.equal(latestTask([]), undefined);
});

test("the file tree nests folders, lists them first and keeps sizes", () => {
  const tree = buildFileTree([
    { path: "default.project.json", sizeBytes: 20 },
    { path: "src/server/Main.server.lua", sizeBytes: 100 },
    { path: "src/shared/Config.lua", sizeBytes: 50 },
  ]);
  assert.deepEqual(
    tree.map((node) => node.name),
    ["src", "default.project.json"],
  );
  const src = tree[0];
  assert.equal(src.kind, "directory");
  assert.deepEqual(
    src.children.map((node) => node.name),
    ["server", "shared"],
  );
  const main = src.children[0].children[0];
  assert.equal(main.path, "src/server/Main.server.lua");
  assert.equal(main.sizeBytes, 100);
});

test("Build is blocked while the engine is disabled or not signed in", () => {
  assert.equal(canStartBuild(undefined, []).allowed, false);
  assert.equal(canStartBuild({ ...READY, enabled: false }, []).allowed, false);
  const unauth = canStartBuild(
    {
      enabled: true,
      model: "sonnet",
      state: "unauthenticated",
      reason: "Not logged in.",
    },
    [],
  );
  assert.equal(unauth.allowed, false);
  assert.equal(unauth.reason, "Not logged in.");
});

test("Build is blocked while another task for the project runs", () => {
  const result = canStartBuild(READY, [task({ status: "running" })]);
  assert.equal(result.allowed, false);
  assert.match(String(result.reason), /already running/);
});

test("Build is allowed when the engine is ready and idle", () => {
  assert.deepEqual(canStartBuild(READY, [task({ status: "succeeded" })]), {
    allowed: true,
    reason: null,
  });
});
