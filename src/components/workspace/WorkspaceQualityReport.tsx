import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type {
  EconomyView,
  FindingStatus,
  PlaytestView,
  QualityView,
} from "@/components/workspace/qualityReport";

const STATUS_STYLE: Record<FindingStatus, string> = {
  pass: "border-success/40 text-success",
  warn: "border-warning/40 text-warning",
  fail: "border-destructive/40 text-destructive",
};

function Metric({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: string;
}) {
  return (
    <div className="rounded-lg border border-border/60 bg-background/40 p-3">
      <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <p className={cn("mt-1 whitespace-nowrap text-lg font-semibold", tone)}>
        {value}
      </p>
    </div>
  );
}

function formatNumber(value: number | undefined, digits = 2): string {
  return value === undefined
    ? "—"
    : value.toFixed(digits).replace(/\.?0+$/, "");
}

function PlaytestReportView({ view }: { view: PlaytestView }) {
  const measured = view.runtimeStatus !== "not-measured";
  return (
    <div className="space-y-3">
      <p className="rounded-lg border border-border/60 bg-background/30 p-3 text-xs text-muted-foreground">
        <span className="font-medium text-foreground">
          {measured ? `Runtime: ${view.runtimeStatus}` : "Static analysis"}
        </span>{" "}
        ({view.evidenceKind}).{" "}
        {view.runtimeReason ??
          "No Roblox play session was performed; this does not rate the game."}
      </p>
      <div className="grid grid-cols-2 gap-2">
        <Metric
          label="Critical"
          value={String(view.counts.critical)}
          tone={view.counts.critical > 0 ? "text-destructive" : undefined}
        />
        <Metric
          label="Warnings"
          value={String(view.counts.warning)}
          tone={view.counts.warning > 0 ? "text-warning" : undefined}
        />
        <Metric label="Suggestions" value={String(view.counts.suggestion)} />
        <Metric
          label="Optimizations"
          value={String(view.counts.optimization)}
        />
      </div>
      {view.systems.length > 0 && (
        <ul className="divide-y divide-border/60 rounded-lg border border-border/60">
          {view.systems.map((entry) => (
            <li
              key={entry.system}
              className="flex items-center justify-between gap-3 px-3 py-2 text-sm"
            >
              <span>{entry.system}</span>
              <span className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">
                  {entry.total} finding{entry.total === 1 ? "" : "s"}
                </span>
                <Badge variant="outline" className={STATUS_STYLE[entry.status]}>
                  {entry.status}
                </Badge>
              </span>
            </li>
          ))}
        </ul>
      )}
      {view.summary && (
        <p className="text-xs text-muted-foreground">{view.summary}</p>
      )}
    </div>
  );
}

function EconomyReportView({ view }: { view: EconomyView }) {
  return (
    <div className="space-y-3">
      <p className="rounded-lg border border-border/60 bg-background/30 p-3 text-xs text-muted-foreground">
        <span className="font-medium text-foreground">
          Economy model score.
        </span>{" "}
        This rates the modelled currency flow only, not the quality of the game.
      </p>
      <div className="grid grid-cols-2 gap-2">
        <Metric
          label="Health"
          value={`${formatNumber(view.healthScore, 1)} / 100`}
        />
        <Metric
          label="Imbalances"
          value={String(view.imbalances)}
          tone={view.imbalances > 0 ? "text-warning" : undefined}
        />
        <Metric
          label="Critical"
          value={String(view.critical)}
          tone={view.critical > 0 ? "text-destructive" : undefined}
        />
        <Metric label="Stability" value={formatNumber(view.stability, 1)} />
        <Metric label="Net flow / tick" value={formatNumber(view.netFlow)} />
        <Metric label="Final balance" value={formatNumber(view.finalBalance)} />
        <Metric label="Growth rate" value={formatNumber(view.growthRate)} />
        <Metric
          label="Suggested patch"
          value={
            view.adjustments === undefined
              ? "—"
              : `${view.adjustments} change${view.adjustments === 1 ? "" : "s"}`
          }
        />
      </div>
    </div>
  );
}

export function WorkspaceQualityReport({ view }: { view: QualityView }) {
  return view.kind === "playtest" ? (
    <PlaytestReportView view={view} />
  ) : (
    <EconomyReportView view={view} />
  );
}
