import { useState, type ReactNode } from "react";
import { ChatPanel } from "@/components/chat/ChatPanel";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatReadinessTabLabel } from "@/components/workspace/workspaceLogic";
import type { Project } from "@/types";

/**
 * Right column of the workspace.
 *
 * From `xl` (`chatPinned`) it is a full-height column with two tabs: the AI
 * co-pilot chat and the readiness rail. Both panels stay mounted (hidden when
 * inactive) so switching tabs never remounts the chat, which would drop the
 * draft and reload history, and so exactly one `ChatPanel` instance exists.
 * Below `xl` it is just the readiness rail under the canvas; chat then opens
 * in the drawer owned by the route.
 */
export function WorkspaceSidePanel({
  project,
  chatPinned,
  blockerCount,
  rail,
}: {
  project: Project;
  chatPinned: boolean;
  blockerCount: number;
  rail: ReactNode;
}) {
  const [tab, setTab] = useState<"copilot" | "readiness">("copilot");

  if (!chatPinned) {
    return (
      <div data-workspace-side className="space-y-4 px-4 py-6 sm:px-6">
        {rail}
      </div>
    );
  }

  return (
    <div data-workspace-side className="flex h-full min-h-0 flex-col">
      <Tabs
        value={tab}
        onValueChange={(value) => setTab(value as "copilot" | "readiness")}
        className="flex min-h-0 flex-1 flex-col"
      >
        <TabsList className="grid h-12 w-full shrink-0 grid-cols-2 gap-1 rounded-none border-b border-border/60 bg-transparent p-1.5">
          <TabsTrigger value="copilot">AI Co-pilot</TabsTrigger>
          <TabsTrigger value="readiness">
            {formatReadinessTabLabel(blockerCount)}
          </TabsTrigger>
        </TabsList>
        <TabsContent
          value="copilot"
          forceMount
          className="mt-0 min-h-0 flex-1 p-3 data-[state=inactive]:hidden"
        >
          <ChatPanel
            project={project}
            className="h-full rounded-xl bg-transparent"
          />
        </TabsContent>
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
