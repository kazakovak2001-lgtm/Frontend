import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { backendApi, BackendApiError } from "@/services/backendApi";
import {
  buildFileTree,
  canRetryTask,
  canStartBuild,
  describeTaskStatus,
  isTaskActive,
  latestTask,
  type ClaudeCodeFile,
  type ClaudeCodeProgress,
  type ClaudeCodeStatus,
  type ClaudeCodeTask,
  type FileTreeNode,
} from "@/components/workspace/claudeCodeModel";

const LIVE_PROGRESS_LIMIT = 200;

/**
 * Claude Code generation for one project: Build, live progress, task history,
 * generated files, and the raw log. Everything shown comes from the backend.
 */
export function ClaudeCodePanel({
  projectId,
  onTaskFinished,
  onProgressChange,
}: {
  projectId: string;
  onTaskFinished?: () => void;
  onProgressChange?: (progress: ClaudeCodeProgress) => void;
}) {
  const [status, setStatus] = useState<ClaudeCodeStatus>();
  const [tasks, setTasks] = useState<ClaudeCodeTask[]>([]);
  const [files, setFiles] = useState<ClaudeCodeFile[]>([]);
  const [liveProgress, setLiveProgress] = useState<string[]>([]);
  const [selectedFile, setSelectedFile] = useState<{
    path: string;
    content: string;
  } | null>(null);
  const [logLines, setLogLines] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const current = latestTask(tasks);
  const start = canStartBuild(status, tasks);

  const refresh = useCallback(async () => {
    try {
      const [nextTasks, nextFiles] = await Promise.all([
        backendApi.claudeCode.tasks(projectId),
        backendApi.claudeCode.files(projectId),
      ]);
      setTasks(nextTasks);
      setFiles(nextFiles.files);
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Could not load generation state.",
      );
    }
  }, [projectId]);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    backendApi.claudeCode
      .status(projectId)
      .then((next) => {
        if (!cancelled) setStatus(next);
      })
      .catch((caught: unknown) => {
        if (!cancelled) {
          setStatus({
            enabled: false,
            model: "",
            state: "unavailable",
            reason:
              caught instanceof Error
                ? caught.message
                : "Engine status unavailable.",
          });
        }
      });
    void refresh();
    return () => {
      cancelled = true;
    };
  }, [projectId, refresh]);

  // Live progress for the running task. The stream closes itself on the final status.
  useEffect(() => {
    if (!current || !isTaskActive(current)) return;
    setLiveProgress([]);
    const source = new EventSource(
      backendApi.claudeCode.eventsUrl(projectId, current.taskId),
      {
        withCredentials: true,
      },
    );
    source.addEventListener("progress", (event) => {
      const data = JSON.parse((event as MessageEvent<string>).data) as {
        message: string;
      };
      setLiveProgress((previous) => [
        ...previous.slice(-(LIVE_PROGRESS_LIMIT - 1)),
        data.message,
      ]);
    });
    source.addEventListener("status", (event) => {
      const data = JSON.parse((event as MessageEvent<string>).data) as {
        task: ClaudeCodeTask;
      };
      if (data.task.status !== "running") {
        source.close();
        void refresh().then(() => onTaskFinished?.());
      }
    });
    source.onerror = () => {
      // The EventSource retries on its own; the task list stays authoritative.
    };
    return () => source.close();
    // The task id is the identity of the stream.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, current?.taskId, current?.status]);

  // Tell the parent what is running so the run summary above can show it.
  useEffect(() => {
    onProgressChange?.({ task: current, liveProgress });
  }, [current, liveProgress, onProgressChange]);

  const fileTree = useMemo(() => buildFileTree(files), [files]);

  const run = async (action: () => Promise<unknown>, failure: string) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      await refresh();
    } catch (caught) {
      if (caught instanceof BackendApiError && caught.status === 409) {
        setError("A generation is already running for this project.");
      } else {
        setError(caught instanceof Error ? caught.message : failure);
      }
    } finally {
      setBusy(false);
    }
  };

  const build = () =>
    run(async () => {
      await backendApi.claudeCode.start(projectId, { mode: "create" });
    }, "Build could not start.");

  const cancel = () =>
    run(async () => {
      if (current)
        await backendApi.claudeCode.cancel(projectId, current.taskId);
    }, "Cancel failed.");

  const retry = () =>
    run(async () => {
      if (current) await backendApi.claudeCode.retry(projectId, current.taskId);
    }, "Retry failed.");

  const openFile = async (path: string) => {
    setError(null);
    try {
      const file = await backendApi.claudeCode.fileContent(projectId, path);
      setSelectedFile({ path: file.path, content: file.content });
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "File could not be opened.",
      );
    }
  };

  const showLog = async () => {
    if (!current) return;
    setError(null);
    try {
      const log = await backendApi.claudeCode.log(projectId, current.taskId);
      setLogLines(log.lines);
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Log could not be loaded.",
      );
    }
  };

  const currentDescription = current
    ? describeTaskStatus(current.status)
    : null;

  return (
    <Card
      className="space-y-4 border-border/60 bg-card/50 p-5"
      aria-label="Claude Code generation"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold">Claude Code engine</h2>
          <p className="text-sm text-muted-foreground">
            {status?.state === "ready"
              ? `Ready (${status.authMethod ?? "signed in"}, model ${status.model}).`
              : (status?.reason ?? "Checking the engine.")}
          </p>
        </div>
        <div className="flex gap-2">
          {current && isTaskActive(current) ? (
            <Button variant="outline" onClick={cancel} disabled={busy}>
              Cancel generation
            </Button>
          ) : (
            <Button onClick={build} disabled={busy || !start.allowed}>
              Build with Claude Code
            </Button>
          )}
          {current && canRetryTask(current) && (
            <Button
              variant="outline"
              onClick={retry}
              disabled={busy || !start.allowed}
            >
              Retry last task
            </Button>
          )}
        </div>
      </div>

      {!start.allowed && start.reason && (
        <p className="text-sm text-muted-foreground">{start.reason}</p>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-md border border-destructive/40 p-3 text-sm text-destructive"
        >
          {error}
        </div>
      )}

      {current && currentDescription && (
        <div
          className="space-y-2"
          role="status"
          data-task-status={current.status}
        >
          <div className="flex items-center gap-2">
            <Badge variant="outline">{currentDescription.label}</Badge>
            <span className="text-xs text-muted-foreground">
              {current.mode === "modify" ? "Change request" : "Full build"} ·
              started {new Date(current.startedAt).toLocaleString()}
            </span>
          </div>
          {current.error && (
            <p className="text-sm text-destructive">{current.error}</p>
          )}
          {current.status === "succeeded" && current.summary && (
            <p className="whitespace-pre-wrap text-sm">{current.summary}</p>
          )}
          {isTaskActive(current) && liveProgress.length > 0 && (
            <ol
              className="max-h-40 space-y-1 overflow-auto font-mono text-xs text-muted-foreground"
              aria-label="Live progress"
            >
              {liveProgress.slice(-30).map((line, index) => (
                <li key={`${index}-${line}`}>{line}</li>
              ))}
            </ol>
          )}
          <Button variant="ghost" size="sm" onClick={showLog}>
            Show execution log
          </Button>
        </div>
      )}

      {logLines && (
        <pre
          className="max-h-64 overflow-auto rounded-md bg-black/40 p-3 text-xs"
          aria-label="Execution log"
        >
          {logLines.join("\n") || "The log is empty."}
        </pre>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <div>
          <h3 className="mb-2 text-sm font-medium">Generated files</h3>
          {fileTree.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No files have been generated yet.
            </p>
          ) : (
            <ul className="space-y-1 text-sm" aria-label="Project files">
              {fileTree.map((node) => (
                <FileNode key={node.path} node={node} onOpen={openFile} />
              ))}
            </ul>
          )}
        </div>
        <div>
          <h3 className="mb-2 text-sm font-medium">
            {selectedFile ? selectedFile.path : "File contents"}
          </h3>
          {selectedFile ? (
            <pre
              className="max-h-96 overflow-auto rounded-md bg-black/40 p-3 text-xs"
              aria-label="File contents"
            >
              {selectedFile.content}
            </pre>
          ) : (
            <p className="text-sm text-muted-foreground">
              Select a file to view it.
            </p>
          )}
        </div>
      </div>

      <div>
        <h3 className="mb-2 text-sm font-medium">Task history</h3>
        {tasks.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No generation tasks yet.
          </p>
        ) : (
          <ul className="space-y-1 text-sm" aria-label="Task history">
            {tasks.map((task) => {
              const description = describeTaskStatus(task.status);
              return (
                <li key={task.taskId} className="flex flex-wrap gap-2">
                  <span>{new Date(task.createdAt).toLocaleString()}</span>
                  <span>
                    {task.mode === "modify" ? "Change request" : "Full build"}
                  </span>
                  <Badge variant="outline">{description.label}</Badge>
                  {task.retryOf && (
                    <span className="text-xs text-muted-foreground">retry</span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Card>
  );
}

function FileNode({
  node,
  onOpen,
}: {
  node: FileTreeNode;
  onOpen: (path: string) => void;
}) {
  if (node.kind === "file") {
    return (
      <li>
        <button
          type="button"
          className="text-left underline-offset-2 hover:underline"
          onClick={() => onOpen(node.path)}
        >
          {node.name}
        </button>
        {node.sizeBytes !== undefined && (
          <span className="ml-2 text-xs text-muted-foreground">
            {node.sizeBytes} B
          </span>
        )}
      </li>
    );
  }
  return (
    <li>
      <span className="font-medium">{node.name}/</span>
      <ul className="ml-4 space-y-1">
        {node.children.map((child) => (
          <FileNode key={child.path} node={child} onOpen={onOpen} />
        ))}
      </ul>
    </li>
  );
}
