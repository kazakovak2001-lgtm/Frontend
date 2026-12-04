import { useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  ArrowLeft,
  Folder,
  Gamepad2,
  Play,
  Radio,
  MessageSquare,
} from "lucide-react";
import { AppLayout } from "@/layouts/AppLayout";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { StatusBadge } from "@/components/StatusBadge";
import { EmptyState } from "@/components/EmptyState";
import { PageLoader } from "@/components/PageLoader";
import { CoverGeneratorDialog } from "@/components/projects/CoverGeneratorDialog";
import { ChatPanel } from "@/components/chat/ChatPanel";
import { WorkspaceContextRail } from "@/components/workspace/WorkspaceContextRail";
import {
  isGameCreationWindow,
  type GameCreationWindow,
} from "@/components/workspace/gameCreationWindow";
import { WorkspaceStageCanvas } from "@/components/workspace/WorkspaceStageCanvas";
import {
  WorkspaceWorkflowRail,
  isWorkspaceStage,
  type WorkspaceStage,
  type WorkspaceStageStatus,
} from "@/components/workspace/WorkspaceWorkflowRail";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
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
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { useProjectRealtime } from "@/hooks/useProjectRealtime";
import { useProjectWorkspaceData } from "@/hooks/useProjectWorkspaceData";
import { backendApi } from "@/services/backendApi";
import { createLatestRequestGuard } from "@/services/autonomousSession";
import { toast } from "sonner";
import type { Project } from "@/types";

type WorkspaceSearch = {
  stage?: WorkspaceStage;
  window?: GameCreationWindow;
};

export const Route = createFileRoute("/projects/$projectId")({
  validateSearch: (search: Record<string, unknown>): WorkspaceSearch => ({
    // Legacy deep links used the backend stage names.
    stage: isWorkspaceStage(search.stage)
      ? search.stage
      : search.stage === "integrate"
        ? "export"
        : search.stage === "generate"
          ? "build"
          : undefined,
    window: isGameCreationWindow(search.window) ? search.window : undefined,
  }),
  head: () => ({ meta: [{ title: "Workspace — Roblox AI Studio" }] }),
  component: ProjectWorkspacePage,
});

const DESKTOP_CHAT_QUERY = "(min-width: 1280px)";

