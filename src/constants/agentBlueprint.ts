import type { Agent } from "@/types";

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
