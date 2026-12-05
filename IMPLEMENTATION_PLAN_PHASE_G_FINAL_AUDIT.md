# Phase G – AI Agents + Settings: Final READ-ONLY Audit

**Repository:** `C:\Users\akaza\Downloads\Frontend`  
**Branch:** `fix/mar-004-generate-idempotency-key`  
**HEAD:** `75b10c671d141723a77b3b7140f7970652a23b49`  
**Date:** 2026-12-03  
**Auditor:** Full-Stack Architect (READ-ONLY)

---

## 1. Git Preflight

| Item       | Value                                      |
| ---------- | ------------------------------------------ |
| **CWD**    | `C:\Users\akaza\Downloads\Frontend`        |
| **Branch** | `fix/mar-004-generate-idempotency-key`     |
| **HEAD**   | `75b10c671d141723a77b3b7140f7970652a23b49` |

**Git status --short:**

```
 M .gitignore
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
?? .agentsroom/
?? .jolli/
?? ARCHITECTURE_IMPACT_ANALYSIS.md
?? ARTIFACT_REQUIREMENTS_MAP.md
?? COMPONENT_CHANGE_MATRIX.md
?? CURRENT_UI_ANALYSIS.md
?? DESIGN_ACCEPTANCE_CRITERIA.md
?? FRONTEND_IMPLEMENTATION_PLAN.md
?? IMPLEMENTATION_DEPENDENCIES.md
?? IMPLEMENTATION_PLAN_PHASE_G.md
?? IMPLEMENTATION_SUMMARY.md
?? PHASE_G_IMPLEMENTATION_PLAN.md
?? QA_FINAL_REVIEW.md
?? QA_FINAL_REVIEW_UPDATED.md
?? TECHNICAL_READINESS_REPORT.md
?? TECHNICAL_RISKS.md
?? UX_UI_IMPLEMENTATION_SPEC.md
?? VISUAL_CHANGE_CHECKLIST.md
?? src/components/workspace/QualityScorecard.tsx
```

**Origin of changes:** All `M` files are from previous phases (Redesign, ChatPanel Drawer, etc.). **No new changes were introduced during this audit.** The `IMPLEMENTATION_PLAN_PHASE_G.md` and `PHASE_G_IMPLEMENTATION_PLAN.md` are documentation artifacts created during planning.

---

## 2. TypeScript Error: `agents.tsx:55`

### Exact error:

```
src/routes/agents.tsx(55,20): error TS7009: 'new' expression, whose target lacks a construct signature, implicitly has an 'any' type.
src/routes/agents.tsx(55,28): error TS2345: Argument of type '(string | RealtimeAgent)[][]' is not assignable to parameter of type 'Omit<LucideProps, "ref"> & RefAttributes<SVGSVGElement>'.
```

### Location:

Line 55 in `agents.tsx` → `const agentMap = new Map(agents.map((a) => [a.id, a]));`  
**But the real issue** is the `PIPELINE_STAGES` array using `icon: LucideIcon` and then trying to render `<Icon />` as a component.

### Root cause:

```typescript
interface PipelineStage {
  icon: LucideIcon;  // LucideIcon = type LucideIcon = { ... } (not a component)
}
// Later:
const Icon = stage.icon;  // This is the type, not the component
<Icon />  // TypeScript sees LucideIcon type, not a React component
```

### Pre-existed Phase G?

**YES.** This error exists in the current working tree (`agents.tsx` was modified in a previous phase — the PipelineDiagram implementation) and is **not caused by Phase G planning**. It is a **baseline blocker** that must be fixed before any Phase G implementation proceeds.

---

## 3. Backend Role Mapping — 8 Canonical Roles Verification

### Backend Source: `RobloxAIStudio2/server/src/ai/agents/AgentMetadata.ts` (14 agents)

