import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { CopilotPanel } from "@/components/chat/CopilotPanel";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { WORKSPACE_STAGE_TOOLS } from "@/components/workspace/workspaceStageTools";
import { formatReadinessTabLabel } from "@/components/workspace/workspaceLogic";
import type { WorkspaceStage } from "@/components/workspace/WorkspaceWorkflowRail";
import type { Project } from "@/types";

/**
 * Right column of the workspace.
 *
 * From `xl` (`chatPinned`) it is a full-height column with tabs: the AI
 * co-pilot chat, the readiness rail and, on the Define stage, the tools that
 * strengthen the brief. All panels stay mounted (hidden when inactive) so
 * switching tabs never remounts the chat, which would drop the draft and
 * reload history, and never loses module results. Below `xl` it is the brief
 * tools (Define only) and the readiness rail under the canvas; chat then
 * opens in the drawer owned by the route.
 */
export function WorkspaceSidePanel({
  project,
  chatPinned,
  blockerCount,
  rail,
  stage,
  briefTools,
  onSuggestProposal,
}: {
  project: Project;
  chatPinned: boolean;
  blockerCount: number;
  rail: ReactNode;
  stage: WorkspaceStage;
  /** Tools that improve the brief; shown only on the Define stage. */
  briefTools?: ReactNode;
  /** Forwarded to the co-pilot: persists an approved proposal to the brief. */
  onSuggestProposal?: (patch: Partial<Project>) => Promise<void>;
}) {
  const [tab, setTab] = useState<"copilot" | "brief" | "readiness">("copilot");
  const hasBrief = stage === "define" && briefTools != null;
  const activeTab = tab === "brief" && !hasBrief ? "copilot" : tab;
  const tools = WORKSPACE_STAGE_TOOLS.define;
  const briefSection = hasBrief && (
    <section className="space-y-3">
      <div>
        <h3 className="font-semibold">{tools?.title}</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          {tools?.description}
        </p>
      </div>
      {briefTools}
    </section>
  );

  if (!chatPinned) {
    return (
      <div data-workspace-side className="space-y-6 px-4 py-6 sm:px-6">
        {briefSection}
        {rail}
      </div>
    );
  }

  return (
    <div data-workspace-side className="flex h-full min-h-0 flex-col">
      <Tabs
        value={activeTab}
        onValueChange={(value) =>
          setTab(value as "copilot" | "brief" | "readiness")
        }
        className="flex min-h-0 flex-1 flex-col"
      >
        <TabsList
          className={cn(
            "grid h-12 w-full shrink-0 gap-1 rounded-none border-b border-border/60 bg-transparent p-1.5",
            hasBrief ? "grid-cols-3" : "grid-cols-2",
          )}
        >
          <TabsTrigger value="copilot" className="truncate px-2">
            AI Co-pilot
          </TabsTrigger>
          {hasBrief && (
            <TabsTrigger value="brief" className="truncate px-2">
              Improve brief
            </TabsTrigger>
          )}
          <TabsTrigger value="readiness" className="truncate px-2">
            {hasBrief
              ? `Readiness${blockerCount > 0 ? ` (${blockerCount})` : ""}`
              : formatReadinessTabLabel(blockerCount)}
          </TabsTrigger>
        </TabsList>
        <TabsContent
          value="copilot"
          forceMount
          className="mt-0 min-h-0 flex-1 p-3 data-[state=inactive]:hidden"
        >
          <CopilotPanel
            project={project}
            className="h-full"
            chatClassName="rounded-xl bg-transparent"
            onSuggestProposal={onSuggestProposal}
          />
        </TabsContent>
        {hasBrief && (
          <TabsContent
            value="brief"
            forceMount
            className="mt-0 min-h-0 flex-1 overflow-y-auto p-3 data-[state=inactive]:hidden"
          >
            {briefSection}
          </TabsContent>
        )}
        <TabsContent
          value="readiness"
          forceMount
          className="mt-0 min-h-0 flex-1 overflow-y-auto p-3 data-[state=inactive]:hidden"
        >
          {rail}
        </TabsContent>
      </Tabs>
    </div>
  );
}
