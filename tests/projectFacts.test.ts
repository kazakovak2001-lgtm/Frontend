import test from "node:test";
import assert from "node:assert/strict";
import { projectFacts } from "../src/components/workspace/projectFacts.ts";

/**
 * PROJECT-FACTS-HEADER-1. The workspace header shows the facts chosen at
 * creation. Unset values are left out, never replaced by a default.
 */

test("shows the chosen type, difficulty and players in order", () => {
  assert.deepEqual(
    projectFacts({
      gameType: "adventure",
      difficulty: "Medium",
      players: "1-10",
    }),
    ["adventure", "Medium", "1-10"],
  );
});

test("leaves out values that were not set instead of inventing them", () => {
  assert.deepEqual(projectFacts({ gameType: "adventure" }), ["adventure"]);
  assert.deepEqual(projectFacts({}), []);
});

test("blank and whitespace-only values are treated as unset", () => {
  assert.deepEqual(
    projectFacts({ gameType: "  ", difficulty: "Hard", players: "" }),
    ["Hard"],
  );
});
