/**
 * Pure state helpers for the Claude Code terminal client.
 *
 * Kept free of sockets and the DOM so reconnect behaviour can be tested:
 *  - `InputSequencer` numbers every keystroke chunk. Only chunks that were
 *    actually sent are remembered; after a reconnect the ones the server has
 *    not applied are re-sent with their ORIGINAL numbers, and the server drops
 *    anything it already applied, so input is never executed twice.
 *  - `OutputTracker` remembers the last output sequence rendered so a
 *    reconnect asks only for newer output and a duplicate chunk is ignored.
 */

export interface InputChunk {
  seq: number;
  data: string;
}

export class InputSequencer {
  private next = 1;
  private inFlight: InputChunk[] = [];

  /** Number a chunk and remember it until the server acknowledges it. */
  enqueue(data: string): InputChunk {
    const chunk = { seq: this.next, data };
    this.next += 1;
    this.inFlight.push(chunk);
    return chunk;
  }

  /** The server applied (or already had) everything up to and including seq. */
  acknowledge(seq: number): void {
    this.inFlight = this.inFlight.filter((chunk) => chunk.seq > seq);
  }

  /**
   * After (re)attaching: the server reports the last chunk it applied.
   * Everything up to there is done; what is left is returned for re-sending.
   */
  resume(serverLastInputSeq: number): InputChunk[] {
    this.acknowledge(serverLastInputSeq);
    if (this.next <= serverLastInputSeq) this.next = serverLastInputSeq + 1;
    return [...this.inFlight];
  }

  /** A brand new process: numbering starts over. */
  reset(): void {
    this.next = 1;
    this.inFlight = [];
  }

  get pendingCount(): number {
    return this.inFlight.length;
  }
}

export interface OutputChunk {
  seq: number;
  data: string;
}

export class OutputTracker {
  private last = 0;

  get lastSeq(): number {
    return this.last;
  }

  /** True when the chunk is new and must be rendered; duplicates return false. */
  accept(chunk: OutputChunk): boolean {
    if (chunk.seq <= this.last) return false;
    this.last = chunk.seq;
    return true;
  }

  /** Chunks of a replay that are still unseen, in order. */
  filterReplay(replay: readonly OutputChunk[]): OutputChunk[] {
    return replay.filter((chunk) => this.accept(chunk));
  }

  reset(): void {
    this.last = 0;
  }
}

export type TerminalPhase =
  | "connecting"
  | "no-session"
  | "starting"
  | "running"
  | "reconnecting"
  | "exited"
  | "taken-over"
  | "unavailable";

export interface TerminalViewState {
  phase: TerminalPhase;
  exitCode: number | null;
  /** Human readable reason for `unavailable` / `exited` / errors. */
  message: string | null;
}

export const INITIAL_TERMINAL_STATE: TerminalViewState = {
  phase: "connecting",
  exitCode: null,
  message: null,
};

const CONNECT_ERRORS: Record<string, string> = {
  terminal_disabled:
    "The Claude Code terminal is turned off on this server (CLAUDE_TERMINAL_ENABLED).",
  authentication_required:
    "You are not signed in. Sign in, then press Reconnect.",
  invalid_or_expired_token:
    "Your login is no longer valid (the backend was probably restarted, which also ends terminal sessions). Sign in again, then press Reconnect.",
  authentication_unavailable: "Authentication is temporarily unavailable.",
  origin_not_allowed: "This page is not allowed to open a terminal.",
  access_denied: "You are not allowed to use the terminal.",
};

/** Errors that reconnecting cannot fix. */
export function isFatalConnectError(message: string): boolean {
  return message in CONNECT_ERRORS;
}

export function describeConnectError(message: string): string {
  return CONNECT_ERRORS[message] ?? "Could not reach the terminal service.";
}

const OPEN_ERRORS: Record<string, string> = {
  access_denied: "You do not have access to this project's terminal.",
  session_limit: "Too many terminal sessions are running. Close one and retry.",
  terminal_disabled: CONNECT_ERRORS.terminal_disabled!,
  spawn_failed: "Claude Code could not be started on the server.",
  workspace_unavailable: "The project workspace is not available.",
  workspace_escape: "The project workspace was refused for safety reasons.",
  invalid_project_id: "Invalid project.",
  session_expired: "Your session expired. Sign in again.",
  rate_limited: "Too many terminal events. Slow down and retry.",
};

/** How long "End session" waits for the server before reporting honestly. */
export const STOP_CONFIRM_TIMEOUT_MS = 5000;

/** Phases in which the user can end the session (it may still be running). */
const STOPPABLE_PHASES: readonly TerminalPhase[] = [
  "starting",
  "running",
  "reconnecting",
  "taken-over",
];

export function canEndSession(phase: TerminalPhase): boolean {
  return STOPPABLE_PHASES.includes(phase);
}

/**
 * Phases in which a Reconnect button is offered. It must also be there when the
 * terminal is "unavailable" (for example after a backend restart ended the
 * login): once the cause is fixed, one press has to bring the terminal back
 * without reloading everything.
 */
