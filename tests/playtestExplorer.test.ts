import test from "node:test";
import assert from "node:assert/strict";
import {
  playtestExplorerState,
  type PlaytestExplorerState,
} from "../src/components/workspace/playtestExplorerModel.ts";

/**
 * PLAYTEST-EXPLORER-1. The Explorer shows only the files the backend lists.
 * The old outline (Zones, Remotes, Shop, Hud...) was drawn with no data at
 * all. These cases pin that a project with content shows exactly its files,
 * a project without content and missing data show an honest empty or error
 * state, and no structure is ever invented.
 */

// Real listing of the operator project (6 files, GET .../claude-code/files).
const realListing = [
  { path: "INSTALL.md", sizeBytes: 1733 },
  { path: "README.md", sizeBytes: 3371 },
  { path: "ReplicatedStorage/CrystalCollector/Config.luau", sizeBytes: 901 },
  {
    path: "ServerScriptService/CrystalCollector/GameLoopServer.luau",
    sizeBytes: 9295,
  },
  {
    path: "ServerScriptService/CrystalCollector/MapBuilder.luau",
    sizeBytes: 7380,
  },
  {
    path: "StarterPlayerScripts/CrystalCollector/ClientHUD.luau",
    sizeBytes: 5459,
  },
];

/** Names that the old static outline showed and that are not in the package. */
const fictitiousNames = [
  "Zones",
  "Spawn",
  "Props",
  "Remotes",
  "Shop",
  "Hud",
  "Economy",
  "StarterGui",
  "Workspace",
];

function collectNames(state: PlaytestExplorerState): string[] {
  if (state.kind !== "tree") return [];
  const names: string[] = [];
  const walk = (nodes: typeof state.tree) => {
    for (const node of nodes) {
      names.push(node.name);
      walk(node.children);
    }
  };
  walk(state.tree);
  return names;
}

test("a project with content shows exactly its real files and folders", () => {
  const state = playtestExplorerState({
    loading: false,
    error: false,
    files: realListing,
    truncated: false,
  });
  assert.equal(state.kind, "tree");
  if (state.kind !== "tree") return;
  assert.equal(state.fileCount, 6);
  assert.equal(state.truncated, false);

  const names = new Set(collectNames(state));
  for (const expected of [
    "ReplicatedStorage",
    "CrystalCollector",
    "Config.luau",
    "ServerScriptService",
    "GameLoopServer.luau",
    "StarterPlayerScripts",
    "ClientHUD.luau",
    "README.md",
  ]) {
    assert.ok(names.has(expected), `expected real node ${expected}`);
  }
  for (const fake of fictitiousNames) {
    assert.equal(
      names.has(fake),
      false,
      `fictitious node ${fake} must not appear`,
    );
  }
});

test("a truncated listing is reported as truncated", () => {
  const state = playtestExplorerState({
    loading: false,
    error: false,
    files: realListing,
    truncated: true,
  });
  assert.equal(state.kind, "tree");
  if (state.kind === "tree") assert.equal(state.truncated, true);
});

test("a project without content shows the empty state and invents nothing", () => {
  const state = playtestExplorerState({
    loading: false,
    error: false,
    files: [],
  });
  assert.deepEqual(state, { kind: "empty" });
});

test("a listing that was never received shows the empty state, not an outline", () => {
  const state = playtestExplorerState({ loading: false, error: false });
  assert.deepEqual(state, { kind: "empty" });
});

test("entries without a usable path are dropped; if none remain the state is empty", () => {
  const state = playtestExplorerState({
    loading: false,
    error: false,
    files: [
      { path: "", sizeBytes: 10 },
      { path: "   ", sizeBytes: 10 },
      { path: undefined as unknown as string, sizeBytes: 10 },
    ],
  });
  assert.deepEqual(state, { kind: "empty" });
});

test("broken entries are dropped while the valid ones stay visible", () => {
  const state = playtestExplorerState({
    loading: false,
    error: false,
    files: [
      { path: "", sizeBytes: 1 },
      { path: "ServerScriptService/Main.luau", sizeBytes: 2 },
    ],
  });
  assert.equal(state.kind, "tree");
  if (state.kind === "tree") assert.equal(state.fileCount, 1);
});

test("a failed request shows the error state, not stale or invented content", () => {
  const state = playtestExplorerState({ loading: false, error: true });
  assert.deepEqual(state, { kind: "error" });
});

test("while loading the state is loading, even if files are present", () => {
  const state = playtestExplorerState({
    loading: true,
    error: false,
    files: realListing,
  });
  assert.deepEqual(state, { kind: "loading" });
});
