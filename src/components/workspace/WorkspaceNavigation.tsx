import {
  Blocks,
  Activity,
  FileCheck2,
  Download,
  Settings2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { WorkspaceStage } from "./WorkspaceWorkflowRail";

interface WorkspaceNavigationProps {
  projectName: string;
  activeStage: WorkspaceStage;
  onStageChange: (stage: WorkspaceStage) => void;
}

const STAGES = [
  {
    id: "define" as const,
    label: "Define",
    icon: Blocks,
    description: "Brief, blueprint and AI conversation",
  },
  {
    id: "build" as const,
    label: "Build",
    icon: Activity,
    description: "Execution, agents and live progress",
  },
  {
    id: "validate" as const,
    label: "Validate",
    icon: FileCheck2,
    description: "Simulation, economy and quality tools",
  },
  {
    id: "export" as const,
    label: "Export",
    icon: Download,
    description: "Manifest, package and Roblox Studio",
  },
  {
    id: "operate" as const,
    label: "Operate",
    icon: Settings2,
    description: "History, diagnostics and settings",
  },
] as const;

export function WorkspaceNavigation({
  projectName,
  activeStage,
  onStageChange,
}: WorkspaceNavigationProps) {
  return (
    <nav className="flex h-full flex-col" aria-label="Workspace navigation">
      {/* Logo + Project */}
      <div className="border-b border-border/60 p-3">
        <h2
          className="text-xs font-semibold text-foreground"
          title={projectName}
        >
          {projectName.length > 10
            ? `${projectName.slice(0, 10)}…`
            : projectName}
        </h2>
      </div>

      {/* Stage navigation */}
      <div className="flex-1 space-y-1 p-2.5">
        {STAGES.map((stage, index) => {
          const isActive = activeStage === stage.id;
          return (
            <button
              key={stage.id}
              type="button"
              title={stage.description}
              aria-current={isActive ? "step" : undefined}
              onClick={() => onStageChange(stage.id)}
              className={cn(
                "flex items-center justify-center rounded-xl p-2 text-muted-foreground transition-colors hover:bg-accent/60",
                isActive && "bg-primary/15 text-primary",
              )}
            >
              <span
                className={cn(
                  "flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-semibold",
                  isActive
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-muted-foreground",
                )}
                aria-hidden
              >
                {index + 1}
              </span>
            </button>
          );
        })}
      </div>

      {/* Status indicator */}
      <div className="border-t border-border/60 p-2.5">
        <div className="flex items-center justify-center gap-1.5 rounded-full bg-cyan/10 px-2.5 py-1.5 text-xs text-cyan">
          <span className="h-2 w-2 rounded-full bg-cyan/70" />
          <span>Connected</span>
        </div>
      </div>
    </nav>
  );
}
