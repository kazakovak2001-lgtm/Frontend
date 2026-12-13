import {
  AlertTriangle,
  Check,
  Circle,
  Clock,
  HelpCircle,
  Loader2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import {
  deriveStudioDelivery,
  type DeliveryStepState,
} from "@/components/workspace/studioDelivery";
import {
  canSyncWorkspaceStudio,
  type WorkspaceStudioStatus,
} from "@/services/workspaceStudioStatus";

const STATE_STYLE: Record<DeliveryStepState, string> = {
  done: "border-success/40 bg-success/10 text-success",
  current: "border-primary/40 bg-primary/10 text-primary",
  pending: "border-border/60 text-muted-foreground",
  failed: "border-destructive/40 bg-destructive/10 text-destructive",
  stale: "border-warning/40 bg-warning/10 text-warning",
  unknown: "border-border/60 text-muted-foreground",
};

function StepIcon({ state }: { state: DeliveryStepState }) {
  const className = "h-4 w-4";
  switch (state) {
    case "done":
      return <Check className={className} />;
    case "current":
      return <Loader2 className={className} />;
    case "failed":
      return <AlertTriangle className={className} />;
    case "stale":
      return <Clock className={className} />;
    case "unknown":
      return <HelpCircle className={className} />;
    default:
      return <Circle className={className} />;
  }
}

export function WorkspaceStudioDelivery({
  studio,
  sync,
  stale,
  staleReason,
  refreshing,
  syncing,
  onRefresh,
  onSync,
}: {
  studio?: WorkspaceStudioStatus;
  sync?: { pendingChanges?: number; conflictCount?: number };
  stale: boolean;
  staleReason?: string;
  refreshing: boolean;
  syncing: boolean;
  onRefresh: () => void;
  onSync: () => void;
}) {
  const delivery = deriveStudioDelivery({ studio, sync, stale, staleReason });

  return (
    <Card className="space-y-4 border-border/60 bg-card/50 p-5">
      <h2 className="font-semibold">Roblox Studio delivery</h2>

      {/* Stable live region: refreshing the status announces the new result. */}
      <div role="status" className="space-y-4">
        <p className="text-sm text-muted-foreground">{delivery.headline}</p>

        <ol className="space-y-2">
          {delivery.steps.map((step, index) => (
            <li
              key={step.key}
              className="flex items-start gap-3 rounded-xl border border-border/60 bg-background/40 p-3"
            >
              <span
                className={cn(
                  "mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border",
                  STATE_STYLE[step.state],
                )}
                aria-hidden="true"
              >
                <StepIcon state={step.state} />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-medium">
                  {index + 1}. {step.label}{" "}
                  <span className="sr-only">({step.state})</span>
                </p>
                <p className="text-xs text-muted-foreground">{step.detail}</p>
              </div>
            </li>
          ))}
        </ol>

        {delivery.contractWarning && (
          <p className="rounded-lg border border-warning/30 bg-warning/5 p-3 text-xs text-warning">
            Project sync contract: {delivery.contractWarning}.
          </p>
        )}
      </div>

      <p className="text-xs text-muted-foreground">
        Verification means Roblox Studio checked the delivered artifacts. It
        does not show that scripts ran or how the game plays.
      </p>

      <div className="flex flex-wrap gap-2">
        <Button
          disabled={syncing || !canSyncWorkspaceStudio(studio)}
          onClick={onSync}
        >
          Sync latest build to Roblox Studio
        </Button>
        <Button variant="outline" disabled={refreshing} onClick={onRefresh}>
          Refresh status
        </Button>
      </div>
    </Card>
  );
}
