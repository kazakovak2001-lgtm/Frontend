import type { ComponentType } from "react";
import {
  Activity,
  Blocks,
  Download,
  FileCheck2,
  Settings2,
} from "lucide-react";
import { cn } from "@/lib/utils";

// UI Stage mapping: backend stages map to UI stages
// - "generate" (backend) -> "build" (UI)
// - "integrate" (backend) -> "export" (UI)
// - "operate" (backend) -> "operate" (UI, unchanged)
export const WORKSPACE_STAGES = [
  "define",
  "build",
  "validate",
  "export",
  "operate",
] as const;

export type WorkspaceStage = (typeof WORKSPACE_STAGES)[number];
export type WorkspaceStageStatus = "ready" | "active" | "blocked" | "idle";

// Backend stage mapping for compatibility
export function mapBackendStageToUI(stage: string): WorkspaceStage {
  if (stage === "generate") return "build";
  if (stage === "integrate") return "export";
  if (
    stage === "define" ||
    stage === "build" ||
    stage === "validate" ||
    stage === "export" ||
    stage === "operate"
  ) {
    return stage as WorkspaceStage;
  }
  return "define";
}

interface StageDefinition {
  id: WorkspaceStage;
  label: string;
  description: string;
  icon: ComponentType<{ className?: string }>;
}

const STAGES: StageDefinition[] = [
  {
    id: "define",
    label: "Define",
    description: "Brief, blueprint and AI conversation",
    icon: Blocks,
  },
  {
    id: "build",
    label: "Build",
    description: "Execution, agents and live progress",
    icon: Activity,
  },
  {
    id: "validate",
    label: "Validate",
    description: "Simulation, economy and quality tools",
    icon: FileCheck2,
  },
  {
    id: "export",
    label: "Export",
    description: "Manifest, package and Roblox Studio",
    icon: Download,
  },
  {
    id: "operate",
    label: "Operate",
    description: "History, diagnostics and settings",
    icon: Settings2,
  },
];

export function isWorkspaceStage(value: unknown): value is WorkspaceStage {
  return WORKSPACE_STAGES.includes(value as WorkspaceStage);
}

export function WorkspaceWorkflowRail({
  activeStage,
  statuses,
  onStageChange,
}: {
  activeStage: WorkspaceStage;
  statuses: Partial<Record<WorkspaceStage, WorkspaceStageStatus>>;
  onStageChange: (stage: WorkspaceStage) => void;
}) {
  return (
    <nav aria-label="Project workflow" className="min-w-0">
      <ol className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-1">
        {STAGES.map((stage, index) => {
          const Icon = stage.icon;
          const status = statuses[stage.id] ?? "idle";
          const selected = activeStage === stage.id;

          return (
            <li key={stage.id} className="flex items-center gap-1 sm:w-auto">
              {index > 0 && (
                <span
                  aria-hidden
                  className={cn(
                    "hidden h-px w-4 sm:block sm:w-6",
                    status === "blocked" ? "bg-border/40" : "bg-primary/40",
                  )}
                />
              )}
              <button
                type="button"
                title={stage.description}
                aria-current={selected ? "step" : undefined}
                onClick={() => onStageChange(stage.id)}
                className={cn(
                  "flex w-full items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition-colors sm:w-auto",
                  selected
                    ? "border-primary/50 bg-primary/15 text-primary"
                    : "border-border/60 text-muted-foreground hover:border-primary/30 hover:text-foreground",
                  status === "blocked" && !selected && "opacity-60",
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                <span className="font-medium">
                  {index + 1}. {stage.label}
                </span>
                <StageDot status={status} />
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

function StageDot({ status }: { status: WorkspaceStageStatus }) {
  return (
    <span
      role="img"
      aria-label={status}
      className={cn(
        "h-1.5 w-1.5 rounded-full",
        status === "active" && "bg-primary",
        status === "ready" && "bg-success",
        status === "blocked" && "bg-warning",
        status === "idle" && "bg-muted-foreground/40",
      )}
    />
  );
}
