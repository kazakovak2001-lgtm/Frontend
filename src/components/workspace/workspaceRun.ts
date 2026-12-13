import type { WorkspaceExecution } from "@/services/workspaceReadModel";

export type RunTone = "active" | "success" | "failed" | "idle";

export interface RunSummary {
  tone: RunTone;
  /** One sentence that answers "what is happening with my game right now?" */
  headline: string;
  /** Secondary line: the current step while running, or how long it took. */
  detail?: string;
  stepsDone: number;
  stepsTotal: number;
  /** 0-100, or undefined when nothing meaningful can be shown. */
  percent?: number;
  /** Agents whose step failed, in pipeline order. */
  failedAgents: string[];
  errorMessage?: string;
}

const ACTIVE = [
  "running",
  "starting",
  "generation_started",
  "pending_start",
  "queued",
  "cancelling",
];
const SUCCESS = ["completed", "ready", "exported"];
const FAILED = ["failed", "error"];

export function formatDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.round(ms / 1000));
  if (totalSeconds < 60) return `${totalSeconds} s`;
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return seconds ? `${minutes} min ${seconds} s` : `${minutes} min`;
}

function clampPercent(value: number): number {
  return Math.max(0, Math.min(Math.round(value), 100));
}

/**
 * Collapses the run state into one headline, one progress figure and the list of
 * failed steps. A zero failed-step count produces no failure content at all, so
 * the common case has nothing to read past.
 */
export function summarizeRun({
  status,
  progress,
  currentStep,
  execution,
}: {
  status: string;
  progress: number;
  currentStep?: string;
  execution?: WorkspaceExecution;
}): RunSummary {
  const steps = execution?.pipeline_steps ?? [];
  const stepsTotal = steps.length;
  const stepsDone = steps.filter((step) => step.status === "completed").length;
  const failedAgents = steps
    .filter((step) => step.status === "failed")
    .map((step) => step.agent);
  const base = {
    stepsDone,
    stepsTotal,
    failedAgents,
    errorMessage: execution?.error_message || undefined,
  };

  if (
    FAILED.includes(status) ||
    (failedAgents.length > 0 &&
      status !== "cancelled" &&
      !ACTIVE.includes(status))
  ) {
    return {
      ...base,
      tone: "failed",
      headline:
        failedAgents.length > 0
          ? `Generation stopped: ${failedAgents.length} ${failedAgents.length === 1 ? "step" : "steps"} failed`
          : "Generation stopped with an error",
      detail:
        stepsTotal > 0
          ? `${stepsDone} of ${stepsTotal} steps completed before it stopped.`
          : undefined,
      percent: stepsTotal
        ? clampPercent((stepsDone / stepsTotal) * 100)
        : undefined,
    };
  }

  if (ACTIVE.includes(status)) {
    const percent = clampPercent(progress);
    return {
      ...base,
      tone: "active",
      headline:
        status === "cancelling"
          ? "Cancelling the generation"
          : "Generating your game",
      detail: currentStep || undefined,
      percent,
    };
  }

  if (SUCCESS.includes(status)) {
    const took =
      typeof execution?.total_duration_ms === "number"
        ? `Took ${formatDuration(execution.total_duration_ms)}.`
        : undefined;
    return {
      ...base,
      tone: "success",
      headline: stepsTotal
        ? `Generation finished: ${stepsDone} of ${stepsTotal} steps completed`
        : "Generation finished",
      detail: took,
      percent: 100,
    };
  }

  if (status === "cancelled") {
    return {
      ...base,
      tone: "idle",
      headline: "Generation was cancelled",
      detail:
        stepsTotal > 0
          ? `${stepsDone} of ${stepsTotal} steps had completed.`
          : undefined,
      percent: stepsTotal
        ? clampPercent((stepsDone / stepsTotal) * 100)
        : undefined,
    };
  }

  return {
    ...base,
    tone: "idle",
    headline: "No generation has run yet",
    detail: "Press Generate to start. Progress appears here.",
    percent: undefined,
  };
}
