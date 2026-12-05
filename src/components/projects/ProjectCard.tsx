import { useState, Suspense, lazy } from "react";
import { Link } from "@tanstack/react-router";
import { MoreVertical, Copy, Trash2, ArrowUpRight, Users, Sparkles, Palette } from "lucide-react";
import type { Project } from "@/types";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { StatusBadge } from "@/components/StatusBadge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { formatRelativeTime } from "@/utils/format";
import { useProjects } from "@/contexts/ProjectsContext";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";

const CoverGeneratorDialog = lazy(() => import("./CoverGeneratorDialog").then((mod) => ({ default: mod.CoverGeneratorDialog })));

function toCssUrl(url: string) {
  const escaped = url.replace(
    /["\\\n\r\f]/g,
    (char) => `\\${char.charCodeAt(0).toString(16)} `,
  );
  return `url("${escaped}")`;
}

interface ProjectCardProps {
  project: Project;
  onDuplicate?: (id: string) => void;
  onDelete?: (id: string) => void;
}

export function ProjectCard({
  project,
  onDuplicate,
  onDelete,
}: ProjectCardProps) {
  const { updateProject } = useProjects();
  const { user } = useAuth();
  const [coverDialogOpen, setCoverDialogOpen] = useState(false);
  const [coverGenerating, setCoverGenerating] = useState(false);

  const isGeneratingStatus = project.status === "generating";

  const handleOpenCoverGenerator = () => {
    setCoverDialogOpen(true);
  };

  const canGenerateCover = !isGeneratingStatus && !coverGenerating;
  const tooltipText = isGeneratingStatus
    ? "Nelze generovat cover během běhu generování"
    : project.coverUrl
    ? "Regenerovat cover"
    : "Vygenerovat cover";

  // Check if user has cover generation feature enabled
  const canUserGenerateCover = user?.tierLimits?.features?.includes("cover-generation") !== false;

  const handleCoverSave = async (coverUrl: string) => {
    // Check cover generation limit
    if (!canUserGenerateCover) {
      toast.error("Limit generací cover dosažen, upgrade na Pro/Studio");
      return;
    }
    setCoverGenerating(true);
    try {
      await updateProject(project.id, { coverUrl });
      toast.success("Cover aktualizován");
      setCoverDialogOpen(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Nepodařilo se uložit cover");
    } finally {
      setCoverGenerating(false);
    }
  };

  return (
    <Card className="group relative overflow-hidden border-border/60 bg-card/50 p-0 transition-all hover:-translate-y-1 hover:border-primary/40 hover:shadow-glow">
      <TooltipProvider>
        <div className="relative">
          <Link
            to="/projects/$projectId"
            params={{ projectId: project.id }}
            className="block"
            aria-label={`Open ${project.name}`}
          >
            <div
              className="relative h-32 w-full bg-cover bg-center cursor-pointer transition-opacity hover:opacity-90"
              style={{
                backgroundImage: project.coverUrl
                  ? toCssUrl(project.coverUrl)
                  : `linear-gradient(135deg, oklch(0.4 0.18 ${project.thumbnailHue}), oklch(0.25 0.08 ${project.thumbnailHue + 40}))`,
              }}
              onClick={(e) => {
                e.preventDefault();
                handleOpenCoverGenerator();
              }}
            >
              <div className="absolute inset-0 bg-black/20" />
              <div className="absolute right-3 top-3">
                <StatusBadge status={project.status} />
              </div>
              <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                <span className="bg-black/70 text-white px-3 py-1.5 rounded-lg text-sm font-medium flex items-center gap-1.5">
                  <Sparkles className="h-4 w-4" /> Edit cover
                </span>
              </div>

              {/* Regenerate Cover Button - visible on hover */}
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    className="absolute top-2 right-2 p-1.5 rounded-full bg-background/80 backdrop-blur text-muted-foreground hover:text-primary hover:bg-background transition-colors opacity-0 group-hover:opacity-100 transition-opacity disabled:opacity-50 disabled:cursor-not-allowed"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      handleOpenCoverGenerator();
                    }}
                    disabled={!canGenerateCover}
                    aria-label={tooltipText}
                  >
                    <Palette className="h-4 w-4" />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="bottom" align="start">
                  {tooltipText}
                </TooltipContent>
              </Tooltip>
            </div>
          </Link>
        </div>

      <div className="p-4">
        <div className="flex items-start justify-between gap-2">
          <Link
            to="/projects/$projectId"
            params={{ projectId: project.id }}
            className="min-w-0"
          >
            <h3 className="truncate font-semibold transition-colors group-hover:text-primary">
              {project.name}
            </h3>
          </Link>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                className="shrink-0 rounded-lg p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                aria-label="Project actions"
              >
                <MoreVertical className="h-4 w-4" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem asChild>
                <Link
                  to="/projects/$projectId"
                  params={{ projectId: project.id }}
                >
                  <ArrowUpRight className="mr-2 h-4 w-4" /> Open
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={handleOpenCoverGenerator}
                className="flex items-center gap-2"
              >
                <Sparkles className="mr-2 h-4 w-4" /> Generate cover
              </DropdownMenuItem>
              {onDuplicate && (
                <DropdownMenuItem onClick={() => onDuplicate(project.id)}>
                  <Copy className="mr-2 h-4 w-4" /> Duplicate
                </DropdownMenuItem>
              )}
              {onDelete && (
                <DropdownMenuItem
                  onClick={() => onDelete(project.id)}
                  className="text-destructive"
                >
                  <Trash2 className="mr-2 h-4 w-4" /> Delete
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
          {project.description}
        </p>

        {project.status === "generating" && (
          <div className="mt-3">
            <div className="mb-1 flex justify-between text-xs text-muted-foreground">
              <span>Generating…</span>
              <span>{project.progress}%</span>
            </div>
            <Progress value={project.progress} className="h-1.5" />
          </div>
        )}

        <div className="mt-4 flex items-center justify-between text-xs text-muted-foreground">
          <span className="flex items-center gap-1">
            <Users className="h-3.5 w-3.5" /> {project.players}
          </span>
          <span>{formatRelativeTime(project.updatedAt)}</span>
        </div>
      </div>

      <Suspense fallback={null}>
        <CoverGeneratorDialog
          project={project}
          open={coverDialogOpen}
          onOpenChange={setCoverDialogOpen}
          onSave={handleCoverSave}
          initialCoverUrl={project.coverUrl}
        />
      </Suspense>
      </TooltipProvider>
    </Card>
  );
}
