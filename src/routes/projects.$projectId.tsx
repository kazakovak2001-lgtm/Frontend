import { Suspense, useCallback, useEffect, useMemo, useRef, useState, lazy } from "react";
import {
  createFileRoute,
  Link,
  useBlocker,
  useNavigate,
} from "@tanstack/react-router";
import { Folder } from "lucide-react";
import { AppLayout } from "@/layouts/AppLayout";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/EmptyState";
import { PageLoader } from "@/components/PageLoader";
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
import type { WorkspaceStage } from "@/components/workspace/WorkspaceWorkflowRail";
import type { WorkspaceStageStatus } from "@/components/workspace/WorkspaceWorkflowRail";
import type { GameCreationWindow } from "@/components/workspace/gameCreationWindow";
import type { DesignDraft } from "@/components/workspace/GameCreationWindows";
import { isWorkspaceStage } from "@/components/workspace/WorkspaceWorkflowRail";
import { isGameCreationWindow } from "@/components/workspace/gameCreationWindow";

// Lazy-load heavy workspace components to reduce initial bundle size
const WorkspaceTopBar = lazy(() => import("@/components/workspace/WorkspaceTopBar").then((mod) => ({ default: mod.WorkspaceTopBar })));
const WorkspaceNavigation = lazy(() => import("@/components/workspace/WorkspaceNavigation").then((mod) => ({ default: mod.WorkspaceNavigation })));
const WorkspaceContextRail = lazy(() => import("@/components/workspace/WorkspaceContextRail").then((mod) => ({ default: mod.WorkspaceContextRail })));
const WorkspaceDevDock = lazy(() => import("@/components/workspace/WorkspaceDevDock").then((mod) => ({ default: mod.WorkspaceDevDock })));
const WorkspaceModules = lazy(() => import("@/components/workspace/WorkspaceModules").then((mod) => ({ default: mod.WorkspaceModules })));
const WorkspaceSidePanel = lazy(() => import("@/components/workspace/WorkspaceSidePanel").then((mod) => ({ default: mod.WorkspaceSidePanel })));
const WorkspaceStageCanvas = lazy(() => import("@/components/workspace/WorkspaceStageCanvas").then((mod) => ({ default: mod.WorkspaceStageCanvas })));
const WorkspaceWorkflowRail = lazy(() => import("@/components/workspace/WorkspaceWorkflowRail").then((mod) => ({ default: mod.WorkspaceWorkflowRail })));
const CopilotPanel = lazy(() => import("@/components/chat/CopilotPanel").then((mod) => ({ default: mod.CopilotPanel })));
import { buildStageStatuses, buildWorkspaceBlockers } from "@/components/workspace/workspaceLogic";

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
  // The drawer is wider while the Claude Code terminal is showing.
  const [drawerTerminal, setDrawerTerminal] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  // Combined unsaved state of the Define input windows. The windows own their
  // forms; the page only needs to know whether they differ from the saved
  // project and to be able to save them before generating or leaving.
  const designDraft = useRef<DesignDraft>({
    dirty: false,
    saveAll: async () => true,
  });
  const [designDirty, setDesignDirty] = useState(false);
  const [confirmGenerate, setConfirmGenerate] = useState(false);
  const [savingBeforeGenerate, setSavingBeforeGenerate] = useState(false);
  const handleDraftChange = useCallback((draft: DesignDraft) => {
    designDraft.current = draft;
    setDesignDirty(draft.dirty);
  }, []);
  const blocker = useBlocker({
    shouldBlockFn: ({ current, next }) => {
      if (!designDraft.current.dirty) return false;
      // Switching between the two input windows keeps both forms mounted.
      const nextStage = (next.search as { stage?: string }).stage;
      const stayingInDefine =
        next.pathname === current.pathname &&
        (nextStage === undefined || nextStage === "define");
      return !stayingInDefine;
    },
    enableBeforeUnload: () => designDraft.current.dirty,
    withResolver: true,
  });
  // The pinned side panel (chat tab) exists only from `xl` up. Tracking the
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
        toast.error(
          "[workspace] polling selhaval: " +
            (error instanceof Error ? error.message : "unknown"),
        );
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

  const saveAndGenerate = async () => {
    setSavingBeforeGenerate(true);
    const saved = await designDraft.current.saveAll();
    setSavingBeforeGenerate(false);
    setConfirmGenerate(false);
    if (!saved) {
      toast.error("Brief not saved, generation not started.");
      return;
    }
    await startGeneration();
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
  const stageStatuses: Record<WorkspaceStage, WorkspaceStageStatus> =
    buildStageStatuses({
      activeStage,
      isGenerating,
      hasHistory: history.length > 0,
      readiness,
    });

  return (
    <AppLayout variant="workspace">
      <WorkspaceTopBar
        project={project}
        progress={progress}
        isGenerating={isGenerating}
        realtimeConnected={realtime.snapshot.connected}
        generateDisabled={
          busy === "generate" || isGenerating || savingBeforeGenerate
        }
        onGenerate={() => {
          // Generation always runs on the saved brief: ask before leaving
          // unsaved input behind.
          if (designDirty) setConfirmGenerate(true);
          else void startGeneration();
        }}
        onOpenChat={() => setMobileChatOpen(true)}
        stepper={
          <WorkspaceWorkflowRail
            activeStage={activeStage}
            statuses={stageStatuses}
            onStageChange={(nextStage) => void selectStage(nextStage)}
          />
        }
      />

      <div className="flex min-h-0 flex-1 xl:grid xl:grid-cols-[60px_minmax(0,1fr)_380px]">
        {/* Levý navigátor - 60px */}
        <nav className="xl:block hidden border-r border-border/60 bg-sidebar">
          <WorkspaceNavigation
            projectName={project.name}
            activeStage={activeStage}
            onStageChange={(nextStage) => void selectStage(nextStage)}
          />
        </nav>

        {/* Hlavní plátno */}
        <div className="flex min-w-0 flex-col xl:min-h-0">
          <div
            data-workspace-main
            className="px-4 py-6 sm:px-6 xl:min-h-0 xl:flex-1 xl:overflow-y-auto"
          >
            {(workspaceError ||
              (workspaceData?.degradedSources.length ?? 0) > 0) && (
              <Card className="mb-6 border-warning/30 bg-warning/5 p-4 text-sm">
                <p className="font-medium text-warning">
                  Workspace data is degraded
                </p>
                <p className="mt-1 text-muted-foreground">
                  {workspaceError ?? workspaceData?.degradedSources.join(" · ")}
                </p>
              </Card>
            )}
            <main className="min-w-0">
              <WorkspaceStageCanvas
                activeStage={activeStage}
                project={project}
                workspace={workspaceData}
                workspaceRefreshing={workspaceRefreshing}
                currentStep={realtime.snapshot.currentStep}
                agents={agents}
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
                onDraftChange={handleDraftChange}
              />
            </main>
          </div>
          <WorkspaceDevDock
            stage={activeStage}
            project={project}
            logs={realtime.logs}
            realtimeConnected={realtime.snapshot.connected}
          />
        </div>

        {/* Pravý AI Co-pilot panel - 380px */}
        <div className="border-t border-border/60 xl:min-h-0 xl:border-l xl:border-t-0">
          <WorkspaceSidePanel
            project={project}
            chatPinned={isDesktopViewport}
            stage={activeStage}
            briefTools={
              <WorkspaceModules project={project} stage="define" compact />
            }
            blockerCount={buildWorkspaceBlockers(workspaceData).length}
            rail={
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
            }
          />
        </div>
      </div>

      <AlertDialog
        open={confirmGenerate}
        onOpenChange={(open) => {
          if (!savingBeforeGenerate) setConfirmGenerate(open);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Unsaved changes</AlertDialogTitle>
            <AlertDialogDescription>
              Generation uses the saved brief. Save your changes first so it
              runs on what you see here.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={savingBeforeGenerate}>
              Cancel and continue editing
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={savingBeforeGenerate}
              onClick={(event) => {
                event.preventDefault();
                void saveAndGenerate();
              }}
            >
              {savingBeforeGenerate ? "Saving…" : "Save and Generate"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={blocker.status === "blocked"}
        onOpenChange={(open) => {
          if (!open) blocker.reset?.();
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Leave without saving?</AlertDialogTitle>
            <AlertDialogDescription>
              You have unsaved changes in the game brief. They will be lost if
              you leave this page.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => blocker.reset?.()}>
              Keep editing
            </AlertDialogCancel>
            <AlertDialogAction onClick={() => blocker.proceed?.()}>
              Leave without saving
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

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
        onOpenChange={(open) => {
          setMobileChatOpen(open);
          if (!open) setDrawerTerminal(false);
        }}
      >
        <SheetContent
          className={`flex w-full flex-col gap-0 p-0 ${
            drawerTerminal ? "max-w-xl sm:max-w-xl" : "max-w-sm"
          }`}
          side="right"
          onEscapeKeyDown={(event) => {
            // Escape belongs to Claude Code while the terminal has focus.
            const target = event.target as HTMLElement | null;
            if (target?.closest?.("[data-terminal-root]"))
              event.preventDefault();
          }}
        >
          <div className="border-b border-border/60 px-4 py-3 pr-12">
            <SheetTitle className="font-semibold">AI Co-pilot</SheetTitle>
          </div>
          <div className="min-h-0 flex-1 p-3">
            {!isDesktopViewport && mobileChatOpen && (
              <CopilotPanel
                project={project}
                className="h-full"
                chatClassName="border-0 bg-transparent"
                onModeChange={(mode) => setDrawerTerminal(mode === "terminal")}
                onSuggestProposal={saveDesign}
              />
            )}
          </div>
        </SheetContent>
      </Sheet>
    </AppLayout>
  );
}
