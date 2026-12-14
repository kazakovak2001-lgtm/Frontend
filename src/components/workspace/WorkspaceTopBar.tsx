import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, Gamepad2, MessageSquare, Play, Radio } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/StatusBadge";
import { CoverGeneratorDialog } from "@/components/projects/CoverGeneratorDialog";
import type { Project } from "@/types";
import { projectFacts } from "@/components/workspace/projectFacts";

/**
 * Single top bar of the workspace: identity on the left, the workflow stepper
 * in the middle and the actions on the right. From `xl` it is one row; below
 * that the stepper wraps onto its own row so nothing is clipped.
 */
export function WorkspaceTopBar({
  project,
  progress,
  isGenerating,
  realtimeConnected,
  generateDisabled,
  onGenerate,
  onOpenChat,
  stepper,
}: {
  project: Project;
  progress: number;
  isGenerating: boolean;
  realtimeConnected: boolean;
  generateDisabled: boolean;
  onGenerate: () => void;
  onOpenChat: () => void;
  stepper: ReactNode;
}) {
  return (
    <header className="z-10 flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border/60 bg-background/80 px-4 py-2.5 backdrop-blur-xl lg:sticky lg:top-0 xl:static xl:h-16 xl:shrink-0 xl:flex-nowrap xl:py-0">
      <div className="flex min-w-0 items-center gap-3">
        <Button
          variant="ghost"
          size="sm"
          asChild
          className="shrink-0 text-muted-foreground"
        >
          <Link to="/projects">
            <ArrowLeft className="mr-1 h-4 w-4" /> Projects
          </Link>
        </Button>
        <h1 className="min-w-0 max-w-[16rem] truncate font-display text-base font-semibold tracking-tight">
          {project.name}
        </h1>
        <StatusBadge status={project.status} />
        {projectFacts(project).length > 0 && (
          <span className="hidden min-w-0 truncate text-xs text-muted-foreground xl:inline">
            {projectFacts(project).join(" · ")}
          </span>
        )}
        {isGenerating && (
          <span className="shrink-0 text-xs font-medium tabular-nums text-primary">
            {Math.max(0, Math.min(Math.round(progress), 100))}%
          </span>
        )}
      </div>

      <div className="order-last flex min-w-0 w-full justify-start xl:order-none xl:w-auto xl:flex-1 xl:justify-center">
        {stepper}
      </div>

      <div className="ml-auto flex shrink-0 items-center gap-2">
        <Badge
          variant="outline"
          className={
            realtimeConnected
              ? "hidden border-success/40 text-success sm:inline-flex"
              : "hidden border-warning/40 text-warning sm:inline-flex"
          }
        >
          <Radio className="mr-1 h-3 w-3" />
          {realtimeConnected ? "Realtime connected" : "Realtime offline"}
        </Badge>
        <Button
          variant="outline"
          size="sm"
          asChild
          className="hidden border-border/60 md:inline-flex"
        >
          <Link
            to="/projects/$projectId/playtest"
            params={{ projectId: project.id }}
          >
            <Gamepad2 className="mr-1 h-4 w-4" /> Playtest
          </Link>
        </Button>
        <CoverGeneratorDialog
          project={project}
          trigger={
            <Button variant="outline" size="sm" className="border-border/60">
              Cover
            </Button>
          }
        />
        <Button
          size="sm"
          onClick={onGenerate}
          disabled={generateDisabled}
          className="bg-gradient-primary text-primary-foreground shadow-glow"
        >
          <Play className="mr-1 h-4 w-4" />
          {isGenerating ? "Generating…" : "Generate"}
        </Button>
        {/* Below xl the pinned side panel is not a column, so chat opens a drawer. */}
        <Button
          variant="ghost"
          size="sm"
          className="xl:hidden"
          onClick={onOpenChat}
          aria-label="Open AI Co-pilot"
        >
          <MessageSquare className="mr-1 h-4 w-4" /> Co-pilot
        </Button>
      </div>
    </header>
  );
}
