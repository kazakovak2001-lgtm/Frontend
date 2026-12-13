import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { StatusBadge } from "@/components/StatusBadge";
import { cn } from "@/lib/utils";
import {
  Bot,
  Brain,
  Code2,
  Map as MapIcon,
  ShieldCheck,
  Wand2,
  type LucideIcon,
} from "lucide-react";
import type { Agent } from "@/types";
import { AGENT_ICONS } from "@/constants";

const ROLE_ICONS: ReadonlyArray<readonly [RegExp, LucideIcon]> = [
  [/plan|architect/i, Brain],
  [/world|map|level|environment/i, MapIcon],
  [/lua|code|script|engineer|develop/i, Code2],
  [/qa|test|secur|valid|review/i, ShieldCheck],
  [/asset|art|character|ui|design|creat/i, Wand2],
];

function resolveIcon(agent: Agent): LucideIcon {
  const explicit = AGENT_ICONS[agent.icon as keyof typeof AGENT_ICONS] as
    | LucideIcon
    | undefined;
  if (explicit && explicit !== Bot) return explicit;
  const text = `${agent.name} ${agent.role}`;
  return ROLE_ICONS.find(([pattern]) => pattern.test(text))?.[1] ?? Bot;
}

export function AgentCard({ agent }: { agent: Agent & { errors?: string[] } }) {
  const Icon = resolveIcon(agent);
  const hasProgress = typeof agent.progress === "number";

  return (
    <Card className="border-border/60 bg-card/50 p-5 transition-all hover:-translate-y-1 hover:border-primary/40 hover:shadow-glow">
      <div className="flex items-start justify-between">
        <div
          className={cn(
            "flex h-11 w-11 items-center justify-center rounded-xl",
            agent.status === "running"
              ? "bg-primary/15 text-primary"
              : "bg-accent text-foreground",
          )}
        >
          <Icon className="h-5 w-5" />
        </div>
        <StatusBadge status={agent.status} />
      </div>
      <h3 className="mt-4 font-semibold">{agent.name}</h3>
      <p className="text-xs font-medium text-primary">{agent.role}</p>
      <p className="mt-2 text-sm text-muted-foreground">{agent.description}</p>
      {agent.errors?.length ? (
        <ul className="mt-2 space-y-1 break-words text-sm text-destructive">
          {[...new Set(agent.errors)].map((error) => (
            <li key={error}>{error}</li>
          ))}
        </ul>
      ) : null}
      {hasProgress && (
        <div className="mt-4">
          <div className="mb-1 flex justify-between text-xs text-muted-foreground">
            <span>Progress</span>
            <span>{agent.progress}%</span>
          </div>
          <Progress value={agent.progress} className="h-1.5" />
        </div>
      )}
    </Card>
  );
}
