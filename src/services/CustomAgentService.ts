/**
 * CustomAgentService
 *
 * Service for custom agents with pipeline integration.
 * Handles conversion of CustomAgentDefinition to AgentDefinition
 * and dynamic integration into the pipeline validation system.
 */

import type {
  CustomAgentDefinition,
  PipelinePosition,
  AgentCapability,
  TierLimitsCheck,
} from "@/types";
import { backendApi } from "./backendApi";

/**
 * Agent definition shape that matches what the pipeline expects.
 * Based on the runtime AgentDefinition from agentContract.ts.
 */
export interface RuntimeAgentDefinition {
  id: string;
  version: number;
  title: string;
  capabilities: readonly string[];
  // Pipeline position stored as metadata for lookup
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

/**
 * Registry for custom agent definitions that can be used in pipelines.
 * This allows runtime registration of custom agents.
 */
class CustomAgentRegistry {
  private registry = new Map<string, RuntimeAgentDefinition>();

  /**
   * Register a custom agent definition for pipeline use.
   * If an agent with the same ID exists, it will be overwritten.
   */
  register(definition: RuntimeAgentDefinition): void {
    this.registry.set(definition.id, definition);
  }

  /**
   * Unregister a custom agent from pipeline use.
   */
  unregister(id: string): boolean {
    return this.registry.delete(id);
  }

  /**
   * Get a custom agent definition by ID if registered.
   */
  get(id: string): RuntimeAgentDefinition | undefined {
    return this.registry.get(id);
  }

  /**
   * Check if a custom agent is registered.
   */
  has(id: string): boolean {
    return this.registry.has(id);
  }

  /**
   * List all registered custom agents.
   */
  list(): RuntimeAgentDefinition[] {
    return Array.from(this.registry.values());
  }

  /**
   * Find a custom agent by pipeline position.
   */
  findByPosition(
    position: PipelinePosition,
  ): RuntimeAgentDefinition | undefined {
    return Array.from(this.registry.values()).find(
      (agent) => (agent as any).pipelinePosition === position,
    );
  }

  /**
   * Clear all custom agents from the registry.
   */
  clear(): void {
    this.registry.clear();
  }
}

/**
 * Singleton registry instance for custom agents.
 */
export const customAgentRegistry = new CustomAgentRegistry();

/**
 * Mapping from pipeline positions to default agent IDs.
 * Used to determine which built-in agent a custom agent can replace.
 */
const DEFAULT_PIPELINE_AGENTS: Readonly<Record<PipelinePosition, string>> = {
  requirement: "requirements",
  planning: "planner",
  design: "game_designer",
  architecture: "roblox_architect",
  generation: "lua_generator", // primary generator, others handled differently
  synthesis: "orchestrator",
};

/**
 * Check if the user's plan allows creating custom agents.
 * Uses the TierLimitsCheck type from frontend types.
 */
export async function checkLimits(): Promise<TierLimitsCheck> {
  return backendApi.customAgents.checkLimits();
}

/**
 * Convert a CustomAgentDefinition to a RuntimeAgentDefinition
 * that can be used in pipeline validation.
 *
 * Default values are applied for fields that don't map directly from CustomAgentDefinition.
 */
export function toRuntimeAgentDefinition(
  customAgent: CustomAgentDefinition,
): RuntimeAgentDefinition {
  // Determine pipeline position and default settings
  const pipelinePosition = customAgent.pipelinePosition;

  // Calculate required keys based on capabilities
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
      mayDelegate: false, // Custom agents cannot delegate by default
    },
    // Store pipeline position as a metadata field for later use
    ...(pipelinePosition && { pipelinePosition }),
  } as unknown as RuntimeAgentDefinition;
}

/**
 * Calculate required keys based on capabilities and pipeline position.
 */
function calculateRequiredKeys(
  capabilities: AgentCapability[],
  pipelinePosition?: PipelinePosition,
): readonly string[] {
  const keys: string[] = [];

  // Add position-specific required keys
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

  // Add capability-specific keys
  if (capabilities.includes("code_generation")) {
    if (!keys.includes("lua")) keys.push("lua");
  }

  return keys as readonly string[];
}

/**
 * Calculate max output tokens based on pipeline position.
 */
