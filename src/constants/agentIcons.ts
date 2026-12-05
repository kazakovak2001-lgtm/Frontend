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

export const AGENT_ICONS = {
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
} as const;

export type AgentRoleIconKey = keyof typeof AGENT_ROLE_ICONS;

export function getAgentRoleIcon(role: string) {
  return AGENT_ROLE_ICONS[role as AgentRoleIconKey] ?? Bot;
}

export function normalizeRole(backendRole: string): AgentRoleIconKey {
  const normalized = backendRole.toLowerCase().replace(/[_\s\-]+/g, "_");

  if (normalized in AGENT_ROLE_ICONS) {
    return normalized as AgentRoleIconKey;
  }

  const aliases: Record<string, AgentRoleIconKey> = {
    creative_director: "planner",
    game_architect: "planner",
    game_world_designer: "designer",
    world_builder: "designer",
    economy_designer: "designer",
    systems_economy: "designer",
    narrative_designer: "documentation",
    tech_writer: "documentation",
    luau_architect: "lua",
    scripting_engine: "lua",
    performance_engineer: "gui",
    ui_designer: "gui",
    security_engineer: "security",
    anti_exploit: "security",
    qa_playtester: "qa",
    quality_assurance: "qa",
  };

  return aliases[normalized] ?? "planner";
}
