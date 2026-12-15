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

const synced = { lastSyncTimestamp: 1, pendingChanges: 0, conflictCount: 0 };
const states = (d: ReturnType<typeof deriveStudioDelivery>) =>
  d.steps.map((s) => s.state);

test("no data starts at the first step and claims nothing", () => {
  const d = deriveStudioDelivery({});
  assert.deepEqual(states(d), ["current", "pending", "pending"]);
  assert.equal(d.headline, "Delivery not started");
  assert.deepEqual(
    d.steps.map((s) => s.label),
    ["Plugin connected", "Snapshot synced", "Verified in Studio"],
  );
});

test("connected but never synced asks for the snapshot, not yet started", () => {
  const d = deriveStudioDelivery({ studio: studio("connected", "idle") });
  assert.deepEqual(states(d), ["done", "current", "pending"]);
  assert.equal(d.headline, "Delivery not started");
});

test("fully verified and synced is the only complete state", () => {
  const d = deriveStudioDelivery({
    studio: studio("connected", "verified", { verifiedArtifactCount: 1 }),
    sync: synced,
  });
  assert.deepEqual(states(d), ["done", "done", "done"]);
  assert.equal(d.headline, "Build verified in Roblox Studio");
  assert.match(d.steps[2].detail, /verified 1 generated artifact\./);
  const dropped = deriveStudioDelivery({
    studio: studio("disconnected", "verified"),
    sync: synced,
  });
  assert.notEqual(dropped.headline, "Build verified in Roblox Studio");
});

test("in-flight statuses keep the delivery in progress, verification not done", () => {
  for (const verification of ["queued", "delivered", "acknowledged"] as const) {
    const d = deriveStudioDelivery({
      studio: studio("connected", verification),
      sync: synced,
    });
    assert.equal(d.steps[2].state, "current", verification);
    assert.equal(d.headline, "Delivery in progress", verification);
  }
});

test("a failed verification is reported as failed with the backend reason", () => {
  const d = deriveStudioDelivery({
    studio: studio("connected", "failed", {
      verificationError: "hash mismatch",
    }),
    sync: synced,
  });
  assert.equal(d.steps[2].state, "failed");
  assert.equal(d.steps[2].detail, "hash mismatch");
  assert.equal(d.headline, "Delivery needs attention");
});

test("a stale verification is never shown as done", () => {
  const d = deriveStudioDelivery({
    studio: studio("connected", "verified"),
    sync: synced,
    stale: true,
    staleReason: "belongs to an earlier execution",
  });
  assert.equal(d.steps[2].state, "stale");
  assert.equal(d.steps[2].detail, "belongs to an earlier execution");
  assert.equal(d.headline, "Latest build not verified");
});

test("bridge error and sync conflicts need attention", () => {
  assert.equal(
    deriveStudioDelivery({ studio: studio("error", "idle") }).steps[0].state,
    "failed",
  );
  const d = deriveStudioDelivery({
    studio: studio("connected", "verified"),
    sync: { lastSyncTimestamp: 1, pendingChanges: 0, conflictCount: 2 },
  });
  assert.equal(d.steps[1].state, "failed");
  assert.equal(d.steps[1].detail, "2 sync conflicts to resolve.");
  assert.equal(d.headline, "Delivery needs attention");
});

test("pending contract changes keep the snapshot step current", () => {
  const d = deriveStudioDelivery({
    studio: studio("connected", "idle"),
    sync: { lastSyncTimestamp: 1, pendingChanges: 3, conflictCount: 0 },
  });
  assert.equal(d.steps[1].state, "current");
  assert.equal(d.steps[1].detail, "3 pending contract changes.");
});
