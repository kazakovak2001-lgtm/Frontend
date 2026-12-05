import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  FolderKanban,
  Rocket,
  Bot,
  Activity,
  PlusCircle,
  Sparkles,
  User,
  type LucideIcon,
} from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import { AppLayout } from "@/layouts/AppLayout";
import { PageHeader } from "@/components/PageHeader";
import { ProjectCard } from "@/components/projects/ProjectCard";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useProjects } from "@/contexts/ProjectsContext";
import { useAuth } from "@/contexts/AuthContext";
import { formatRelativeTime } from "@/utils/format";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { backendApi } from "@/services/backendApi";
import type { TeamActivityItem, TeamRole } from "@/types";

export const Route = createFileRoute("/dashboard")({
  head: () => ({ meta: [{ title: "Dashboard — Roblox AI Studio" }] }),
  component: DashboardPage,
});

const GENRE_PRESETS = ["Simulator", "Obby", "Tycoon", "RPG"] as const;
type GenrePreset = (typeof GENRE_PRESETS)[number];

function StatItem({
  icon: Icon,
  label,
  value,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center gap-3 px-5 py-3">
      <Icon className="h-4 w-4 text-primary" />
      <span className="font-display text-lg font-bold">{value}</span>
      <span className="text-sm text-muted-foreground">{label}</span>
    </div>
  );
}

const ROLE_LABELS: Record<TeamRole, string> = {
  owner: "Owner",
  admin: "Admin",
  member: "Member",
  viewer: "Viewer",
};

function TeamActivityCard({
  teamActivity,
}: {
  teamActivity: TeamActivityItem[];
}) {
  if (teamActivity.length === 0) return null;

  return (
    <Card className="border-border/60 bg-card/50 p-4">
      <h3 className="mb-3 flex items-center gap-2 font-display text-sm font-semibold">
        <User className="h-4 w-4 text-primary" />
        Týmová činnost
      </h3>
      <ol className="relative space-y-4 border-l border-border/60 pl-3">
        {teamActivity.map((a) => (
          <li key={a.id} className="relative">
            <span
              aria-hidden
              className="absolute -left-[25px] top-1 h-2 w-2 rounded-full bg-primary ring-4 ring-card"
            />
            <p className="text-sm font-medium">
              {a.action === "joined" && `${a.userName} připojil(a) k týmu`}
              {a.action === "left" && `${a.userName} opustil tým`}
              {a.action === "role_changed" &&
                `${a.userName} změnil rohu na ${a.role ? ROLE_LABELS[a.role] : "neznámé"}`}
              {a.action === "invited" &&
                `${a.userName} zval(a) pozváním pro ${a.userEmail || "neznámý uživatel"}`}
              {a.action === "member_removed" &&
                `${a.userName} byl(a) odstraněn z týmu`}
            </p>
            <p className="truncate text-xs text-muted-foreground">
              {a.teamName}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground/70">
              {formatRelativeTime(a.timestamp)}
            </p>
          </li>
        ))}
      </ol>
    </Card>
  );
}

