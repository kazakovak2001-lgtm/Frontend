import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  Bot,
  Activity,
  CheckCircle2,
  Clock,
  RefreshCw,
  ChevronRight,
  Target,
  TrendingUp,
  Boxes,
  BookOpen,
  Code2,
  Gauge,
  Shield,
  CheckCircle,
  type LucideIcon,
} from "lucide-react";
import { AppLayout } from "@/layouts/AppLayout";
import { PageHeader } from "@/components/PageHeader";
import { Card } from "@/components/ui/card";
import { AgentCard } from "@/components/agents/AgentCard";
import { Button } from "@/components/ui/button";
import { backendApi, type RealtimeAgent } from "@/services/backendApi";
import { toast } from "sonner";
import { AGENT_BLUEPRINT } from "@/constants/agentBlueprint";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/agents")({
  head: () => ({ meta: [{ title: "AI Agents — Roblox AI Studio" }] }),
  component: AgentsPage,
});

interface PipelineStage {
  id: string;
  label: string;
  role: string;
  icon: LucideIcon;
  iconName: string;
}

const PIPELINE_STAGES: PipelineStage[] = [
  {
    id: "planner",
    label: "Creative Director",
    role: "Game Architect",
    icon: Target,
    iconName: "Target",
  },
  {
    id: "designer",
    label: "Economy Designer",
    role: "Systems & Economy",
    icon: TrendingUp,
    iconName: "TrendingUp",
  },
  {
    id: "builder",
    label: "Game World Designer",
    role: "World Builder",
    icon: Boxes,
    iconName: "Boxes",
  },
  {
    id: "narrative",
    label: "Narrative Designer",
    role: "Story & Quests",
    icon: BookOpen,
    iconName: "BookOpen",
  },
  {
    id: "lua",
    label: "Luau Architect",
    role: "Scripting Engine",
    icon: Code2,
    iconName: "Code2",
  },
  {
    id: "performance",
    label: "Performance Engineer",
    role: "Optimization",
    icon: Gauge,
    iconName: "Gauge",
  },
  {
    id: "security",
    label: "Security Engineer",
    role: "Anti-Exploit",
    icon: Shield,
    iconName: "Shield",
  },
  {
    id: "qa",
    label: "QA & Playtester",
    role: "Quality Assurance",
    icon: CheckCircle,
    iconName: "CheckCircle",
  },
];

function PipelineDiagram({ agents }: { agents: RealtimeAgent[] }) {
  const agentMap = new Map<string, RealtimeAgent>(agents.map((a) => [a.id, a]));

  return (
    <Card className="border-border/60 bg-card/50 p-6">
      <div className="mb-4">
        <h3 className="font-semibold">Pipeline Flow</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Agents execute in sequence; each stage feeds the next.
        </p>
      </div>

      <div className="overflow-x-auto">
        <div className="flex items-center gap-2 min-w-max px-2 py-4">
          {PIPELINE_STAGES.map((stage, index) => {
            const agent = agentMap.get(stage.id);
            const status = agent?.status ?? "unknown";
            const progress = agent?.progress;

            const statusConfig =
              status === "completed"
                ? {
                    bg: "bg-success/10",
                    border: "border-success/40",
                    text: "text-success",
                    iconColor: "text-success",
                  }
                : status === "running"
                  ? {
                      bg: "bg-primary/10",
                      border: "border-primary/40",
                      text: "text-primary",
                      iconColor: "text-primary",
                    }
                  : status === "queued"
                    ? {
                        bg: "bg-cyan/10",
                        border: "border-cyan/40",
                        text: "text-cyan",
                        iconColor: "text-cyan",
                      }
                    : status === "error"
                      ? {
                          bg: "bg-destructive/10",
                          border: "border-destructive/40",
                          text: "text-destructive",
                          iconColor: "text-destructive",
                        }
                      : {
                          bg: "bg-muted/10",
                          border: "border-border/40",
                          text: "text-muted-foreground",
                          iconColor: "text-muted-foreground",
                        };

            const Icon = stage.icon;

            return (
              <div
                key={stage.id}
                className="flex flex-col items-center gap-2 shrink-0"
              >
                <div
                  className={cn(
                    "flex h-14 w-14 items-center justify-center rounded-xl border-2 transition-all",
                    statusConfig.bg,
                    statusConfig.border,
                  )}
                >
                  <Icon className={cn("h-6 w-6", statusConfig.iconColor)} />
                </div>

                <div className="text-center min-w-[100px] max-w-[120px]">
                  <p
                    className={cn(
                      "font-medium text-sm truncate",
                      statusConfig.text,
                    )}
                  >
                    {stage.label}
                  </p>
                  <p className="text-xs text-muted-foreground truncate">
                    {stage.role}
                  </p>
                  {progress !== undefined && (
                    <div className="mt-1.5 h-1.5 rounded-full bg-muted relative overflow-hidden">
                      <div
                        className={cn(
                          "h-full rounded-full transition-all",
                          statusConfig.bg.replace("/10", ""),
                        )}
                        style={{
                          width: `${Math.min(100, Math.max(0, progress))}%`,
                        }}
                      />
                    </div>
                  )}
                  {progress === undefined && status !== "unknown" && (
                    <span className="mt-1.5 inline-block px-1.5 py-0.5 text-[10px] font-medium rounded bg-muted text-muted-foreground">
                      {status}
                    </span>
                  )}
                </div>

                {index < PIPELINE_STAGES.length - 1 && (
                  <ChevronRight className="h-5 w-5 text-muted-foreground/40 shrink-0 mx-1" />
                )}
              </div>
            );
          })}
        </div>
      </div>
    </Card>
  );
}

