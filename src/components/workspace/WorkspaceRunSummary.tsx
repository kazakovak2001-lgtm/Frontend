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
}: {
  projectStatus: string;
  runStatus?: string;
  progress: number;
  currentStep?: string;
  latestExecution?: WorkspaceExecution;
}) {
  const status = runStatus ?? latestExecution?.status ?? projectStatus;
  const run = summarizeRun({
    status,
    progress,
    currentStep,
    execution: latestExecution,
  });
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
