/**
 * Derives the Studio delivery checklist from fields the backend already
 * reports. It adds no new claims: a step is "done" only when the reported
 * status implies it, stale verification is never shown as done, and a failure
 * is never turned into a successful delivery. "Verified" means Roblox Studio
 * checked the delivered artifacts; it does not show that scripts ran.
 */
import type {
  WorkspaceStudioStatus,
  WorkspaceStudioVerificationStatus,
} from "@/services/workspaceStudioStatus";

export type DeliveryStepState =
  "done" | "current" | "pending" | "failed" | "stale";

export interface DeliveryStep {
  key: "connect" | "snapshot" | "verify";
  label: string;
  state: DeliveryStepState;
  detail: string;
}

export interface SyncContractView {
  lastSyncTimestamp?: number | null;
  pendingChanges?: number;
  conflictCount?: number;
}

export interface StudioDelivery {
  steps: DeliveryStep[];
  headline: string;
}

const IN_FLIGHT: ReadonlySet<WorkspaceStudioVerificationStatus> = new Set([
  "queued",
  "delivered",
  "acknowledged",
]);

export function deriveStudioDelivery(input: {
  studio?: Pick<
    WorkspaceStudioStatus,
    | "status"
    | "verificationStatus"
    | "verifiedArtifactCount"
    | "verificationError"
  >;
  sync?: SyncContractView;
  stale?: boolean;
  staleReason?: string;
}): StudioDelivery {
  const { studio, sync, stale = false } = input;
  const connection = studio?.status;
  const verification = studio?.verificationStatus;

  const connected = connection === "connected" || connection === "syncing";
  const connect: DeliveryStep = {
    key: "connect",
    label: "Plugin connected",
    state: connected ? "done" : connection === "error" ? "failed" : "current",
    detail: connected
      ? "The Roblox Studio plugin is connected."
      : connection === "error"
        ? "The Studio bridge reported an error."
        : "Open Roblox Studio with the plugin to connect.",
  };

  const conflicts = sync?.conflictCount ?? 0;
  const pending = sync?.pendingChanges ?? 0;
  const everSynced = typeof sync?.lastSyncTimestamp === "number";
  let snapshot: DeliveryStep;
  if (conflicts > 0) {
    snapshot = {
      key: "snapshot",
      label: "Snapshot synced",
      state: "failed",
      detail: `${conflicts} sync conflict${conflicts === 1 ? "" : "s"} to resolve.`,
    };
  } else if (everSynced && pending === 0) {
    snapshot = {
      key: "snapshot",
      label: "Snapshot synced",
      state: "done",
      detail: "The project snapshot is in sync.",
    };
  } else if (pending > 0) {
    snapshot = {
      key: "snapshot",
      label: "Snapshot synced",
      state: "current",
      detail: `${pending} pending contract change${pending === 1 ? "" : "s"}.`,
    };
  } else {
    snapshot = {
      key: "snapshot",
      label: "Snapshot synced",
      state: connected ? "current" : "pending",
      detail: "The project snapshot has not been synced yet.",
    };
  }

  let verify: DeliveryStep;
  if (stale) {
    verify = {
      key: "verify",
      label: "Verified in Studio",
      state: "stale",
      detail:
        input.staleReason ??
        "Verification belongs to an earlier generation execution.",
    };
  } else if (verification === "verified") {
    const count = studio?.verifiedArtifactCount;
    verify = {
      key: "verify",
      label: "Verified in Studio",
      state: "done",
      detail:
        count === undefined
          ? "Roblox Studio verified the generated artifacts."
          : `Roblox Studio verified ${count} generated artifact${count === 1 ? "" : "s"}.`,
    };
  } else if (verification === "failed") {
    verify = {
      key: "verify",
      label: "Verified in Studio",
      state: "failed",
      detail:
        studio?.verificationError ??
        "Roblox Studio reported an artifact verification failure.",
    };
  } else if (verification && IN_FLIGHT.has(verification)) {
    verify = {
      key: "verify",
      label: "Verified in Studio",
      state: "current",
      detail:
        verification === "queued"
          ? "Queued for Roblox Studio."
          : verification === "delivered"
            ? "Delivered; waiting for Studio to acknowledge."
            : "Studio acknowledged the export and is applying it.",
    };
  } else {
    verify = {
      key: "verify",
      label: "Verified in Studio",
      state: "pending",
      detail: "Not started.",
    };
  }

  const steps = [connect, snapshot, verify];
  const headline = steps.some((step) => step.state === "failed")
    ? "Delivery needs attention"
    : stale
      ? "Latest build not verified"
      : steps.every((step) => step.state === "done")
        ? "Build verified in Roblox Studio"
        : verification && IN_FLIGHT.has(verification)
          ? "Delivery in progress"
          : "Delivery not started";

  return { steps, headline };
}
