import { useCallback, useEffect, useRef, useState } from "react";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import "@xterm/xterm/css/xterm.css";
import { Play, RefreshCw, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { Project } from "@/types";
import { ClaudeMessages } from "@/components/chat/ClaudeMessages";
import {
  createTerminalClient,
  type TerminalClient,
} from "@/services/terminalClient";
import {
  APPROVAL_HINT_DELAY_MS,
  appendTranscript,
  awaitingToolResult,
  buildMessageInput,
  canEndSession,
  canReconnect,
  canSendFromMessages,
  INITIAL_TERMINAL_STATE,
  phaseLabel,
  type TerminalViewState,
  type TranscriptEntry,
} from "@/services/terminalSession";

// Keys a phone keyboard cannot produce. Each sends exactly what a real
// terminal would, through the same sequenced input path as typing.
const HELPER_KEYS: ReadonlyArray<{
  label: string;
  aria: string;
  data: string;
}> = [
  { label: "Esc", aria: "Escape", data: "\x1b" },
  { label: "Tab", aria: "Tab", data: "\t" },
  { label: "^C", aria: "Control C", data: "\x03" },
  { label: "↑", aria: "Arrow up", data: "\x1b[A" },
  { label: "↓", aria: "Arrow down", data: "\x1b[B" },
  { label: "←", aria: "Arrow left", data: "\x1b[D" },
  { label: "→", aria: "Arrow right", data: "\x1b[C" },
  { label: "⏎", aria: "Enter", data: "\r" },
];

// "The user has pressed keys in this terminal" survives a page reload, but not
// a new process. It gates the Messages composer (see canSendFromMessages).
const usedKey = (projectId: string) => `claude-terminal-used:${projectId}`;
function readTerminalUsed(projectId: string): boolean {
  try {
    return window.sessionStorage.getItem(usedKey(projectId)) === "1";
  } catch {
    return false;
  }
}
function markTerminalUsed(projectId: string) {
  try {
    window.sessionStorage.setItem(usedKey(projectId), "1");
  } catch {
    // Storage unavailable: the in-memory state still applies.
  }
}
function clearTerminalUsed(projectId: string) {
  try {
    window.sessionStorage.removeItem(usedKey(projectId));
  } catch {
    // Nothing stored.
  }
}

export default function TerminalPanel({
  project,
  className,
}: {
  project: Project;
  className?: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const clientRef = useRef<TerminalClient | null>(null);
  const termRef = useRef<Terminal | null>(null);
  const [state, setState] = useState<TerminalViewState>(INITIAL_TERMINAL_STATE);
  const [viewportHeight, setViewportHeight] = useState<number | null>(null);
  const [ending, setEnding] = useState(false);
  const [view, setView] = useState<"terminal" | "messages">("terminal");
  const [entries, setEntries] = useState<TranscriptEntry[]>([]);
  // True once the user has interacted with the terminal itself (typed there, or
  // the server already saw input), i.e. start-up prompts are behind them.
  const [terminalUsed, setTerminalUsed] = useState(() =>
    readTerminalUsed(project.id),
  );
  const [approvalHint, setApprovalHint] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const term = new Terminal({
      cursorBlink: true,
      fontFamily:
        'ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace',
      fontSize: 13,
      scrollback: 5000,
      allowProposedApi: false,
      theme: { background: "#0b0f17", foreground: "#d6deeb" },
    });
    const fit = new FitAddon();
    term.loadAddon(fit);
    term.open(container);
    termRef.current = term;

    const refit = () => {
      if (container.clientWidth === 0 || container.clientHeight === 0) return;
      try {
        fit.fit();
      } catch {
        // Container not laid out yet.
      }
    };
    refit();

    const client = createTerminalClient(project.id, {
      onOutput: (data) => term.write(data),
      onReset: () => term.reset(),
      onState: setState,
      dimensions: () => ({ cols: term.cols, rows: term.rows }),
      onTranscript: (incoming) =>
        setEntries((current) => appendTranscript(current, incoming)),
      onTranscriptReset: () => setEntries([]),
    });
    clientRef.current = client;

    const data = term.onData((chunk) => {
      client.sendInput(chunk);
    });
    // Only real key presses count. `onData` also carries xterm's automatic
    // replies to the program (cursor reports, focus events), which say nothing
    // about the user having answered a start-up dialog.
    const keys = term.onKey(() => {
      markTerminalUsed(project.id);
      setTerminalUsed(true);
    });
    const resized = term.onResize(({ cols, rows }) =>
      client.resize(cols, rows),
    );

    let frame = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(refit);
    });
    observer.observe(container);

    client.connect();

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      data.dispose();
      keys.dispose();
      resized.dispose();
      client.dispose();
      term.dispose();
      clientRef.current = null;
      termRef.current = null;
    };
  }, [project.id]);

  // Typing is only possible while a session is running.
  useEffect(() => {
    const term = termRef.current;
    if (!term) return;
    term.options.disableStdin = state.phase !== "running";
    if (state.phase === "running") term.focus();
  }, [state.phase]);

  // Back in the terminal view the pane was hidden, so re-fit it and focus it.
  useEffect(() => {
    if (view !== "terminal") return;
    const frame = requestAnimationFrame(() => {
      const term = termRef.current;
      if (term && state.phase === "running") term.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [view, state.phase]);

  // A tool call with no result for a few seconds: point to the Terminal.
  const pendingTool = awaitingToolResult(entries);
  useEffect(() => {
    if (!pendingTool) {
      setApprovalHint(false);
      return;
    }
    const timer = setTimeout(
      () => setApprovalHint(true),
      APPROVAL_HINT_DELAY_MS,
    );
    return () => clearTimeout(timer);
  }, [pendingTool, entries.length]);

  const sendMessage = useCallback((text: string) => {
    const bracketed = termRef.current?.modes.bracketedPasteMode ?? false;
    const data = buildMessageInput(text, bracketed);
    return data ? (clientRef.current?.sendInput(data) ?? false) : false;
  }, []);

  // Keep the terminal above the on-screen keyboard on phones.
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const update = () => setViewportHeight(Math.round(viewport.height));
    update();
    viewport.addEventListener("resize", update);
    return () => viewport.removeEventListener("resize", update);
  }, []);

  const sendKey = useCallback(
    (data: string) => {
      markTerminalUsed(project.id);
      setTerminalUsed(true);
      clientRef.current?.sendInput(data);
      termRef.current?.focus();
    },
    [project.id],
  );

  // "Ending…" lasts until the client reports a definite outcome (confirmed, or
  // the 5 s fallback); the phase leaving the stoppable set is that outcome.
  useEffect(() => {
    if (!canEndSession(state.phase)) setEnding(false);
  }, [state.phase]);

  const sendGate = canSendFromMessages({
    phase: state.phase,
    entries,
    terminalUsed,
  });
  const canStart = state.phase === "no-session" || state.phase === "exited";
  const canStop = canEndSession(state.phase);
  const canReattach = canReconnect(state.phase);
  const dot =
    state.phase === "running"
      ? "bg-emerald-500"
      : state.phase === "unavailable"
        ? "bg-destructive"
        : state.phase === "exited" || state.phase === "no-session"
          ? "bg-muted-foreground"
          : "bg-amber-500";

  return (
    <div
      data-terminal-root
      style={
        viewportHeight
          ? { maxHeight: Math.max(viewportHeight - 96, 240) }
          : undefined
      }
      className={cn(
        "flex h-[60vh] flex-col rounded-2xl border border-border/60 bg-card/40",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2 border-b border-border/60 px-4 py-2">
        <p
          className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground"
          role="status"
          aria-live="polite"
        >
          <span
            className={cn("h-2 w-2 shrink-0 rounded-full", dot)}
            aria-hidden
          />
          <span className="truncate">{phaseLabel(state)}</span>
        </p>
        <div className="flex shrink-0 gap-1">
          {canStart && (
            <Button
              size="sm"
              className="min-h-11 sm:min-h-0"
              onClick={() => {
                // A new process means start-up dialogs come back.
                clearTerminalUsed(project.id);
                setTerminalUsed(false);
                clientRef.current?.start();
              }}
            >
              <Play className="mr-1 h-3.5 w-3.5" />
              {state.phase === "exited" ? "Restart" : "Start Claude Code"}
            </Button>
          )}
          {canReattach && (
            <Button
              variant="outline"
              size="sm"
              className="min-h-11 sm:min-h-0"
              onClick={() => clientRef.current?.reattach()}
            >
              <RefreshCw className="mr-1 h-3.5 w-3.5" /> Reconnect
            </Button>
          )}
          {canStop && (
            <Button
              variant="ghost"
              size="sm"
              className="min-h-11 sm:min-h-0"
              disabled={ending}
              onClick={() => {
                setEnding(true);
                clearTerminalUsed(project.id);
                setTerminalUsed(false);
                clientRef.current?.stop();
              }}
            >
              <Square className="mr-1 h-3.5 w-3.5" />{" "}
              {ending ? "Ending…" : "End session"}
            </Button>
          )}
        </div>
      </div>

      {state.message && (
        <p className="border-b border-border/60 px-4 py-2 text-xs text-muted-foreground">
          {state.message}
        </p>
      )}

      <div
        role="group"
        aria-label="Terminal view"
        className="grid grid-cols-2 gap-1 border-b border-border/60 p-1"
      >
        {(
          [
            ["terminal", "Terminal"],
            ["messages", "Messages"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={view === id}
            onClick={() => setView(id)}
            className={cn(
              "min-h-11 rounded-lg px-3 text-sm font-medium transition-colors sm:min-h-8",
              view === id
                ? "bg-primary/15 text-foreground"
                : "text-muted-foreground hover:bg-accent/60 hover:text-foreground",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      <div
        ref={containerRef}
        role="region"
        aria-label="Claude Code terminal"
        className={cn(
          "min-h-0 flex-1 overflow-hidden bg-[#0b0f17] p-2",
          view !== "terminal" && "hidden",
        )}
      />

      {view === "messages" && (
        <ClaudeMessages
          entries={entries}
          gate={sendGate}
          awaitingHint={approvalHint && pendingTool}
          sessionActive={state.phase === "running" && terminalUsed}
          onSend={sendMessage}
          onOpenTerminal={() => setView("terminal")}
        />
      )}

      {view === "terminal" && (
        <div
          className="hidden flex-wrap gap-1 border-t border-border/60 p-2 max-md:flex [@media(pointer:coarse)]:flex"
          aria-label="Terminal keys"
        >
          {HELPER_KEYS.map((key) => (
            <Button
              key={key.label}
              type="button"
              variant="outline"
              size="sm"
              aria-label={key.aria}
              disabled={state.phase !== "running"}
              className="min-h-11 min-w-11 flex-1 font-mono"
              onClick={() => sendKey(key.data)}
            >
              {key.label}
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}
