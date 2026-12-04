import { lazy, Suspense, useState } from "react";
import { ChatPanel } from "@/components/chat/ChatPanel";
import { cn } from "@/lib/utils";
import type { Project } from "@/types";

// xterm.js is large; it is fetched only when the terminal is first opened.
const TerminalPanel = lazy(() => import("@/components/chat/TerminalPanel"));

export type CopilotMode = "chat" | "terminal";
type Mode = CopilotMode;

const MODES: ReadonlyArray<{ id: Mode; label: string }> = [
  { id: "chat", label: "Chat" },
  { id: "terminal", label: "Claude Code" },
];

/**
 * Chat | Claude Code switch. ChatPanel is untouched; the terminal is mounted
 * on first use and then kept (hidden) so its session state survives switching.
 *
 * `onSuggestProposal` is forwarded to the chat: when the host provides it
 * (the Define stage), approving a co-pilot proposal saves the brief patch
 * through the host's own save queue.
 */
export function CopilotPanel({
  project,
  className,
  chatClassName,
  onModeChange,
  onSuggestProposal,
}: {
  project: Project;
  className?: string;
  /** Classes of the chat surface, so each host keeps its existing look. */
  chatClassName?: string;
  /** Lets a host (e.g. the drawer) widen itself for the terminal. */
  onModeChange?: (mode: Mode) => void;
  /** Forwarded to ChatPanel: the Define stage's `onSaveDesign`. */
  onSuggestProposal?: (patch: Partial<Project>) => Promise<void>;
}) {
  const [mode, setMode] = useState<Mode>("chat");
  const [terminalOpened, setTerminalOpened] = useState(false);

  const select = (next: Mode) => {
    if (next === "terminal") setTerminalOpened(true);
    setMode(next);
    onModeChange?.(next);
  };

  return (
    <div className={cn("flex min-h-0 flex-col gap-2", className)}>
      <div
        role="group"
        aria-label="Co-pilot mode"
        className="grid shrink-0 grid-cols-2 gap-1 rounded-xl border border-border/60 bg-card/40 p-1"
      >
        {MODES.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={mode === item.id}
            onClick={() => select(item.id)}
            className={cn(
              "min-h-11 rounded-lg px-3 text-sm font-medium transition-colors sm:min-h-8",
              mode === item.id
                ? "bg-primary/15 text-foreground"
                : "text-muted-foreground hover:bg-accent/60 hover:text-foreground",
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className={cn("min-h-0 flex-1", mode !== "chat" && "hidden")}>
        <ChatPanel
          project={project}
          className={cn("h-full", chatClassName)}
          onSuggestProposal={onSuggestProposal}
        />
      </div>

      {terminalOpened && (
        <div className={cn("min-h-0 flex-1", mode !== "terminal" && "hidden")}>
          <Suspense
            fallback={
              <p className="p-4 text-xs text-muted-foreground">
                Loading terminal…
              </p>
            }
          >
            <TerminalPanel project={project} className="h-full" />
          </Suspense>
        </div>
      )}
    </div>
  );
}
