import type { ReactNode } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Circle,
  Clock,
  Loader2,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import {
  describePipeline,
  groupAgents,
  summarizeAgents,
} from "@/components/workspace/workspaceAgents";
import type { Agent } from "@/types";
import { cn } from "@/lib/utils";

function clampProgress(value: number | undefined): number | undefined {
  return typeof value === "number"
    ? Math.max(0, Math.min(Math.round(value), 100))
    : undefined;
}

/** One agent as a compact row: status, name, one line of context, progress. */
function AgentRow({ agent }: { agent: Agent }) {
  const progress = clampProgress(agent.progress);
  let icon: ReactNode;
  let label: string;
  switch (agent.status) {
    case "running":
      icon = <Loader2 className="h-4 w-4 animate-spin text-primary" />;
      label = "Running";
      break;
    case "queued":
      icon = <Clock className="h-4 w-4 text-cyan" />;
      label = "Queued";
      break;
    case "completed":
      icon = <CheckCircle2 className="h-4 w-4 text-success" />;
      label = "Done";
      break;
    case "error":
      icon = <AlertTriangle className="h-4 w-4 text-destructive" />;
      label = "Failed";
      break;
    default:
      icon = <Circle className="h-4 w-4 text-muted-foreground/60" />;
      label = agent.status === "idle" ? "Waiting" : "Not reported";
  }

  return (
    <li className="flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-accent/40">
      <span className="shrink-0" role="img" aria-label={label}>
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{agent.name}</p>
        <p className="truncate text-xs text-muted-foreground">
          {agent.description || agent.role}
        </p>
      </div>
      {agent.status === "running" && progress !== undefined ? (
        <div className="flex w-28 shrink-0 items-center gap-2">
          <Progress value={progress} className="h-1.5" />
          <span className="w-9 text-right text-xs tabular-nums text-muted-foreground">
            {progress}%
          </span>
        </div>
      ) : (
        <span
          className={cn(
            "shrink-0 text-xs",
            agent.status === "error"
              ? "font-medium text-destructive"
              : "text-muted-foreground",
          )}
        >
          {label}
        </span>
      )}
    </li>
  );
}

function Section({
  title,
  count,
  tone,
  children,
}: {
  title: string;
  count: number;
  tone?: "danger";
  children: ReactNode;
}) {
  return (
    <div>
      <p
        className={cn(
          "mb-1 px-3 text-xs font-medium uppercase tracking-wide",
          tone === "danger" ? "text-destructive" : "text-muted-foreground",
        )}
      >
        {title} · {count}
      </p>
      {children}
    </div>
  );
}

function Collapsible({
  title,
  count,
  children,
}: {
  title: string;
  count: number;
  children: ReactNode;
}) {
  return (
    <details className="group rounded-xl border border-border/60 bg-background/30">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2 text-xs font-medium text-muted-foreground">
        <span>
          {title} · {count}
        </span>
        <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" />
      </summary>
      <ul className="border-t border-border/60 p-1">{children}</ul>
    </details>
  );
}

/**
 * Replaces a wall of identical agent cards with what the user actually needs:
 * how far the run is, what is working right now, and what failed. Finished and
 * waiting agents are one click away instead of taking the whole screen.
 */
export function WorkspaceAgentPipeline({ agents }: { agents: Agent[] }) {
  const summary = summarizeAgents(agents);
  const groups = groupAgents(agents);
  const finished = summary.completed;
  const share = summary.total
    ? Math.round((finished / summary.total) * 100)
    : 0;

  return (
    <Card className="border-border/60 bg-card/50 p-5">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-semibold">Agent pipeline</h2>
          <p className="text-sm text-muted-foreground">
            {describePipeline(summary)}
          </p>
        </div>
        {summary.anyReported && summary.total > 0 && (
          <div className="w-48">
            <div className="mb-1 flex justify-between text-xs text-muted-foreground">
              <span>
                {finished} of {summary.total} done
              </span>
              <span className="tabular-nums">{share}%</span>
            </div>
            <Progress value={share} className="h-1.5" />
          </div>
        )}
      </div>

      {summary.total === 0 ? (
        <p className="rounded-xl border border-dashed border-border/60 p-6 text-center text-sm text-muted-foreground">
          No agents reported. Start generation to see live agent activity.
        </p>
      ) : (
        <div className="space-y-4">
          {!summary.anyReported && (
            <p className="rounded-xl border border-dashed border-border/60 p-4 text-sm text-muted-foreground">
              Nothing has run yet. Press Generate and each agent shows up here
              as it starts.
            </p>
          )}

          {groups.attention.length > 0 && (
            <Section
              title="Needs attention"
              count={groups.attention.length}
              tone="danger"
            >
              <ul>
                {groups.attention.map((agent) => (
                  <AgentRow key={agent.id} agent={agent} />
                ))}
              </ul>
            </Section>
          )}

          {groups.active.length > 0 && (
            <Section title="Working now" count={groups.active.length}>
              <ul>
                {groups.active.map((agent) => (
                  <AgentRow key={agent.id} agent={agent} />
                ))}
              </ul>
            </Section>
          )}

          {groups.completed.length > 0 && (
            <Collapsible title="Completed" count={groups.completed.length}>
              {groups.completed.map((agent) => (
                <AgentRow key={agent.id} agent={agent} />
              ))}
            </Collapsible>
          )}

          {groups.waiting.length > 0 && (
            <Collapsible
              title={
                summary.anyReported ? "Waiting" : "Agents in this pipeline"
              }
              count={groups.waiting.length}
            >
              {groups.waiting.map((agent) => (
                <AgentRow key={agent.id} agent={agent} />
              ))}
            </Collapsible>
          )}
        </div>
      )}
    </Card>
  );
}