function ProjectWorkspacePage() {
  const { projectId } = Route.useParams();
  const { stage, window: creationWindow } = Route.useSearch();
  const activeStage = stage ?? "define";
  const {
    getProject,
    isLoading,
    updateProject,
    deleteProject,
    refreshProjects,
  } = useProjects();
  const { runs, setRun } = useWorkspace();
  const realtime = useProjectRealtime(projectId);
  const {
    data: workspaceData,
    refreshing: workspaceRefreshing,
    error: workspaceError,
    refresh: refreshWorkspace,
  } = useProjectWorkspaceData(projectId);
  const navigate = useNavigate();
  const project = getProject(projectId);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState<string>();
  const [realtimeWaitElapsed, setRealtimeWaitElapsed] = useState(false);
  const [mobileChatOpen, setMobileChatOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  // The grid renders the pinned chat column only from `xl` up. Tracking the
  // same breakpoint in JS lets exactly one ChatPanel instance exist at a
  // time (grid column or drawer), so conversation state never forks between
  // two mounted instances and a breakpoint switch remounts the panel, which
  // reloads history from the backend.
  const [isDesktopViewport, setIsDesktopViewport] = useState(
    () =>
      typeof window === "undefined" ||
      window.matchMedia(DESKTOP_CHAT_QUERY).matches,
  );
  const pendingStartRef = useRef<string | undefined>(undefined);
  const activeRun = runs[projectId];
  const history = useMemo(
    () => workspaceData?.history ?? [],
    [workspaceData?.history],
  );
  const manifest = workspaceData?.manifest;

  useEffect(() => {
    if (!project) return;
    setName(project.name);
    setDescription(project.description);
  }, [project]);

  useEffect(() => {
    const latest = history[0];
    if (latest && ["running", "queued"].includes(latest.status)) {
      setRun({
        projectId,
        executionId: latest.pipelineId,
        status: latest.status,
        startedAt: new Date(latest.startedAt).toISOString(),
      });
    }
  }, [history, projectId, setRun]);

  useEffect(() => {
    setRealtimeWaitElapsed(false);
    const timer = window.setTimeout(() => setRealtimeWaitElapsed(true), 1_500);
    return () => window.clearTimeout(timer);
  }, [projectId]);

  useEffect(() => {
    const mql = window.matchMedia(DESKTOP_CHAT_QUERY);
    const onChange = () => setIsDesktopViewport(mql.matches);
    mql.addEventListener("change", onChange);
    setIsDesktopViewport(mql.matches);
    return () => mql.removeEventListener("change", onChange);
  }, []);

  // Closing the drawer when the viewport reaches the pinned-chat breakpoint
  // guarantees exactly one mounted ChatPanel: a tablet user dragging the
  // window to desktop size must never end up with both the drawer instance
  // and the grid-column instance alive (their conversation states would
  // fork, and sends from one would be invisible in the other).
  useEffect(() => {
    if (isDesktopViewport) {
      setMobileChatOpen(false);
    }
  }, [isDesktopViewport]);

  useEffect(() => {
    if (
      !project ||
      activeRun?.status !== "pending_start" ||
      (!realtime.snapshot.connected && !realtimeWaitElapsed) ||
      pendingStartRef.current === project.id
    ) {
      return;
    }

    pendingStartRef.current = project.id;
    void backendApi.ai
      .startGeneration(project.id)
      .then(async (result) => {
        setRun({
          projectId: project.id,
          executionId: result.executionId,
          status: result.status,
          startedAt: activeRun.startedAt,
        });
        await Promise.all([refreshProjects(), refreshWorkspace()]);
        toast.success("Generation started.");
      })
      .catch((error) => {
        setRun({
          projectId: project.id,
          executionId: "pending",
          status: "failed",
          startedAt: activeRun.startedAt,
        });
        toast.error(
          error instanceof Error ? error.message : "Generation failed",
        );
      });
  }, [
    activeRun?.startedAt,
    activeRun?.status,
    project,
    realtime.snapshot.connected,
    realtimeWaitElapsed,
    refreshProjects,
    refreshWorkspace,
    setRun,
  ]);

  const activeExecutionId = activeRun?.executionId;
  const activeRunStartedAt = activeRun?.startedAt;
  const activeRunStatus = activeRun?.status;
  useEffect(() => {
    if (
      !activeExecutionId ||
      activeExecutionId === "pending" ||
      !activeRunStartedAt ||
      !activeRunStatus ||
      [
        "pending_start",
        "starting",
        "completed",
        "failed",
        "cancelled",
      ].includes(activeRunStatus)
    ) {
      return;
    }

    // A slow response can resolve after a later poll's response already
    // landed. Only the most recently *issued* poll may write to `runs` -
    // otherwise an out-of-order network reply can overwrite a newer status
    // with a stale one.
    const guard = createLatestRequestGuard();
    const poll = async () => {
      const requestId = guard.begin();
      try {
        const execution = await backendApi.ai.generationStatus(
          projectId,
          activeExecutionId,
        );
        if (!guard.isCurrent(requestId)) return;
        // A missing status means the backend did not report one - treat it
        // as unknown, never assume the run is still "running".
        const status =
          typeof execution.status === "string" && execution.status.length > 0
            ? execution.status
            : "unknown";
        setRun({
          projectId,
          executionId: activeExecutionId,
          status,
          startedAt: activeRunStartedAt,
        });
        if (["completed", "failed", "cancelled"].includes(status)) {
          await Promise.all([refreshProjects(), refreshWorkspace()]);
        }
      } catch (error) {
        console.warn("[workspace] generation poll failed", error);
      }
    };

    void poll();
    const timer = window.setInterval(() => void poll(), 3_000);
    return () => {
      guard.invalidate();
      window.clearInterval(timer);
    };
  }, [
    activeExecutionId,
    activeRunStartedAt,
    activeRunStatus,
    projectId,
    refreshProjects,
    refreshWorkspace,
    setRun,
  ]);

  const agents = useMemo(() => {
    const live = realtime.agents;
    if (live.length) return live;
    return (workspaceData?.agents ?? []).map((agent) => ({
      ...agent,
      icon: "Bot",
    }));
  }, [realtime.agents, workspaceData?.agents]);

  if (isLoading) {
    return (
      <AppLayout>
        <PageLoader />
      </AppLayout>
    );
  }

  if (!project) {
    return (
      <AppLayout>
        <EmptyState
          icon={<Folder className="h-6 w-6" />}
          title="Project not found"
          description="It may have been deleted or you may not have access."
          action={
            <Button asChild>
              <Link to="/projects">Back to projects</Link>
            </Button>
          }
        />
      </AppLayout>
    );
  }

  const startGeneration = async () => {
    setBusy("generate");
    try {
      const result = await backendApi.ai.startGeneration(project.id);
      setRun({
        projectId: project.id,
        executionId: result.executionId,
        status: result.status,
        startedAt: new Date().toISOString(),
      });
      await Promise.all([refreshProjects(), refreshWorkspace()]);
      await selectStage("build");
      toast.success("Generation started.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Generation failed");
    } finally {
      setBusy(undefined);
    }
  };

  const loadManifest = async () => {
    setBusy("manifest");
    try {
      const data = await refreshWorkspace();
      if (!data?.manifest) {
        toast.error("Generate the project before loading its manifest.");
        return undefined;
      }
      return data.manifest;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Export failed");
      return undefined;
    } finally {
      setBusy(undefined);
    }
  };

  const downloadManifest = async () => {
    const data = manifest ?? (await loadManifest());
    if (!data) return;
    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${project.name.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}-roblox-manifest.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    toast.success("Project manifest downloaded.");
  };

  const syncStudio = async () => {
    setBusy("studio");
    try {
      await backendApi.workspace.studio.sync(project.id);
      await refreshWorkspace();
      toast.success("Studio synchronization completed.");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Studio sync failed",
      );
    } finally {
      setBusy(undefined);
    }
  };

  const saveSettings = async () => {
    setBusy("settings");
    try {
      await updateProject(project.id, { name, description });
      toast.success("Project settings saved.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Save failed");
    } finally {
      setBusy(undefined);
    }
  };

  const removeProject = async () => {
    setConfirmDelete(false);
    setBusy("delete");
    try {
      await deleteProject(project.id);
      toast.success("Project deleted.");
      await navigate({ to: "/projects" });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Delete failed");
    } finally {
      setBusy(undefined);
    }
  };

  const selectWindow = (next: GameCreationWindow) =>
    navigate({
      to: "/projects/$projectId",
      params: { projectId },
      search: { stage: "define", window: next },
      replace: true,
    });

  const saveDesign = (patch: Partial<Project>) =>
    updateProject(projectId, patch);

  const selectStage = (nextStage: WorkspaceStage) =>
    navigate({
      to: "/projects/$projectId",
      params: { projectId },
      search: { stage: nextStage },
      replace: true,
    });

  const progress =
    realtime.snapshot.status === "running"
      ? realtime.snapshot.progress
      : project.progress;
  const isGenerating =
    project.status === "generating" ||
    realtime.snapshot.status === "running" ||
    activeRun?.status === "running" ||
    activeRun?.status === "pending_start" ||
    activeRun?.status === "starting" ||
    activeRun?.status === "generation_started";
  const readiness = workspaceData?.readiness;
  const stageStatuses: Record<WorkspaceStage, WorkspaceStageStatus> = {
    define:
      activeStage === "define"
        ? "active"
        : readiness?.hasBlueprint
          ? "ready"
          : "idle",
    build:
      activeStage === "build"
        ? "active"
        : isGenerating
          ? "active"
          : readiness?.hasExecution
            ? "ready"
            : readiness?.hasBlueprint
              ? "idle"
              : "blocked",
    validate:
      activeStage === "validate"
        ? "active"
        : readiness?.canValidate
          ? "ready"
          : "blocked",
    export:
      activeStage === "export"
        ? "active"
        : readiness?.hasCompletedExecution
          ? readiness.studioConnected
            ? "ready"
            : "idle"
          : "blocked",
    operate:
      activeStage === "operate" ? "active" : history.length ? "ready" : "idle",
  };

  return (
    <AppLayout>
      <Breadcrumb className="mb-4">
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink asChild>
              <Link to="/projects">Projects</Link>
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage>{project.name} workspace</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <div className="mb-4 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-display text-2xl font-bold tracking-tight">
              {project.name}
            </h1>
            <StatusBadge status={project.status} />
            <Badge
              variant="outline"
              className={
                realtime.snapshot.connected
                  ? "border-success/40 text-success"
                  : "border-warning/40 text-warning"
              }
            >
              <Radio className="mr-1 h-3 w-3" />
              {realtime.snapshot.connected
                ? "Realtime connected"
                : "Realtime offline"}
            </Badge>
          </div>
          <p className="mt-1 line-clamp-1 max-w-2xl text-sm text-muted-foreground">
            {project.description}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            onClick={() => void startGeneration()}
            disabled={busy === "generate" || isGenerating}
          >
            <Play className="mr-1 h-4 w-4" />
            {isGenerating ? "Generating…" : "Generate"}
          </Button>
          <Button variant="outline" asChild className="border-border/60">
            <Link to="/projects/$projectId/playtest" params={{ projectId }}>
              <Gamepad2 className="mr-1 h-4 w-4" /> Playtest
            </Link>
          </Button>
          <CoverGeneratorDialog project={project} />
          <Button variant="outline" asChild className="border-border/60">
            <Link to="/projects">
              <ArrowLeft className="mr-1 h-4 w-4" /> Back
            </Link>
          </Button>
          {/* Mobile chat button — visible below xl where the grid has no chat column */}
          <Button
            variant="ghost"
            size="icon"
            className="xl:hidden"
            onClick={() => setMobileChatOpen(true)}
            aria-label="Open AI Co-pilot"
          >
            <MessageSquare className="h-5 w-5" />
          </Button>
        </div>
      </div>

      <div className="mb-6 rounded-2xl border border-border/60 bg-card/40 px-3 py-2">
        <WorkspaceWorkflowRail
          activeStage={activeStage}
          statuses={stageStatuses}
          onStageChange={(nextStage) => void selectStage(nextStage)}
        />
      </div>

      {(workspaceError || (workspaceData?.degradedSources.length ?? 0) > 0) && (
        <Card className="mb-6 border-warning/30 bg-warning/5 p-4 text-sm">
          <p className="font-medium text-warning">Workspace data is degraded</p>
          <p className="mt-1 text-muted-foreground">
            {workspaceError ?? workspaceData?.degradedSources.join(" · ")}
          </p>
        </Card>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(300px,360px)]">
        <main className="min-w-0">
          <WorkspaceStageCanvas
            activeStage={activeStage}
            project={project}
            workspace={workspaceData}
            workspaceRefreshing={workspaceRefreshing}
            realtimeConnected={realtime.snapshot.connected}
            currentStep={realtime.snapshot.currentStep}
            agents={agents}
            logs={realtime.logs}
            activeRunStatus={activeRun?.status}
            progress={progress}
            busy={busy}
            name={name}
            description={description}
            onNameChange={setName}
            onDescriptionChange={setDescription}
            onLoadManifest={() => void loadManifest()}
            onDownloadManifest={() => void downloadManifest()}
            onSyncStudio={() => void syncStudio()}
            onRefresh={() => void refreshWorkspace()}
            onSaveSettings={() => void saveSettings()}
            onRemoveProject={() => setConfirmDelete(true)}
            activeWindow={creationWindow ?? "concept"}
            onWindowChange={(next) => void selectWindow(next)}
            onSaveDesign={saveDesign}
          />
        </main>

        <div className="space-y-4" data-workspace-side>
          {isDesktopViewport && <ChatPanel project={project} />}
          <WorkspaceContextRail
            activeStage={activeStage}
            projectStatus={project.status}
            runStatus={activeRun?.status}
            progress={progress}
            currentStep={realtime.snapshot.currentStep}
            realtimeConnected={realtime.snapshot.connected}
            workspace={workspaceData}
            recentActivity={realtime.logs}
            refreshing={workspaceRefreshing}
            onRefresh={() => void refreshWorkspace()}
            onStageChange={(nextStage) => void selectStage(nextStage)}
          />
        </div>
      </div>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{project.name}”?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes the project, its generated artifacts,
              execution history and chat conversation from the workspace. This
              cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => void removeProject()}
            >
              Delete project
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Mobile/tablet Chat Drawer — Radix Dialog provides outside-click
          and Escape closing; the built-in Sheet close button is top-right.
          The drawer is mounted only while open so its ChatPanel and the
          grid-column ChatPanel never coexist. */}
      <Sheet
        open={!isDesktopViewport && mobileChatOpen}
        onOpenChange={setMobileChatOpen}
      >
        <SheetContent
          className="flex w-full max-w-sm flex-col gap-0 p-0"
          side="right"
        >
          <div className="border-b border-border/60 px-4 py-3 pr-12">
            <SheetTitle className="font-semibold">AI Co-pilot</SheetTitle>
          </div>
          <div className="min-h-0 flex-1 p-3">
            {!isDesktopViewport && mobileChatOpen && (
              <ChatPanel
                project={project}
                className="h-full border-0 bg-transparent"
              />
            )}
          </div>
        </SheetContent>
      </Sheet>
    </AppLayout>
  );
}
