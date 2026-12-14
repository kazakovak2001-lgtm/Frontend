import { Radio } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import type { WorkspaceReadModel } from "@/services/workspaceReadModel";
import { describeWorkspaceRun } from "@/components/workspace/workspaceLogic";

/**
 * Side panel status. It shows only the pipeline run that is actually reported.
 * Next steps live in the Define stage, blueprint and Studio blockers are not
 * shown here, and the Claude Code build status is shown in Build.
 */
export function WorkspaceContextRail({
  projectStatus,
  runStatus,
  progress,
  currentStep,
  realtimeConnected,
  workspace,
}: {
  projectStatus: string;
  runStatus?: string;
  progress: number;
  currentStep?: string;
  realtimeConnected: boolean;
  workspace?: WorkspaceReadModel;
}) {
  const status =
    runStatus ?? workspace?.latestExecution?.status ?? undefined;

  if (!status) {
    return (
      <aside className="space-y-4" aria-label="Workspace status">
        <p className="text-xs leading-relaxed text-muted-foreground">
          No generation run is active. Project status: {projectStatus}.
        </p>
      </aside>
    );
  }

  return (
    <aside className="space-y-4" aria-label="Workspace status">
      <Card className="border-border/60 bg-card/60 p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Current run
            </p>
            <p className="mt-1 font-semibold capitalize">
              {status.replaceAll("_", " ")}
            </p>
          </div>
          <Badge
            variant="outline"
            className={
              realtimeConnected
                ? "border-success/40 text-success"
                : "border-warning/40 text-warning"
            }
          >
            <Radio className="mr-1 h-3 w-3" />
            {realtimeConnected ? "Realtime connected" : "Realtime offline"}
          </Badge>
        </div>
        <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
          {currentStep || describeWorkspaceRun(status)}
        </p>
        <div className="mt-4">
          <div className="mb-1.5 flex justify-between text-[11px] text-muted-foreground">
            <span>Progress</span>
            <span>{Math.max(0, Math.min(progress, 100))}%</span>
          </div>
          <Progress value={progress} className="h-1.5" />
        </div>
      </Card>
    </aside>
  );
}
