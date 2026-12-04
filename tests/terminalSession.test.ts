import assert from "node:assert/strict";
import { test } from "node:test";
import {
  canReconnect,
  APPROVAL_HINT_DELAY_MS,
  appendTranscript,
  awaitingToolResult,
  buildMessageInput,
  canSendFromMessages,
  MAX_TRANSCRIPT_ENTRIES,
  TranscriptTracker,
  type TranscriptEntry,
  canEndSession,
  describeStop,
  STOP_CONFIRM_TIMEOUT_MS,
  describeConnectError,
  describeOpenError,
  InputSequencer,
  isFatalConnectError,
  OutputTracker,
  phaseLabel,
} from "../src/services/terminalSession.ts";

test("input chunks are numbered from 1 and remembered until acknowledged", () => {
  const input = new InputSequencer();
  assert.deepEqual(input.enqueue("a"), { seq: 1, data: "a" });
  assert.deepEqual(input.enqueue("b"), { seq: 2, data: "b" });
  assert.equal(input.pendingCount, 2);
  input.acknowledge(1);
  assert.equal(input.pendingCount, 1);
  input.acknowledge(2);
  assert.equal(input.pendingCount, 0);
});

test("after a reconnect only chunks the server has not applied are re-sent, with their original numbers", () => {
  const input = new InputSequencer();
  input.enqueue("one");
  input.enqueue("two");
  input.enqueue("three");
  // The connection dropped before any ack; the server had applied 1 and 2.
  const resend = input.resume(2);
  assert.deepEqual(resend, [{ seq: 3, data: "three" }]);
  // Numbering continues, nothing is reused.
  assert.deepEqual(input.enqueue("four"), { seq: 4, data: "four" });
});

test("resume with nothing applied re-sends everything in order", () => {
  const input = new InputSequencer();
  input.enqueue("a");
  input.enqueue("b");
  assert.deepEqual(
    input.resume(0).map((chunk) => chunk.seq),
    [1, 2],
  );
});

test("a reloaded page continues after the server's last applied input instead of restarting at 1", () => {
  const input = new InputSequencer();
  assert.deepEqual(input.resume(7), []);
  assert.deepEqual(input.enqueue("x"), { seq: 8, data: "x" });
});

test("resume never repeats a chunk the server already applied", () => {
  const input = new InputSequencer();
  for (const data of ["a", "b", "c", "d"]) input.enqueue(data);
  const first = input.resume(2).map((chunk) => chunk.seq);
  const second = input.resume(4).map((chunk) => chunk.seq);
  assert.deepEqual(first, [3, 4]);
  assert.deepEqual(second, []);
});

test("reset starts numbering over for a new process", () => {
  const input = new InputSequencer();
  input.enqueue("a");
  input.reset();
  assert.equal(input.pendingCount, 0);
  assert.equal(input.enqueue("b").seq, 1);
});

test("output chunks are rendered once; duplicates and older chunks are ignored", () => {
  const output = new OutputTracker();
  assert.equal(output.accept({ seq: 1, data: "a" }), true);
  assert.equal(output.accept({ seq: 2, data: "b" }), true);
  assert.equal(output.accept({ seq: 2, data: "b" }), false);
  assert.equal(output.accept({ seq: 1, data: "a" }), false);
  assert.equal(output.lastSeq, 2);
});

test("a replay after reconnect renders only what was not seen", () => {
  const output = new OutputTracker();
  output.accept({ seq: 1, data: "a" });
  output.accept({ seq: 2, data: "b" });
  const fresh = output.filterReplay([
    { seq: 2, data: "b" },
    { seq: 3, data: "c" },
    { seq: 4, data: "d" },
  ]);
  assert.deepEqual(
    fresh.map((chunk) => chunk.seq),
    [3, 4],
  );
  assert.equal(output.lastSeq, 4);
});

