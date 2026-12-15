/**
 * Pure view-model helpers for the Claude Code generation panel. No imports
 * from the app alias, so these run under `node --test` directly.
 */

export type ClaudeCodeTaskStatus =
  | "running"
  | "succeeded"
  | "failed"
  | "cancelled"
  | "timed_out"
  | "interrupted";

export interface ClaudeCodeTask {
  taskId: string;
  projectId: string;
  mode: "create" | "modify";
  status: ClaudeCodeTaskStatus;
  createdAt: string;
  updatedAt: string;
  startedAt: string;
  finishedAt: string | null;
  exitCode: number | null;
  error: string | null;
  summary: string | null;
  files: ClaudeCodeFile[];
  filesTruncated: boolean;
  logPath: string;
  progress: string[];
  retryOf: string | null;
}

export interface ClaudeCodeFile {
  path: string;
  sizeBytes: number;
}

export type ClaudeCodeReadinessState =
  "ready" | "unavailable" | "unauthenticated";

export interface ClaudeCodeStatus {
  enabled: boolean;
  model: string;
  state: ClaudeCodeReadinessState;
  version?: string;
  authMethod?: string;
  reason?: string;
}

export type ClaudeCodeTone =
  "success" | "warning" | "danger" | "neutral" | "active";

export interface TaskStatusDescription {
  label: string;
  tone: ClaudeCodeTone;
}

export function describeTaskStatus(status: string): TaskStatusDescription {
  switch (status) {
    case "running":
      return { label: "Running", tone: "active" };
    case "succeeded":
      return { label: "Finished", tone: "success" };
    case "failed":
      return { label: "Failed", tone: "danger" };
    case "cancelled":
      return { label: "Cancelled", tone: "warning" };
    case "timed_out":
      return { label: "Timed out", tone: "danger" };
    case "interrupted":
      return { label: "Interrupted by restart", tone: "warning" };
    default:
      // An unrecognized status is shown as-is, never as success.
      return { label: `Unknown status "${status}"`, tone: "warning" };
  }
}

export function isTaskActive(task: Pick<ClaudeCodeTask, "status">): boolean {
  return task.status === "running";
}

/** Only terminal tasks that did not succeed can be retried. */
export function canRetryTask(task: Pick<ClaudeCodeTask, "status">): boolean {
  return (
    task.status === "failed" ||
    task.status === "cancelled" ||
    task.status === "timed_out" ||
    task.status === "interrupted"
  );
}

export function latestTask(
  tasks: readonly ClaudeCodeTask[],
): ClaudeCodeTask | undefined {
  // The server returns newest first; the sort keeps the helper correct on its own.
  return [...tasks].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
}

export interface FileTreeNode {
  name: string;
  path: string;
  kind: "directory" | "file";
  sizeBytes?: number;
  children: FileTreeNode[];
}

/** Builds a folder tree from flat project paths. Folders first, then names. */
export function buildFileTree(
  files: readonly ClaudeCodeFile[],
): FileTreeNode[] {
  const root: FileTreeNode = {
    name: "",
    path: "",
    kind: "directory",
    children: [],
  };
  for (const file of files) {
    const parts = file.path.split("/").filter((part) => part.length > 0);
    let current = root;
    parts.forEach((part, index) => {
      const isFile = index === parts.length - 1;
      const path = parts.slice(0, index + 1).join("/");
      let child = current.children.find((node) => node.name === part);
      if (!child) {
        child = {
          name: part,
          path,
          kind: isFile ? "file" : "directory",
          children: [],
          ...(isFile ? { sizeBytes: file.sizeBytes } : {}),
        };
        current.children.push(child);
      }
      current = child;
    });
  }
  const sort = (nodes: FileTreeNode[]): void => {
    nodes.sort((a, b) => {
      if (a.kind !== b.kind) return a.kind === "directory" ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
    nodes.forEach((node) => sort(node.children));
  };
  sort(root.children);
  return root.children;
}

/** Whether the Build action may start a new task. */
export function canStartBuild(
  status: ClaudeCodeStatus | undefined,
  tasks: readonly ClaudeCodeTask[],
): { allowed: boolean; reason: string | null } {
  if (!status)
    return { allowed: false, reason: "Checking the Claude Code engine." };
  if (!status.enabled) {
    return {
      allowed: false,
      reason: "Claude Code generation is disabled on this backend.",
    };
  }
  if (status.state !== "ready") {
    return {
      allowed: false,
      reason: status.reason ?? "Claude Code is not available.",
    };
  }
  if (tasks.some(isTaskActive)) {
    return {
      allowed: false,
      reason: "A generation is already running for this project.",
    };
  }
  return { allowed: true, reason: null };
}

/** What the build stage shows about the Claude Code run: the latest task and its live progress lines. */
export interface ClaudeCodeProgress {
  task?: ClaudeCodeTask;
  liveProgress: string[];
}

/** Duration of the last successful build (about 8 minutes). Used only for the progress estimate. */
export const REFERENCE_BUILD_MS = 8 * 60 * 1000;

/** Claude Code reports no percentage, so an active build gets an estimate capped below 100. */
export function taskPercent(
  task: Pick<ClaudeCodeTask, "status" | "startedAt">,
  now: number,
): number | null {
  if (task.status === "succeeded") return 100;
  if (!isTaskActive(task)) return null;
  const elapsed = now - Date.parse(task.startedAt);
  return Math.min(
    95,
    Math.max(0, Math.round((elapsed / REFERENCE_BUILD_MS) * 100)),
  );
}
