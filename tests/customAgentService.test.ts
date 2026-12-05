import test from "node:test";
import assert from "node:assert/strict";

// Typy definované inline pro izolaci od backend API
type PipelinePosition =
  | "requirement"
  | "planning"
  | "design"
  | "architecture"
  | "generation"
  | "synthesis";

type AgentCapability =
  | "chat"
  | "code_generation"
  | "code_analysis"
  | "refactor"
  | "debugging"
  | "testing"
  | "documentation"
  | "custom_agent";

interface RuntimeAgentDefinition {
  id: string;
  version: number;
  title: string;
  capabilities: readonly string[];
  pipelinePosition?: PipelinePosition;
  reachability: "pipeline" | "registered-only" | "development-tool";
  output: {
    class: "parsed-required-keys" | "contract-validated" | "deterministic";
    requiredKeys: readonly string[];
    validatedBy?: string;
  };
  execution: {
    maxAttempts: number;
    maxOutputTokens: number;
  };
  model: {
    requiresModel: boolean;
    fallback: "allowed" | "forbidden";
  };
  authority: {
    tier: "observe" | "plan" | "propose" | "execute";
    mayDelegate: boolean;
  };
}

type TestCustomAgent = {
  id: string;
  name: string;
  role: string;
  pipelinePosition?: PipelinePosition;
  capabilities: AgentCapability[];
  createdAt: string;
  updatedAt: string;
  createdBy: string;
};

type TierLimitsCheck = {
  allowed: boolean;
  reason?: string;
  currentCount?: number;
  maxCustomAgents?: number;
};

// Custom agent registry pro testování (kopie z CustomAgentService)
class CustomAgentRegistry {
  private registry = new Map<string, RuntimeAgentDefinition>();

  register(definition: RuntimeAgentDefinition): void {
    this.registry.set(definition.id, definition);
  }

  unregister(id: string): boolean {
    return this.registry.delete(id);
  }

  get(id: string): RuntimeAgentDefinition | undefined {
    return this.registry.get(id);
  }

  has(id: string): boolean {
    return this.registry.has(id);
  }

  list(): RuntimeAgentDefinition[] {
    return Array.from(this.registry.values());
  }

  findByPosition(
    position: PipelinePosition,
  ): RuntimeAgentDefinition | undefined {
    return Array.from(this.registry.values()).find(
      (agent) => (agent as any).pipelinePosition === position,
    );
  }

  clear(): void {
    this.registry.clear();
  }
}

const registry = new CustomAgentRegistry();

function makeCustomAgent(
  overrides: Partial<TestCustomAgent> = {},
): TestCustomAgent {
  return {
    id: "agent-test123",
    name: "Test Agent",
    role: "A test custom agent",
    pipelinePosition: "generation",
    capabilities: ["code_generation"],
    createdAt: "2024-01-01T00:00:00.000Z",
    updatedAt: "2024-01-01T00:00:00.000Z",
    createdBy: "user-1",
    ...overrides,
  };
}

// Kopie implementace toRuntimeAgentDefinition z CustomAgentService
function toRuntimeAgentDefinition(
  customAgent: TestCustomAgent,
): RuntimeAgentDefinition {
  const pipelinePosition = customAgent.pipelinePosition;

  const requiredKeys = calculateRequiredKeys(
    customAgent.capabilities,
    pipelinePosition,
  );

  return {
    id: customAgent.id,
    version: 1,
    title: customAgent.name,
    capabilities: customAgent.capabilities as readonly string[],
    reachability: pipelinePosition ? "pipeline" : "registered-only",
    output: {
      class: "parsed-required-keys",
      requiredKeys,
    },
    execution: {
      maxAttempts: 3,
      maxOutputTokens: calculateMaxTokens(
        pipelinePosition,
        customAgent.capabilities,
      ),
    },
    model: {
      requiresModel:
        customAgent.capabilities.includes("code_generation") ||
        customAgent.capabilities.includes("chat"),
      fallback: "allowed",
    },
    authority: {
      tier: pipelinePosition ? "propose" : "observe",
      mayDelegate: false,
    },
    ...(pipelinePosition && { pipelinePosition }),
  } as unknown as RuntimeAgentDefinition;
}

function calculateRequiredKeys(
  capabilities: AgentCapability[],
  pipelinePosition?: PipelinePosition,
): readonly string[] {
  const keys: string[] = [];

  switch (pipelinePosition) {
    case "requirement":
      keys.push("requirements");
      break;
    case "planning":
      keys.push("plan");
      break;
    case "design":
      keys.push("gameplay");
      break;
    case "architecture":
      keys.push("architecture", "roblox_architect");
      break;
    case "generation":
      if (capabilities.includes("code_generation")) {
        keys.push("lua_generator");
      }
      if (capabilities.includes("code_generation")) {
        keys.push("uiDesign");
      }
      break;
    case "synthesis":
      keys.push("name", "world", "systems", "status");
      break;
  }

  if (capabilities.includes("code_generation")) {
    if (!keys.includes("lua")) keys.push("lua");
  }

  return keys as readonly string[];
}

