import assert from "node:assert/strict";
import { test } from "node:test";
import {
  parseCoPilotProposals,
  buildProposalPatch,
} from "../src/components/workspace/chatProposalsCore.ts";
import type { Project } from "../src/types/index.ts";

const makeProject = (overrides: Partial<Project> = {}): Project => ({
  id: "proj-test",
  name: "Test Game",
  description: "A test",
  gameType: "Simulator",
  genre: "Simulator",
  difficulty: "Medium",
  players: "10",
  targetAudience: "Everyone",
  status: "draft",
  progress: 0,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  thumbnailHue: 0,
  ...overrides,
});

test("parseCoPilotProposals extracts text field proposals", () => {
  const text = `
Here's a revised vision:
vision: A game about exploring a magical forest.

The gameplay loop could be:
gameplay loop: Discover hidden paths, collect artifacts, unlock new areas.

This creates a sense of progression.
`;
  const proposals = parseCoPilotProposals(text);
  assert.equal(proposals.length, 2);
  assert.equal(proposals[0].field, "vision");
  assert.equal(proposals[0].section, "gameConcept");
  assert.equal(proposals[0].value, "A game about exploring a magical forest.");
  assert.equal(proposals[1].field, "gameplayLoop");
  assert.equal(
    proposals[1].value,
    "Discover hidden paths, collect artifacts, unlock new areas.",
  );
});

test("parseCoPilotProposals extracts list field proposals", () => {
  const text = `
core mechanics:
- Explore the forest
- Solve environmental puzzles
- Collect magical artifacts

world theme: Enchanted woods with glowing plants
`;
  const proposals = parseCoPilotProposals(text);
  assert.equal(proposals.length, 2);
  assert.equal(proposals[0].kind, "list");
  assert.deepEqual(proposals[0].value, [
    "Explore the forest",
    "Solve environmental puzzles",
    "Collect magical artifacts",
  ]);
  assert.equal(proposals[1].field, "worldTheme");
  assert.equal(proposals[1].value, "Enchanted woods with glowing plants");
});

test("parseCoopilotProposals returns empty array for text with no field hints", () => {
  const text = `This is just a paragraph of chat.
It doesn't contain any field hints.`;
  const proposals = parseCoPilotProposals(text);
  assert.equal(proposals.length, 0);
});

test("buildProposalPatch builds correct patch for text field", () => {
  const project = makeProject();
  const proposal = {
    id: "p1",
    section: "gameConcept" as const,
    field: "vision",
    value: "A cyberpunk cityscape",
    reason: "Made it more specific",
  };
  const patch = buildProposalPatch(project, proposal);
  assert.ok(patch);
  assert.ok(patch?.gameConcept);
  assert.equal(
    (patch?.gameConcept as Record<string, string>).vision,
    "A cyberpunk cityscape",
  );
});

test("buildProposalPatch clears field on empty value", () => {
  const project = makeProject({
    gameConcept: {
      vision: "Old vision",
    },
  });
  const proposal = {
    id: "p1",
    section: "gameConcept" as const,
    field: "vision",
    value: "" as string, // clear
    reason: "User wants to remove vision",
  };
  const patch = buildProposalPatch(project, proposal);
  assert.ok(patch);
  // Empty value should remove the vision key from the section
  const gc = patch?.gameConcept as Record<string, unknown>;
  assert.equal(gc?.vision, undefined);
});

test("buildProposalPatch builds map environment patch", () => {
  const project = makeProject({
    mapEnvironment: {
      worldTheme: "Desert",
    },
  });
  const proposal = {
    id: "p1",
    section: "mapEnvironment" as const,
    field: "atmosphere",
    value: "Golden hour lighting, warm winds",
    reason: "Added atmosphere details",
  };
  const patch = buildProposalPatch(project, proposal);
  assert.ok(patch);
  const me = patch?.mapEnvironment as Record<string, unknown>;
  assert.equal(me?.atmosphere, "Golden hour lighting, warm winds");
  // Previous worldTheme should be preserved
  assert.equal(me?.worldTheme, "Desert");
});

test("parseCoPilotProposals handles map environment fields", () => {
  const text = `
world theme: Crystalline caverns
environment type: Underground

main locations:
- Crystal Gardens
- Echoing Amphitheater
- Deepforge District

atmosphere: Cool blue glow with echo effects
constraints: Must work with low light
`;
  const proposals = parseCoPilotProposals(text);
  assert.equal(proposals.length, 5);

  const worldTheme = proposals.find((p) => p.field === "worldTheme");
  assert.equal(worldTheme?.value, "Crystalline caverns");

  const envType = proposals.find((p) => p.field === "environmentType");
  assert.equal(envType?.value, "Underground");

  const mainLocations = proposals.find((p) => p.field === "mainLocations");
  assert.deepEqual(mainLocations?.value, [
    "Crystal Gardens",
    "Echoing Amphitheater",
    "Deepforge District",
  ]);
});

test("buildProposalPatch handles list field clearing", () => {
  const project = makeProject({
    gameConcept: {
      coreMechanics: ["Explore", "Collect"],
    },
  });
  const proposal = {
    id: "p1",
    section: "gameConcept" as const,
    field: "coreMechanics",
    value: [] as string[], // clear
    reason: "Removed mechanics",
  };
  const patch = buildProposalPatch(project, proposal);
  assert.ok(patch);
  const gc = patch?.gameConcept as Record<string, unknown>;
  assert.deepEqual(gc?.coreMechanics, []);
});
