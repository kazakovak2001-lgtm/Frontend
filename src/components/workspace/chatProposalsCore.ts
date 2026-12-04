/**
 * Chat proposal parsing and patch building - pure functions for testing.
 *
 * This module contains the core logic that `chatProposals.tsx` (the React
 * component) imports. It is kept in a `.ts` file so the tests can run
 * without bundling React.
 *
 * EXPORTS:
 * - ChatProposal (interface)
 * - parseCoPilotProposals (function)
 * - buildProposalPatch (function)
 */

export interface ChatProposal {
  id: string;
  /** Which window the proposal targets. */
  section: "gameConcept" | "mapEnvironment";
  /** The exact field key inside that section. */
  field: string;
  /**
   * Type of the proposal - "text" for string values, "list" for string[] values.
   */
  kind: "text" | "list";
  /**
   * For text fields: the new value. For list fields: the new items.
   * An empty string / empty list clears the field on save.
   */
  value: string | string[];
  /** One-line rationale the co-pilot gave. */
  reason: string;
}

const GAME_CONCEPT_LABELS: Record<string, string> = {
  vision: "Vision",
  gameplayLoop: "Gameplay loop",
  playerExperience: "Player experience",
  coreMechanics: "Core mechanics",
  designConstraints: "Design constraints",
};

const MAP_ENVIRONMENT_LABELS: Record<string, string> = {
  worldTheme: "World theme",
  environmentType: "Environment type",
  mapStructure: "Map structure",
  mainLocations: "Main locations",
  atmosphere: "Atmosphere",
  constraints: "Constraints",
};

/**
 * Parses a co-pilot reply into a list of proposals.
 * Field hints (case-insensitive, trailing colon optional):
 *   vision, gameplay loop, player experience, core mechanics, design constraints,
 *   world theme, environment type, map structure, main locations, atmosphere, constraints
 *
 * A list field (e.g. `core mechanics:`) accepts one item per line until a blank
 * line or the next field hint. A text field accepts the rest of the line
 * plus subsequent non-blank lines.
 */
export function parseCoPilotProposals(text: string): ChatProposal[] {
  const trimmed = text.trim();
  if (!trimmed) return [];

  const sectionLabels = {
    gameConcept: GAME_CONCEPT_LABELS,
    mapEnvironment: MAP_ENVIRONMENT_LABELS,
  };

  const textHints: Array<{
    key: string;
    section: "gameConcept" | "mapEnvironment";
    pattern: RegExp;
  }> = [
    { key: "vision", section: "gameConcept", pattern: /^vision\s*:/i },
    {
      key: "gameplayLoop",
      section: "gameConcept",
      pattern: /^gameplay loop\s*:/i,
    },
    {
      key: "playerExperience",
      section: "gameConcept",
      pattern: /^player experience\s*:/i,
    },
    {
      key: "worldTheme",
      section: "mapEnvironment",
      pattern: /^world theme\s*:/i,
    },
    {
      key: "environmentType",
      section: "mapEnvironment",
      pattern: /^environment type\s*:/i,
    },
    {
      key: "mapStructure",
      section: "mapEnvironment",
      pattern: /^map structure\s*:/i,
    },
    {
      key: "atmosphere",
      section: "mapEnvironment",
      pattern: /^atmosphere\s*:/i,
    },
  ];
  const listHints: Array<{
    key: string;
    section: "gameConcept" | "mapEnvironment";
    pattern: RegExp;
  }> = [
    {
      key: "coreMechanics",
      section: "gameConcept",
      pattern: /^core mechanics\s*:/i,
    },
    {
      key: "designConstraints",
      section: "gameConcept",
      pattern: /^design constraints\s*:/i,
    },
    {
      key: "mainLocations",
      section: "mapEnvironment",
      pattern: /^main locations\s*:/i,
    },
    {
      key: "constraints",
      section: "mapEnvironment",
      pattern: /^constraints\s*:/i,
    },
  ];
  const allHints = [...textHints, ...listHints];

  const lines = trimmed.split(/\r?\n/);
  const proposals: ChatProposal[] = [];
  let current: {
    section: "gameConcept" | "mapEnvironment";
    key: string;
    list: boolean;
    value: string[];
  } | null = null;

  const flush = () => {
    if (!current) return;
    const isList = current.list;
    if (isList) {
      const items = current.value
        .map((line) => line.trim().replace(/^[-*•]\s+/, ""))
        .filter(Boolean);
      if (items.length) {
        proposals.push({
          id: `prop_${Date.now()}_${current.key}_${Math.random().toString(36).slice(2, 6)}`,
          section: current.section,
          field: current.key,
          kind: "list",
          value: items,
          reason: "From the co-pilot proposal block.",
        });
      }
    } else {
      const value = current.value.join("\n").trim();
      if (value) {
        proposals.push({
          id: `prop_${Date.now()}_${current.key}_${Math.random().toString(36).slice(2, 6)}`,
          section: current.section,
          field: current.key,
          kind: "text",
          value,
          reason: "From the co-pilot proposal block.",
        });
      }
    }
    current = null;
  };

  for (const line of lines) {
    const hint = allHints.find((entry) => entry.pattern.test(line));
    if (hint) {
      flush();
      const isList = listHints.some((entry) => entry.key === hint.key);
      current = {
        section: hint.section,
        key: hint.key,
        list: isList,
        value: [line.replace(hint.pattern, "")],
      };
      continue;
    }
    if (current) {
      if (line.trim() === "") {
        flush();
      } else {
        current.value.push(line);
      }
    }
  }
  flush();

  return proposals;
}

