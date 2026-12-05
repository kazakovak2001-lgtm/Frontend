/**
 * Socket.IO client for the interactive Claude Code terminal (`/terminal`).
 *
 * The browser never creates a second process: on every (re)connect it sends
 * `terminal:attach`, which resumes the running session. Only an explicit user
 * action (`start`) can ask the server to spawn one, and the server itself
 * attaches instead if one is already running.
 */

import { io, type Socket } from "socket.io-client";
import { getSocketBaseUrl } from "@/services/realtime";
import {
  describeConnectError,
  describeOpenError,
  describeStop,
  INITIAL_TERMINAL_STATE,
  InputSequencer,
  isFatalConnectError,
  OutputTracker,
  STOP_CONFIRM_TIMEOUT_MS,
  TranscriptTracker,
  type TerminalViewState,
  type TranscriptEntry,
} from "@/services/terminalSession";

export interface TerminalClientHandlers {
  onOutput(data: string): void;
  /** Clear the screen: a new process, or older output was dropped. */
  onReset(): void;
  onState(state: TerminalViewState): void;
  dimensions(): { cols: number; rows: number };
  /** New read-only Messages entries (already deduplicated). */
  onTranscript(entries: TranscriptEntry[]): void;
  /** A new process (or dropped history): clear the Messages view. */
  onTranscriptReset(): void;
}

