import test from "node:test";
import assert from "node:assert/strict";
import {
  formatDuration,
  summarizeRun,
} from "../src/components/workspace/workspaceRun.ts";
import type { WorkspaceExecution } from "../src/services/workspaceReadModel.ts";

function execution(
  steps: Array<[string, string]>,
  extra: Partial<WorkspaceExecution> = {},
): WorkspaceExecution {
  return {
    id: "e1",
    blueprint_id: "b1",
    project_id: "p1",
    status: "completed",
    started_at: "2026-01-01T00:00:00.000Z",
    pipeline_steps: steps.map(([agent, status]) => ({ agent, status })),
    ...extra,
  };
}

test("formats durations in seconds and minutes", () => {
  assert.equal(formatDuration(0), "0 s");
  assert.equal(formatDuration(42_000), "42 s");
  assert.equal(formatDuration(60_000), "1 min");
  assert.equal(formatDuration(72_000), "1 min 12 s");
});

test("a finished run says so, with step counts and duration, and no failure content", () => {
  const summary = summarizeRun({
    status: "completed",
    progress: 100,
    execution: execution(
      [
        ["planner", "completed"],
        ["builder", "completed"],
      ],
      { total_duration_ms: 42_000 },
    ),
  });
  assert.equal(summary.tone, "success");
  assert.equal(summary.headline, "Generation finished: 2 of 2 steps completed");
  assert.equal(summary.detail, "Took 42 s.");
  assert.equal(summary.percent, 100);
  assert.deepEqual(summary.failedAgents, []);
});

test("a running run shows live progress and the current step", () => {
  const summary = summarizeRun({
    status: "running",
    progress: 68,
    currentStep: "Writing RebirthService",
    execution: execution([
      ["planner", "completed"],
      ["builder", "running"],
    ]),
  });
  assert.equal(summary.tone, "active");
  assert.equal(summary.headline, "Generating your game");
  assert.equal(summary.detail, "Writing RebirthService");
  assert.equal(summary.percent, 68);
  assert.equal(summary.stepsDone, 1);
  assert.equal(summary.stepsTotal, 2);
});

test("progress is clamped to 0-100 while running", () => {
  assert.equal(summarizeRun({ status: "running", progress: 140 }).percent, 100);
  assert.equal(summarizeRun({ status: "running", progress: -5 }).percent, 0);
});

test("a failed run names the failed agents in order and keeps the error text", () => {
  const summary = summarizeRun({
    status: "failed",
    progress: 40,
    execution: execution(
      [
        ["planner", "completed"],
        ["builder", "failed"],
        ["qa", "failed"],
      ],
      { status: "failed", error_message: "compile error" },
    ),
  });
  assert.equal(summary.tone, "failed");
  assert.equal(summary.headline, "Generation stopped: 2 steps failed");
  assert.equal(summary.detail, "1 of 3 steps completed before it stopped.");
  assert.deepEqual(summary.failedAgents, ["builder", "qa"]);
  assert.equal(summary.errorMessage, "compile error");
});

test("a single failed step uses the singular and a failed status without steps still reads clearly", () => {
  assert.equal(
    summarizeRun({
      status: "failed",
      progress: 0,
      execution: execution([["builder", "failed"]]),
    }).headline,
    "Generation stopped: 1 step failed",
  );
  assert.equal(
    summarizeRun({ status: "error", progress: 0 }).headline,
    "Generation stopped with an error",
  );
});

test("a run with no state yet never claims progress", () => {
  const summary = summarizeRun({ status: "draft", progress: 0 });
  assert.equal(summary.tone, "idle");
  assert.equal(summary.headline, "No generation has run yet");
  assert.equal(summary.percent, undefined);
});

test("a cancelled run is idle, not failed, and says how far it got", () => {
  const summary = summarizeRun({
    status: "cancelled",
    progress: 30,
    execution: execution([
      ["planner", "completed"],
      ["builder", "pending"],
    ]),
  });
  assert.equal(summary.tone, "idle");
  assert.equal(summary.headline, "Generation was cancelled");
  assert.equal(summary.detail, "1 of 2 steps had completed.");
});
