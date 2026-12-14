import type { ComponentType } from "react";
import {
  Activity,
  Blocks,
  Check,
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
// "ready" = the stage has produced its result; "available" = it can be started
// but has not produced a result yet (shown as a number, never as a check mark).
export type WorkspaceStageStatus =
  "ready" | "available" | "active" | "blocked" | "idle";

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
      <ol className="flex flex-nowrap items-center gap-1 overflow-x-auto rounded-full border border-border/60 bg-card/50 p-1.5">
        {STAGES.map((stage, index) => {
          const status = statuses[stage.id] ?? "idle";
          const selected = activeStage === stage.id;
          const done = status === "ready" && !selected;

          return (
            <li key={stage.id}>
              <button
                type="button"
                title={stage.description}
                aria-current={selected ? "step" : undefined}
                onClick={() => onStageChange(stage.id)}
                className={cn(
                  "flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full border px-2 py-1.5 text-sm transition-colors sm:min-h-0 sm:min-w-0 sm:justify-start sm:px-3",
                  selected
                    ? "border-primary/50 bg-primary/15 text-foreground"
                    : "border-transparent text-muted-foreground hover:bg-accent/60 hover:text-foreground",
                  status === "blocked" && !selected && "opacity-60",
                )}
              >
                <span
                  className={cn(
                    "flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold",
                    selected
                      ? "bg-primary text-primary-foreground"
                      : done
                        ? "bg-success/20 text-success"
                        : "bg-muted text-muted-foreground",
                  )}
                  aria-hidden
                >
                  {done ? <Check className="h-3 w-3" /> : index + 1}
                </span>
                {/* On narrow screens only the current stage shows its name; the others
                    stay reachable as numbered chips so the stepper fits one row. */}
                <span
                  className={cn(
                    "font-medium",
                    !selected && "sr-only sm:not-sr-only",
                  )}
                >
                  {stage.label}
                </span>
                <span className="sr-only">{status}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
