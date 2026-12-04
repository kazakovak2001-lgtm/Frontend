import type { Agent, GameGenre, Difficulty } from "@/types";
import {
  Map,
  Palette,
  Boxes,
  Code2,
  LayoutDashboard,
  ShieldCheck,
  Lock,
  FileText,
  Target,
  TrendingUp,
  BookOpen,
  Gauge,
  Shield,
  CheckCircle,
  Bot,
  Code,
  Layers,
  Cpu,
  Wrench,
  Search,
  Eye,
  ScrollText,
} from "lucide-react";

export const APP_NAME = "Roblox AI Studio";

/**
 * Mapping of agent role IDs to their specific Lucide icons.
 * This ensures each agent role has a unique, meaningful icon.
 * Falls back to Bot icon if role is unknown.
 */
export const AGENT_ROLE_ICONS = {
  planner: Map,
  designer: Palette,
  builder: Boxes,
  lua: Code2,
  gui: LayoutDashboard,
  qa: ShieldCheck,
  security: Lock,
  documentation: FileText,
} as const;

/**
 * All available agent icons for generic use.
 * Includes role-specific icons plus additional utility icons.
 */
export const AGENT_ICONS = {
  // Role-specific icons (from AGENT_ROLE_ICONS)
  Map,
  Palette,
  Boxes,
  Code2,
  LayoutDashboard,
  ShieldCheck,
  Lock,
  FileText,
  // Additional utility icons
  Target,
  TrendingUp,
  BookOpen,
  Gauge,
  Shield,
  CheckCircle,
  Bot,
  Code,
  Layers,
  Cpu,
  Wrench,
  Search,
  Eye,
  ScrollText,
} as const;

// Type for the agent role icon keys
export type AgentRoleIconKey = keyof typeof AGENT_ROLE_ICONS;

/**
 * Get the icon component for an agent role.
 * Falls back to Bot icon if role is not recognized.
 */
export function getAgentRoleIcon(role: string) {
  return AGENT_ROLE_ICONS[role as AgentRoleIconKey] ?? Bot;
}

/**
 * Normalizace backend role na kanonickou roli pro agenty.
 * Použití: API může posílat různé názvy rolí - tato funkce mapuje na kontrolní seznam.
 * Falls back to Bot icon if role is not recognized.
 */
export function normalizeRole(backendRole: string): AgentRoleIconKey {
  const normalized = backendRole.toLowerCase().replace(/[_\s\-]+/g, "_");

  // Přímá shoda s existujícími rolami
  if (normalized in AGENT_ROLE_ICONS) {
    return normalized as AgentRoleIconKey;
  }

  // Aliasy pro zpětnou kompatibilitu
  const aliases: Record<string, AgentRoleIconKey> = {
    "creative_director": "planner",
    "game_architect": "planner",
    "game_world_designer": "designer",
    "world_builder": "designer",
    "economy_designer": "designer",
    "systems_economy": "designer",
    "narrative_designer": "documentation",
    "tech_writer": "documentation",
    "luau_architect": "lua",
    "scripting_engine": "lua",
    "performance_engineer": "gui",
    "ui_designer": "gui",
    "security_engineer": "security",
    "anti_exploit": "security",
    "qa_playtester": "qa",
    "quality_assurance": "qa",
  };

  return aliases[normalized] ?? "planner";
}

export const GAME_TYPES = [
  "Mining Simulator",
  "Tycoon",
  "Obby / Parkour",
  "Pet Simulator",
  "Tower Defense",
  "Battle Royale",
  "Roleplay",
  "Racing",
  "Survival",
  "Custom",
] as const;

export const GENRES: GameGenre[] = [
  "Simulator",
  "Tycoon",
  "Obby",
  "RPG",
  "FPS",
  "Adventure",
  "Roleplay",
  "Racing",
  "Horror",
  "Other",
];

export const DIFFICULTIES: Difficulty[] = ["Easy", "Medium", "Hard", "Expert"];

export const PLAYER_COUNTS = [
  "1 (Single)",
  "2-6",
  "7-15",
  "16-30",
  "30+",
] as const;

export const TARGET_AUDIENCES = [
  "Kids (under 13)",
  "Teens (13-17)",
  "Adults (18+)",
  "Everyone",
] as const;

export const AGENT_BLUEPRINT: Agent[] = [
  {
    id: "planner",
    name: "Planner",
    role: "Game Architect",
    description:
      "Breaks the prompt into a structured game design document and task graph.",
    status: "completed",
    progress: 100,
    icon: "Map",
  },
  {
    id: "designer",
    name: "Designer",
    role: "Systems & Economy",
    description:
      "Designs gameplay loops, progression, economy, pets and rebirth systems.",
    status: "running",
    progress: 64,
    icon: "Palette",
  },
  {
    id: "builder",
    name: "Builder",
    role: "World Builder",
    description:
      "Generates the 3D world, maps, terrain and placement of game objects.",
    status: "queued",
    progress: 0,
    icon: "Boxes",
  },
  {
    id: "lua",
    name: "Lua",
    role: "Scripting Engine",
    description:
      "Writes optimized Luau scripts for mechanics, data stores and server logic.",
    status: "queued",
    progress: 0,
    icon: "Code2",
  },
  {
    id: "gui",
    name: "GUI",
    role: "Interface Designer",
    description:
      "Builds responsive in-game UI: shops, inventories, HUD and menus.",
    status: "idle",
    progress: 0,
    icon: "LayoutDashboard",
  },
  {
    id: "qa",
    name: "QA",
    role: "Quality Assurance",
    description:
      "Runs automated playtests, finds exploits and validates gameplay balance.",
    status: "idle",
    progress: 0,
    icon: "ShieldCheck",
  },
  {
    id: "security",
    name: "Security",
    role: "Anti-Exploit",
    description:
      "Hardens remote events, validates client input and prevents common exploits.",
    status: "idle",
    progress: 0,
    icon: "Lock",
  },
  {
    id: "documentation",
    name: "Documentation",
    role: "Tech Writer",
    description:
      "Produces developer docs, changelogs and onboarding guides for the project.",
    status: "idle",
    progress: 0,
    icon: "FileText",
  },
];