function DashboardPage() {
  const { projects, duplicateProject, deleteProject } = useProjects();
  const { user } = useAuth();
  const [agentCount, setAgentCount] = useState<number | null>(null);
  const [teamActivity, setTeamActivity] = useState<TeamActivityItem[]>([]);
  const [prompt, setPrompt] = useState("");
  const [genre, setGenre] = useState<GenrePreset>("Simulator");
  const navigate = useNavigate();

  const startFromPrompt = () => {
    void navigate({
      to: "/projects/new",
      search: { prompt: prompt.trim() || undefined, genre },
    });
  };

  useEffect(() => {
    backendApi.workspace
      .agents()
      .then((agents) => setAgentCount(agents.length))
      .catch((error) => {
        console.warn("[dashboard] agent load failed", error);
        setAgentCount(null);
        toast.error("[dashboard] Nelze načíst seznam agentů");
      });
  }, []);

  useEffect(() => {
    if (!user?.teamId) {
      setTeamActivity([]);
      return;
    }
    backendApi.team
      .activity(user.teamId)
      .then((data) => setTeamActivity(data))
      .catch((error) => {
        console.warn("[dashboard] team activity load failed", error);
        setTeamActivity([]);
      });
  }, [user?.teamId]);

  const generating = projects.filter((p) => p.status === "generating").length;
  const exported = projects.filter((p) => p.status === "exported").length;
  const recent = projects.slice(0, 3);
  const activity = useMemo(
    () =>
      [...projects]
        .sort(
          (left, right) =>
            new Date(right.updatedAt).getTime() -
            new Date(left.updatedAt).getTime(),
        )
        .slice(0, 8)
        .map((project) => ({
          id: project.id,
          status: project.status,
          title: `${project.name} · ${project.status}`,
          description:
            project.status === "generating"
              ? "Backend generation pipeline is running."
              : "Project data was updated.",
          timestamp: project.updatedAt,
        })),
    [projects],
  );

  return (
    <AppLayout>
      <PageHeader
        title={`Welcome back, ${user?.name ?? "Developer"} 👋`}
        description="Here's what's happening across your studio."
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

      <Card className="flex flex-wrap divide-x divide-border/60 border-border/60 bg-card/50 p-0">
        <StatItem
          icon={FolderKanban}
          label="Projects"
          value={String(projects.length)}
        />
        <StatItem icon={Bot} label="Generating" value={String(generating)} />
        <StatItem icon={Rocket} label="Exported" value={String(exported)} />
        <StatItem
          icon={Activity}
          label="Agents"
          value={agentCount === null ? "—" : String(agentCount)}
        />
      </Card>

      {/* Quick Start prompt box */}
      <Card className="mt-6 border-primary/30 bg-gradient-to-br from-primary/10 via-card/60 to-card/40 p-6 shadow-glow">
        <div className="mb-3 flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-primary" />
          <h2 className="font-display text-base font-semibold">
            What do you want to build?
          </h2>
        </div>
        <Textarea
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey))
              startFromPrompt();
          }}
          rows={3}
          placeholder="e.g. A mining simulator with pets, rebirths and a shop…"
          className="resize-none rounded-xl border-border/60 bg-background/60"
        />
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {GENRE_PRESETS.map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGenre(g)}
                aria-pressed={genre === g}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                  genre === g
                    ? "border-primary bg-primary/15 text-primary"
                    : "border-border/60 text-muted-foreground hover:border-primary/40 hover:text-foreground"
                }`}
              >
                {g}
              </button>
            ))}
          </div>
          <Button
            onClick={startFromPrompt}
            className="bg-gradient-primary text-primary-foreground shadow-glow"
          >
            <Sparkles className="mr-1 h-4 w-4" /> Create game
          </Button>
        </div>
      </Card>

      <div className="mt-8 grid gap-6 lg:grid-cols-3">
        {/* Recent projects */}
        <div className="lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold">
              Recent projects
            </h2>
            <Link
              to="/projects"
              className="text-sm text-primary hover:underline"
            >
              View all
            </Link>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {recent.map((p) => (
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
                onDelete={(id) => {
                  void deleteProject(id)
                    .then(() => toast.success("Project deleted."))
                    .catch((error) =>
                      toast.error(
                        error instanceof Error
                          ? error.message
                          : "Delete failed",
                      ),
                    );
                }}
              />
            ))}
          </div>
        </div>

        {/* Activity */}
        <div>
          <h2 className="mb-4 font-display text-lg font-semibold">
            Recent activity
          </h2>
          {user?.teamId ? (
            <TeamActivityCard teamActivity={teamActivity} />
          ) : (
            <Card className="border-border/60 bg-card/50 p-4">
              <ol className="relative space-y-5 border-l border-border/60 pl-5">
                {activity.map((a) => (
                  <li key={a.id} className="relative">
                    <span
                      aria-hidden
                      className={cn(
                        "absolute -left-[25px] top-1.5 h-2.5 w-2.5 rounded-full ring-4 ring-card",
                        a.status === "generating"
                          ? "animate-pulse bg-primary"
                          : a.status === "exported" || a.status === "ready"
                            ? "bg-success"
                            : "bg-muted-foreground/50",
                      )}
                    />
                    <p className="text-sm font-medium">{a.title}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {a.description}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground/70">
                      {formatRelativeTime(a.timestamp)}
                    </p>
                  </li>
                ))}
                {activity.length === 0 && (
                  <li className="-ml-5 p-2 text-center text-sm text-muted-foreground">
                    Project activity will appear after your first change.
                  </li>
                )}
              </ol>
            </Card>
          )}
        </div>
      </div>
    </AppLayout>
  );
}
