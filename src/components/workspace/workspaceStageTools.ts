import type { WorkspaceStage } from "@/components/workspace/WorkspaceWorkflowRail";

/**
 * Titles and descriptions of the technical tool groups that live in the
 * collapsible bottom dock. One map, used by the dock only, so the wording is
 * never duplicated between a stage canvas and its tools.
 *
 * `validate` is intentionally absent: its modules are the main content of that
 * stage and stay inline in the canvas.
 */
export const WORKSPACE_STAGE_TOOLS: Partial<
  Record<WorkspaceStage, { title: string; description: string }>
> = {
  define: {
    title: "Definition intelligence",
    description:
      "Use existing knowledge, design and agent-memory services to strengthen the brief before generation.",
  },
  build: {
    title: "Generation controls",
    description:
      "Plan agent execution, inspect the DAG, compile the project and assemble Lua through the existing backend services.",
  },
  export: {
    title: "Version checkpoints",
    description:
      "Persist and inspect named backend snapshots before Studio delivery or release promotion.",
  },
  operate: {
    title: "Operations and diagnostics",
    description:
      "Inspect system health, analytics, workers, queues, registry versions and execution traces.",
  },
};
