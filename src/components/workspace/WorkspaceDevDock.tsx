import { useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { WorkspaceModules } from "@/components/workspace/WorkspaceModules";
import { WORKSPACE_STAGE_TOOLS } from "@/components/workspace/workspaceStageTools";
import type { WorkspaceStage } from "@/components/workspace/WorkspaceWorkflowRail";
import type { LogEntry, Project } from "@/types";
import { cn } from "@/lib/utils";

const LEVEL_CLASS: Record<string, string> = {
  error: "text-destructive",
  warning: "text-warning",
  success: "text-success",
};

function formatLogLine(log: LogEntry): string {
  return `${new Date(log.timestamp).toLocaleTimeString()} [${log.level}] ${log.message}`;
}

/**
 * Collapsible bar under the stage canvas. Collapsed it shows only the latest
 * pipeline log line; expanded it shows the live log and, for the stages that
 * have secondary tools, those tools. The panel stays mounted while collapsed so
 * module results survive toggling.
 */
export function WorkspaceDevDock({
  stage,
  project,
  logs,
  realtimeConnected,
}: {
  stage: WorkspaceStage;
  project: Project;
  logs: LogEntry[];
  realtimeConnected: boolean;
}) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  // Define tools live in the side panel ("Improve brief"), not in the dock.
  const tools = stage === "define" ? undefined : WORKSPACE_STAGE_TOOLS[stage];
  const latest = logs[logs.length - 1];

  return (
    <section
      aria-label="Pipeline log and developer tools"
      className="shrink-0 border-t border-border/60 bg-card/60"
    >
      <button
        type="button"
        data-testid="workspace-dev-dock-toggle"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm hover:bg-accent/40"
      >
        <ChevronDown
          className={cn(
            "h-4 w-4 shrink-0 transition-transform",
            !open && "-rotate-90",
          )}
        />
        <span className="shrink-0 font-medium">
          Pipeline log &amp; developer tools
        </span>
        {!open && latest && (
          <span
            className={cn(
              "ml-auto min-w-0 truncate font-mono text-xs text-muted-foreground",
              LEVEL_CLASS[latest.level],
            )}
          >
            {formatLogLine(latest)}
          </span>
        )}
        <Badge
          variant="outline"
          className={cn(
            "shrink-0 text-[10px]",
            !latest && "ml-auto",
            realtimeConnected
              ? "border-success/40 text-success"
              : "border-warning/40 text-warning",
          )}
        >
          {realtimeConnected ? "Live" : "Offline"}
        </Badge>
      </button>

      <div
        id={panelId}
        hidden={!open}
        className="max-h-[45vh] space-y-6 overflow-auto border-t border-border/60 px-4 py-4"
      >
        <div>
          <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Live activity
          </p>
          {logs.length ? (
            <div className="max-h-48 space-y-1 overflow-auto font-mono text-xs">
              {logs.map((log) => (
                <div
                  key={log.id}
                  className={cn(
                    "rounded-lg px-2 py-1 hover:bg-accent/50",
                    LEVEL_CLASS[log.level] ?? "text-muted-foreground",
                  )}
                >
                  {formatLogLine(log)}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              {realtimeConnected
                ? "Connected. Pipeline events will appear here."
                : "Realtime connection is unavailable."}
            </p>
          )}
        </div>

        {tools && (
          <div className="space-y-3">
            <div>
              <h3 className="font-semibold">{tools.title}</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                {tools.description}
              </p>
            </div>
            <WorkspaceModules project={project} stage={stage} />
          </div>
        )}
      </div>
    </section>
  );
}