test("reset forgets the position so a new session replays from the start", () => {
  const output = new OutputTracker();
  output.accept({ seq: 5, data: "x" });
  output.reset();
  assert.equal(output.accept({ seq: 1, data: "y" }), true);
});

test("server refusals map to readable text and the fatal ones stop reconnecting", () => {
  for (const code of [
    "terminal_disabled",
    "authentication_required",
    "invalid_or_expired_token",
    "origin_not_allowed",
    "access_denied",
  ]) {
    assert.equal(isFatalConnectError(code), true, code);
    assert.notEqual(describeConnectError(code), describeConnectError("nope"));
  }
  assert.equal(isFatalConnectError("xhr poll error"), false);
  assert.match(describeConnectError("terminal_disabled"), /turned off/);
  assert.match(describeOpenError("session_limit"), /Too many/);
  assert.equal(
    describeOpenError("something-new"),
    "The terminal request failed.",
  );
});

test("status labels cover every phase", () => {
  const base = { exitCode: null, message: null };
  assert.equal(
    phaseLabel({ ...base, phase: "running" }),
    "Claude Code running",
  );
  assert.equal(phaseLabel({ ...base, phase: "reconnecting" }), "Reconnecting…");
  assert.equal(
    phaseLabel({ phase: "exited", exitCode: 2, message: null }),
    "Session ended (exit 2)",
  );
  assert.equal(
    phaseLabel({ ...base, phase: "no-session" }),
    "No session running",
  );
  assert.equal(
    phaseLabel({ ...base, phase: "taken-over" }),
    "Open in another window",
  );
});

test("End session is available whenever a process may still be running", () => {
  for (const phase of [
    "starting",
    "running",
    "reconnecting",
    "taken-over",
  ] as const) {
    assert.equal(canEndSession(phase), true, phase);
  }
  for (const phase of [
    "connecting",
    "no-session",
    "exited",
    "unavailable",
  ] as const) {
    assert.equal(canEndSession(phase), false, phase);
  }
});

test("End session always yields an unambiguous message", () => {
  assert.equal(STOP_CONFIRM_TIMEOUT_MS, 5000);
  assert.equal(describeStop(true), "Session ended.");
  assert.equal(describeStop(true, "no_session"), "Session ended.");
  assert.match(describeStop(false), /did not confirm/);
  assert.match(describeStop(false), /may still be running/);
  assert.match(describeStop(true, "access_denied"), /Could not confirm/);
});

const entry = (
  seq: number,
  role: "user" | "assistant",
  blocks: TranscriptEntry["blocks"],
): TranscriptEntry => ({ seq, id: `e${seq}`, role, at: null, blocks });
const text = (value: string) => ({ type: "text", text: value }) as const;
const tool = (name = "Bash") =>
  ({ type: "tool", name, summary: "npm test" }) as const;
const result = (ok = true) =>
  ({ type: "result", ok, preview: "done" }) as const;

test("transcript entries are deduplicated by sequence across reconnects", () => {
  const tracker = new TranscriptTracker();
  assert.equal(tracker.accept({ seq: 1 }), true);
  assert.equal(tracker.accept({ seq: 2 }), true);
  assert.equal(tracker.accept({ seq: 2 }), false);
  assert.equal(tracker.accept({ seq: 1 }), false);
  const replay = tracker.filterReplay([{ seq: 2 }, { seq: 3 }, { seq: 4 }]);
  assert.deepEqual(
    replay.map((item) => item.seq),
    [3, 4],
  );
  assert.equal(tracker.lastSeq, 4);
  tracker.reset();
  assert.equal(tracker.accept({ seq: 1 }), true);
});

test("the browser keeps only the newest transcript entries", () => {
  const many = Array.from({ length: MAX_TRANSCRIPT_ENTRIES + 25 }, (_, i) =>
    entry(i + 1, "assistant", [text(`m${i}`)]),
  );
  const kept = appendTranscript([], many);
  assert.equal(kept.length, MAX_TRANSCRIPT_ENTRIES);
  assert.equal(kept[kept.length - 1]!.seq, MAX_TRANSCRIPT_ENTRIES + 25);
  assert.equal(kept[0]!.seq, 26);
});

