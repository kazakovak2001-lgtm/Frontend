import test from "node:test";
import assert from "node:assert/strict";
import {
  describePipeline,
  groupAgents,
  summarizeAgents,
} from "../src/components/workspace/workspaceAgents.ts";
import type { Agent, AgentStatus } from "../src/types/index.ts";

function agent(id: string, status: AgentStatus, progress?: number): Agent {
  return {
    id,
    name: id,
    role: "role",
    description: "description",
    status,
    progress,
    icon: "Bot",
  };
}

test("groups agents by what the user needs to know", () => {
  const groups = groupAgents([
    agent("a", "completed"),
    agent("b", "queued"),
    agent("c", "running"),
    agent("d", "error"),
    agent("e", "idle"),
    agent("f", "unknown"),
  ]);
  assert.deepEqual(
    groups.attention.map((a) => a.id),
    ["d"],
  );
  // Running comes before queued even though queued was listed first.
  assert.deepEqual(
    groups.active.map((a) => a.id),
    ["c", "b"],
  );
  assert.deepEqual(
    groups.completed.map((a) => a.id),
    ["a"],
  );
  assert.deepEqual(
    groups.waiting.map((a) => a.id),
    ["e", "f"],
  );
});

test("keeps the registry order inside a group", () => {
  const groups = groupAgents([
    agent("x", "completed"),
    agent("y", "completed"),
    agent("z", "completed"),
  ]);
  assert.deepEqual(
    groups.completed.map((a) => a.id),
    ["x", "y", "z"],
  );
});

test("summarizes counts and whether anything was reported", () => {
  const summary = summarizeAgents([
    agent("a", "completed"),
    agent("b", "completed"),
    agent("c", "running"),
    agent("d", "error"),
    agent("e", "unknown"),
  ]);
  assert.deepEqual(summary, {
    total: 5,
    running: 1,
    queued: 0,
    completed: 2,
    failed: 1,
    waiting: 1,
    anyReported: true,
  });
});

test("describes the pipeline in one short line and omits zero counts", () => {
  assert.equal(
    describePipeline(
      summarizeAgents([
        agent("a", "completed"),
        agent("b", "completed"),
        agent("c", "running"),
        agent("d", "queued"),
        agent("e", "idle"),
      ]),
    ),
    "1 running · 1 queued · 2 done · 1 waiting",
  );
  assert.equal(
    describePipeline(summarizeAgents([agent("a", "error")])),
    "1 failed",
  );
});

test("never infers a run from agents with no reported status", () => {
  const allUnknown = summarizeAgents([
    agent("a", "unknown"),
    agent("b", "unknown"),
  ]);
  assert.equal(allUnknown.anyReported, false);
  assert.equal(describePipeline(allUnknown), "No run reported yet");
  assert.equal(describePipeline(summarizeAgents([])), "No agents reported");
});
