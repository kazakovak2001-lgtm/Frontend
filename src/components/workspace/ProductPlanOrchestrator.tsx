import { useCallback, useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { backendApi } from "@/services/backendApi";
import {
  isTaskActive,
  type ClaudeCodeStatus,
  type ClaudeCodeTask,
} from "@/components/workspace/claudeCodeModel";
import type {
  ProductPlanDocument,
  ProductPlanRecord,
  ProductPlanSection,
} from "@/types/productPlan";

/**
 * Read-only view of how the orchestrator will hand the approved product plan
 * to Claude Code. Every agent card is a planned role. Nothing here starts a
 * generation; execution status stays "neprovedeno" until a real task reports
 * otherwise.
 */

interface AgentRole {
  name: string;
  summary: string;
}

const AGENT_ROLES: Record<string, AgentRole> = {
  requirements: {
    name: "Analytik požadavků",
    summary: "Ověřuje koncept a požadavky na hru.",
  },
  creative_direction: {
    name: "Kreativní ředitel",
    summary: "Cílová skupina a směr hry.",
  },
  game_design: {
    name: "Herní designér",
    summary: "Smyčka, mechaniky a progrese.",
  },
  specialized_design: {
    name: "Designer prostředí",
    summary: "Mapa, prostředí a specializované systémy.",
  },
  architecture: {
    name: "Architekt",
    summary: "Struktura projektu a rozdělení systémů.",
  },
  code_generation: {
    name: "Vývojář (Luau)",
    summary: "Skripty a soubory podle plánu.",
  },
  validation: {
    name: "Validátor",
    summary: "Kontrola syntaxe a konzistence.",
  },
  playtesting: {
    name: "Playtester",
    summary: "Ověření průchodnosti a obtížnosti.",
  },
  review: {
    name: "Revizor",
    summary: "Kontrola kvality a optimalizace.",
  },
  documentation: {
    name: "Dokumentátor",
    summary: "README a popis implementace.",
  },
  export: {
    name: "Export",
    summary: "Balíček pro Roblox Studio.",
  },
};

const STAGE_LABELS: Record<string, string> = {
  requirements: "Požadavky",
  creative_direction: "Kreativní směr",
  game_design: "Herní design",
  specialized_design: "Specializovaný design",
  architecture: "Architektura",
  code_generation: "Generování kódu",
  validation: "Validace",
  playtesting: "Playtesting",
  review: "Kontrola a optimalizace",
  documentation: "Dokumentace",
  export: "Export",
};

const TONE: Record<"success" | "warning" | "outline", string> = {
  success: "border-success/40 bg-success/10 text-success",
  warning: "border-warning/40 bg-warning/10 text-warning",
  outline: "text-foreground",
};

/** Duration of the last successful build (about 8 minutes). Used only for the progress estimate. */
const REFERENCE_BUILD_MS = 8 * 60 * 1000;

const TASK_LABELS: Record<ClaudeCodeTask["status"], string> = {
  running: "Běží",
  succeeded: "Dokončeno",
  failed: "Selhalo",
  cancelled: "Zrušeno",
  timed_out: "Vypršel čas",
  interrupted: "Přerušeno",
};

/** Claude Code reports no percentage, so an active build gets an estimate capped below 100. */
function taskPercent(task: ClaudeCodeTask, now: number): number | null {
  if (task.status === "succeeded") return 100;
  if (!isTaskActive(task)) return null;
  const elapsed = now - Date.parse(task.startedAt);
  return Math.min(
    95,
    Math.max(0, Math.round((elapsed / REFERENCE_BUILD_MS) * 100)),
  );
}

function TaskProgress({ task, now }: { task: ClaudeCodeTask; now: number }) {
  const active = isTaskActive(task);
  const percent = taskPercent(task, now);
  const minutes = Math.max(
    0,
    Math.round((now - Date.parse(task.startedAt)) / 60000),
  );
  const lastStep = task.progress[task.progress.length - 1];
  return (
    <div
      className="space-y-2 rounded-lg border border-border/60 bg-background/40 p-4"
      role="status"
      aria-label="Průběh buildu"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-medium">{TASK_LABELS[task.status]}</span>
        {percent !== null ? (
          <span className="text-sm font-semibold">
            {percent} %{active ? " (odhad)" : ""}
          </span>
        ) : null}
      </div>
      {percent !== null ? (
        <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
          <div
            className="h-full bg-primary transition-all"
            style={{ width: `${percent}%` }}
          />
        </div>
      ) : null}
      <p className="text-xs text-muted-foreground">
        Běh {minutes} min · kroky: {task.progress.length} · soubory:{" "}
        {task.files.length}
      </p>
      {active && lastStep ? (
        <p className="truncate text-xs text-muted-foreground">
          Poslední krok: {lastStep}
        </p>
      ) : null}
      {task.error ? (
        <p className="text-sm text-destructive">{task.error}</p>
      ) : null}
    </div>
  );
}

type AgentReadiness =
  | { kind: "ready" }
  | { kind: "needs_input"; missing: string[] }
  | { kind: "no_section" };

function readinessFor(sections: ProductPlanSection[]): AgentReadiness {
  if (sections.length === 0) return { kind: "no_section" };
  const missing = sections.flatMap((section) => section.missingFields);
  const needsInput = sections.some(
    (section) => section.status === "needs_input",
  );
  if (needsInput || missing.length > 0) {
    return { kind: "needs_input", missing: [...new Set(missing)] };
  }
  return { kind: "ready" };
}

function readinessBadge(readiness: AgentReadiness) {
  switch (readiness.kind) {
    case "ready":
      return (
        <Badge variant="outline" className={TONE.success}>
          Připraveno
        </Badge>
      );
    case "needs_input":
      return (
        <Badge variant="outline" className={TONE.warning}>
          Chybí {readiness.missing.length} polí
        </Badge>
      );
    case "no_section":
      return <Badge variant="outline">Bez vlastní sekce</Badge>;
  }
}

function engineLabel(status: ClaudeCodeStatus | null, failed: boolean) {
  if (failed) return { text: "Stav nelze načíst", tone: "warning" as const };
  if (!status) return { text: "Načítám…", tone: "outline" as const };
  if (!status.enabled) {
    return {
      text: "Vypnutý — nastav CLAUDE_CODE_ENABLED=true",
      tone: "warning" as const,
    };
  }
  if (status.state === "ready") {
    return { text: "Připraven", tone: "success" as const };
  }
  return { text: "Nepřipraven", tone: "warning" as const };
}

function OrchestratorView({
  projectId,
  plan,
}: {
  projectId: string;
  plan: ProductPlanDocument;
}) {
  const [status, setStatus] = useState<ClaudeCodeStatus | null>(null);
  const [statusFailed, setStatusFailed] = useState(false);
  const [launching, setLaunching] = useState(false);
  const [launchNote, setLaunchNote] = useState<string | null>(null);
  const [task, setTask] = useState<ClaudeCodeTask | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const loadTask = useCallback(async () => {
    try {
      const tasks = await backendApi.claudeCode.tasks(projectId);
      const latest =
        [...tasks].sort(
          (left, right) =>
            Date.parse(right.startedAt) - Date.parse(left.startedAt),
        )[0] ?? null;
      setTask(latest);
      setNow(Date.now());
    } catch {
      // Keep the last known task; the next poll retries.
    }
  }, [projectId]);

  useEffect(() => {
    void loadTask();
  }, [loadTask]);

  useEffect(() => {
    if (!task || !isTaskActive(task)) return;
    const id = window.setInterval(() => void loadTask(), 5000);
    return () => window.clearInterval(id);
  }, [task, loadTask]);

  useEffect(() => {
    let cancelled = false;
    backendApi.claudeCode
      .status(projectId)
      .then((value) => {
        if (!cancelled) setStatus(value);
      })
      .catch(() => {
        if (!cancelled) setStatusFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [projectId]);

  const engine = engineLabel(status, statusFailed);
  const canLaunch =
    status?.enabled === true &&
    status.state === "ready" &&
    !(task !== null && isTaskActive(task));

  const launch = async () => {
    setLaunching(true);
    setLaunchNote(null);
    try {
      await backendApi.claudeCode.start(projectId, { mode: "create" });
      setLaunchNote("Úloha spuštěna. Průběh je níže.");
      void loadTask();
    } catch (error) {
      setLaunchNote(
        error instanceof Error ? error.message : "Spuštění se nepodařilo.",
      );
    } finally {
      setLaunching(false);
    }
  };
  const order =
    plan.stageOrder.length > 0 ? plan.stageOrder : Object.keys(AGENT_ROLES);

  return (
    <Card className="space-y-4 border-border/60 bg-card/50 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold">Orchestrátor · Claude Code</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Orchestrátor předá schválený plán jako specifikaci jedné úloze
            Claude Code. Karty níže jsou plánované role, ne spuštění agentů.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline" className={TONE[engine.tone]}>
            Engine: {engine.text}
          </Badge>
          <Button onClick={launch} disabled={!canLaunch || launching}>
            Build with Claude Code
          </Button>
        </div>
      </div>

      {task ? <TaskProgress task={task} now={now} /> : null}

      {launchNote ? (
        <p className="text-sm text-muted-foreground" role="status">
          {launchNote}
        </p>
      ) : null}

      <ol className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        {order.map((stage, index) => {
          const role = AGENT_ROLES[stage];
          const sections = plan.sections.filter((s) => s.stage === stage);
          const readiness = readinessFor(sections);
          return (
            <li
              key={stage}
              className="flex flex-col gap-2 rounded-lg border border-border/60 bg-background/40 p-4"
              aria-label={`${index + 1}. ${role?.name ?? stage}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-muted-foreground">
                  {index + 1}. {STAGE_LABELS[stage] ?? stage}
                </span>
                {readinessBadge(readiness)}
              </div>
              <p className="font-semibold">{role?.name ?? stage}</p>
              <p className="text-sm text-muted-foreground">
                {role?.summary ?? ""}
              </p>
              {readiness.kind === "needs_input" ? (
                <p className="text-xs text-muted-foreground">
                  Chybí: {readiness.missing.join(", ")}
                </p>
              ) : null}
              <div className="mt-auto flex flex-wrap gap-1 pt-2">
                <Badge variant="outline">Neprovedeno</Badge>
                {stage === "export" ? (
                  <Badge variant="outline">Vyžaduje schválení</Badge>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}

/**
 * Build-stage entry point. Loads the approved product plan itself, because the
 * Build stage does not receive the Define panel state.
 */
export function ProductPlanOrchestrator({ projectId }: { projectId: string }) {
  const [record, setRecord] = useState<ProductPlanRecord | null | undefined>(
    undefined,
  );
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    backendApi.projects.productPlan
      .get(projectId)
      .then((value) => {
        if (!cancelled) setRecord(value);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [projectId]);

  if (failed) {
    return (
      <Card className="border-border/60 bg-card/50 p-5 text-sm text-muted-foreground">
        Plán se nepodařilo načíst, orchestrátor nelze zobrazit.
      </Card>
    );
  }
  if (record === undefined) {
    return (
      <Card className="border-border/60 bg-card/50 p-5 text-sm text-muted-foreground">
        Načítám plán…
      </Card>
    );
  }
  if (record === null || !Array.isArray(record.plan?.sections)) {
    return (
      <Card className="border-border/60 bg-card/50 p-5 text-sm text-muted-foreground">
        Plán ještě není vytvořen. Nejdřív ho dokonči ve fázi Define.
      </Card>
    );
  }
  return <OrchestratorView projectId={projectId} plan={record.plan} />;
}