function calculateMaxTokens(
  pipelinePosition?: PipelinePosition,
  capabilities: AgentCapability[] = [],
): number {
  const baseTokens: Record<PipelinePosition, number> = {
    requirement: 1200,
    planning: 1000,
    design: 1800,
    architecture: 2000,
    generation: 4000,
    synthesis: 2000,
  };

  let tokens = pipelinePosition ? baseTokens[pipelinePosition] : 1000;

  if (
    capabilities.includes("code_generation") ||
    capabilities.includes("code_analysis")
  ) {
    tokens += 1000;
  }

  return tokens;
}

const BUILTIN_PIPELINE_AGENTS = [
  "requirements",
  "planner",
  "game_designer",
  "roblox_architect",
  "lua_generator",
  "ui_generator",
  "asset_planner",
  "orchestrator",
];

const DEFAULT_PIPELINE_AGENTS: Readonly<Record<PipelinePosition, string>> = {
  requirement: "requirements",
  planning: "planner",
  design: "game_designer",
  architecture: "roblox_architect",
  generation: "lua_generator",
  synthesis: "orchestrator",
};

function getBuiltInPipelineAgents(): string[] {
  return [...BUILTIN_PIPELINE_AGENTS];
}

function getDefaultAgentForPosition(position: PipelinePosition): string | null {
  return DEFAULT_PIPELINE_AGENTS[position] ?? null;
}

function canReplaceBuiltInAgent(
  customAgentId: string,
  position: PipelinePosition,
): boolean {
  const defaultId = getDefaultAgentForPosition(position);
  if (!defaultId) return false;
  const customAgent = registry.get(customAgentId);
  return customAgent?.pipelinePosition === position;
}

function getAllPipelineAgents(): string[] {
  const builtinAgents = getBuiltInPipelineAgents();
  const customAgents = registry
    .list()
    .filter((agent) => agent.reachability === "pipeline")
    .map((agent) => agent.id);
  return [...new Set([...builtinAgents, ...customAgents])];
}

function isCustomPipelineAgent(id: string): boolean {
  return registry.has(id);
}

test("toRuntimeAgentDefinition converts CustomAgentDefinition to RuntimeAgentDefinition", () => {
  const customAgent = makeCustomAgent();
  const runtimeDef = toRuntimeAgentDefinition(customAgent);

  assert.equal(runtimeDef.id, "agent-test123");
  assert.equal(runtimeDef.title, "Test Agent");
  assert.equal(runtimeDef.version, 1);
  assert.equal(runtimeDef.reachability, "pipeline");
  assert.equal(runtimeDef.pipelinePosition, "generation");
  assert.equal(runtimeDef.capabilities.length, 1);
  assert.equal(runtimeDef.capabilities[0], "code_generation");
});

test("toRuntimeAgentDefinition sets reachability based on pipelinePosition", () => {
  const withPosition = makeCustomAgent({ pipelinePosition: "design" });
  const runtimeWith = toRuntimeAgentDefinition(withPosition);
  assert.equal(runtimeWith.reachability, "pipeline");

  const withoutPosition = makeCustomAgent({ pipelinePosition: undefined });
  const runtimeWithout = toRuntimeAgentDefinition(withoutPosition);
  assert.equal(runtimeWithout.reachability, "registered-only");
});

test("toRuntimeAgentDefinition calculates required keys for generation position", () => {
  const customAgent = makeCustomAgent({
    pipelinePosition: "generation",
    capabilities: ["code_generation"],
  });
  const runtimeDef = toRuntimeAgentDefinition(customAgent);

  assert.ok(runtimeDef.output.requiredKeys.includes("lua_generator"));
});

test("toRuntimeAgentDefinition calculates output tokens based on position", () => {
  const agent = makeCustomAgent({ pipelinePosition: "generation" });
  const runtimeDef = toRuntimeAgentDefinition(agent);

  // Generation position gets 4000 base tokens + 1000 for code_generation
  assert.equal(runtimeDef.execution.maxOutputTokens, 5000);
});

test("toRuntimeAgentDefinition sets authority tier based on pipeline position", () => {
  const withPosition = makeCustomAgent({ pipelinePosition: "design" });
  const runtimeWith = toRuntimeAgentDefinition(withPosition);
  assert.equal(runtimeWith.authority.tier, "propose");

  const withoutPosition = makeCustomAgent({ pipelinePosition: undefined });
  const runtimeWithout = toRuntimeAgentDefinition(withoutPosition);
  assert.equal(runtimeWithout.authority.tier, "observe");
});

test("customAgentRegistry allows register, get, and unregister", () => {
  const definition = toRuntimeAgentDefinition(
    makeCustomAgent({ id: "agent-registry-test" }),
  );

  registry.register(definition);
  assert.ok(registry.has("agent-registry-test"));

  const retrieved = registry.get("agent-registry-test");
  assert.equal(retrieved?.id, "agent-registry-test");
  assert.equal(retrieved?.title, "Test Agent");

  const unregistered = registry.unregister("agent-registry-test");
  assert.ok(unregistered);
  assert.ok(!registry.has("agent-registry-test"));
});

