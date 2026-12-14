import {
  buildFileTree,
  type ClaudeCodeFile,
  type FileTreeNode,
} from "./claudeCodeModel.ts";

/**
 * View state of the Playtest Explorer. It shows only the files the backend
 * reports for the project. It never shows a predefined outline: with no data,
 * the state says so instead of inventing structure.
 */
export type PlaytestExplorerState =
  | { kind: "loading" }
  | { kind: "error" }
  | { kind: "empty" }
  | {
      kind: "tree";
      tree: FileTreeNode[];
      fileCount: number;
      truncated: boolean;
    };

export interface PlaytestExplorerInput {
  loading: boolean;
  error: boolean;
  /** Undefined when no listing was received. */
  files?: readonly ClaudeCodeFile[];
  truncated?: boolean;
}

export function playtestExplorerState(
  input: PlaytestExplorerInput,
): PlaytestExplorerState {
  if (input.loading) return { kind: "loading" };
  if (input.error) return { kind: "error" };
  // Drop entries without a usable path: they cannot be placed in a tree.
  const files = (input.files ?? []).filter(
    (file) => typeof file.path === "string" && file.path.trim().length > 0,
  );
  if (files.length === 0) return { kind: "empty" };
  return {
    kind: "tree",
    tree: buildFileTree(files),
    fileCount: files.length,
    truncated: input.truncated === true,
  };
}
