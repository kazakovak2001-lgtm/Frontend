/**
 * Derives a short delivery checklist from the Studio status fields the backend
 * already reports. It adds no new claims: a step is "done" only when the
 * reported verification status implies it, and "verified" is never presented as
 * proof that scripts ran or that the game behaves as intended.
 */
import type {
  WorkspaceStudioStatus,
  WorkspaceStudioVerificationStatus,
} from "@/services/workspaceStudioStatus";

export type DeliveryStepState =
  "done" | "current" | "pending" | "failed" | "stale" | "unknown";

export interface DeliveryStep {
  key: "connect" | "send" | "verify";
  label: string;
  state: DeliveryStepState;
  detail: string;
}

export interface SyncContractView {
  pendingChanges?: number;
  conflictCount?: number;
}

export interface StudioDelivery {
  steps: DeliveryStep[];
  headline: string;
  contractWarning?: string;
}

const SENT: ReadonlySet<WorkspaceStudioVerificationStatus> = new Set([
  "delivered",
  "acknowledged",
  "verified",
]);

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
    label: "Connect Roblox Studio",
    state: connected ? "done" : connection === "error" ? "failed" : "current",
    detail: connected
      ? "The plugin is connected."
      : connection === "error"
        ? "The Studio bridge reported an error."
        : "Open Roblox Studio with the plugin to connect.",
  };

  let send: DeliveryStep;
  if (stale && verification && SENT.has(verification)) {
    // The reported status proves delivery of an earlier execution only.
    send = {
      key: "send",
      label: "Send the latest build",
      state: "stale",
      detail:
        "The reported delivery belongs to an earlier generation execution; the latest build was not confirmed.",
    };
  } else if (verification && SENT.has(verification)) {
    send = {
      key: "send",
      label: "Send the latest build",
      state: "done",
      detail: "The export reached Roblox Studio.",
    };
  } else if (verification === "queued") {
    send = {
      key: "send",
      label: "Send the latest build",
      state: "current",
      detail: "Queued for Roblox Studio.",
    };
  } else if (verification === "failed") {
    send = {
      key: "send",
      label: "Send the latest build",
      state: "unknown",
      detail: "Delivery outcome was not reported separately.",
    };
  } else {
    send = {
      key: "send",
      label: "Send the latest build",
      state: connected ? "current" : "pending",
      detail: connected
        ? "Sync the generated project to begin."
        : "Waiting for a Studio connection.",
    };
  }

  let verify: DeliveryStep;
  if (stale) {
    verify = {
      key: "verify",
      label: "Studio verifies the import",
      state: "stale",
      detail:
        input.staleReason ??
        "Verification belongs to an earlier generation execution.",
    };
  } else if (verification === "verified") {
    const count = studio?.verifiedArtifactCount;
    verify = {
      key: "verify",
      label: "Studio verifies the import",
      state: "done",
      detail:
        count === undefined
          ? "Roblox Studio verified the generated artifacts."
          : `Roblox Studio verified ${count} generated artifact${count === 1 ? "" : "s"}.`,
    };
  } else if (verification === "failed") {
    verify = {
      key: "verify",
      label: "Studio verifies the import",
      state: "failed",
      detail:
        studio?.verificationError ??
        "Roblox Studio reported an artifact verification failure.",
    };
  } else if (verification === "acknowledged") {
    verify = {
      key: "verify",
      label: "Studio verifies the import",
      state: "current",
      detail: "Studio acknowledged the export and is applying it.",
    };
  } else {
    verify = {
      key: "verify",
      label: "Studio verifies the import",
      state: "pending",
      detail: "Not started.",
    };
  }

  const steps = [connect, send, verify];
  const failed = steps.find((step) => step.state === "failed");
  const stalled = steps.find((step) => step.state === "stale");
  const current = steps.find((step) => step.state === "current");
  const headline = failed
    ? "Delivery needs attention"
    : stalled
      ? "Latest build not verified"
      : steps.every((step) => step.state === "done")
        ? "Build verified in Roblox Studio"
        : !verification || verification === "idle"
          ? "Delivery not started"
          : current || IN_FLIGHT.has(verification)
            ? "Delivery in progress"
            : "Delivery not started";

  const parts: string[] = [];
  if ((sync?.conflictCount ?? 0) > 0) {
    parts.push(`${sync?.conflictCount} sync conflict(s)`);
  }
  if ((sync?.pendingChanges ?? 0) > 0) {
    parts.push(`${sync?.pendingChanges} pending contract change(s)`);
  }

  return {
    steps,
    headline,
    contractWarning: parts.length ? parts.join(", ") : undefined,
  };
}
