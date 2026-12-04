# Phase G Implementation Plan – AI Agents + Settings Redesign

**Datum:** 2026-12-03
**Cíl:** Přepracovat `/agents` a `/settings` podle aktualizovaného `ux_ui_redesign_proposal.md` a závazných rozhodnutí orchestrátora.

---

## 1. Kanonické produkční role (8 rolí)

| #   | Role ID                | Zobrazované jméno    | Role (popisek)       | Lucide ikona   |
| --- | ---------------------- | -------------------- | -------------------- | -------------- |
| 1   | `creative_director`    | Creative Director    | Creative Director    | `Cpu`          |
| 2   | `game_world_designer`  | Game World Designer  | Game World Designer  | `Globe`        |
| 3   | `economy_designer`     | Economy Designer     | Economy Designer     | `Coins`        |
| 4   | `narrative_designer`   | Narrative Designer   | Narrative Designer   | `BookOpen`     |
| 5   | `luau_architect`       | Luau Architect       | Luau Architect       | `Code2`        |
| 6   | `performance_engineer` | Performance Engineer | Performance Engineer | `Gauge`        |
| 7   | `security_engineer`    | Security Engineer    | Security Engineer    | `Shield`       |
| 8   | `qa_playtester`        | QA & Playtester      | QA & Playtester      | `FlaskConical` |

> **Poznámka:** NEPoužívat: Planner, Designer, Builder, Lua, GUI, Documentation.

---

## 2. Mapování backend role → kanonická role

Backend posílá `role` pole, které může obsahovat různé varianty. Potřebujeme normalizační funkci:

```typescript
// src/constants/roles.ts (NOVÝ SOUBOR)
export const CANONICAL_ROLES = [
  {
    id: "creative_director",
    label: "Creative Director",
    role: "Creative Director",
    icon: "Cpu",
  },
  {
    id: "game_world_designer",
    label: "Game World Designer",
    role: "Game World Designer",
    icon: "Globe",
  },
  {
    id: "economy_designer",
    label: "Economy Designer",
    role: "Economy Designer",
    icon: "Coins",
  },
  {
    id: "narrative_designer",
    label: "Narrative Designer",
    role: "Narrative Designer",
    icon: "BookOpen",
  },
  {
    id: "luau_architect",
    label: "Luau Architect",
    role: "Luau Architect",
    icon: "Code2",
  },
  {
    id: "performance_engineer",
    label: "Performance Engineer",
    role: "Performance Engineer",
    icon: "Gauge",
  },
  {
    id: "security_engineer",
    label: "Security Engineer",
    role: "Security Engineer",
    icon: "Shield",
  },
  {
    id: "qa_playtester",
    label: "QA & Playtester",
    role: "QA & Playtester",
    icon: "FlaskConical",
  },
] as const;

export const ROLE_ICONS = {
  creative_director: Cpu,
  game_world_designer: Globe,
  economy_designer: Coins,
  narrative_designer: BookOpen,
  luau_architect: Code2,
  performance_engineer: Gauge,
  security_engineer: Shield,
  qa_playtester: FlaskConical,
} as const;

export type CanonicalRoleId = (typeof CANONICAL_ROLES)[number]["id"];

// Normalizace backend role na kanonickou roli
export function normalizeRole(backendRole: string): CanonicalRoleId {
  const role = backendRole.toLowerCase().replace(/[_\s-]+/g, "_");

  // Přímá shoda
  if (CANONICAL_ROLES.some((r) => r.id === role))
    return role as CanonicalRoleId;

  // Aliasy pro zpětnou kompatibilitu
  const aliases: Record<string, CanonicalRoleId> = {
    planner: "creative_director",
    "game architect": "creative_director",
    designer: "game_world_designer",
    "systems & economy": "economy_designer",
    economy: "economy_designer",
    narrative: "narrative_designer",
    builder: "game_world_designer",
    "world builder": "game_world_designer",
    lua: "luau_architect",
    "scripting engine": "luau_architect",
    luau: "luau_architect",
    gui: "narrative_designer",
    "interface designer": "narrative_designer",
    qa: "qa_playtester",
    "quality assurance": "qa_playtester",
    security: "security_engineer",
    "anti-exploit": "security_engineer",
    performance: "performance_engineer",
    documentation: "narrative_designer",
    "tech writer": "narrative_designer",
  };

  return aliases[role] || "creative_director";
}
```