test("customAgentRegistry.findByPosition finds agent by pipeline position", () => {
  registry.clear();

  const agent1 = toRuntimeAgentDefinition(
    makeCustomAgent({
      id: "agent-pos-1",
      pipelinePosition: "design",
    }),
  );
  const agent2 = toRuntimeAgentDefinition(
    makeCustomAgent({
      id: "agent-pos-2",
      pipelinePosition: "architecture",
    }),
  );

  registry.register(agent1);
  registry.register(agent2);

  const foundDesign = registry.findByPosition("design");
  assert.equal(foundDesign?.id, "agent-pos-1");

  const foundArchitecture = registry.findByPosition("architecture");
  assert.equal(foundArchitecture?.id, "agent-pos-2");
});

test("getBuiltInPipelineAgents returns hardcoded list of built-in pipeline agents", () => {
  const agents = getBuiltInPipelineAgents();

  assert.ok(Array.isArray(agents));
  assert.ok(agents.length > 0);
  assert.ok(agents.includes("requirements"));
  assert.ok(agents.includes("planner"));
  assert.ok(agents.includes("game_designer"));
  assert.ok(agents.includes("roblox_architect"));
  assert.ok(agents.includes("lua_generator"));
  assert.ok(agents.includes("orchestrator"));
});

test("getDefaultAgentForPosition returns correct default agent for each position", () => {
  assert.equal(getDefaultAgentForPosition("requirement"), "requirements");
  assert.equal(getDefaultAgentForPosition("planning"), "planner");
  assert.equal(getDefaultAgentForPosition("design"), "game_designer");
  assert.equal(getDefaultAgentForPosition("architecture"), "roblox_architect");
  assert.equal(getDefaultAgentForPosition("generation"), "lua_generator");
  assert.equal(getDefaultAgentForPosition("synthesis"), "orchestrator");
});

test("canReplaceBuiltInAgent checks if custom agent can replace default at position", () => {
  registry.clear();

  const customGen = toRuntimeAgentDefinition(
    makeCustomAgent({ id: "custom-gen", pipelinePosition: "generation" }),
  );
  registry.register(customGen);

  assert.ok(canReplaceBuiltInAgent("custom-gen", "generation"));
  assert.ok(!canReplaceBuiltInAgent("custom-gen", "design"));

  const customDesign = toRuntimeAgentDefinition(
    makeCustomAgent({ id: "custom-design", pipelinePosition: "design" }),
  );
  registry.register(customDesign);

  assert.ok(canReplaceBuiltInAgent("custom-design", "design"));
  assert.ok(!canReplaceBuiltInAgent("custom-design", "generation"));

  assert.ok(!canReplaceBuiltInAgent("lua_generator", "generation"));
});

test("getAllPipelineAgents returns combined list of built-in and custom agents", () => {
  registry.clear();

  let agents = getAllPipelineAgents();
  assert.ok(agents.includes("lua_generator"));
  assert.ok(agents.includes("orchestrator"));

  const customAgent = toRuntimeAgentDefinition(
    makeCustomAgent({
      id: "custom-override",
      pipelinePosition: "generation",
    }),
  );
  registry.register(customAgent);

  agents = getAllPipelineAgents();
  assert.ok(agents.includes("custom-override"));
});

test("isCustomPipelineAgent checks if agent is registered custom agent", () => {
  registry.clear();

  assert.ok(!isCustomPipelineAgent("nonexistent"));

  const agent = toRuntimeAgentDefinition(makeCustomAgent({ id: "my-custom" }));
  registry.register(agent);

  assert.ok(isCustomPipelineAgent("my-custom"));
});

test("customAgentRegistry.findByPosition returns undefined for missing position", () => {
  registry.clear();
  const result = registry.findByPosition("design");
  assert.equal(result, undefined);
});

test("toRuntimeAgentDefinition handles empty capabilities array", () => {
  const agent = makeCustomAgent({
    capabilities: [],
    pipelinePosition: "synthesis",
  });
  const runtimeDef = toRuntimeAgentDefinition(agent);

  assert.equal(runtimeDef.capabilities.length, 0);
  assert.ok(runtimeDef.output.requiredKeys.includes("name"));
  assert.equal(runtimeDef.execution.maxOutputTokens, 2000);
});

test("toRuntimeAgentDefinition calculates correct tokens for different positions", () => {
  const positionsTokens: Record<string, number> = {
    requirement: 1200,
    planning: 1000,
    design: 1800,
    architecture: 2000,
    generation: 4000,
    synthesis: 2000,
  };

  for (const [posStr, baseTokens] of Object.entries(positionsTokens)) {
    const pos = posStr as PipelinePosition;
    const agent = makeCustomAgent({ pipelinePosition: pos, capabilities: [] });
    const runtimeDef = toRuntimeAgentDefinition(agent);
    assert.equal(
      runtimeDef.execution.maxOutputTokens,
      baseTokens,
      `Position ${pos} should have ${baseTokens} tokens`,
    );
  }
});
