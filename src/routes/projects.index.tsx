import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { PlusCircle, Search, FolderPlus, LayoutGrid, List } from "lucide-react";
import { AppLayout } from "@/layouts/AppLayout";
import { PageHeader } from "@/components/PageHeader";
import { ProjectCard } from "@/components/projects/ProjectCard";
import { EmptyState } from "@/components/EmptyState";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatusBadge } from "@/components/StatusBadge";
import { cn } from "@/lib/utils";
import { formatRelativeTime } from "@/utils/format";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useProjects } from "@/contexts/ProjectsContext";
import { useDebounce } from "@/hooks/useDebounce";
import { toast } from "sonner";
import type { Project, ProjectStatus } from "@/types";
import { PageLoader } from "@/components/PageLoader";

export const Route = createFileRoute("/projects/")({
  head: () => ({ meta: [{ title: "Projects — Roblox AI Studio" }] }),
  component: ProjectsPage,
});

const STATUS_FILTERS: { value: string; label: string }[] = [
  { value: "all", label: "All" },
  { value: "draft", label: "Draft" },
  { value: "generating", label: "Generating" },
  { value: "ready", label: "Ready" },
  { value: "exported", label: "Exported" },
  { value: "error", label: "Error" },
];

function ProjectRow({ project }: { project: Project }) {
  return (
    <Link
      to="/projects/$projectId"
      params={{ projectId: project.id }}
      className="flex items-center gap-4 rounded-xl border border-border/60 bg-card/50 p-3 transition-colors hover:border-primary/40"
    >
      <div
        className="relative h-12 w-20 shrink-0 overflow-hidden rounded-lg"
        style={{
          background: `linear-gradient(135deg, oklch(0.4 0.18 ${project.thumbnailHue}), oklch(0.25 0.08 ${project.thumbnailHue + 40}))`,
        }}
      >
        {project.coverUrl && (
          <img
            src={project.coverUrl}
            alt=""
            loading="lazy"
            className="absolute inset-0 h-full w-full object-cover"
          />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{project.name}</p>
        <p className="truncate text-xs text-muted-foreground">
          {project.description}
        </p>
      </div>
      <StatusBadge status={project.status} />
      <span className="hidden w-24 shrink-0 text-right text-xs text-muted-foreground sm:block">
        {formatRelativeTime(project.updatedAt)}
      </span>
    </Link>
  );
}

function ProjectsPage() {
  const { projects, isLoading, duplicateProject, deleteProject } =
    useProjects();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [view, setView] = useState<"grid" | "list">("grid");
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const debounced = useDebounce(query);

  const counts = useMemo(() => {
    const result: Record<string, number> = { all: projects.length };
    for (const p of projects) result[p.status] = (result[p.status] ?? 0) + 1;
    return result;
  }, [projects]);

  const filtered = useMemo(() => {
    return projects.filter((p) => {
      const matchesQuery =
        p.name.toLowerCase().includes(debounced.toLowerCase()) ||
        p.description.toLowerCase().includes(debounced.toLowerCase());
      const matchesStatus =
        status === "all" || p.status === (status as ProjectStatus);
      return matchesQuery && matchesStatus;
    });
  }, [projects, debounced, status]);

  return (
    <AppLayout>
      <PageHeader
        title="Projects"
        description={`${projects.length} project${projects.length === 1 ? "" : "s"} in your studio`}
        actions={
          <Button
            asChild
            className="bg-gradient-primary text-primary-foreground shadow-glow"
          >
            <Link to="/projects/new">
              <PlusCircle className="mr-1 h-4 w-4" /> New Project
            </Link>
          </Button>
        }
      />

      <div className="mb-4 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search projects…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="h-10 rounded-xl border-border/60 bg-card/50 pl-9"
          />
        </div>
        <div
          role="group"
          aria-label="View mode"
          className="flex shrink-0 rounded-xl border border-border/60 bg-card/50 p-1"
        >
          {(
            [
              ["grid", LayoutGrid, "Grid view"],
              ["list", List, "List view"],
            ] as const
          ).map(([mode, Icon, label]) => (
            <Button
              key={mode}
              type="button"
              size="sm"
              variant={view === mode ? "secondary" : "ghost"}
              aria-label={label}
              aria-pressed={view === mode}
              onClick={() => setView(mode)}
              className="h-8 w-8 p-0"
            >
              <Icon className="h-4 w-4" />
            </Button>
          ))}
        </div>
      </div>

      <div
        role="group"
        aria-label="Filter by status"
        className="mb-6 flex flex-wrap gap-2"
      >
        {STATUS_FILTERS.filter(
          (f) => f.value !== "error" || (counts.error ?? 0) > 0,
        ).map((f) => (
          <button
            key={f.value}
            type="button"
            aria-pressed={status === f.value}
            onClick={() => setStatus(f.value)}
            className={cn(
              "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
              status === f.value
                ? "border-primary/60 bg-primary/10 text-primary"
                : "border-border/60 text-muted-foreground hover:bg-card/70",
            )}
          >
            {f.label} · {counts[f.value] ?? 0}
          </button>
        ))}
      </div>

      {isLoading ? (
        <PageLoader label="Loading projects…" />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<FolderPlus className="h-6 w-6" />}
          title={
            projects.length === 0 ? "No projects yet" : "No matching projects"
          }
          description={
            projects.length === 0
              ? "Create your first project to start building with AI."
              : "Try adjusting your search or filters."
          }
          action={
            projects.length === 0 ? (
              <Button
                asChild
                className="bg-gradient-primary text-primary-foreground shadow-glow"
              >
                <Link to="/projects/new">
                  <PlusCircle className="mr-1 h-4 w-4" /> New Project
                </Link>
              </Button>
            ) : undefined
          }
        />
      ) : view === "list" ? (
        <div className="space-y-2">
          {filtered.map((p) => (
            <ProjectRow key={p.id} project={p} />
          ))}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filtered.map((p) => (
            <ProjectCard
              key={p.id}
              project={p}
              onDuplicate={(id) => {
                void duplicateProject(id)
                  .then(() => toast.success("Project duplicated."))
                  .catch((error) =>
                    toast.error(
                      error instanceof Error
                        ? error.message
                        : "Duplicate failed",
                    ),
                  );
              }}
              onDelete={(id) => setPendingDelete(id)}
            />
          ))}
        </div>
      )}

      <AlertDialog
        open={!!pendingDelete}
        onOpenChange={(o) => !o && setPendingDelete(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete project?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. The project and its generated files
              will be removed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(event) => {
                event.preventDefault();
                if (pendingDelete) {
                  void deleteProject(pendingDelete)
                    .then(() => toast.success("Project deleted."))
                    .catch((error) =>
                      toast.error(
                        error instanceof Error
                          ? error.message
                          : "Delete failed",
                      ),
                    )
                    .finally(() => setPendingDelete(null));
                }
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AppLayout>
  );
}
