import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, Code2, FolderTree, Globe2, Play, Zap } from "lucide-react";
import { toast } from "sonner";
import { AppLayout } from "@/layouts/AppLayout";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState } from "@/components/EmptyState";
// The runtime (Three.js and luau-web) loads only when the Play page is opened.
// The server build never imports the runtime: the Luau WebAssembly is browser-only.
const GameViewport = lazy(() =>
  import.meta.env.SSR
    ? new Promise<never>(() => {})
    : import("@/runtime/GameViewport").then((module) => ({
        default: module.GameViewport,
      })),
);
import { DEMO_SCENE } from "@/runtime/demoScene";
import {
  buildGameProgram,
  isEmptyProgram,
  type GameProgram,
} from "@/runtime/gameProgram";
import { PageLoader } from "@/components/PageLoader";
import { useProjects } from "@/contexts/ProjectsContext";
import { backendApi } from "@/services/backendApi";
import { cn } from "@/lib/utils";
import type { Project } from "@/types";
import type {
  ClaudeCodeFile,
  FileTreeNode,
} from "@/components/workspace/claudeCodeModel";
import {
  playtestExplorerState,
  type PlaytestExplorerState,
} from "@/components/workspace/playtestExplorerModel";

export const Route = createFileRoute("/projects_/$projectId/playtest")({
  head: () => ({ meta: [{ title: "Playtest — Roblox AI Studio" }] }),
  component: PlaytestPage,
});

type ViewMode = "split" | "code" | "world";
type LogLine = { at: string; level: "info" | "ok" | "error"; text: string };

const SAMPLE_SCRIPT = `-- Scratchpad (not executed): sketch ideas here.
local Players = game:GetService("Players")

Players.PlayerAdded:Connect(function(player)
\tprint(player.Name .. " joined")
end)
`;

const RUN_ACTIONS = [
  {
    label: "Game simulation",
    text: "Run server",
    Icon: Zap,
    primary: false,
    call: (project: Project) => backendApi.workspace.simulation(project),
  },
  {
    label: "World simulation",
    text: "Run world simulation",
    Icon: Globe2,
    primary: false,
    call: (project: Project) => backendApi.workspace.world(project),
  },
];

const stamp = () => new Date().toLocaleTimeString();

