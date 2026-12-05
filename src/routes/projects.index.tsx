import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { PlusCircle, Search, FolderPlus, LayoutGrid, List } from "lucide-react";
import { AppLayout } from "@/layouts/AppLayout";
import { PageHeader } from "@/components/PageHeader";
import { ProjectCard } from "@/components/projects/ProjectCard";
import { EmptyState } from "@/components/EmptyState";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import type { ProjectStatus } from "@/types";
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
];

function ProjectsPage() {
  const { projects, isLoading, duplicateProject, deleteProject } =
    useProjects();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [view, setView] = useState<"grid" | "list">("grid");
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const debounced = useDebounce(query);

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

      <div className="mb-6 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search projects…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="h-10 rounded-xl border-border/60 bg-card/50 pl-9"
          />
        </div>
        <div className="flex items-center gap-1 rounded-xl border border-border/60 bg-card/50 p-1">
          {(["grid", "list"] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              aria-label={`${mode} view`}
              aria-pressed={view === mode}
              onClick={() => setView(mode)}
              className={`rounded-lg p-2 transition-colors ${
                view === mode
                  ? "bg-primary/15 text-primary"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {mode === "grid" ? (
                <LayoutGrid className="h-4 w-4" />
              ) : (
                <List className="h-4 w-4" />
              )}
            </button>
          ))}
        </div>
      </div>

      <div className="mb-6 flex flex-wrap gap-2">
        {STATUS_FILTERS.map((f) => {
          const count =
            f.value === "all"
              ? projects.length
              : projects.filter((p) => p.status === f.value).length;
          return (
            <button
              key={f.value}
              type="button"
              aria-pressed={status === f.value}
              onClick={() => setStatus(f.value)}
              className={`rounded-full border px-3.5 py-1 text-xs font-medium transition-colors ${
                status === f.value
                  ? "border-primary bg-primary/15 text-primary"
                  : "border-border/60 text-muted-foreground hover:border-primary/40 hover:text-foreground"
              }`}
            >
              {f.label} <span className="opacity-60">{count}</span>
            </button>
          );
        })}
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
      ) : (
        <div
          className={
            view === "grid"
              ? "grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
              : "grid gap-3 grid-cols-1"
          }
        >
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
