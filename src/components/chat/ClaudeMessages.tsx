import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Send, Sparkles, Wrench, X } from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import type {
  SendGate,
  TranscriptBlock,
  TranscriptEntry,
} from "@/services/terminalSession";

interface Item {
  key: string;
  role: TranscriptEntry["role"];
  block: TranscriptBlock;
}

/**
 * Chat-style, READ-ONLY rendering of the Claude Code transcript. Text is shown
 * as plain text (never as markup). The composer types into the same session
 * through the terminal's sequenced input; it is disabled whenever that could
 * answer a permission prompt, which is only ever done in the Terminal view.
 */
export function ClaudeMessages({
  entries,
  gate,
  awaitingHint,
  sessionActive,
  onSend,
  onOpenTerminal,
}: {
  entries: readonly TranscriptEntry[];
  gate: SendGate;
  /** A tool call has been pending long enough to mention the Terminal. */
  awaitingHint: boolean;
  /** The session runs and the user has already used its terminal. */
  sessionActive: boolean;
  onSend: (text: string) => boolean;
  onOpenTerminal: () => void;
}) {
  const [input, setInput] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);

  const items = useMemo<Item[]>(
    () =>
      entries.flatMap((entry) =>
        entry.blocks.map((block, index) => ({
          key: `${entry.id}:${index}`,
          role: entry.role,
          block,
        })),
      ),
    [entries],
  );

  useEffect(() => {
    const node = scrollRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [items.length]);

  const send = () => {
    if (!gate.ok || !input.trim()) return;
    if (onSend(input)) setInput("");
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div
        ref={scrollRef}
        role="log"
        aria-label="Claude Code messages"
        className="flex-1 space-y-3 overflow-y-auto p-4"
      >
        {items.length === 0 && (
          <div className="mx-auto max-w-md py-12 text-center text-sm text-muted-foreground">
            {sessionActive
              ? "No messages yet for this session. Messages shows only conversations started in this terminal. If you resumed an older session (/resume) or attached to a running one, its transcript is written elsewhere and is not shown here; start a new conversation to see it."
              : "Messages from this Claude Code session appear here. Start a session, then send a message below or type in the Terminal."}
          </div>
        )}
        {items.map((item) => {
          if (item.block.type === "text") {
            return (
              <div
                key={item.key}
                className={cn(
                  "flex gap-3",
                  item.role === "user" && "flex-row-reverse",
                )}
              >
                <Avatar className="h-8 w-8 shrink-0">
                  <AvatarFallback
                    className={cn(
                      "text-xs font-semibold",
                      item.role === "assistant"
                        ? "bg-gradient-primary text-primary-foreground"
                        : "bg-accent",
                    )}
                  >
                    {item.role === "assistant" ? (
                      <Sparkles className="h-4 w-4" />
                    ) : (
                      "You"
                    )}
                  </AvatarFallback>
                </Avatar>
                <div
                  className={cn(
                    "max-w-[80%] whitespace-pre-wrap break-words rounded-2xl px-4 py-2.5 text-sm",
                    item.role === "user"
                      ? "bg-primary text-primary-foreground"
                      : "bg-secondary text-secondary-foreground",
                  )}
                >
                  {item.block.text}
                </div>
              </div>
            );
          }
          if (item.block.type === "tool") {
            return (
              <p
                key={item.key}
                className="ml-11 flex items-center gap-2 text-xs text-muted-foreground"
              >
                <Wrench className="h-3 w-3 shrink-0" aria-hidden />
                <span className="font-medium">{item.block.name}</span>
                <span className="truncate">{item.block.summary}</span>
              </p>
            );
          }
          return (
            <p
              key={item.key}
              className="ml-11 flex items-center gap-2 text-xs text-muted-foreground"
            >
              {item.block.ok ? (
                <Check
                  className="h-3 w-3 shrink-0 text-emerald-500"
                  aria-label="Succeeded"
                />
              ) : (
                <X
                  className="h-3 w-3 shrink-0 text-destructive"
                  aria-label="Failed"
                />
              )}
              <span className="truncate">
                {item.block.preview || "(no output)"}
              </span>
            </p>
          );
        })}
        {awaitingHint && (
          <div
            role="status"
            className="ml-11 flex flex-wrap items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs"
          >
            <span>
              Claude Code is running a tool or waiting for your approval.
              Approvals are answered only in the Terminal.
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="min-h-11 sm:min-h-0"
              onClick={onOpenTerminal}
            >
              Open Terminal
            </Button>
          </div>
        )}
      </div>

      <div className="border-t border-border/60 p-3">
        <div className="flex items-end gap-2">
          <Textarea
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                send();
              }
            }}
            rows={1}
            disabled={!gate.ok}
            aria-label="Message to Claude Code"
            placeholder="Message Claude Code…"
            className="max-h-32 min-h-[44px] resize-none border-border/60 bg-background/60"
          />
          <Button
            onClick={send}
            disabled={!gate.ok || !input.trim()}
            size="icon"
            className="h-11 w-11 shrink-0 bg-gradient-primary text-primary-foreground shadow-glow"
            aria-label="Send message"
          >
            <Send className="h-4 w-4" />
          </Button>
        </div>
        <p className="mt-2 text-center text-xs text-muted-foreground">
          {gate.reason ??
            "Read-only view of this session. Permission prompts are answered only in the Terminal."}
        </p>
      </div>
    </div>
  );
}
