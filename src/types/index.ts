export type ProjectStatus =
  "draft" | "generating" | "ready" | "error" | "exported";

export type GameGenre =
  | "Simulator"
  | "Tycoon"
  | "Obby"
  | "RPG"
  | "FPS"
  | "Adventure"
  | "Roleplay"
  | "Racing"
  | "Horror"
  | "Other";

export type Difficulty = "Easy" | "Medium" | "Hard" | "Expert";

/** Mirrors backend `GameConceptConfig` (server/src/platform/projects/projectDesignInputs.ts). */
export interface GameConceptConfig {
  vision?: string;
  gameplayLoop?: string;
  coreMechanics?: string[];
  playerExperience?: string;
  designConstraints?: string[];
}

/** Mirrors backend `MapEnvironmentConfig`. */
export interface MapEnvironmentConfig {
  worldTheme?: string;
  environmentType?: string;
  mapStructure?: string;
  mainLocations?: string[];
  atmosphere?: string;
  constraints?: string[];
}

export interface Project {
  id: string;
  name: string;
  description: string;
  gameType: string;
  genre: GameGenre;
  difficulty: Difficulty;
  players: string;
  targetAudience: string;
  status: ProjectStatus;
  progress: number;
  createdAt: string;
  updatedAt: string;
  thumbnailHue: number;
  coverUrl?: string;
  /** Absent when the user has stated nothing (backend returns null). */
  gameConcept?: GameConceptConfig;
  mapEnvironment?: MapEnvironmentConfig;
}

export type TeamRole = "owner" | "admin" | "member" | "viewer";

export interface Team {
  id: string;
  name: string;
  slug: string;
  description?: string;
  ownerId: string;
  plan: "Free" | "Pro" | "Studio";
  createdAt: string;
  updatedAt: string;
}

export interface TeamMember {
  id: string;
  teamId: string;
  userId: string;
  user: User;
  role: TeamRole;
  joinedAt: string;
}

export interface TeamInvitation {
  id: string;
  teamId: string;
  team: Team;
  email: string;
  role: TeamRole;
  invitedBy: User;
  invitedAt: string;
  expiresAt: string;
  status: "pending" | "accepted" | "declined" | "expired";
}

export interface User {
  id: string;
  name: string;
  email: string;
  plan: "Free" | "Pro" | "Studio";
  avatarUrl?: string;
  teamId?: string;
  teamRole?: TeamRole;
  tierLimits?: {
    maxCustomAgents: number;
    features: string[];
  };
}

export type AgentStatus =
  "idle" | "running" | "completed" | "queued" | "error" | "unknown";

export interface Agent {
  id: string;
  name: string;
  role: string;
  description: string;
  /** `"unknown"` when the backend did not report a recognized status - never inferred. */
  status: AgentStatus;
  /** `undefined` when the backend did not report a progress value - never defaulted to 0. */
  progress?: number;
  icon: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
}

export interface ActivityItem {
  id: string;
  title: string;
  description: string;
  type: "project" | "export" | "agent" | "billing" | "team";
  timestamp: string;
}

export interface TeamActivityItem {
  id: string;
  action: "joined" | "left" | "role_changed" | "invited" | "member_removed";
  userId: string;
  userName: string;
  userEmail?: string;
  teamId: string;
  teamName: string;
  role?: TeamRole;
  timestamp: string;
}

export interface LogEntry {
  id: string;
  level: "info" | "success" | "warning" | "error";
  message: string;
  timestamp: string;
}

// ─── Custom Agent Types ────────────────────────────────────────────────

export type PipelinePosition =
  | "requirement"
  | "planning"
  | "design"
  | "architecture"
  | "generation"
  | "synthesis";

export type AgentCapability =
  | "chat"
  | "code_generation"
  | "code_analysis"
  | "refactor"
  | "debugging"
  | "testing"
  | "documentation"
  | "custom_agent";

export interface CustomAgentDefinition {
  id: string;
  name: string;
  role: string;
  promptTemplate?: string;
  pipelinePosition?: PipelinePosition;
  capabilities: AgentCapability[];
  createdAt: string;
  updatedAt: string;
  createdBy: string;
}

export interface CreateCustomAgentInput {
  name: string;
  role: string;
  promptTemplate?: string;
  pipelinePosition?: PipelinePosition;
  capabilities: AgentCapability[];
}

export interface UpdateCustomAgentInput {
  name?: string;
  role?: string;
  promptTemplate?: string;
  pipelinePosition?: PipelinePosition;
  capabilities?: AgentCapability[];
}

export interface TierLimitsCheck {
  allowed: boolean;
  reason?: string;
  currentCount?: number;
  maxCustomAgents?: number;
}

// ─── Billing Types ───────────────────────────────────────────────────────────

export interface SubscriptionStatus {
  subscriptionId: string;
  customerId: string;
  status: "active" | "canceled" | "past_due" | "incomplete" | "incomplete_expired" | "unpaid" | "trialing" | "expired";
  currentPeriodStart: string;
  currentPeriodEnd: string;
  cancelAtPeriodEnd: boolean;
  priceId?: string;
  plan: "Free" | "Pro" | "Studio";
}

export interface CheckoutSession {
  url: string;
}

export interface PortalSession {
  url: string;
}

// ─── API Keys Types ────────────────────────────────────────────────────────────

export interface ApiKey {
  id: string;
  createdAt: string;
  label?: string;
  capabilities: string[];
  resourceScopes: string[];
  revokedAt?: string;
}

export interface ApiKeyInfo {
  id: string;
  key: string;
  createdAt: string;
}

// ─── User Plan Types ────────────────────────────────────────────────────────────

export interface UserPlanInfo {
  plan: "Free" | "Pro" | "Studio";
  aiTokensLimit: number;
  aiTokensUsed: number;
  maxChatMessages: number;
  maxAgentsInPipeline: number;
  features: string[];
  nextResetAt?: string;
}

// ─── Marketplace Types ───────────────────────────────────────────────────────────

export interface MarketplaceAgent {
  id: string;
  name: string;
  role: string;
  description: string;
  icon: string;
  authorId: string;
  authorName: string;
  authorAvatarUrl?: string;
  tags: string[];
  rating: number; // 0-5 scale
  reviewCount: number;
  downloadCount: number;
  isPopular: boolean;
  createdAt: string;
  updatedAt: string;
  previewUrl?: string;
  demoUrl?: string;
  price?: number; // 0 for free agents
  capabilities: string[];
}

export interface MarketplaceFilters {
  search?: string;
  role?: string;
  tags?: string[];
  sortBy?: "popular" | "rating" | "newest" | "name";
  limit?: number;
  offset?: number;
}

export interface AddToWorkspaceResult {
  success: boolean;
  agentId: string;
  message?: string;
}
