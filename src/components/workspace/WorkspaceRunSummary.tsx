import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  CircleDashed,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import type { WorkspaceExecution } from "@/services/workspaceReadModel";
import { summarizeRun } from "@/components/workspace/workspaceRun";
import {
  describeTaskStatus,
  taskPercent,
  type ClaudeCodeProgress,
} from "@/components/workspace/claudeCodeModel";
import { cn } from "@/lib/utils";

const TONE_ICON = {
  active: <Activity className="h-5 w-5 text-primary" />,
  success: <CheckCircle2 className="h-5 w-5 text-success" />,
  failed: <AlertTriangle className="h-5 w-5 text-destructive" />,
  idle: <CircleDashed className="h-5 w-5 text-muted-foreground" />,
} as const;

/**
 * One card that answers "what is happening with my game right now?": a single
 * headline, one progress bar, and failure details only when something failed.
 * The old three metric tiles repeated the same step counts and showed a zero
 * "failed" tile on every healthy run.
 */
export function WorkspaceRunSummary({
  projectStatus,
  runStatus,
  progress,
  currentStep,
  latestExecution,
  claudeProgress,
}: {
  projectStatus: string;
  runStatus?: string;
  progress: number;
  currentStep?: string;
  latestExecution?: WorkspaceExecution;
  claudeProgress?: ClaudeCodeProgress;
}) {
  const status = runStatus ?? latestExecution?.status ?? projectStatus;
  const legacy = summarizeRun({
    status,
    progress,
    currentStep,
    execution: latestExecution,
  });
  // A Claude Code task, when there is one, is the run the user started.
  const task = claudeProgress?.task;
  const lastLine = claudeProgress?.liveProgress.at(-1);
  const run = task
    ? {
        ...legacy,
        tone:
          task.status === "running"
            ? ("active" as const)
            : task.status === "succeeded"
              ? ("success" as const)
              : task.status === "failed" || task.status === "timed_out"
                ? ("failed" as const)
                : ("idle" as const),
        headline:
          task.status === "running"
            ? "Claude Code is building the game"
            : `Claude Code build: ${describeTaskStatus(task.status).label.toLowerCase()}`,
        detail:
          task.status === "running" ? (lastLine ?? "Starting…") : undefined,
        percent: taskPercent(task, Date.now()) ?? undefined,
      }
    : legacy;
  const stepLabel =
    run.stepsTotal > 0 ? `${run.stepsDone} of ${run.stepsTotal} steps` : null;

  return (
    <Card
      className={cn(
        "border-border/60 bg-card/50 p-5",
        run.tone === "failed" && "border-destructive/40",
      )}
    >
      <div className="flex items-start gap-3">
        <span className="mt-0.5 shrink-0">{TONE_ICON[run.tone]}</span>
        <div className="min-w-0">
          <h2 className="font-semibold">{run.headline}</h2>
          {run.detail && (
            <p className="mt-1 text-sm text-muted-foreground">{run.detail}</p>
          )}
        </div>
      </div>

      {run.percent !== undefined && (
        <div className="mt-4">
          <Progress value={run.percent} className="h-2" />
          <p className="mt-1.5 text-xs tabular-nums text-muted-foreground">
            {stepLabel ? `${stepLabel} · ` : ""}
            {run.percent}%
          </p>
        </div>
      )}

      {(run.failedAgents.length > 0 || run.errorMessage) && (
        <div className="mt-4 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm">
          {run.failedAgents.length > 0 && (
            <p className="font-medium text-destructive">
              Failed: {run.failedAgents.join(", ")}
            </p>
          )}
          {run.errorMessage && (
            <p className="mt-1 break-words text-xs text-muted-foreground">
              {run.errorMessage}
            </p>
          )}
        </div>
      )}
    </Card>
  );
}