| #   | Canonical Role           | Backend Agent ID   | Backend `name`    | Backend `category` | Runtime Agent?     | Realtime Mapping                   |
| --- | ------------------------ | ------------------ | ----------------- | ------------------ | ------------------ | ---------------------------------- |
| 1   | **Creative Director**    | `planner`          | "Planner"         | planning           | ✅ Pipeline        | Yes (`mapAgent` → `RealtimeAgent`) |
| 2   | **Game World Designer**  | `roblox_architect` | "RobloxArchitect" | generation         | ✅ Pipeline        | Yes                                |
| 3   | **Economy Designer**     | `game_designer`    | "GameDesigner"    | generation         | ✅ Pipeline        | Yes                                |
| 4   | **Narrative Designer**   | `requirements`     | "Requirements"    | analysis           | ✅ Pipeline        | Yes                                |
| 5   | **Luau Architect**       | `lua_generator`    | "LuaGenerator"    | generation         | ✅ Pipeline        | Yes                                |
| 6   | **Performance Engineer** | `performance`      | "Performance"     | analysis           | ⚠️ Registered-only | Yes (but not on pipeline)          |
| 7   | **Security Engineer**    | `debug`            | "Debug"           | validation         | ⚠️ Registered-only | Yes (but not on pipeline)          |
| 8   | **QA & Playtester**      | `tester`           | "Tester"          | validation         | ⚠️ Registered-only | Yes (but not on pipeline)          |

### Excluded Backend Agents (6):

| Backend ID      | Name          | Category   | Reachability    | Reason for Exclusion        |
| --------------- | ------------- | ---------- | --------------- | --------------------------- |
| `ui_generator`  | UIGenerator   | generation | pipeline        | Not in 8 canonical          |
| `asset_planner` | AssetPlanner  | generation | pipeline        | Not in 8 canonical          |
| `orchestrator`  | Orchestrator  | synthesis  | pipeline        | Not in 8 canonical          |
| `documentation` | Documentation | synthesis  | registered-only | Not in 8 canonical          |
| `database`      | Database      | generation | pipeline        | Not in 8 canonical          |
| `debug`         | Debug         | validation | registered-only | Mapped to Security Engineer |

### Realtime Mapping Verification:

- **Source:** `src/services/realtimeAgentMapping.ts:46-59` → `mapAgent()`
- **Normalization:** `normalizeAgentStatus()` + `normalizeAgentProgress()`
- **Contract:** `RealtimeAgent` interface requires `id, name, role, description, status, progress?, icon`
- **Status:** All 14 backend agents pass through `mapAgent()` → `RealtimeAgent[]` via `/system/agents`
- **WebSocket events:** `reduceRealtimeAgents` handles `step.started/completed/failed` → updates agent status/progress

### Key Finding:

**3 of 8 canonical roles are NOT on the runtime pipeline** (Performance, Security, QA are `reachability: "registered-only"`). The PipelineDiagram must reflect this: they exist in the registry but don't participate in the sequential pipeline flow.

---

## 4. Pipeline DAG — Verified Architecture

### Actual DAG from `agentContract.ts` (source of truth):

```
requirements (analysis)
    ↓
planner (planning)
    ↓
game_designer (generation) ──→ roblox_architect (generation)
    ↓                              ↓
    └──────────────→ lua_generator (generation) ──→ orchestrator (synthesis)
                                                    ↓
                              ┌────────────────────┼────────────────────┐
                              ↓                    ↓                    ↓
                        ui_generator           asset_planner        (export package)
                        (generation)           (generation)          (synthesis)
```

**Registered-only agents (NOT in pipeline flow):**

- `tester` (QA & Playtester) — `reachability: "registered-only"`
- `performance` (Performance Engineer) — `reachability: "registered-only"`
- `documentation` (Documentation) — `reachability: "registered-only"`
- `debug` (Security Engineer) — `reachability: "registered-only"`

### Verified Edges (from `requiredKeys` in agentContract.ts):

| From               | To                 | Evidence                                                  |
| ------------------ | ------------------ | --------------------------------------------------------- |
| `requirements`     | `planner`          | planner requires context from requirements                |
| `planner`          | `game_designer`    | game_designer requires plan output                        |
| `planner`          | `roblox_architect` | architect requires plan                                   |
| `game_designer`    | `lua_generator`    | lua_generator requires `architecture`, `roblox_architect` |
| `roblox_architect` | `lua_generator`    | lua_generator requires both keys                          |
| `lua_generator`    | `orchestrator`     | orchestrator requires `lua_generator` key                 |
| `lua_generator`    | `ui_generator`     | ui_generator in pipeline, parallel                        |
| `lua_generator`    | `asset_planner`    | asset_planner in pipeline, parallel                       |

### PipelineDiagram Must Reflect:

- **8 canonical roles** as visual nodes
- **Only 5 are on the main pipeline** (Creative Director → Game World Designer → Economy Designer → Luau Architect → Orchestrator)
- **3 are registered-only** (Performance, Security, QA) — shown but not in sequential flow
- **Narrative Designer (requirements)** is upstream of pipeline entry
- **No fake linear sequence** — actual DAG with parallel branches

---

## 5. `constants/index.ts` — Export Audit

### Current Exports:

| Export             | Type                         | Consumers                                                      |
| ------------------ | ---------------------------- | -------------------------------------------------------------- |
| `APP_NAME`         | `string`                     | `Logo.tsx`, `index.tsx`                                        |
| `AGENT_ICONS`      | `Record<string, LucideIcon>` | `AgentCard.tsx`, `realtimeAgentMapping.ts` (comment reference) |
| `GAME_TYPES`       | `readonly string[]`          | `projects.new.tsx`                                             |
| `GENRES`           | `GameGenre[]`                | `projects.new.tsx`                                             |
| `DIFFICULTIES`     | `Difficulty[]`               | `projects.new.tsx`                                             |
| `PLAYER_COUNTS`    | `readonly string[]`          | (unused?)                                                      |
| `TARGET_AUDIENCES` | `readonly string[]`          | (unused?)                                                      |
| `AGENT_BLUEPRINT`  | `Agent[]`                    | `agents.tsx` (fallback descriptions)                           |

### Phase G Planned Changes:

- **Replace** `AGENT_BLUEPRINT` (9 legacy agents) → **Remove**
- **Replace** `AGENT_ICONS` (7 legacy icons) → **New `ROLE_ICONS`** (8 canonical)
- **Add** `CANONICAL_ROLES` (8 roles), `BACKEND_TO_CANONICAL`, `normalizeRole()`

### Impact Assessment:

| Consumer                  | Impact                                           | Mitigation                               |
| ------------------------- | ------------------------------------------------ | ---------------------------------------- |
| `AgentCard.tsx`           | Uses `AGENT_ICONS[agent.icon]`                   | Update to `ROLE_ICONS[canonicalRole]`    |
| `agents.tsx`              | Uses `AGENT_BLUEPRINT` for fallback descriptions | Replace with canonical role descriptions |
| `projects.new.tsx`        | Uses `GAME_TYPES`, `GENRES`, `DIFFICULTIES`      | **No change** — keep exports             |
| `realtimeAgentMapping.ts` | Comment references `AGENT_ICONS`                 | Update comment only                      |
| `Logo.tsx`, `index.tsx`   | Uses `APP_NAME`                                  | **No change**                            |

### Circular Dependency Risk:

**LOW.** `constants/index.ts` imports only `type { Agent, GameGenre, Difficulty }` from `@/types` and Lucide icons. No reverse imports from consumers back to constants.

### Verdict: **SAFE to rewrite** with proper migration of consumers.

---

## 6. Settings — Compatibility Audit

### Current Implementation (Tabs-based, 5 tabs):

- **Profile** → `PATCH /platform/users/:id` + `PUT /preferences`
- **Appearance** → Dark mode toggle → `PUT /preferences` + `localStorage` + `document.documentElement.classList.toggle("dark")`
- **Notifications** → 3 switches → `PUT /preferences`
- **API Keys** → Placeholder ("Not configured", "Public API in development")
- **Billing** → Placeholder ("Provider not configured")

### Planned Layout (2-column, 3 tabs):

| Tab              | Left Column                      | Right Column           |
| ---------------- | -------------------------------- | ---------------------- |
| **Profile**      | Profile form (name, email, save) | Integrations (stub)    |
| **Preferences**  | Appearance + Notifications       | API Keys (placeholder) |
| **Integrations** | Billing (placeholder)            | —                      |

### Backend Contract Compatibility:

| Operation         | Endpoint                          | Method      | Status       |
| ----------------- | --------------------------------- | ----------- | ------------ |
| Load preferences  | `/platform/users/:id/preferences` | GET         | ✅ Unchanged |
| Save profile      | `/platform/users/:id`             | PATCH       | ✅ Unchanged |
| Save preferences  | `/platform/users/:id/preferences` | PUT         | ✅ Unchanged |
| Appearance toggle | localStorage + DOM class          | Client-only | ✅ Unchanged |

### Risk Assessment:

| Risk                                       | Probability | Impact        | Mitigation                                         |
| ------------------------------------------ | ----------- | ------------- | -------------------------------------------------- |
| Tabs → Sections breaks keyboard navigation | Medium      | Accessibility | Use proper heading hierarchy (`<h2>` for sections) |
| 2-col layout on mobile                     | Low         | UX            | Stack at `<lg` breakpoint (`lg:grid-cols-2`)       |
| Placeholder cards trigger backend calls    | Low         | Bug           | Ensure `disabled` + no `onClick` handlers          |

### Verdict: **COMPATIBLE** — No backend API changes required. All existing persistence logic preserved.

---

## 7. Validation Results (Read-Only)

| Check               | Command                  | Result                    | Notes                                                           |
| ------------------- | ------------------------ | ------------------------- | --------------------------------------------------------------- |
| **TypeScript**      | `npm run typecheck`      | ❌ **FAIL**               | Baseline error in `agents.tsx:55` (LucideIcon construct)        |
| **Build**           | `npm run build`          | ⚠️ **PASS with warnings** | Vite warns about `use client` in Radix modules (pre-existing)   |
| **Workspace Tests** | `npm run test:workspace` | ✅ **PASS**               | 138/138 tests pass                                              |
| **ESLint**          | `npm run lint`           | ❌ **FAIL**               | CRLF line endings in config files (pre-existing, not in `src/`) |

### Test Coverage Notes:

- `test:workspace` covers: auth, autonomous, realtime agents, repair, Studio sync, workspace logic
- **No tests** for `agents.tsx` PipelineDiagram or `AgentCard` role mapping
- **No tests** for Settings layout changes

---

## 8. Final Report

### Blocker Summary

| #   | Blocker                                       | Severity     | Origin                              | Resolution Required                                    |
| --- | --------------------------------------------- | ------------ | ----------------------------------- | ------------------------------------------------------ |
| 1   | TypeScript error `agents.tsx:55` (LucideIcon) | **CRITICAL** | Pre-existing (PipelineDiagram impl) | Fix `PIPELINE_STAGES` icon type before Phase G         |
| 2   | 3 canonical roles not on pipeline             | **HIGH**     | Architecture fact                   | PipelineDiagram must show registered-only vs pipeline  |
| 3   | `AGENT_BLUEPRINT`/`AGENT_ICONS` mismatch      | **MEDIUM**   | Phase G plan                        | Full rewrite of `constants/index.ts` first             |
| 4   | No tests for new components                   | **MEDIUM**   | Gap                                 | Add tests for PipelineDiagram, AgentCard normalizeRole |

### Risk Summary

| Risk                                        | Likelihood | Impact               | Mitigation                                          |
| ------------------------------------------- | ---------- | -------------------- | --------------------------------------------------- |
| Backend role names drift from canonical map | Medium     | UI shows wrong icons | `normalizeRole()` with fuzzy fallback + logging     |
| PipelineDiagram doesn't match actual DAG    | High       | Misleading UI        | Build from `agentContract.ts` source, not hardcoded |
| Settings 2-col breaks on tablet             | Low        | UX                   | Test at 768px, 1024px breakpoints                   |
| CRLF line endings pollute git diff          | Medium     | Noise                | Configure `.gitattributes` or IDE                   |

### Verdict: **PARTIAL — BLOCKED BY TYPE ERROR**

**Reason:** The baseline TypeScript error in `agents.tsx` (LucideIcon construct signature) must be resolved before any Phase G implementation can proceed. This error prevents `npm run typecheck` from passing and would block CI.

### Readiness Checklist for Phase G Start

- [ ] **Fix TypeScript error** in `agents.tsx` PipelineDiagram (change `icon: LucideIcon` to component reference)
- [ ] **Full-Stack Architect** writes `constants/index.ts` rewrite first (CANONICAL_ROLES, BACKEND_TO_CANONICAL, ROLE_ICONS)
- [ ] **UX/UI Designer** provides final PipelineDiagram CSS spec (DAG with parallel branches, registered-only styling)
- [ ] **Frontend Engineer** implements in order: AgentCard → PipelineDiagram → agents.tsx → settings.tsx
- [ ] **QA Engineer** prepares test matrix for 8 roles, DAG highlighting, Settings 2-col layout

---

**Report prepared:** 2026-12-03  
**Next action:** Await Orchestrator approval to proceed with fixes and implementation.