---

## 3. DAG závislosti (skutečné pipeline pořadí)

Na základě skutečného backendového pipeline:

```
creative_director (root)
    │
    ├─► game_world_designer
    │       │
    │       ├─► economy_designer
    │       │       │
    │       │       └─► narrative_designer
    │       │
    │       └─► narrative_designer
    │
    ├─► luau_architect
    │       │
    │       ├─► performance_engineer
    │       │       │
    │       │       └─► security_engineer
    │       │
    │       └─► security_engineer
    │
    └─► qa_playtester (finální validace po všech)
```

> **Poznámka:** Diagram nesmí předstírat lineární pořadí – zobrazit skutečné DAG závislosti.

---

## 4. Změny podle souborů

### 4.1 `src/constants/roles.ts` (NOVÝ SOUBOR)

- Definice 8 kanonických rolí
- `normalizeRole()` funkce
- `ROLE_ICONS` mapování
- Export `CANONICAL_ROLES`, `normalizeRole`, `ROLE_ICONS`

### 4.2 `src/constants/index.ts` (UPRAVIT)

- Odebrat `AGENT_ICONS` (staré)
- Odebrat `AGENT_BLUEPRINT` (staré 9 rolí)
- Import a re-export z `roles.ts`

### 4.3 `src/components/agents/AgentCard.tsx` (UPRAVIT)

- Import `normalizeRole` a `ROLE_ICONS` z `roles.ts`
- Mapování: `raw.role → normalizeRole() → ROLE_ICONS[role]`
- Neznámá role → fallback `Bot`
- Zachovat skutečné jméno, popis, status z backendu
- Pro `progress === undefined`: **nezobrazovat 0 % ani "Not reported"** – jen prázdný progress bar / status badge
- Zachovat WebSocket aktualizace, refresh, statistiky

### 4.4 `src/routes/agents.tsx` (PŘEPRACOVAT)

**PipelineDiagram:**

- 8 kanonických rolí v DAG struktuře (nikoliv lineární)
- CSS-based diagram (flex + SVG/pseudo-elementy pro šipky)
- Zvýraznit existující agenty podle skutečných runtime statusů
- Diagram nesmí předstírat, že všechny uzly běží nebo že mají lineární pořadí
- Zobrazit DAG závislosti (viz sekce 3)

**AgentsPage:**

- Nahradit `PIPELINE_STAGES` 8 kanonickými rolemi
- AgentCard mapování přes `normalizeRole()`
- Zachovat statistiky, refresh, WebSocket aktualizace
- Zobrazit všechny 8 rolí (i ty, co backend nevrátil – s `status="unknown"`)

### 4.5 `src/components/agents/AgentCard.tsx` – Role ikony

```typescript
// Import z roles.ts
import { ROLE_ICONS, normalizeRole } from "@/constants/roles";

// V komponentě:
const canonicalRole = normalizeRole(agent.role);
const Icon = ROLE_ICONS[canonicalRole] ?? Bot;
```

### 4.6 `src/routes/settings.tsx` (PŘEPRACOVAT na 2 sloupce)

**Layout:** CSS Grid `grid-cols-1 lg:grid-cols-2 gap-6`

**LEVÝ SLOUPEC:**

- Profile (profil, avatar, jméno, email, plan)
- Appearance (dark mode switch)
- Notifications (3 přepínače: product, generation, marketing)

**PRAVÝ SLOUPEC:**

- Integrations (placeholder pro budoucí integrace)
- API Keys (placeholder – "Not configured", disabled)
- Billing (placeholder – "Billing provider not configured")

**Zachovat:** všechny existující backend kontrakty, ukládání, funkčnost
**Vynechat:** Delete account, Language, Density, Push/email rozšíření

---

## 5. Ikony pro nové role (Lucide)