export interface GameConceptConfig {
  vision?: string;
  gameplayLoop?: string;
  playerExperience?: string;
  coreMechanics?: string[];
  designConstraints?: string[];
}

export interface MapEnvironmentConfig {
  worldTheme?: string;
  environmentType?: string;
  mapStructure?: string;
  mainLocations?: string[];
  atmosphere?: string;
  constraints?: string[];
}

interface Project {
  id: string;
  name: string;
  description: string;
  gameType: string;
  genre: string;
  difficulty: string;
  players: string;
  targetAudience: string;
  status: string;
  progress: number;
  createdAt: string;
  updatedAt: string;
  thumbnailHue: number;
  coverUrl?: string;
  gameConcept?: GameConceptConfig;
  mapEnvironment?: MapEnvironmentConfig;
}

/**
 * Builds the `PUT /projects/:id` body for a single approved proposal.
 * For `gameConcept`, the patch merges key-by-key with the existing
 * `gameConcept` section so that saving a "vision" proposal does not wipe
 * the user's "gameplay loop". Same for `mapEnvironment`.
 */
export function buildProposalPatch(
  project: Project,
  proposal: ChatProposal,
): Partial<Project> | null {
  if (proposal.section === "gameConcept") {
    const current = project.gameConcept ?? {};
    const section: GameConceptConfig = { ...current };
    if (proposal.value === "") {
      delete section[proposal.field as keyof GameConceptConfig];
    } else if (Array.isArray(proposal.value)) {
      section[proposal.field as "coreMechanics" | "designConstraints"] =
        proposal.value;
    } else {
      section[
        proposal.field as "vision" | "gameplayLoop" | "playerExperience"
      ] = proposal.value;
    }
    return { gameConcept: section };
  }
  const current = project.mapEnvironment ?? {};
  const section: MapEnvironmentConfig = { ...current };
  if (proposal.value === "") {
    delete section[proposal.field as keyof MapEnvironmentConfig];
  } else if (Array.isArray(proposal.value)) {
    section[proposal.field as "mainLocations" | "constraints"] = proposal.value;
  } else {
    section[
      proposal.field as
        "worldTheme" | "environmentType" | "mapStructure" | "atmosphere"
    ] = proposal.value;
  }
  return { mapEnvironment: section };
}
