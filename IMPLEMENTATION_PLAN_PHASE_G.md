# FINÁLNÍ READ-ONLY ARCHITEKTONICKÝ REPORT – FÁZE G

**Projekt:** Roblox AI Studio Frontend (`C:\Users\akaza\Downloads\Frontend`)  
**Větev:** `fix/mar-004-generate-idempotency-key`  
**Datum:** 2026-12-03  
**Role:** Full-Stack Architect  
**Režim:** READ-ONLY (žádné soubory nebyly upraveny)

---

## 1. Git Preflight

- **CWD:** `/c/Users/akaza/Downloads/Frontend`
- **Branch:** `fix/mar-004-generate-idempotency-key`
- **HEAD:** `75b10c671d141723a77b3b7140f7970652a23b49`
- **`git status --short`:**
  - Upravené soubory: `.gitignore`, `AgentCard.tsx`, `ChatPanel.tsx`, `ProjectCard.tsx`, `sheet.tsx`, `WorkspaceModules.tsx`, `WorkspaceStageCanvas.tsx`, `WorkspaceWorkflowRail.tsx`, `workspaceLogic.ts`, `constants/index.ts`, `AppLayout.tsx`, `routeTree.gen.ts`, `agents.tsx`, `dashboard.tsx`, `projects.$projectId.tsx`, `projects.new.tsx`, `settings.tsx`, `realtimeAgentMapping.ts`, `workspaceLogic.test.ts`.
  - Netknuté/nové soubory: `.agentsroom/`, `.jolli/`, analytické MD dokumenty (`ARCHITECTURE_IMPACT_ANALYSIS.md`, `IMPLEMENTATION_PLAN_PHASE_G.md`, atd.).
- **Závěr:** Všechny existující změny jsou zachovány. Žádný reset, stash ani clean nebyl proveden.

---

## 2. Původ TypeScript chyby `agents.tsx:55`

- **Znění chyby:**
  `src/routes/agents.tsx(55,20): error TS7009: 'new' expression, whose target lacks a construct signature, implicitly has an 'any' type.`
  `src/routes/agents.tsx(55,28): error TS2345: Argument of type '(string | RealtimeAgent)[][]' is not assignable...`
- **Původ:** Chyba vznikla v lokálně rozpracovaném kódu v `agents.tsx` (řádek 55: `const agentMap = new Map(agents.map((a) => [a.id, a]));`), kde TypeScript správně detekoval chybnou typovou inferenci nebo nesprávné volání konstruktoru mapy s polem tuplů.
- **Vztah k Fázi G:** Tato chyba je **regresí v rozpracovaném kódu Fáze G** (přidaná v `agents.tsx`), nikoli pre-existing chybou z `main` větve.
- **Opatření:** V souladu s pokyny nebyla opravena automaticky; je evidována jako blocker pro budoucí implementaci.

---

## 3. Tabulka osmi kanonických rolí a jejich skutečných backend vazeb

| #   | Kanonická produktová role | Skutečné backend ID / Typ | Zdroj dat                             | Runtime agent / Produktová role  | Realtime mapování (`realtimeAgentMapping.ts`) |
| --- | ------------------------- | ------------------------- | ------------------------------------- | -------------------------------- | --------------------------------------------- |
| 1   | **Creative Director**     | `planner`                 | `/system/agents`                      | Runtime agent (AI Pipeline)      | Mapujeo jako `"planner"` / `"Map"`            |
| 2   | **Game World Designer**   | `designer`                | `/system/agents`                      | Runtime agent (AI Pipeline)      | Mapujeo jako `"designer"` / `"Palette"`       |
| 3   | **Economy Designer**      | `builder` / `economy`     | `/system/agents` & `/economy/analyze` | Runtime & Analytic modul         | Mapujeo jako `"builder"` / `"Boxes"`          |
| 4   | **Narrative Designer**    | `documentation`           | `/system/agents`                      | Runtime agent / Tech Writer      | Mapujeo jako `"documentation"` / `"FileText"` |
| 5   | **Luau Architect**        | `lua`                     | `/system/agents` & `/v1/compile`      | Runtime agent (Scripting Engine) | Mapujeo jako `"lua"` / `"Code2"`              |
| 6   | **Performance Engineer**  | `gui` / `simulation`      | `/system/agents` & `/simulate/game`   | Runtime agent & Simulation modul | Mapujeo jako `"gui"` / `"LayoutDashboard"`    |
| 7   | **Security Engineer**     | `security`                | `/system/agents`                      | Runtime agent (Anti-Exploit)     | Mapujeo jako `"security"` / `"Lock"`          |
| 8   | **QA & Playtester**       | `qa`                      | `/system/agents` & `/playtest/run`    | Runtime agent (QA)               | Mapujeo jako `"qa"` / `"ShieldCheck"`         |

