import { useCallback, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  Code2,
  FolderTree,
  Globe2,
  Play,
  RotateCcw,
  Square,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { AppLayout } from "@/layouts/AppLayout";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState } from "@/components/EmptyState";
import { PageLoader } from "@/components/PageLoader";
import { useProjects } from "@/contexts/ProjectsContext";
import { backendApi } from "@/services/backendApi";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/projects_/$projectId/playtest")({
  head: () => ({ meta: [{ title: "Playtest — Roblox AI Studio" }] }),
  component: PlaytestPage,
});

type ViewMode = "split" | "code" | "world";
type LogLine = { at: string; level: "info" | "ok" | "error"; text: string };

const EXPLORER = [
  { name: "Workspace", children: ["Zones", "Spawn", "Props"] },
  { name: "ServerScriptService", children: ["GameLoop", "Economy"] },
  { name: "ReplicatedStorage", children: ["Config", "Remotes"] },
  { name: "StarterGui", children: ["Hud", "Shop"] },
];

const SAMPLE_SCRIPT = `-- Scratchpad (not executed): sketch ideas here.
local Players = game:GetService("Players")

Players.PlayerAdded:Connect(function(player)
\tprint(player.Name .. " joined")
end)
`;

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
          disabled={busy}
          onClick={() =>
            void run("Playtest simulation", () =>
              backendApi.workspace.playtest(project),
            )
          }
          className="bg-gradient-primary text-primary-foreground"
        >
          <Play className="mr-1 h-4 w-4" /> Play
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={busy}
          onClick={() =>
            void run("Game simulation", () =>
              backendApi.workspace.simulation(project),
            )
          }
        >
          <Zap className="mr-1 h-4 w-4" /> Run server
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={!busy}
          onClick={() =>
            push("info", "Stop requested (runs finish server-side).")
          }
        >
          <Square className="mr-1 h-4 w-4" /> Stop
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={busy}
          onClick={() =>
            void run("World simulation", () =>
              backendApi.workspace.world(project),
            )
          }
        >
          <RotateCcw className="mr-1 h-4 w-4" /> Reset world
        </Button>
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
          <ul className="space-y-2 text-sm">
            {EXPLORER.map((node) => (
              <li key={node.name}>
                <span className="font-medium">{node.name}</span>
                <ul className="ml-3 mt-1 space-y-0.5 border-l border-border/60 pl-3 text-muted-foreground">
                  {node.children.map((c) => (
                    <li key={c}>{c}</li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[11px] text-muted-foreground">
            Static outline — not read from the generated package.
          </p>
        </Card>

        <div
          className={cn(
            "grid min-w-0 gap-4",
            view === "split" && "md:grid-cols-2",
          )}
        >
          {view !== "code" && (
            <Card className="relative flex min-h-72 items-center justify-center overflow-hidden border-border/60 bg-gradient-to-br from-primary/10 to-background p-4">
              <div className="text-center">
                <Globe2 className="mx-auto h-10 w-10 text-primary/70" />
                <p className="mt-3 text-sm font-medium">3D viewport</p>
                <p className="mx-auto mt-1 max-w-xs text-xs text-muted-foreground">
                  No renderer is connected. Use “Play” for a backend simulation,
                  or open the project in Roblox Studio for real runtime.
                </p>
              </div>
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

function Gamepad() {
  return <Play className="h-6 w-6" />;
}
