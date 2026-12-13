import assert from "node:assert/strict";
import test from "node:test";
import {
  parseEconomyView,
  parsePlaytestView,
  parseQualityResult,
} from "../src/components/workspace/qualityReport.ts";

const playtest = {
  schemaVersion: 1,
  evidenceKind: "static-analysis",
  projectId: "p1",
  generatedAt: 1,
  runtime: { status: "not-measured", reason: "No play session was performed." },
  findingCounts: {
    critical: 1,
    warning: 2,
    suggestion: 3,
    optimization: 4,
    total: 10,
  },
  issues: [],
  systems: [
    {
      system: "Economy",
      status: "fail",
      counts: {
        critical: 1,
        warning: 0,
        suggestion: 0,
        optimization: 0,
        total: 1,
      },
    },
    {
      system: "UI",
      status: "pass",
      counts: {
        critical: 0,
        warning: 0,
        suggestion: 0,
        optimization: 0,
        total: 0,
      },
    },
    { system: "Broken", status: "excellent", counts: { total: 1 } },
    "garbage",
  ],
  performance: {},
  recommendations: [],
  summary: "10 findings.",
};

const economy = {
  model: { currency: "Coins", stability: 72.5, netFlow: 1.25 },
  simulation: { ticks: 200, finalBalance: 4000, growthRate: 0.5 },
  report: { healthScore: 81.25, imbalances: 2, critical: 0 },
  patch: { adjustments: 3, confidence: 0.6 },
  feedback: {},
};

test("playtest report is read as static analysis without inventing a score", () => {
  const view = parsePlaytestView(playtest);
  assert.ok(view);
  assert.equal(view.runtimeStatus, "not-measured");
  assert.equal(view.evidenceKind, "static-analysis");
  assert.deepEqual(view.counts, playtest.findingCounts);
  assert.deepEqual(
    view.systems.map((s) => [s.system, s.status, s.total]),
    [
      ["Economy", "fail", 1],
      ["UI", "pass", 0],
    ],
  );
  assert.equal("score" in view, false);
});

test("economy analysis keeps healthScore as a model score and tolerates gaps", () => {
  const view = parseEconomyView(economy);
  assert.ok(view);
  assert.equal(view.healthScore, 81.25);
  assert.equal(view.adjustments, 3);
  const sparse = parseEconomyView({ report: economy.report });
  assert.ok(sparse);
  assert.equal(sparse.stability, undefined);
  assert.equal(sparse.confidence, undefined);
});

test("unrecognised or malformed payloads fall back to the generic summary", () => {
  const bad: unknown[] = [
    undefined,
    null,
    7,
    "x",
    [],
    {},
    { agents: [], status: {} },
    { ...playtest, runtime: undefined },
    { ...playtest, evidenceKind: "" },
    { ...playtest, findingCounts: { ...playtest.findingCounts, total: "10" } },
    { ...playtest, findingCounts: { critical: 0 } },
    { report: { healthScore: "81", imbalances: 2, critical: 0 } },
    { report: { healthScore: Number.NaN, imbalances: 2, critical: 0 } },
    { report: { healthScore: 80, imbalances: 2 } },
  ];
  for (const value of bad) {
    assert.equal(parseQualityResult(value), undefined, JSON.stringify(value));
  }
});

test("a future measured runtime is reported as such, not hidden", () => {
  const view = parsePlaytestView({
    ...playtest,
    runtime: { status: "measured" },
    evidenceKind: "runtime-session",
  });
  assert.ok(view);
  assert.equal(view.runtimeStatus, "measured");
  assert.equal(view.runtimeReason, undefined);
});

test("playtest and economy payloads are distinguished", () => {
  assert.equal(parseQualityResult(playtest)?.kind, "playtest");
  assert.equal(parseQualityResult(economy)?.kind, "economy");
});
