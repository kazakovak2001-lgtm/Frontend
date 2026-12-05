export const WORKSPACE_MODULE_STAGES = [
  "define",
  "build",
  "validate",
  "export",
  "operate",
] as const;

export type WorkspaceModuleStage = (typeof WORKSPACE_MODULE_STAGES)[number];

// Map UI stage names to backend stage names
// - "build" (UI) -> "generate" (backend)
// - "export" (UI) -> "integrate" (backend)
export function mapUIStageToBackend(
  stage: WorkspaceModuleStage,
): "define" | "generate" | "validate" | "integrate" | "operate" {
  if (stage === "build") return "generate";
  if (stage === "export") return "integrate";
  return stage;
}

export const WORKSPACE_MODULE_KEYS = [
  "system",
  "analytics",
  "knowledge",
  "simulation",
  "economy",
  "controller",
  "design",
  "planning",
  "build",
  "world",
  "quality",
  "memory",
  "operations",
  "versions",
] as const;

export type WorkspaceModuleKey = (typeof WORKSPACE_MODULE_KEYS)[number];

const STAGE_MODULES: Record<
  WorkspaceModuleStage,
  readonly WorkspaceModuleKey[]
> = {
  define: ["knowledge", "design", "memory"],
  build: ["planning", "build"],
  validate: ["controller", "simulation", "economy", "world", "quality"],
  export: ["versions"],
  operate: ["system", "analytics", "operations"],
};

export interface WorkspaceDecisionContext {
  readiness: {
    hasBlueprint: boolean;
    hasExecution: boolean;
    hasCompletedExecution: boolean;
    canValidate: boolean;
    studioConnected: boolean;
    studioArtifactVerified: boolean;
    studioVerificationStatus:
      "idle" | "queued" | "delivered" | "acknowledged" | "verified" | "failed";
    studioVerificationError?: string;
  };
  degradedSources: string[];
  latestExecution?: {
    status: string;
    error_message?: string;
  };
}

export interface WorkspaceNextAction {
  stage: WorkspaceModuleStage;
  title: string;
  description: string;
}

export interface WorkspaceResultHighlight {
  label: string;
  value: string;
}

const PRIORITY_RESULT_KEYS = [
  "status",
  "success",
  "connected",
  "healthy",
  "qualityScore",
  "score",
  "progress",
  "count",
  "total",
  "durationMs",
  "version",
  "message",
  "warnings",
  "errors",
  "recommendations",
] as const;

export function getWorkspaceModuleKeys(
  stage?: WorkspaceModuleStage,
): readonly WorkspaceModuleKey[] {
  return stage ? STAGE_MODULES[stage] : WORKSPACE_MODULE_KEYS;
}

/** Label of the Readiness tab in the side panel; the count is hidden at zero. */
export type StageStatusValue =
  "ready" | "available" | "active" | "blocked" | "idle";

/**
 * Per-stage status for the workflow stepper. "ready" means the stage has
 * produced its result (a check mark); "available" means it can be started
 * but has not produced one yet. Validation has no completion signal in the
 * read model, so it is never reported as "ready".
 */
export function buildStageStatuses(input: {
  activeStage: WorkspaceModuleStage;
  isGenerating: boolean;
  hasHistory: boolean;
  readiness?: Pick<
    WorkspaceDecisionContext["readiness"],
    | "hasBlueprint"
    | "hasExecution"
    | "hasCompletedExecution"
    | "canValidate"
    | "studioConnected"
  >;
}): Record<WorkspaceModuleStage, StageStatusValue> {
  const { activeStage, isGenerating, hasHistory, readiness } = input;
  const active = (stage: WorkspaceModuleStage) => activeStage === stage;
  return {
    define: active("define")
      ? "active"
      : readiness?.hasBlueprint
        ? "ready"
        : "idle",
    build: active("build")
      ? "active"
      : isGenerating
        ? "active"
        : readiness?.hasExecution
          ? "ready"
          : readiness?.hasBlueprint
            ? "available"
            : "blocked",
    validate: active("validate")
      ? "active"
      : readiness?.canValidate
        ? "available"
        : "blocked",
    export: active("export")
      ? "active"
      : readiness?.hasCompletedExecution
        ? readiness.studioConnected
          ? "ready"
          : "available"
        : "blocked",
    operate: active("operate") ? "active" : hasHistory ? "available" : "idle",
  };
}

