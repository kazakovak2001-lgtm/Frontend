import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Sparkles, Loader2, Wand2 } from "lucide-react";
import { AppLayout } from "@/layouts/AppLayout";
import { PageHeader } from "@/components/PageHeader";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useProjects } from "@/contexts/ProjectsContext";
import {
  GAME_TYPES,
  GENRES,
  DIFFICULTIES,
  PLAYER_COUNTS,
  TARGET_AUDIENCES,
} from "@/constants";
import { toast } from "sonner";
import type { Difficulty, GameGenre } from "@/types";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { backendApi } from "@/services/backendApi";

const GAME_GENRE_OPTIONS = ["Simulator", "Tycoon", "Obby", "RPG"] as const;

export const Route = createFileRoute("/projects/new")({
  head: () => ({ meta: [{ title: "New Project — Roblox AI Studio" }] }),
  validateSearch: (
    search: Record<string, unknown>,
  ): { prompt?: string; genre?: GameGenre } => {
    const result: { prompt?: string; genre?: GameGenre } = {};
    if (typeof search.prompt === "string") result.prompt = search.prompt;
    if (
      typeof search.genre === "string" &&
      (GAME_GENRE_OPTIONS as readonly string[]).includes(search.genre)
    ) {
      result.genre = search.genre as GameGenre;
    }
    return result;
  },
  component: NewProjectPage,
});

function NewProjectPage() {
  const { createProject } = useProjects();
  const { setRun } = useWorkspace();
  const navigate = useNavigate();
  const search = Route.useSearch();

  const [name, setName] = useState("");
  const [gameType, setGameType] = useState<string>(GAME_TYPES[0]);
  const [description, setDescription] = useState(search.prompt ?? "");
  const [genre, setGenre] = useState<GameGenre>(search.genre ?? "Simulator");
  const [difficulty, setDifficulty] = useState<Difficulty>("Medium");
  const [players, setPlayers] = useState<string>(PLAYER_COUNTS[2]);
  const [audience, setAudience] = useState<string>(TARGET_AUDIENCES[3]);
  const [loading, setLoading] = useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !description.trim()) {
      toast.error("Please add a project name and description.");
      return;
    }
    setLoading(true);
    try {
      const project = await createProject({
        name: name.trim(),
        gameType,
        description: description.trim(),
        genre,
        difficulty,
        players,
        targetAudience: audience,
      });
      const startedAt = new Date().toISOString();
      setRun({
        projectId: project.id,
        executionId: "pending",
        status: "pending_start",
        startedAt,
      });

      try {
        const result = await backendApi.ai.startGeneration(project.id);
        setRun({
          projectId: project.id,
          executionId: result.executionId,
          status: result.status,
          startedAt,
        });
        toast.success("Project created. Generation started.");
      } catch (error) {
        setRun({
          projectId: project.id,
          executionId: "pending",
          status: "failed",
          startedAt,
        });
        toast.error(
          error instanceof Error ? error.message : "Generation failed",
        );
      }

      await navigate({
        to: "/projects/$projectId",
        params: { projectId: project.id },
      });
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Project creation failed.",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <AppLayout>
      <PageHeader
        title="New Project"
        description="Describe your game and the AI pipeline will take it from here."
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_350px]">
        <form onSubmit={onSubmit}>
          <Card className="space-y-5 border-border/60 bg-card/50 p-6">
            <div className="space-y-1.5">
              <Label htmlFor="prompt">What would you like to build?</Label>
              <Textarea
                id="prompt"
                rows={4}
                placeholder="e.g. A mining simulator game with pets, upgrades, and a rebirth system..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="resize-none"
              />
              <p className="text-xs text-muted-foreground">
                The more detail you give, the better the AI can build your game.
              </p>
            </div>

            <div className="space-y-1.5">
              <Label>Project name</Label>
              <Input
                id="name"
                placeholder="e.g. Mining Simulator"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label>Genre</Label>
              <div className="flex flex-wrap gap-2">
                {GAME_GENRE_OPTIONS.map((g) => (
                  <button
                    key={g}
                    type="button"
                    className={`px-3 py-1 rounded-full text-sm font-medium transition-all ${
                      genre === g
                        ? "bg-primary/10 text-primary ring-2 ring-primary/20"
                        : "bg-accent text-muted-foreground hover:bg-accent/80"
                    }`}
                    onClick={() => setGenre(g)}
                  >
                    {g}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Game type</Label>
                <select
                  value={gameType}
                  onChange={(e) => setGameType(e.target.value)}
                  className="w-full rounded-xl border-border/60 bg-card/50 px-3 py-2 text-sm"
                >
                  {GAME_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Difficulty</Label>
                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value as Difficulty)}
                  className="w-full rounded-xl border-border/60 bg-card/50 px-3 py-2 text-sm"
                >
                  {DIFFICULTIES.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Players</Label>
                <select
                  value={players}
                  onChange={(e) => setPlayers(e.target.value)}
                  className="w-full rounded-xl border-border/60 bg-card/50 px-3 py-2 text-sm"
                >
                  {PLAYER_COUNTS.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Target audience</Label>
                <select
                  value={audience}
                  onChange={(e) => setAudience(e.target.value)}
                  className="w-full rounded-xl border-border/60 bg-card/50 px-3 py-2 text-sm"
                >
                  {TARGET_AUDIENCES.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <Button
              type="submit"
              disabled={loading}
              size="lg"
              className="w-full bg-gradient-primary text-primary-foreground shadow-glow"
            >
              {loading ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Wand2 className="mr-2 h-4 w-4" />
              )}
              {loading ? "Creating project…" : "Generate game"}
            </Button>
          </Card>
        </form>

        <aside>
          <Card className="border-primary/30 bg-card/50 p-6">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Sparkles className="h-4 w-4 text-cyan" /> What happens next
            </div>
            <ul className="mt-4 space-y-3 text-sm text-muted-foreground">
              <li>1. Your prompt is sent to the Planner agent.</li>
              <li>2. Designer, Builder and Lua agents collaborate.</li>
              <li>3. QA & Security validate the result.</li>
              <li>4. Export your finished Roblox project.</li>
            </ul>
            <div className="mt-5 rounded-xl border border-cyan/30 bg-cyan/10 p-3 text-xs text-cyan">
              Project creation starts the live backend pipeline and opens its
              realtime workspace.
            </div>
          </Card>
        </aside>
      </div>
    </AppLayout>
  );
}