export function canReconnect(phase: TerminalPhase): boolean {
  return (
    phase === "taken-over" ||
    phase === "reconnecting" ||
    phase === "unavailable"
  );
}

export function describeStop(confirmed: boolean, code?: string): string {
  if (!confirmed) {
    return "The server did not confirm. The session may still be running; it is closed automatically after the reconnect window.";
  }
  if (code && code !== "no_session") {
    return `Could not confirm the session was ended (${describeOpenError(code)})`;
  }
  return "Session ended.";
}

export function describeOpenError(code: string): string {
  return OPEN_ERRORS[code] ?? "The terminal request failed.";
}

export function phaseLabel(state: TerminalViewState): string {
  switch (state.phase) {
    case "connecting":
      return "Connecting…";
    case "no-session":
      return "No session running";
    case "starting":
      return "Starting Claude Code…";
    case "running":
      return "Claude Code running";
    case "reconnecting":
      return "Reconnecting…";
    case "exited":
      return state.exitCode === null
        ? "Session ended"
        : `Session ended (exit ${state.exitCode})`;
    case "taken-over":
      return "Open in another window";
    case "unavailable":
      return "Terminal unavailable";
  }
}

// ---------------------------------------------------------------------------
// Messages view: a read-only chat rendering of the Claude Code transcript.
// ---------------------------------------------------------------------------

export type TranscriptBlock =
  | { type: "text"; text: string }
  | { type: "tool"; name: string; summary: string }
  | { type: "result"; ok: boolean; preview: string };

export interface TranscriptEntry {
  seq: number;
  id: string;
  role: "user" | "assistant";
  at: string | null;
  blocks: TranscriptBlock[];
}

/** Keeps at most this many entries in the browser. */
export const MAX_TRANSCRIPT_ENTRIES = 500;

/** Deduplicates transcript entries by sequence across reconnects and replays. */
export class TranscriptTracker {
  private last = 0;

  get lastSeq(): number {
    return this.last;
  }

  accept(entry: { seq: number }): boolean {
    if (entry.seq <= this.last) return false;
    this.last = entry.seq;
    return true;
  }

  filterReplay<T extends { seq: number }>(entries: readonly T[]): T[] {
    return entries.filter((entry) => this.accept(entry));
  }

  reset(): void {
    this.last = 0;
  }
}

/** Append entries, keeping the newest MAX_TRANSCRIPT_ENTRIES. */
export function appendTranscript(
  current: readonly TranscriptEntry[],
  incoming: readonly TranscriptEntry[],
): TranscriptEntry[] {
  const next = [...current, ...incoming];
  return next.length > MAX_TRANSCRIPT_ENTRIES
    ? next.slice(next.length - MAX_TRANSCRIPT_ENTRIES)
    : next;
}

/**
 * True when the newest entry is a tool call that has no result yet. Claude Code
 * may then be waiting for a permission answer (given ONLY in the Terminal) or
 * simply still running the tool; the transcript cannot tell the two apart.
 */
export function awaitingToolResult(
  entries: readonly TranscriptEntry[],
): boolean {
  const last = entries[entries.length - 1];
  return (
    !!last &&
    last.role === "assistant" &&
    last.blocks.some((block) => block.type === "tool")
  );
}

/** Show the "check the Terminal" hint once the call has been pending this long. */
export const APPROVAL_HINT_DELAY_MS = 3000;

export interface SendGate {
  ok: boolean;
  /** Why sending is disabled, shown to the user. */
  reason: string | null;
}

/**
 * Messages may only send when it cannot answer a permission or trust prompt by
 * accident: the session runs, no tool call is pending, and the user has already
 * interacted with the terminal itself (so startup dialogs are behind them).
 */
export function canSendFromMessages(input: {
  phase: TerminalPhase;
  entries: readonly TranscriptEntry[];
  terminalUsed: boolean;
}): SendGate {
  if (input.phase !== "running") {
    return { ok: false, reason: "Start Claude Code to send messages." };
  }
  if (awaitingToolResult(input.entries)) {
    return {
      ok: false,
      reason:
        "Claude Code is running a tool or waiting for approval. Approvals are answered only in the Terminal.",
    };
  }
  if (input.entries.length === 0 && !input.terminalUsed) {
    return {
      ok: false,
      reason:
        "Open the Terminal first and answer any start-up prompts (such as trusting the folder) yourself.",
    };
  }
  return { ok: true, reason: null };
}

export const MAX_MESSAGE_CHARS = 8000;

/**
 * Bytes to type into Claude Code for one chat message. Control characters are
 * removed, so a message can never carry an escape sequence. With bracketed
 * paste (when the terminal enabled it) line breaks are kept; otherwise they
 * become spaces, because a bare newline would submit early. Returns null for an
 * empty message.
 */
export function buildMessageInput(
  text: string,
  bracketedPaste: boolean,
): string | null {
  const normalized = text
    .replace(/\r\n?/g, "\n")
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .trim()
    .slice(0, MAX_MESSAGE_CHARS);
  if (!normalized) return null;
  if (bracketedPaste) return `\u001b[200~${normalized}\u001b[201~\r`;
  return `${normalized.replace(/\s*\n\s*/g, " ")}\r`;
}