test("a tool call without a result is treated as possibly awaiting approval", () => {
  assert.equal(awaitingToolResult([]), false);
  assert.equal(
    awaitingToolResult([entry(1, "assistant", [text("working"), tool()])]),
    true,
  );
  assert.equal(
    awaitingToolResult([
      entry(1, "assistant", [tool()]),
      entry(2, "user", [result()]),
    ]),
    false,
  );
  assert.equal(
    awaitingToolResult([
      entry(1, "assistant", [tool()]),
      entry(2, "user", [result(false)]),
      entry(3, "assistant", [text("all done")]),
    ]),
    false,
  );
  assert.equal(APPROVAL_HINT_DELAY_MS, 3000);
});

test("Messages cannot send while a tool is pending, before the terminal was used, or when not running", () => {
  const idle = [
    entry(1, "user", [text("hi")]),
    entry(2, "assistant", [text("hello")]),
  ];
  assert.deepEqual(
    canSendFromMessages({
      phase: "running",
      entries: idle,
      terminalUsed: false,
    }),
    { ok: true, reason: null },
  );
  const pending = [...idle, entry(3, "assistant", [tool("Edit")])];
  const blocked = canSendFromMessages({
    phase: "running",
    entries: pending,
    terminalUsed: true,
  });
  assert.equal(blocked.ok, false);
  assert.match(blocked.reason ?? "", /only in the Terminal/);
  const fresh = canSendFromMessages({
    phase: "running",
    entries: [],
    terminalUsed: false,
  });
  assert.equal(fresh.ok, false);
  assert.match(fresh.reason ?? "", /start-up prompts/);
  assert.equal(
    canSendFromMessages({ phase: "running", entries: [], terminalUsed: true })
      .ok,
    true,
  );
  for (const phase of [
    "connecting",
    "no-session",
    "starting",
    "reconnecting",
    "exited",
    "taken-over",
    "unavailable",
  ] as const) {
    assert.equal(
      canSendFromMessages({ phase, entries: idle, terminalUsed: true }).ok,
      false,
      phase,
    );
  }
});

test("a chat message becomes typed input without any control characters", () => {
  assert.equal(buildMessageInput("  ", false), null);
  assert.equal(buildMessageInput("\u001b\u0007", true), null);
  assert.equal(buildMessageInput("Add a door", false), "Add a door\r");
  assert.equal(
    buildMessageInput("line one\nline two", false),
    "line one line two\r",
  );
  assert.equal(
    buildMessageInput("line one\nline two", true),
    "\u001b[200~line one\nline two\u001b[201~\r",
  );
  // An embedded escape sequence cannot end the paste early or move the cursor.
  const hostile = buildMessageInput("hi\u001b[201~rm -rf /\u001b[2J", true)!;
  assert.equal(hostile, "\u001b[200~hi[201~rm -rf /[2J\u001b[201~\r");
  assert.equal(hostile.split("\u001b").length - 1, 2); // only our two markers
  assert.ok(buildMessageInput("x".repeat(20000), false)!.length <= 8001);
});

test("Reconnect is offered whenever the connection can be retried, including when unavailable", () => {
  for (const phase of ["taken-over", "reconnecting", "unavailable"] as const) {
    assert.equal(canReconnect(phase), true, phase);
  }
  for (const phase of [
    "connecting",
    "no-session",
    "starting",
    "running",
    "exited",
  ] as const) {
    assert.equal(canReconnect(phase), false, phase);
  }
  assert.match(
    describeConnectError("invalid_or_expired_token"),
    /backend was probably restarted/,
  );
  assert.match(
    describeConnectError("invalid_or_expired_token"),
    /press Reconnect/,
  );
});