export function formatReadinessTabLabel(blockerCount: number): string {
  return blockerCount > 0
    ? `Readiness & Blockers (${blockerCount})`
    : "Readiness & Blockers";
}

export function buildWorkspaceBlockers(
  workspace?: WorkspaceDecisionContext,
): string[] {
  if (!workspace) return ["Workspace data has not loaded yet."];

  const blockers: string[] = [];
  if (!workspace.readiness.hasBlueprint) {
    blockers.push("A durable blueprint has not been generated.");
  }
  if (
    workspace.readiness.hasExecution &&
    !workspace.readiness.hasCompletedExecution
  ) {
    blockers.push("The latest generation execution is not complete.");
  }
  if (!workspace.readiness.studioConnected) {
    blockers.push("Roblox Studio is not connected to this project.");
  } else if (!workspace.readiness.studioArtifactVerified) {
    blockers.push(describeStudioVerificationBlocker(workspace.readiness));
  }
  if (workspace.latestExecution?.error_message) {
    blockers.push(workspace.latestExecution.error_message);
  }
  blockers.push(...workspace.degradedSources);
  return blockers.slice(0, 4);
}

export function getWorkspaceNextAction(
  workspace: WorkspaceDecisionContext | undefined,
  activeStage: WorkspaceModuleStage,
): WorkspaceNextAction {
  if (!workspace?.readiness.hasBlueprint) {
    return {
      stage: "define",
      title: "Complete the project definition",
      description:
        "Confirm the brief and generate the first durable blueprint.",
    };
  }
  if (!workspace.readiness.hasCompletedExecution) {
    return {
      stage: "build",
      title: "Complete a generation run",
      description:
        "Start or inspect the execution until a completed package exists.",
    };
  }
  if (activeStage !== "validate" && workspace.readiness.canValidate) {
    return {
      stage: "validate",
      title: "Validate the generated experience",
      description: "Run governance, simulation, economy and quality checks.",
    };
  }
  if (!workspace.readiness.studioConnected) {
    return {
      stage: "export",
      title: "Connect Roblox Studio",
      description: "Review the package and establish the Studio bridge.",
    };
  }
  if (!workspace.readiness.studioArtifactVerified) {
    return workspace.readiness.studioVerificationStatus === "failed"
      ? {
          stage: "export",
          title: "Resolve Studio verification",
          description:
            workspace.readiness.studioVerificationError ??
            "Review the failed artifact import before release.",
        }
      : {
          stage: "export",
          title: "Complete Studio verification",
          description:
            "Sync the generated package and wait for exact artifact receipts.",
        };
  }
  return {
    stage: "operate",
    title: "Review project operations",
    description: "Inspect durable history, system health and project settings.",
  };
}

function describeStudioVerificationBlocker(
  readiness: WorkspaceDecisionContext["readiness"],
): string {
  switch (readiness.studioVerificationStatus) {
    case "failed":
      return readiness.studioVerificationError
        ? `Studio artifact verification failed: ${readiness.studioVerificationError}`
        : "Studio artifact verification failed.";
    case "acknowledged":
      return "Roblox Studio is applying generated artifacts; verification is pending.";
    case "delivered":
      return "Generated artifacts reached Roblox Studio and await acknowledgement.";
    case "queued":
      return "Generated artifacts are queued for Roblox Studio verification.";
    case "verified":
      return (
        readiness.studioVerificationError ??
        "Studio verification evidence does not match the latest execution."
      );
    case "idle":
      return "Studio artifact verification has not started.";
  }
}

