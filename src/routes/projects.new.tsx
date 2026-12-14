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
import { parseProjectDraftSearch } from "@/lib/projectDraftSearch";

/** Shown in optional selects when the user has not chosen a value. */
const NOT_STATED = "Not specified";

export const Route = createFileRoute("/projects/new")({
  head: () => ({ meta: [{ title: "New Project — Roblox AI Studio" }] }),
  validateSearch: parseProjectDraftSearch,
  component: NewProjectPage,
});

function SelectField({
  id,
  label,
  value,
  onChange,
  options,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (e: React.ChangeEvent<HTMLSelectElement>) => void;
  options: readonly string[];
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <select
        id={id}
        value={value}
        onChange={onChange}
        className="w-full rounded-xl border-border/60 bg-card/50 px-3 py-2 text-sm"
      >
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    </div>
  );
}

function NewProjectPage() {
  const { createProject } = useProjects();
  const { setRun } = useWorkspace();
  const navigate = useNavigate();
  const search = Route.useSearch();

  const [name, setName] = useState("");
  const [gameType, setGameType] = useState<string>(GAME_TYPES[0]);
  const [description, setDescription] = useState(search.prompt ?? "");
  const [genre, setGenre] = useState<GameGenre>(search.genre ?? "Simulator");
  // "" means the user has not chosen a value. It is sent as absent, never as a default.
  const [difficulty, setDifficulty] = useState<Difficulty | "">("");
  const [players, setPlayers] = useState<string>("");
  const [audience, setAudience] = useState<string>("");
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
        difficulty: difficulty || undefined,
        players: players || undefined,
        targetAudience: audience || undefined,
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
    <AppLayout projectDraft={search}>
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
              <Label htmlFor="name">Project name</Label>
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
                {GENRES.map((g) => (
                  <button
                    key={g}
                    type="button"
                    aria-pressed={genre === g}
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
              <SelectField
                id="game-type"
                label="Game type"
                value={gameType}
                onChange={(e) => setGameType(e.target.value)}
                options={GAME_TYPES}
              />
              <SelectField
                id="difficulty"
                label="Difficulty"
                value={difficulty || NOT_STATED}
                onChange={(e) =>
                  setDifficulty(
                    e.target.value === NOT_STATED
                      ? ""
                      : (e.target.value as Difficulty),
                  )
                }
                options={[NOT_STATED, ...DIFFICULTIES]}
              />
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <SelectField
                id="players"
                label="Players"
                value={players || NOT_STATED}
                onChange={(e) =>
                  setPlayers(
                    e.target.value === NOT_STATED ? "" : e.target.value,
                  )
                }
                options={[NOT_STATED, ...PLAYER_COUNTS]}
              />
              <SelectField
                id="target-audience"
                label="Target audience"
                value={audience || NOT_STATED}
                onChange={(e) =>
                  setAudience(
                    e.target.value === NOT_STATED ? "" : e.target.value,
                  )
                }
                options={[NOT_STATED, ...TARGET_AUDIENCES]}
              />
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
