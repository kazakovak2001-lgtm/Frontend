import { cn } from "@/lib/utils";
import {
  deriveStudioDelivery,
  type DeliveryStepState,
  type SyncContractView,
} from "@/components/workspace/studioDelivery";
import type { WorkspaceStudioStatus } from "@/services/workspaceStudioStatus";

const BADGE: Record<DeliveryStepState, string> = {
  done: "bg-success/20 text-success",
  current: "bg-primary/20 text-primary",
  pending: "bg-muted text-muted-foreground",
  failed: "bg-destructive/20 text-destructive",
  stale: "bg-warning/20 text-warning",
};

const MARK: Record<DeliveryStepState, string | undefined> = {
  done: "✓",
  current: undefined,
  pending: undefined,
  failed: "!",
  stale: "~",
};

export function StudioDeliveryChecklist({
  studio,
  sync,
  stale,
  staleReason,
}: {
  studio?: WorkspaceStudioStatus;
  sync?: SyncContractView;
  stale: boolean;
  staleReason?: string;
}) {
  const delivery = deriveStudioDelivery({ studio, sync, stale, staleReason });

  return (
    // Stable live region so a refreshed delivery status is announced.
    <div role="status" className="space-y-2">
      <p className="text-xs font-medium text-muted-foreground">
        {delivery.headline}
      </p>
      <ol className="space-y-2 text-sm" aria-label="Delivery checklist">
        {delivery.steps.map((step, index) => (
          <li
            key={step.key}
            className="flex items-start gap-3 rounded-lg border border-border/60 bg-background/40 px-3 py-2"
          >
            <span
              className={cn(
                "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold",
                BADGE[step.state],
              )}
              aria-hidden="true"
            >
              {MARK[step.state] ?? index + 1}
            </span>
            <span className="min-w-0">
              <span
                className={step.state === "done" ? "" : "text-muted-foreground"}
              >
                {step.label}
              </span>
              <span className="sr-only"> ({step.state})</span>
              <span className="block text-xs text-muted-foreground">
                {step.detail}
              </span>
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
