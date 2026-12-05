# UI → API → Service → Persistence → Event → UI consumer — end-to-end mapa

Cílem je zjistit, která okna skutečně předávají data mezi sebou a která jsou jen vizuálně
oddělená. Každý řádek popisuje jeden datový tok. Stav:
**funguje** — data putují z UI do backendu a zpět bez mocků;
**částečně** — tok existuje, ale končí dříve, než by měl, nebo se nezobrazuje na cíli;
**vizuální** — UI ukazuje něco, co není napojeno na skutečný backend stav.

---

## 1. Fáze A — Co funguje

### A.1 Create Project → Game Concept → Generation

- UI: `projects.new.tsx` (`createProject` + `setRun(pending_start)`).
- API: `backendApi.projects.create`, `backendApi.ai.startGeneration` (s `Idempotency-Key`).
- Persistence: backend zapisuje `Project` + `GenerationRecord`.
- Event: socket room `project:<id>`, `pipeline.started`.
- UI consumer: `useProjectRealtime` → `WorkspaceRunSummary` + `WorkspaceAgentPipeline`.
- Stav: **funguje** (podle `FRONTEND_BACKEND_INTEGRATION_STATUS.md`).

### A.2 Game Concept / Map & Environment windows

- UI: `GameCreationWindows.tsx` (`GameConceptWindow` + `MapEnvironmentWindow`), `designSaveQueue`.
- API: `backendApi.projects.update` (`PUT /api/projects/:id`).
- Persistence: backend (PR #312, `gameConcept` + `mapEnvironment` pole).
- UI consumer: po save se projekt v `ProjectsContext` osvěží; `summarizeBrief` počítá filled/missing.
- Stav: **funguje** — ale jen pokud backend běží na verzí s PR #312. Na starší backend
  `gameConcept`/`mapEnvironment` neexistují a okna se po reloadu otevřou prázdná (viz
  §C.2 níže).

### A.3 AI Co-pilot

- UI: `ChatPanel.tsx` (chat) + `CopilotPanel.tsx` (chat|terminal) + `TerminalPanel.tsx`.
- API: `backendApi.ai.chat`, `backendApi.workspace.chat.history/conversation/saveMessage`.
- Persistence: backend `/api/chat/*` (konverzace + zprávy).
- UI consumer: `chatProjectCoordination.ts` (reconciliation + mutation guard), `CopilotPanel`
  přepíná chat↔terminal bez ztráty stavu.
- Stav: **funguje** — chat je napojen na backend. Terminal je lazy a oddělený od chatu.

### A.4 Generation pipeline (Build fáze)

- UI: `WorkspaceRunSummary` + `WorkspaceAgentPipeline`.
- API: `backendApi.ai.startGeneration`, `generationStatus` (3s poll).
- Event: `pipeline.started/completed/failed`, `step.started/completed/failed`,
  `generation.started/completed/failed` — všechny přes `useProjectRealtime`.
- Persistence: `GenerationRecord` (history) + `WorkspaceManifest.executions`.
- UI consumer: `WorkspaceContext.runs` (page-level) + `useProjectRealtime` (realtime).
- Stav: **funguje** — pipeline se zobrazuje live.

### A.5 Validate tools

- UI: `WorkspaceModules` (`controller`, `simulation`, `economy`, `world`, `quality`).
- API: `backendApi.workspace.controller.*`, `simulation`, `economy`, `world`, `playtest`,
  `evaluation`.
- Stav: **funguje** — moduly volají backend API; výsledek se zobrazuje v
  `WorkspaceModuleResult` (JSON + highlights).

### A.6 Export / Integrate

- UI: `WorkspaceStageCanvas` (export stage) + `WorkspaceRepairPanel`.
- API: `backendApi.projects.export`, `studio.status/sync`, `repair.*`.
- Persistence: `WorkspaceManifest` (export boundary).
- UI consumer: delivery checklist (3 body), Studio bridge status, repair panel.
- Stav: **funguje** — ale Studio verification vyžaduje živý plugin (viz §C.3).

### A.7 Operate

- UI: `WorkspaceStageCanvas` (operate stage) — generation history + settings.
- API: `backendApi.projects.history`, `users.update`, `users.savePreferences`.
- Stav: **funguje**.

---

## 2. Fáze B — Kde se data ztrácejí (částečně propojené toky)

### B.1 Co-pilot → Define inputs (NÁVRHY)

- Stav: **nepropojeno.** Co-pilot (`ChatPanel`) vrací text. Žádný mechanismus
  nečte návrhy ze chatu a nezapíná je do `GameConceptWindow`/`MapEnvironmentWindow`.
- Tikit říká: „Implementuj schvalování návrhů" — chybí UI pro „Schválit návrh
  → uložit do briefu".

### B.2 Game Concept → Planning (plánovač)

- Stav: **částečné.** `backendApi.workspace.planning.createAndExecute(project)`
  posílá `projectIntent(project)` (jen `name + genre + gameType + description`).
  `gameConcept` a `mapEnvironment` **není** předáno plánovači.
- Důsledek: plánovač neví nic o `vision`, `gameplayLoop`, `coreMechanics`,
  `playerExperience`, `worldTheme`, `environmentType`, atd.

### B.3 Planning → Orchestrator (Orchestration)

- Stav: **funguje** v `backendApi.workspace.planning.createAndExecute`
  (`/plan/create` + `/plan/execute`). Ale UI (`WorkspaceModules` planning card)
  nemá vlastní „Orchestrator" panel — `AutonomousSessionPanel` je samostatná.
- Tikit říká: „Zajisti skutečné spouštění agentů" — orchestrator existuje na
  backendu, ale UI ho zobrazuje jen jako „Planning & Autonomous Generation" card.

### B.4 Orchestrator → Soubory (Workspace outputs)

- Stav: **částečné.** `AutonomousSessionPanel` ukazuje phase + checkpoints +
  cost, ale neukazuje **soubory**, které orchestrátor vygeneroval. `WorkspaceModules`
  nemá žádný „Output Explorer" — jen JSON v `WorkspaceModuleResult`.
- Tikit říká: „Zobraz skutečné výstupy" — chybí souborový prohlížeč
  (manifest + artefakty).

### B.5 Playtest → Zpětná vazba → Orchestrator

- Stav: **nepropojeno.** `backendApi.workspace.playtest(project)` vrací JSON
  (simulation + feedback). Žádný mechanismus nepřenese feedback z playtestu
  zpět do orchestrátora jako „re-run plan". Playtest page
  (`projects_.$projectId.playtest.tsx`) ukazuje log, ale tlačítko „Run
  simulation" volá `backendApi.workspace.simulation` (jiné endpoint než
  `playtest/run`).