function PlaytestPage() {
  const { projectId } = Route.useParams();
  const { getProject, isLoading } = useProjects();
  const project = getProject(projectId);
  const [view, setView] = useState<ViewMode>("split");
  const [running, setRunning] = useState<string | null>(null);
  const [script, setScript] = useState(SAMPLE_SCRIPT);
  const [logs, setLogs] = useState<LogLine[]>([
    {
      at: stamp(),
      level: "info",
      text: "Ready. Runs use the backend simulation, not the Roblox engine.",
    },
  ]);

  const [explorer, setExplorer] = useState<{
    loading: boolean;
    error: boolean;
    files?: ClaudeCodeFile[];
    truncated?: boolean;
  }>({ loading: true, error: false });
  const [game, setGame] = useState<{
    loading: boolean;
    program: GameProgram | null;
    failed: number;
  }>({ loading: true, program: null, failed: 0 });
  const [runKey, setRunKey] = useState(0);

  // The Explorer shows the files the backend lists for this project. The Luau
  // files among them are the game the viewport runs. Nothing else is drawn as
  // project content.
  useEffect(() => {
    let cancelled = false;
    setExplorer({ loading: true, error: false });
    setGame({ loading: true, program: null, failed: 0 });
    backendApi.claudeCode
      .files(projectId)
      .then(async (listing) => {
        if (!cancelled)
          setExplorer({
            loading: false,
            error: false,
            files: listing.files,
            truncated: listing.truncated,
          });
        const luau = listing.files.filter((file) =>
          /\.(lua|luau)$/i.test(file.path),
        );
        const loaded = await Promise.allSettled(
          luau.map(async (file) => {
            const { content } = await backendApi.claudeCode.fileContent(
              projectId,
              file.path,
            );
            return { path: file.path, content };
          }),
        );
        if (cancelled) return;
        const files = loaded.flatMap((result) =>
          result.status === "fulfilled" ? [result.value] : [],
        );
        setGame({
          loading: false,
          program: buildGameProgram(files),
          failed: loaded.length - files.length,
        });
      })
      .catch(() => {
        if (!cancelled) {
          setExplorer({ loading: false, error: true });
          setGame({ loading: false, program: null, failed: 0 });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [projectId]);

  // Play runs the project's own scripts. Without generated Luau the demo scene
  // is shown instead, and the page says so.
  const viewportProgram: GameProgram = useMemo(() => {
    if (game.program && !isEmptyProgram(game.program)) return game.program;
    return {
      modules: [],
      serverScripts: [{ name: "DemoScene", source: DEMO_SCENE }],
      clientScripts: [],
    };
  }, [game.program]);
  const usingDemo = game.program !== null && isEmptyProgram(game.program);

  const push = useCallback(
    (level: LogLine["level"], text: string) =>
      setLogs((prev) => [...prev, { at: stamp(), level, text }].slice(-200)),
    [],
  );

  const run = useCallback(
    async (label: string, task: () => Promise<unknown>) => {
      setRunning(label);
      push("info", `${label}…`);
      try {
        const result = await task();
        push("ok", `${label} finished.`);
        push("info", JSON.stringify(result).slice(0, 400));
      } catch (error) {
        const message = error instanceof Error ? error.message : "failed";
        push("error", `${label} failed: ${message}`);
        toast.error(`${label} failed`);
      } finally {
        setRunning(null);
      }
    },
    [push],
  );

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
          icon={<Gamepad />}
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

  const busy = running !== null;

  return (
    <AppLayout>
      <div className="mb-4 flex flex-wrap items-center gap-2 rounded-2xl border border-border/60 bg-card/50 p-2">
        <Button variant="ghost" size="sm" asChild>
          <Link to="/projects/$projectId" params={{ projectId }}>
            <ArrowLeft className="mr-1 h-4 w-4" /> Workspace
          </Link>
        </Button>
        <span className="px-2 text-sm font-medium">{project.name}</span>
        <div className="mx-1 h-5 w-px bg-border/60" />
        <Button
          size="sm"
          disabled={game.loading}
          onClick={() => {
            setRunKey((key) => key + 1);
            push(
              "info",
              usingDemo
                ? "Play: projekt nemá vygenerované skripty, spouštím ukázkovou scénu."
                : `Play: spouštím ${viewportProgram.serverScripts.length + viewportProgram.clientScripts.length} skriptů a ${viewportProgram.modules.length} modulů v prohlížeči.`,
            );
          }}
          className="bg-gradient-primary text-primary-foreground"
        >
          <Play className="mr-1 h-4 w-4" /> Play
        </Button>
        {RUN_ACTIONS.map(({ label, text, Icon, call }) => (
          <Button
            key={label}
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => void run(label, () => call(project))}
          >
            <Icon className="mr-1 h-4 w-4" /> {text}
          </Button>
        ))}
        {busy && (
          <p role="status" className="text-xs text-muted-foreground">
            {running} in progress. Runs finish on the server.
          </p>
        )}
        <div className="ml-auto flex items-center gap-1 rounded-lg border border-border/60 p-0.5">
          {(
            [
              ["split", "Split"],
              ["world", "World"],
              ["code", "Code"],
            ] as const
          ).map(([mode, label]) => (
            <button
              key={mode}
              type="button"
              aria-pressed={view === mode}
              onClick={() => setView(mode)}
              className={cn(
                "rounded-md px-2.5 py-1 text-xs font-medium",
                view === mode
                  ? "bg-primary/15 text-primary"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[200px_minmax(0,1fr)_220px]">
        <Card className="border-border/60 bg-card/50 p-3">
          <p className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            <FolderTree className="h-3.5 w-3.5" /> Explorer
          </p>
          <ExplorerContent state={playtestExplorerState(explorer)} />
        </Card>

        <div
          className={cn(
            "grid min-w-0 gap-4",
            view === "split" && "md:grid-cols-2",
          )}
        >
          {view !== "code" && (
            <Card className="relative flex min-h-72 items-center justify-center overflow-hidden border-border/60 bg-gradient-to-br from-primary/10 to-background p-4">
              <Suspense
                fallback={
                  <div className="flex h-full min-h-72 w-full items-center justify-center text-sm">
                    Načítám prostředí…
                  </div>
                }
              >
                {game.loading ? (
                  <div className="flex h-full min-h-72 w-full items-center justify-center text-sm">
                    Načítám skripty projektu…
                  </div>
                ) : (
                  <GameViewport program={viewportProgram} runKey={runKey} />
                )}
              </Suspense>
            </Card>
          )}
          {view !== "world" && (
            <Card className="flex min-h-72 flex-col border-border/60 bg-card/50 p-0">
              <div className="flex items-center gap-2 border-b border-border/60 px-3 py-2 text-xs text-muted-foreground">
                <Code2 className="h-3.5 w-3.5" /> Luau scratchpad (local only)
              </div>
              <Textarea
                value={script}
                onChange={(e) => setScript(e.target.value)}
                spellCheck={false}
                aria-label="Luau scratchpad"
                className="min-h-64 flex-1 resize-none rounded-none border-0 bg-transparent font-mono text-xs focus-visible:ring-0"
              />
            </Card>
          )}
        </div>

        <Card className="border-border/60 bg-card/50 p-3 text-sm">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Properties
          </p>
          <dl className="space-y-1.5">
            <div className="flex justify-between gap-2">
              <dt className="text-muted-foreground">Genre</dt>
              <dd>{project.genre}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-muted-foreground">Status</dt>
              <dd>{project.status}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-muted-foreground">Players</dt>
              <dd>{project.players}</dd>
            </div>
          </dl>
        </Card>
      </div>

      <ChangeRequestCard projectId={projectId} />

      <Card className="mt-4 border-border/60 bg-black/40 p-0">
        <div className="border-b border-border/60 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Output
        </div>
        <ul
          aria-live="polite"
          className="max-h-48 space-y-0.5 overflow-auto p-3 font-mono text-xs"
        >
          {logs.map((l, i) => (
            <li
              key={i}
              className={cn(
                l.level === "ok" && "text-success",
                l.level === "error" && "text-destructive",
                l.level === "info" && "text-muted-foreground",
              )}
            >
              <span className="opacity-60">[{l.at}]</span> {l.text}
            </li>
          ))}
        </ul>
      </Card>
    </AppLayout>
  );
}

function ChangeRequestCard({ projectId }: { projectId: string }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    try {
      await backendApi.claudeCode.start(projectId, {
        mode: "modify",
        instructions: text.trim(),
      });
      setText("");
      toast.success(
        "Change request started. Follow its progress in Workspace.",
      );
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Change request failed",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="mt-4 space-y-3 border-border/60 bg-card/50 p-4">
      <div>
        <h2 className="font-semibold">Request a change</h2>
        <p className="text-xs text-muted-foreground">
          Claude Code modifies the existing project in place. This playtest is a
          browser preview, not Roblox Studio runtime testing.
        </p>
      </div>
      <Textarea
        aria-label="Change request"
        value={text}
        maxLength={8000}
        placeholder="For example: fix the checkpoint that does not save progress."
        onChange={(event) => setText(event.target.value)}
      />
      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={submit} disabled={busy || text.trim().length === 0}>
          Send to Claude Code
        </Button>
        <Link
          to="/projects/$projectId"
          params={{ projectId }}
          search={{ stage: "build" }}
          className="text-sm underline-offset-2 hover:underline"
        >
          Open Workspace
        </Link>
      </div>
    </Card>
  );
}

function ExplorerContent({ state }: { state: PlaytestExplorerState }) {
  if (state.kind === "loading") {
    return (
      <p className="text-xs text-muted-foreground">Loading project files…</p>
    );
  }
  if (state.kind === "error") {
    return (
      <p role="alert" className="text-xs text-destructive">
        Project files could not be loaded.
      </p>
    );
  }
  if (state.kind === "empty") {
    return (
      <p className="text-xs text-muted-foreground">
        No generated files yet. Build the project in Workspace to see its files
        here.
      </p>
    );
  }
  return (
    <>
      <ExplorerNodes nodes={state.tree} />
      <p className="mt-3 text-[11px] text-muted-foreground">
        {state.fileCount} file{state.fileCount === 1 ? "" : "s"} from the
        generated package
        {state.truncated ? " (list truncated)" : ""}.
      </p>
    </>
  );
}

function ExplorerNodes({ nodes }: { nodes: FileTreeNode[] }) {
  return (
    <ul className="space-y-0.5 text-sm">
      {nodes.map((node) => (
        <li key={node.path}>
          <span
            className={
              node.kind === "directory"
                ? "font-medium"
                : "text-muted-foreground"
            }
          >
            {node.name}
          </span>
          {node.kind === "directory" && node.children.length > 0 && (
            <div className="ml-3 mt-0.5 border-l border-border/60 pl-3">
              <ExplorerNodes nodes={node.children} />
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

function Gamepad() {
  return <Play className="h-6 w-6" />;
}
