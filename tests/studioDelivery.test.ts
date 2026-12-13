import assert from "node:assert/strict";
import test from "node:test";
import { deriveStudioDelivery } from "../src/components/workspace/studioDelivery.ts";

type Verification =
  "idle" | "queued" | "delivered" | "acknowledged" | "verified" | "failed";
type Connection = "connected" | "disconnected" | "syncing" | "error";

const studio = (
  status: Connection,
  verificationStatus: Verification,
  extra: { verifiedArtifactCount?: number; verificationError?: string } = {},
) => ({ status, verificationStatus, ...extra });

const states = (d: ReturnType<typeof deriveStudioDelivery>) =>
  d.steps.map((s) => s.state);

test("no studio data starts at the first step and claims nothing", () => {
  const d = deriveStudioDelivery({});
  assert.deepEqual(states(d), ["current", "pending", "pending"]);
  assert.equal(d.headline, "Delivery not started");
});

test("disconnected studio blocks sending", () => {
  const d = deriveStudioDelivery({ studio: studio("disconnected", "idle") });
  assert.deepEqual(states(d), ["current", "pending", "pending"]);
});

test("connected and idle asks to send the build", () => {
  const d = deriveStudioDelivery({ studio: studio("connected", "idle") });
  assert.deepEqual(states(d), ["done", "current", "pending"]);
  assert.equal(d.headline, "Delivery not started");
});

test("each verification status maps to exactly the steps it implies", () => {
  const cases: [Verification, string[]][] = [
    ["queued", ["done", "current", "pending"]],
    ["delivered", ["done", "done", "pending"]],
    ["acknowledged", ["done", "done", "current"]],
    ["verified", ["done", "done", "done"]],
  ];
  for (const [verification, expected] of cases) {
    const d = deriveStudioDelivery({
      studio: studio("connected", verification),
    });
    assert.deepEqual(states(d), expected, verification);
  }
});

test("verified is only complete when the whole chain is done", () => {
  const ok = deriveStudioDelivery({
    studio: studio("connected", "verified", { verifiedArtifactCount: 1 }),
  });
  assert.equal(ok.headline, "Build verified in Roblox Studio");
  assert.match(ok.steps[2].detail, /verified 1 generated artifact\./);
  const dropped = deriveStudioDelivery({
    studio: studio("disconnected", "verified"),
  });
  assert.notEqual(dropped.headline, "Build verified in Roblox Studio");
});

test("failure does not pretend delivery succeeded", () => {
  const d = deriveStudioDelivery({
    studio: studio("connected", "failed", {
      verificationError: "hash mismatch",
    }),
  });
  assert.deepEqual(states(d), ["done", "unknown", "failed"]);
  assert.equal(d.steps[2].detail, "hash mismatch");
  assert.equal(d.headline, "Delivery needs attention");
});

test("a stale verification is never shown as done", () => {
  const d = deriveStudioDelivery({
    studio: studio("connected", "verified"),
    stale: true,
    staleReason: "belongs to an earlier execution",
  });
  assert.equal(d.steps[2].state, "stale");
  assert.equal(d.steps[2].detail, "belongs to an earlier execution");
  assert.equal(d.headline, "Latest build not verified");
});

test("bridge error is surfaced", () => {
  const d = deriveStudioDelivery({ studio: studio("error", "idle") });
  assert.equal(d.steps[0].state, "failed");
  assert.equal(d.headline, "Delivery needs attention");
});

test("sync contract conflicts and pending changes are reported separately", () => {
  const d = deriveStudioDelivery({
    studio: studio("connected", "verified"),
    sync: { conflictCount: 2, pendingChanges: 1 },
  });
  assert.equal(
    d.contractWarning,
    "2 sync conflict(s), 1 pending contract change(s)",
  );
  assert.equal(
    deriveStudioDelivery({ sync: { conflictCount: 0, pendingChanges: 0 } })
      .contractWarning,
    undefined,
  );
});

test("headline says in progress only after something was sent", () => {
  assert.equal(
    deriveStudioDelivery({ studio: studio("connected", "queued") }).headline,
    "Delivery in progress",
  );
  assert.equal(
    deriveStudioDelivery({ studio: studio("connected", "acknowledged") })
      .headline,
    "Delivery in progress",
  );
});

test("stale verification does not complete the send step", () => {
  const d = deriveStudioDelivery({
    studio: studio("connected", "verified"),
    stale: true,
  });
  assert.deepEqual(states(d), ["done", "stale", "stale"]);
  assert.match(d.steps[1].detail, /earlier generation execution/);
  assert.equal(d.headline, "Latest build not verified");
  // Non-stale evidence still completes the send step.
  assert.equal(
    deriveStudioDelivery({ studio: studio("connected", "verified") }).steps[1]
      .state,
    "done",
  );
});

test("delivered keeps the delivery in progress while awaiting acknowledgement", () => {
  const d = deriveStudioDelivery({ studio: studio("connected", "delivered") });
  assert.deepEqual(states(d), ["done", "done", "pending"]);
  assert.equal(d.headline, "Delivery in progress");
});