/**
 * Describes a generation-run status string for display. Only statuses the
 * frontend actually recognizes get a specific description; an unrecognized
 * status must never be silently folded into "no active generation run" -
 * that would misrepresent a real (if unfamiliar) backend state as an
 * absence of one. "draft" is the one status that genuinely means no
 * generation has ever run for this project - that is positive evidence of
 * idleness, not an unrecognized value.
 */
export function describeWorkspaceRun(status: string): string {
  if (
    [
      "running",
      "starting",
      "generation_started",
      "pending_start",
      "queued",
    ].includes(status)
  ) {
    return "The generation pipeline is active.";
  }
  if (["completed", "ready", "exported"].includes(status)) {
    return "The latest known run completed successfully.";
  }
  if (["failed", "error"].includes(status)) {
    return "The latest known run needs attention.";
  }
  if (status === "cancelling") {
    // Cancel was accepted; the run has not ended yet.
    return "The latest known run is being cancelled.";
  }
  if (status === "cancelled") {
    return "The latest known run was cancelled.";
  }
  if (status === "draft") {
    return "No active generation run is reported.";
  }
  if (status === "unknown") {
    return "Generation status is not yet known.";
  }
  return `Generation status "${status}" is not recognized by this UI.`;
}

/**
 * Describes the realtime pipeline snapshot for display. Progress is only
 * rendered while the snapshot's own status is "running" - the one state in
 * which `progress` is backed by a real event (see `reduceRealtimeSnapshotPatch`).
 * Any other status, including "unknown", renders as plain status text with
 * no percentage, so a stale or default progress number is never shown next
 * to a status it does not actually describe.
 */
export function describeRealtimeSnapshot(
  snapshot: { status: string; progress: number } | undefined,
): string {
  if (!snapshot || snapshot.status === "unknown") {
    return "Status not yet reported";
  }
  if (snapshot.status === "running") {
    return `${snapshot.status} · ${snapshot.progress}%`;
  }
  return snapshot.status;
}

export function summarizeWorkspaceResult(
  data: unknown,
): WorkspaceResultHighlight[] {
  if (Array.isArray(data)) {
    return [
      { label: "Items", value: String(data.length) },
      ...summarizeArraySample(data),
    ];
  }

  if (!isRecord(data)) {
    return [{ label: "Result", value: formatWorkspaceResultValue(data) }];
  }

  const selected: WorkspaceResultHighlight[] = [];
  const used = new Set<string>();

  for (const key of PRIORITY_RESULT_KEYS) {
    if (!(key in data)) continue;
    selected.push({
      label: humanizeWorkspaceKey(key),
      value: formatWorkspaceResultValue(data[key]),
    });
    used.add(key);
    if (selected.length >= 6) return selected;
  }

  for (const [key, value] of Object.entries(data)) {
    if (used.has(key)) continue;
    selected.push({
      label: humanizeWorkspaceKey(key),
      value: formatWorkspaceResultValue(value),
    });
    if (selected.length >= 6) break;
  }

  return selected.length
    ? selected
    : [{ label: "Result", value: "Operation completed" }];
}

function summarizeArraySample(data: unknown[]): WorkspaceResultHighlight[] {
  const first = data[0];
  if (!isRecord(first)) return [];

  const identifier = first.name ?? first.title ?? first.id ?? first.status;
  return identifier === undefined
    ? []
    : [
        {
          label: "First item",
          value: formatWorkspaceResultValue(identifier),
        },
      ];
}

function formatWorkspaceResultValue(value: unknown): string {
  if (value === null || value === undefined) return "Not reported";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : "—";
  }
  if (typeof value === "string") return value || "Empty";
  if (Array.isArray(value)) {
    return `${value.length} item${value.length === 1 ? "" : "s"}`;
  }
  if (isRecord(value)) {
    const status = value.status ?? value.message ?? value.name ?? value.id;
    if (status !== undefined) return formatWorkspaceResultValue(status);
    return `${Object.keys(value).length} fields`;
  }
  return String(value);
}

function humanizeWorkspaceKey(value: string): string {
  return value
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replaceAll("_", " ")
    .replace(/^./, (character) => character.toUpperCase());
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}