function calculateMaxTokens(
  pipelinePosition?: PipelinePosition,
  capabilities: AgentCapability[] = [],
): number {
  // Base tokens by position
  const baseTokens: Record<PipelinePosition, number> = {
    requirement: 1200,
    planning: 1000,
    design: 1800,
    architecture: 2000,
    generation: 4000,
    synthesis: 2000,
  };

  let tokens = pipelinePosition ? baseTokens[pipelinePosition] : 1000;

  // Increase for code generation capabilities
  if (
    capabilities.includes("code_generation") ||
    capabilities.includes("code_analysis")
  ) {
    tokens += 1000;
  }

  return tokens;
}

/**
 * Fetch the user's custom agents and register them in the pipeline registry.
 * Call this when the user logs in or when custom agents are created/updated/deleted.
 */
export async function syncCustomAgentsToPipeline(): Promise<void> {
  try {
    const customAgents = await backendApi.customAgents.list();

    // Clear existing custom agents from registry
    customAgentRegistry.clear();

    // Register each custom agent that has a pipeline position
    for (const customAgent of customAgents) {
      if (customAgent.pipelinePosition) {
        const runtimeDef = toRuntimeAgentDefinition(customAgent);
        customAgentRegistry.register(runtimeDef);
      }
    }
  } catch (error) {
    console.error("[CustomAgentService] Failed to sync custom agents:", error);
  }
}

/**
 * Get an agent definition by ID, checking both built-in and custom agents.
 * This function can be used to replace getAgentDefinition when custom agent support is needed.
 */
export function getAgentDefinition(
  id: string,
): RuntimeAgentDefinition | undefined {
  // First check built-in agents (imported from agentContract if needed)
  // For now, check custom agent registry only
  return customAgentRegistry.get(id);
}

/**
 * Get a custom agent definition by ID from the backend.
 */
export async function getBackendCustomAgent(
  id: string,
): Promise<CustomAgentDefinition | null> {
  try {
    return await backendApi.customAgents.get(id);
  } catch (error) {
    console.error(
      `[CustomAgentService] Failed to fetch custom agent ${id}:`,
      error,
    );
    return null;
  }
}

/**
 * Register a custom agent from backend data.
 * Use this when fetching custom agents from the API response.
 */
export function registerCustomAgent(customAgent: CustomAgentDefinition): void {
  if (customAgent.pipelinePosition) {
    const runtimeDef = toRuntimeAgentDefinition(customAgent);
    customAgentRegistry.register(runtimeDef);
  }
}

/**
 * Unregister a custom agent from the pipeline.
 */
export function unregisterCustomAgent(id: string): boolean {
  return customAgentRegistry.unregister(id);
}

/**
 * Check if an agent is a custom agent with pipeline integration.
 */
export function isCustomPipelineAgent(id: string): boolean {
  return customAgentRegistry.has(id);
}

/**
 * Get all pipeline agents including both built-in and registered custom agents.
 * Returns combined list of built-in pipeline agents and registered custom agents.
 */
export function getAllPipelineAgents(): string[] {
  // Built-in pipeline agents (from AGENT_DEFINITIONS with reachability: "pipeline")
  const builtinAgents = getBuiltInPipelineAgents();

  // Custom agents registered in the runtime registry with pipeline accessibility
  const customAgents = customAgentRegistry
    .list()
    .filter((agent) => agent.reachability === "pipeline")
    .map((agent) => agent.id);

  // Combine and deduplicate
  return [...new Set([...builtinAgents, ...customAgents])];
}

/**
 * Get built-in pipeline agent IDs (agents from AGENT_DEFINITIONS with pipeline reachability).
 * These are the default agents that come with the platform.
 */
export function getBuiltInPipelineAgents(): string[] {
  // Built-in pipeline agents from the canonical agent contract
  // These IDs match AGENT_DEFINITIONS entries with reachability: "pipeline"
  return [
    "requirements",
    "planner",
    "game_designer",
    "roblox_architect",
    "lua_generator",
    "ui_generator",
    "asset_planner",
    "orchestrator",
  ];
}

/**
 * Get the default agent ID for a pipeline position.
 * Returns null if no default exists (custom agents can replace it).
 */
export function getDefaultAgentForPosition(
  position: PipelinePosition,
): string | null {
  return DEFAULT_PIPELINE_AGENTS[position] ?? null;
}

/**
 * Check if a custom agent can replace a built-in agent at a given position.
 */
export function canReplaceBuiltInAgent(
  customAgentId: string,
  position: PipelinePosition,
): boolean {
  const defaultId = getDefaultAgentForPosition(position);
  if (!defaultId) return false;

  const customAgent = customAgentRegistry.get(customAgentId);
  return customAgent?.pipelinePosition === position;
}