```typescript
import {
  Cpu, // creative_director
  Globe, // game_world_designer
  Coins, // economy_designer
  BookOpen, // narrative_designer
  Code2, // luau_architect
  Gauge, // performance_engineer
  Shield, // security_engineer
  FlaskConical, // qa_playtester
  Bot, // fallback
} from "lucide-react";
```

---

## 6. Pořadí implementace

| Krok | Soubor                                | Popis                                                             |
| ---- | ------------------------------------- | ----------------------------------------------------------------- |
| 1    | `src/constants/roles.ts`              | Nový soubor – 8 rolí, ikony, normalizace                          |
| 2    | `src/constants/index.ts`              | Upravit exporty, odstranit staré `AGENT_ICONS`, `AGENT_BLUEPRINT` |
| 3    | `src/components/agents/AgentCard.tsx` | Normalizace rolí, nové ikony, zachovat `undefined` progress       |
| 4    | `src/routes/agents.tsx`               | PipelineDiagram (DAG), 8 rolí, AgentCard mapování                 |
| 5    | `src/routes/settings.tsx`             | 2-sloupcové rozložení, 3+3 sekce, zachovat funkcionalitu          |
| 6    | `src/constants/index.ts`              | Čistý re-export z `roles.ts`                                      |

---

## 7. Závislosti a rizika

| Riziko                                   | Mitigace                                             |
| ---------------------------------------- | ---------------------------------------------------- |
| Backend vrací jiné role než očekáváme    | `normalizeRole()` má fallback na `creative_director` |
| WebSocket aktualizace mohou přepsat role | AgentCard normalizuje při každém renderu             |
| DAG diagram může být složitý na mobile   | CSS Grid + scroll, nebo zjednodušený mobilní pohled  |
| Settings dva sloupce na mobile           | `grid-cols-1 lg:grid-cols-2` – na mobile pod sebou   |

---

## 6. Testovací scénáře

| Scénář                              | Očekávaný výsledek                                        |
| ----------------------------------- | --------------------------------------------------------- |
| Backend vrací `role: "Planner"`     | Zobrazí se jako "Creative Director" s `Cpu` ikonou        |
| Backend vrací `role: "QA"`          | Zobrazí se jako "QA & Playtester" s `FlaskConical` ikonou |
| Backend vrací `role: "UnknownRole"` | Fallback na "Creative Director" s `Bot` ikonou            |
| `progress === undefined`            | Žádný progress bar, jen status badge                      |
| `progress === 0`                    | Progress bar na 0%                                        |
| WebSocket update změní status       | AgentCard se překreslí se správnou ikonou/statusem        |
| Settings save Profile               | PUT na `/platform/users/:id` s name/email                 |
| Settings save Appearance            | PUT na `/platform/users/:id/preferences` s appearance     |
| Settings save Notifications         | PUT na `/platform/users/:id/preferences` s notifications  |
| Mobile viewport (375px)             | Settings sloupce pod sebou, agents diagram scrollovatelný |

---

## 8. Git stav před implementací

```
M src/components/agents/AgentCard.tsx
M src/components/chat/ChatPanel.tsx
M src/components/projects/ProjectCard.tsx
M src/components/ui/sheet.tsx
M src/components/workspace/WorkspaceModules.tsx
M src/components/workspace/WorkspaceStageCanvas.tsx
M src/components/workspace/WorkspaceWorkflowRail.tsx
M src/components/workspace/workspaceLogic.ts
M src/constants/index.ts
M src/layouts/AppLayout.tsx
M src/routeTree.gen.ts
M src/routes/agents.tsx
M src/routes/dashboard.tsx
M src/routes/projects.$projectId.tsx
M src/routes/projects.new.tsx
M src/routes/settings.tsx
M src/services/realtimeAgentMapping.ts
M tests/workspaceLogic.test.ts
```

---

## 9. Očekávané změněné soubory po implementaci

```
M src/constants/roles.ts          (NOVÝ)
M src/constants/index.ts
M src/components/agents/AgentCard.tsx
M src/routes/agents.tsx
M src/routes/settings.tsx
```

---

## 10. Schválení

Po schválení tohoto plánu zahajím implementaci krok za krokem.