export interface TerminalClient {
  connect(): void;
  start(): void;
  stop(): void;
  reattach(): void;
  sendInput(data: string): boolean;
  resize(cols: number, rows: number): void;
  dispose(): void;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Ack = Record<string, any>;

export function createTerminalClient(
  projectId: string,
  handlers: TerminalClientHandlers,
): TerminalClient {
  const socket: Socket = io(`${getSocketBaseUrl()}/terminal`, {
    transports: ["websocket"],
    withCredentials: true,
    autoConnect: false,
    reconnection: true,
    reconnectionAttempts: 30,
    reconnectionDelay: 500,
    reconnectionDelayMax: 3_000,
  });

  const input = new InputSequencer();
  const output = new OutputTracker();
  const transcript = new TranscriptTracker();
  let state: TerminalViewState = INITIAL_TERMINAL_STATE;
  let knownSessionId: string | null = null;
  let hadSession = false;
  let disposed = false;

  const setState = (
    next: Partial<TerminalViewState> & { phase: TerminalViewState["phase"] },
  ) => {
    if (disposed) return;
    state = { exitCode: null, message: null, ...next };
    handlers.onState(state);
  };

  const sendChunk = (seq: number, data: string) => {
    socket.emit("terminal:input", { projectId, seq, data }, (res: Ack) => {
      if (res?.ok) {
        input.acknowledge(res.lastInputSeq ?? seq);
      } else if (res?.code === "input_out_of_order") {
        attach();
      } else if (res?.code === "session_exited") {
        setState({
          phase: "exited",
          exitCode: null,
          message: "The session has ended.",
        });
      } else if (res?.code === "session_expired") {
        setState({
          phase: "unavailable",
          message: describeOpenError("session_expired"),
        });
      }
    });
  };

  const handleSnapshot = (res: Ack, sentSince: number) => {
    const sessionChanged =
      knownSessionId !== null && knownSessionId !== res.sessionId;
    knownSessionId = res.sessionId as string;
    if (sessionChanged) {
      // A different process: its numbering starts over and the old screen is stale.
      output.reset();
      input.reset();
      handlers.onReset();
      transcript.reset();
      handlers.onTranscriptReset();
      if (sentSince > 0) {
        attach(); // ask again for the new session from the beginning
        return;
      }
    }
    if (res.truncated) {
      output.reset();
      handlers.onReset();
    }
    for (const chunk of output.filterReplay(
      (res.replay ?? []) as Array<{ seq: number; data: string }>,
    )) {
      handlers.onOutput(chunk.data);
    }
    if (res.transcriptTruncated) {
      transcript.reset();
      handlers.onTranscriptReset();
    }
    const freshTranscript = transcript.filterReplay(
      (res.transcript ?? []) as TranscriptEntry[],
    );
    if (freshTranscript.length > 0) handlers.onTranscript(freshTranscript);
    hadSession = true;
    if (res.status === "exited") {
      setState({ phase: "exited", exitCode: res.exitCode ?? null });
      return;
    }
    // Chunks the server has not applied are re-sent with their original
    // numbers; the ones it already applied are dropped on both sides.
    for (const chunk of input.resume(res.lastInputSeq ?? 0))
      sendChunk(chunk.seq, chunk.data);
    setState({ phase: "running" });
  };

  function attach() {
    const sentSince = output.lastSeq;
    if (!hadSession) setState({ phase: "connecting" });
    else setState({ phase: "reconnecting" });
    const dims = handlers.dimensions();
    socket.emit(
      "terminal:attach",
      {
        projectId,
        sinceOutputSeq: sentSince,
        sinceTranscriptSeq: transcript.lastSeq,
        ...dims,
      },
      (res: Ack) => {
        if (res?.ok) {
          handleSnapshot(res, sentSince);
        } else if (res?.code === "no_session") {
          if (hadSession) {
            setState({
              phase: "exited",
              message: "The session is no longer running.",
            });
          } else {
            setState({ phase: "no-session" });
          }
        } else {
          setState({
            phase: "unavailable",
            message: describeOpenError(res?.code ?? "access_denied"),
          });
        }
      },
    );
  }

  socket.on("connect", attach);

  socket.on(
    "terminal:output",
    (payload: { projectId: string; seq: number; data: string }) => {
      if (payload.projectId !== projectId) return;
      if (output.accept({ seq: payload.seq, data: payload.data }))
        handlers.onOutput(payload.data);
    },
  );

  socket.on(
    "terminal:transcript",
    (payload: { projectId: string; entry: TranscriptEntry }) => {
      if (payload.projectId !== projectId) return;
      if (transcript.accept(payload.entry))
        handlers.onTranscript([payload.entry]);
    },
  );

  socket.on(
    "terminal:exit",
    (payload: { projectId: string; exitCode: number }) => {
      if (payload.projectId !== projectId) return;
      setState({ phase: "exited", exitCode: payload.exitCode });
    },
  );

  socket.on(
    "terminal:detached",
    (payload: { projectId: string; reason: string }) => {
      if (payload.projectId !== projectId) return;
      if (payload.reason === "taken_over") {
        setState({
          phase: "taken-over",
          message: "This terminal is open in another window.",
        });
      }
    },
  );

  socket.on("terminal:error", (payload: { code: string; message?: string }) => {
    setState({
      phase: "unavailable",
      message: payload.message ?? describeOpenError(payload.code),
    });
  });

  socket.on("connect_error", (error: Error) => {
    if (isFatalConnectError(error.message)) {
      socket.disconnect();
      setState({
        phase: "unavailable",
        message: describeConnectError(error.message),
      });
    } else {
      setState({ phase: hadSession ? "reconnecting" : "connecting" });
    }
  });

  socket.on("disconnect", (reason: string) => {
    if (disposed || reason === "io client disconnect") return;
    if (reason === "io server disconnect") {
      // The server ended the connection (expired or revoked session).
      setState({
        phase: "unavailable",
        message: "The terminal connection was closed by the server.",
      });
      return;
    }
    setState({ phase: hadSession ? "reconnecting" : "connecting" });
  });

  return {
    connect() {
      if (!socket.connected && !disposed) socket.connect();
    },
    start() {
      setState({ phase: "starting" });
      const dims = handlers.dimensions();
      socket.emit(
        "terminal:open",
        { projectId, sinceOutputSeq: 0, sinceTranscriptSeq: 0, ...dims },
        (res: Ack) => {
          if (res?.ok) {
            if (res.created) {
              // A fresh process: forget the numbering of any previous one.
              knownSessionId = null;
              output.reset();
              input.reset();
              handlers.onReset();
              transcript.reset();
              handlers.onTranscriptReset();
            }
            handleSnapshot(res, 0);
          } else {
            setState({
              phase: "no-session",
              message: describeOpenError(res?.code ?? "spawn_failed"),
            });
          }
        },
      );
    },
    stop() {
      // The user always gets a definite answer: either the server confirms, or
      // after STOP_CONFIRM_TIMEOUT_MS we show "no session" with a warning that
      // the server did not respond (it closes the process after its own
      // reconnect window).
      let settled = false;
      const finish = (confirmed: boolean, code?: string) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        knownSessionId = null;
        hadSession = false;
        output.reset();
        input.reset();
        transcript.reset();
        handlers.onTranscriptReset();
        setState({
          phase: "no-session",
          message: describeStop(confirmed, code),
        });
      };
      const timer = setTimeout(() => finish(false), STOP_CONFIRM_TIMEOUT_MS);
      socket.emit("terminal:close", { projectId }, (res: Ack) => {
        finish(true, res?.ok ? undefined : res?.code);
      });
    },
    reattach() {
      if (socket.connected) attach();
      else socket.connect();
    },
    sendInput(data: string) {
      if (state.phase !== "running" || !data) return false;
      const chunk = input.enqueue(data);
      sendChunk(chunk.seq, chunk.data);
      return true;
    },
    resize(cols: number, rows: number) {
      if (state.phase === "running")
        socket.emit("terminal:resize", { projectId, cols, rows });
    },
    dispose() {
      if (disposed) return;
      // The process keeps running on the server for the reconnect window.
      if (socket.connected) socket.emit("terminal:detach", { projectId });
      disposed = true;
      socket.removeAllListeners();
      socket.disconnect();
    },
  };
}
