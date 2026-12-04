import type { Agent } from "@/types";

export interface AgentGroups {
  /** Failed agents: the only ones that need the user to act. */
  attention: Agent[];
  /** Running first, then queued. */
  active: Agent[];
  completed: Agent[];
  /** Idle, or no status reported. */
  waiting: Agent[];
}

export interface AgentSummary {
  total: number;
  running: number;
  queued: number;
  completed: number;
  failed: number;
  waiting: number;
  /** True once the backend reported a recognized status for at least one agent. */
  anyReported: boolean;
}

export function groupAgents(agents: Agent[]): AgentGroups {
  const groups: AgentGroups = {
    attention: [],
    active: [],
    completed: [],
    waiting: [],
  };
  for (const agent of agents) {
    if (agent.status === "error") groups.attention.push(agent);
    else if (agent.status === "running" || agent.status === "queued")
      groups.active.push(agent);
    else if (agent.status === "completed") groups.completed.push(agent);
    else groups.waiting.push(agent);
  }
  // Running before queued, otherwise keep the pipeline order the registry gave.
  groups.active.sort(
    (left, right) =>
      Number(right.status === "running") - Number(left.status === "running"),
  );
  return groups;
}

export function summarizeAgents(agents: Agent[]): AgentSummary {
  const groups = groupAgents(agents);
  return {
    total: agents.length,
    running: groups.active.filter((agent) => agent.status === "running").length,
    queued: groups.active.filter((agent) => agent.status === "queued").length,
    completed: groups.completed.length,
    failed: groups.attention.length,
    waiting: groups.waiting.length,
    anyReported: agents.some((agent) => agent.status !== "unknown"),
  };
}

/** One short line, e.g. "2 running · 5 done · 1 failed · 5 waiting". Zero counts are omitted. */
export function describePipeline(summary: AgentSummary): string {
  if (summary.total === 0) return "No agents reported";
  if (!summary.anyReported) return "No run reported yet";
  const parts: string[] = [];
  if (summary.running) parts.push(`${summary.running} running`);
  if (summary.queued) parts.push(`${summary.queued} queued`);
  if (summary.failed) parts.push(`${summary.failed} failed`);
  if (summary.completed) parts.push(`${summary.completed} done`);
  if (summary.waiting) parts.push(`${summary.waiting} waiting`);
  return parts.join(" · ");
}
