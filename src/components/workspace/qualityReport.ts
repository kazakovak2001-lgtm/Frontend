/**
 * Typed views over the backend's playtest report and economy analysis.
 *
 * The playtest report is static analysis of generated source: it never claims
 * how good a game is and its runtime is always "not-measured" today. The
 * economy `healthScore` is a score of an economic model, not of the game. This
 * module therefore never derives a combined or invented score; it only reads
 * fields that are present and well-typed, and returns undefined otherwise so
 * the caller falls back to the generic summary.
 */

export type FindingStatus = "pass" | "warn" | "fail";

export interface FindingCountsView {
  critical: number;
  warning: number;
  suggestion: number;
  optimization: number;
  total: number;
}

export interface PlaytestView {
  kind: "playtest";
  evidenceKind: string;
  runtimeStatus: string;
  runtimeReason?: string;
  counts: FindingCountsView;
  systems: { system: string; status: FindingStatus; total: number }[];
  summary?: string;
}

export interface EconomyView {
  kind: "economy";
  healthScore: number;
  imbalances: number;
  critical: number;
  stability?: number;
  netFlow?: number;
  finalBalance?: number;
  growthRate?: number;
  adjustments?: number;
  confidence?: number;
}

export type QualityView = PlaytestView | EconomyView;

type Rec = Record<string, unknown>;

function isRec(value: unknown): value is Rec {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function num(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value)
    ? value
    : undefined;
}

function str(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function parseCounts(value: unknown): FindingCountsView | undefined {
  if (!isRec(value)) return undefined;
  const critical = num(value.critical);
  const warning = num(value.warning);
  const suggestion = num(value.suggestion);
  const optimization = num(value.optimization);
  const total = num(value.total);
  if (
    critical === undefined ||
    warning === undefined ||
    suggestion === undefined ||
    optimization === undefined ||
    total === undefined
  ) {
    return undefined;
  }
  return { critical, warning, suggestion, optimization, total };
}

function isStatus(value: unknown): value is FindingStatus {
  return value === "pass" || value === "warn" || value === "fail";
}

export function parsePlaytestView(data: unknown): PlaytestView | undefined {
  if (!isRec(data) || !isRec(data.runtime)) return undefined;
  const counts = parseCounts(data.findingCounts);
  const runtimeStatus = str(data.runtime.status);
  const evidenceKind = str(data.evidenceKind);
  if (!counts || !runtimeStatus || !evidenceKind) return undefined;

  const systems = Array.isArray(data.systems)
    ? data.systems.flatMap((entry) => {
        if (!isRec(entry)) return [];
        const system = str(entry.system);
        const total = isRec(entry.counts) ? num(entry.counts.total) : undefined;
        if (!system || !isStatus(entry.status) || total === undefined)
          return [];
        return [{ system, status: entry.status, total }];
      })
    : [];

  return {
    kind: "playtest",
    evidenceKind,
    runtimeStatus,
    runtimeReason: str(data.runtime.reason),
    counts,
    systems,
    summary: str(data.summary),
  };
}

export function parseEconomyView(data: unknown): EconomyView | undefined {
  if (!isRec(data) || !isRec(data.report)) return undefined;
  const healthScore = num(data.report.healthScore);
  const imbalances = num(data.report.imbalances);
  const critical = num(data.report.critical);
  if (
    healthScore === undefined ||
    imbalances === undefined ||
    critical === undefined
  ) {
    return undefined;
  }
  const model = isRec(data.model) ? data.model : {};
  const simulation = isRec(data.simulation) ? data.simulation : {};
  const patch = isRec(data.patch) ? data.patch : {};
  return {
    kind: "economy",
    healthScore,
    imbalances,
    critical,
    stability: num(model.stability),
    netFlow: num(model.netFlow),
    finalBalance: num(simulation.finalBalance),
    growthRate: num(simulation.growthRate),
    adjustments: num(patch.adjustments),
    confidence: num(patch.confidence),
  };
}

export function parseQualityResult(data: unknown): QualityView | undefined {
  return parsePlaytestView(data) ?? parseEconomyView(data);
}