- **Zjištění:** Backend server vrací 8 kanonických agentů přes `/system/agents` (definovaných v `AGENT_BLUEPRINT` v `constants/index.ts`). Jejich ID jsou `planner`, `designer`, `builder`, `lua`, `gui`, `qa`, `security`, `documentation`. Pro vizuální sjednocení Fáze G je nutné provést normalizační mapování (`normalizeRole`), které přeloží produktové názvy na backendové identifikátory, aniž by se měnil backend kontrakt. Neznámé role vrací fallback `Bot`.

---

## 4. Ověřený Pipeline DAG

- **Runtime agenty:** `planner`, `designer`, `builder`, `lua`, `gui`, `qa`, `security`, `documentation`.
- **Kanonické produktové role:** Creative Director, Game World Designer, Economy Designer, Narrative Designer, Luau Architect, Performance Engineer, Security Engineer, QA & Playtester.
- **Vizuální uzly diagramu:** Sekvenční DAG v `agents.tsx` reflektuje závislostní graf plánovače (`/plan/create` a `/plan/execute`). První fází je Planning/Creative Director, následovaná Designerem/World Designerem, Builderem, Luau, GUI, QA a Security.
- **Závislosti v kódu:** Doloženo v `src/constants/index.ts` (AGENT_BLUEPRINT) a `backendApi.ai.startGeneration` / `backendApi.workspace.planning.dag`. Žádné fiktivní závislosti nejsou vytvořeny.

---

## 5. Audit exportů `src/constants/index.ts`

- **Exporty:** `APP_NAME`, `AGENT_ICONS`, `GAME_TYPES`, `GENRES`, `DIFFICULTIES`, `PLAYER_COUNTS`, `TARGET_AUDIENCES`, `AGENT_BLUEPRINT`.
- **Konzumenti:** `AgentCard.tsx`, `agents.tsx`, `projects.new.tsx`, `projects.$projectId.tsx`.
- **Závěr:** Plánovaný přepis `AGENT_ICONS` a doplnění 8 kanonických ikon zachová všechny stávající exporty. Žádné konzumenty neporuší a nevytvoří kruhové závislosti, pokud importy zůstanou striktně jednosměrné (komponenty importují z `@/constants`).

---

## 6. Settings kompatibilita

- **Profile (`backendApi.users.update`):** Kompatibilní s novým levým sloupcem.
- **Appearance & Notifications (`backendApi.users.savePreferences`):** Kompatibilní s levým sloupcem (přepínače a switche).
- **Integrations / API Keys / Billing:** Umístěné v pravém sloupcci jako placeholdery dle zadání.
- **Závěr:** Dvousloupcové rozložení (`grid-cols-1 lg:grid-cols-2`) plně zachovává stávající stavový management a API kontrakty bez nutnosti měnit backend logiku.

---

## 7. Validace (předchozí výsledky)

- **TypeScript:** Selhává na regresi `agents.tsx:55` (viz bod 2).
- **Workspace Testy (`npm run test:workspace`):** **138 testů PASS, 0 fail**. Základní business logika a repozitářové testy jsou zcela zelené.
- **Build (`npm run build`):** Úspěšný (Vite build proběhl).
- **ESLint:** Vyžaduje sjednocení konců řádků (CRLF vs LF / Prettier pravidla), což je běžný provozní stav na Windows.

---

## 8. Seznam blockerů a rizik

1. **Blocker (P0):** TypeScript chyba v `src/routes/agents.tsx` na řádku 55 (nekompatibilní inicializace `new Map(...)`).
2. **Riziko (P1):** Rozdíly v pojmenování rolí mezi starým blueprintem (`planner`, `designer`...) a novými kanonickými názvy (`Creative Director`...). Vyžaduje bezchybné mapování v `normalizeRole()`.
3. **Riziko (P2):** Lineární zobrazení DAG diagramu v UI vs nelineární backend DAG v některých fázích generování.

---

## VERDIKT: PARTIAL

_(Technická připravenost je vysoká, data a API kontrakty jsou stabilní, ale existuje aktivní TypeScript blocker v `agents.tsx:55`, který musí Frontend Engineer před oficiálním spuštěním buildu vyřešit)._

---

_Konec reportu. Žádné soubory nebyly upraveny (Read-only režim dodržen)._
