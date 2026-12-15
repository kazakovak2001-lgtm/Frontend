import { useCallback, useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { BackendApiError, backendApi } from "@/services/backendApi";
import { ProductPlanOrchestrator } from "@/components/workspace/ProductPlanOrchestrator";
import type {
  ProductPlanRecord,
  ProductPlanSection,
} from "@/types/productPlan";
import type { Project } from "@/types";

const PLAN_SHAPE_MESSAGE = "Plán má neočekávaný tvar a nelze ho zobrazit.";

// Guards the render path: a payload without plan.sections must show an error
// state, not throw inside PlanBody and take down the whole workspace.
function hasPlanShape(
  record: ProductPlanRecord | null | undefined,
): record is ProductPlanRecord {
  return Array.isArray(record?.plan?.sections);
}

type PanelState =
  | { kind: "loading" }
  | { kind: "missing" }
  | { kind: "ready"; record: ProductPlanRecord }
  | { kind: "error"; message: string };

const SECTION_LABELS: Record<string, string> = {
  concept: "Koncept",
  audience: "Cílová skupina",
  core_loop: "Herní smyčka",
  mechanics: "Mechaniky",
  environment: "Prostředí",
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
  export: "Export (vyžaduje schválení)",
};

function sectionLabel(key: string): string {
  return SECTION_LABELS[key] ?? key;
}

function stageLabel(key: string): string {
  return STAGE_LABELS[key] ?? key;
}

/**
 * Read-only view of the persisted ProductPlan for a project. Shows the planning
 * state only; it does not claim that any agent stage has run.
 */
export function ProductPlanPanel({ project }: { project: Project }) {
  const [state, setState] = useState<PanelState>({ kind: "loading" });
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    setState({ kind: "loading" });
    try {
      const record = await backendApi.projects.productPlan.get(project.id);
      if (!record) {
        setState({ kind: "missing" });
        return;
      }
      setState(
        hasPlanShape(record)
          ? { kind: "ready", record }
          : { kind: "error", message: PLAN_SHAPE_MESSAGE },
      );
    } catch (error) {
      if (error instanceof BackendApiError && error.status === 404) {
        setState({ kind: "missing" });
        return;
      }
      setState({
        kind: "error",
        message:
          error instanceof Error ? error.message : "Plán se nepodařilo načíst.",
      });
    }
  }, [project.id]);

  useEffect(() => {
    void load();
  }, [load]);

  const create = async () => {
    setCreating(true);
    try {
      const record = await backendApi.projects.productPlan.create(project.id, {
        name: project.name,
        genre: project.genre,
        description: project.description,
      });
      setState(
        hasPlanShape(record)
          ? { kind: "ready", record }
          : { kind: "error", message: PLAN_SHAPE_MESSAGE },
      );
    } catch (error) {
      setState({
        kind: "error",
        message:
          error instanceof Error
            ? error.message
            : "Plán se nepodařilo vytvořit.",
      });
    } finally {
      setCreating(false);
    }
  };

  return (
    <Card className="border-border/60 bg-card/50 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold">Produktový plán</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Plán, který z konceptu vytváří AI Co-pilot. Jde o návrh; žádná etapa
            tím neprobíhá ani se nespouští.
          </p>
        </div>
        {state.kind === "ready" ? (
          <Badge variant="outline" className="border-border/60">
            Verze {state.record.version}
          </Badge>
        ) : null}
      </div>

      {state.kind === "loading" ? (
        <p className="mt-4 text-sm text-muted-foreground">Načítám plán…</p>
      ) : null}

      {state.kind === "missing" ? (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <p className="text-sm text-muted-foreground">
            Pro tento projekt zatím není žádný produktový plán.
          </p>
          <Button size="sm" onClick={create} disabled={creating}>
            {creating ? "Vytvářím…" : "Vytvořit plán z konceptu"}
          </Button>
        </div>
      ) : null}

      {state.kind === "error" ? (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <p className="text-sm text-destructive">{state.message}</p>
          <Button size="sm" variant="outline" onClick={load}>
            Zkusit znovu
          </Button>
        </div>
      ) : null}

      {state.kind === "ready" ? <PlanBody record={state.record} /> : null}

      {state.kind === "ready" ? (
        <ProductPlanOrchestrator
          projectId={project.id}
          plan={state.record.plan}
        />
      ) : null}
    </Card>
  );
}

function PlanBody({ record }: { record: ProductPlanRecord }) {
  const { plan } = record;
  const sectionsByStage = new Map<string, ProductPlanSection[]>();
  for (const section of plan.sections) {
    const list = sectionsByStage.get(section.stage) ?? [];
    list.push(section);
    sectionsByStage.set(section.stage, list);
  }

  return (
    <div className="mt-4 space-y-5">
      <p className="text-sm">
        <span className="text-muted-foreground">Hra: </span>
        <span className="font-medium">{plan.gameName}</span>
      </p>

      <ol className="space-y-3">
        {plan.stageOrder.map((stage, index) => {
          const sections = sectionsByStage.get(stage) ?? [];
          return (
            <li key={stage} className="rounded-xl border border-border/60 p-3">
              <p className="text-sm font-medium">
                {index + 1}. {stageLabel(stage)}
              </p>
              {sections.length > 0 ? (
                <ul className="mt-2 space-y-1.5 text-sm">
                  {sections.map((section) => (
                    <li
                      key={section.key}
                      className="flex flex-wrap items-center justify-between gap-2"
                    >
                      <span>{sectionLabel(section.key)}</span>
                      {section.status === "needs_input" ? (
                        <Badge
                          variant="outline"
                          className="border-warning/40 text-warning"
                        >
                          Chybí: {section.missingFields.join(", ")}
                        </Badge>
                      ) : (
                        <Badge
                          variant="outline"
                          className="border-success/40 text-success"
                        >
                          Připraveno
                        </Badge>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1 text-xs text-muted-foreground">
                  Tato etapa zatím nemá vlastní sekce v plánu.
                </p>
              )}
            </li>
          );
        })}
      </ol>

      {plan.openQuestions.length > 0 ? (
        <div>
          <p className="text-sm font-medium">Otevřené otázky</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
            {plan.openQuestions.map((question) => (
              <li key={question}>{question}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