### B.6 Validace → Export

- Stav: **funguje** v `WorkspaceModules` (`controller.validate`), ale výsledek
  se neukazuje v export fázi. Export ukazuje jen `WorkspaceManifest` +
  Studio status. Chybí propojení „validace prošlo → povol export".

---

## 3. Fáze C — Vizuální spojení (bez datového toku)

### C.1 `EXPLORER` v playtest page

- Stav: **vizuální.** `EXPLORER` konstanta (`projects_.$projectId.playtest.tsx`)
  je statická — nečte se z generovaného manifestu. Popis: „Static outline —
  not read from the generated package."

### C.2 `gameConcept`/`mapEnvironment` na starém backendu

- Stav: **vizuální (na starém backendu).** Na backendu bez PR #312 se pole
  neukládají a okna se po reloadu otevřou prázdná. Frontend se choval dle
  specu („backend zůstává autoritou").

### C.3 Studio verification

- Stav: **funguje, ale vyžaduje živý plugin.** `WorkspaceStageCanvas`
  (export stage) zobrazuje delivery checklist. „Verified in Studio" vyžaduje
  `studio.verificationStatus === "verified"` — to se stane jen pokud Roblox
  Studio plugin posílá receipt. Na lokalitě bez pluginu zůstává `idle`.

### C.4 `WorkspaceDevDock`

- Stav: **funguje.** Logy z `useProjectRealtime.logs`. Ale jen v
  `WorkspaceStageCanvas` — ne v playtest page.

---

## 4. Fáze D — Checkpointy

### D.1 `AutonomousSessionPanel` checkpointy

- Stav: **funguje.** `backendApi.workspace.autonomous.latest` vrací
  `AutonomousSession` s `checkpoints[]`. Panel zobrazuje `checkpoints.slice(-6)`.
- Chybí: checkpointy v `WorkspaceModules` (planning card) — jsou oddělené.

---

## 5. Shrnutí — co tikit vyžaduje a co chybí

| Fáze tikitu              | Stav               | Co chybí                                           |
| ------------------------ | ------------------ | -------------------------------------------------- |
| A – Mapování             | **Tento dokument** | —                                                  |
| B – Co-pilot             | Částečné           | Schvalování návrhů z chatu do briefu               |
| C – Planning & agenti    | Částečné           | `gameConcept` → planning (datový tok)              |
| D – Workspace & Playtest | Částečné           | Output Explorer (soubory), Playtest → Orchestrator |
| E – Validation → Export  | Funguje            | Validace → Export (povolení)                       |

Dokument je vstup pro fáze B–E. Nebojí se žádných mock dat — všechny zmíněné
endpointy jsou skutečné backend API.

---

_Analýza: 2026-12-04 · Frontend agent_
