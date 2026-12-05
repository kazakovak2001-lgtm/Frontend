import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipTrigger, TooltipContent } from "@/components/ui/tooltip";
import type { UserPlanInfo } from "@/types";
import { cn } from "@/lib/utils";

interface PlanBadgeProps {
  planInfo: UserPlanInfo;
  className?: string;
}

const PLAN_COLORS: Record<"Free" | "Pro" | "Studio", { bg: string; border: string; text: string }> = {
  Free: {
    bg: "bg-slate-100 dark:bg-slate-900",
    border: "border-slate-300 dark:border-slate-700",
    text: "text-slate-700 dark:text-slate-300",
  },
  Pro: {
    bg: "bg-blue-100 dark:bg-blue-900",
    border: "border-blue-300 dark:border-blue-700",
    text: "text-blue-800 dark:text-blue-200",
  },
  Studio: {
    bg: "bg-purple-100 dark:bg-purple-900",
    border: "border-purple-300 dark:border-purple-700",
    text: "text-purple-800 dark:text-purple-200",
  },
};

const PLAN_LIMITS: Record<"Free" | "Pro" | "Studio", { tokens: number; messages: number; agents: number; features: string[] }> = {
  Free: {
    tokens: 50000,
    messages: 10,
    agents: 3,
    features: ["basic_chat", "project_context"],
  },
  Pro: {
    tokens: 200000,
    messages: 50,
    agents: 10,
    features: ["extended_context", "multi_agent", "chat_history", "priority_queue"],
  },
  Studio: {
    tokens: Infinity,
    messages: Infinity,
    agents: Infinity,
    features: ["all_features", "team_collaboration", "unlimited_history"],
  },
};

export function PlanBadge({ planInfo, className }: PlanBadgeProps) {
  const colors = PLAN_COLORS[planInfo.plan];
  const limits = PLAN_LIMITS[planInfo.plan];

  const tokenUsagePercent = limits.tokens === Infinity
    ? 0
    : Math.min(100, (planInfo.aiTokensUsed / limits.tokens) * 100);

  const formatTokens = (count: number) => {
    if (count === Infinity) return "∞";
    if (count >= 1000000) return `${(count / 1000000).toFixed(1)}M`;
    if (count >= 1000) return `${(count / 1000).toFixed(1)}K`;
    return count.toString();
  };

  const tooltipContent = (
    <div className="w-64 space-y-2">
      <div className="font-semibold mb-2">
        {planInfo.plan} plan • AI Chat Assistant
      </div>
      <div className="text-xs space-y-1">
        <div className="flex justify-between">
          <span>AI Tokens</span>
          <span>{formatTokens(planInfo.aiTokensUsed)} / {formatTokens(limits.tokens)}</span>
        </div>
        {limits.tokens !== Infinity && (
          <div className="h-1.5 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
            <div
              className="h-full bg-primary rounded-full transition-all"
              style={{ width: `${tokenUsagePercent}%` }}
            />
          </div>
        )}
        <div className="flex justify-between">
          <span>Max Chat Messages</span>
          <span>{limits.messages === Infinity ? "∞" : limits.messages}</span>
        </div>
        <div className="flex justify-between">
          <span>Max Agents in Pipeline</span>
          <span>{limits.agents === Infinity ? "∞" : limits.agents}</span>
        </div>
        {limits.tokens !== Infinity && planInfo.nextResetAt && (
          <div className="text-xs text-muted-foreground mt-2">
            Reset: {new Date(planInfo.nextResetAt).toLocaleDateString()}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Badge
          variant="outline"
          className={cn(
            colors.bg,
            colors.border,
            colors.text,
            "cursor-help",
            className,
          )}
        >
          {planInfo.plan}
          {planInfo.plan !== "Pro" && planInfo.plan !== "Studio" && (
            <span className="ml-1 text-xs opacity-70">limit</span>
          )}
        </Badge>
      </TooltipTrigger>
      <TooltipContent className="w-auto p-3">
        {tooltipContent}
      </TooltipContent>
    </Tooltip>
  );
}