function AgentsPage() {
  const [agents, setAgents] = useState<RealtimeAgent[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      setAgents(await backendApi.workspace.agents());
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Agent load failed");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const total = agents.length;
  const completed = agents.filter((a) => a.status === "completed").length;
  const running = agents.filter((a) => a.status === "running").length;
  const queued = agents.filter(
    (a) => a.status === "queued" || a.status === "idle",
  ).length;

  const stats = [
    { label: "Total agents", value: total, icon: Bot, color: "text-primary" },
    {
      label: "Completed",
      value: completed,
      icon: CheckCircle2,
      color: "text-success",
    },
    { label: "Running", value: running, icon: Activity, color: "text-cyan" },
    {
      label: "Queued / Idle",
      value: queued,
      icon: Clock,
      color: "text-muted-foreground",
    },
  ];

  return (
    <AppLayout>
      <PageHeader
        title="AI Agents"
        description="Pipeline agents registered by the live Roblox AI Studio backend."
        actions={
          <Button
            variant="outline"
            disabled={loading}
            onClick={() => void load()}
          >
            <RefreshCw className="mr-1 h-4 w-4" /> Refresh
          </Button>
        }
      />

      {/* Stats Strip */}
      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((s) => (
          <Card key={s.label} className="border-border/60 bg-card/50 p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">{s.label}</span>
              <s.icon className={`h-4 w-4 ${s.color}`} />
            </div>
            <p className="mt-2 text-2xl font-bold">{s.value}</p>
          </Card>
        ))}
      </div>

      {/* Pipeline Diagram */}
      <PipelineDiagram agents={agents} />

      {/* Agent Detail Cards */}
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {PIPELINE_STAGES.map((stage) => {
          const agent = agents.find((a) => a.id === stage.id);
          const displayAgent = agent ?? {
            id: stage.id,
            name: stage.label,
            role: stage.role,
            description:
              AGENT_BLUEPRINT.find((b) => b.id === stage.id)?.description ?? "",
            status: "unknown" as const,
            progress: undefined,
            icon: stage.iconName,
          };

          return <AgentCard key={stage.id} agent={displayAgent} />;
        })}
        {agents
          .filter(
            (agent) => !PIPELINE_STAGES.some((stage) => stage.id === agent.id),
          )
          .map((agent) => (
            <AgentCard key={agent.id} agent={agent} />
          ))}
      </div>

      <div className="mt-6 rounded-xl border border-cyan/30 bg-cyan/10 p-4 text-sm text-cyan">
        {loading
          ? "Loading the backend agent registry…"
          : `${agents.length} live agent definitions loaded from /api/system/agents.`}
      </div>
    </AppLayout>
  );
}
