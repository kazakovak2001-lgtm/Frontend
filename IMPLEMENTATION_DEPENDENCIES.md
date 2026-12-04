# IMPLEMENTATION_DEPENDENCIES.md

## Závislosti implementace - Roblox AI Studio Frontend Redesign

**Analyzováno**: 2026-12-03  
**Cíl**: Mapování závislostí mezi úlohami pro optimalizované plánování

---

## Závislostní graf

```
GLOBAL LAYOUT (Fáze 1)
├── AppLayout.tsx (60px sidebar)
│   └── Závisí na: žádné
│
└── projects.$projectId.tsx (3-sloupcový layout)
    └── Závisí na: AppLayout.tsx, WorkspaceWorkflowRail.tsx

WORKFLOW STEPPER (Fáze 1-2)
├── WorkspaceWorkflowRail.tsx (4-stage)
│   └── Závisí na: projects.$projectId.tsx stage logice
│   └── Musí syncovat s: workspaceLogic.ts stage mapping
│
├── Stage mapping funkce
│   └── Závisí na: Backend stage hodnoty
│
└── Status badge logika
    └── Závisí na: stageStatuses objektu

CHAT PANEL (Fáže 1)
├── ChatPanel.tsx (trvale viditelný)
│   └── Závisí na: novém 3-sloupcovém layoutu
│   └── Nutné přehrnout z WorkspaceStageCanvas
│
└── Realtime binding
    └── Závisí na: useProjectRealtime hooku

DASHBOARD (Fáze 2)
├── dashboard.tsx (StudioCapabilities removed)
│   └── Závisí na: žádné
│
└── QuickStart komponenta (nová)
    └── Závisí na: Button, Card komponentách

PROJECT CARD (Fáže 3)
├── ProjectCard.tsx (coverUrl)
│   └── Závisí na: Project typu coverUrl
│   └── Nutný fallback pro undefined
│
└── Card komponenta
    └── Závisí na: ui/card.tsx

NEW PROJECT (Fáže 3)
├── projects.new.tsx (prompt-first)
│   └── Závisí na: Genre pill group komponentě (nová)
│   └── Závisí na: GAME_TYPES, GENRES constants
│
└── Form komponenty (Input, Textarea, Select)
    └── Závisí na: ui komponentách

QUALITY SCORECARD (Fáže 4 - nová komponenta)
├── QualityScorecard.tsx
│   └── Závisí na: WorkspaceModuleResult.tsx summarize funkci
│   └── Závisí na: backend quality data formátu
│
└── WorkspaceStageCanvas.tsx
    └── Závisí na: QualityScorecard.tsx
    └── Nahrazuje: WorkspaceModuleResult.tsx v validate fázi

STUDIO CHECKLIST (Fáže 4)
├── WorkspaceRepairPanel.tsx
│   └── Závisí na: backendApi.workspace.repair endpointy
│
└── Studio bridge komponenty
    └── Závisí na: workspaceStudioStatus.ts

PLAYTEST (Fáže 5 - NOVÉ)
├── projects.$projectId.playtest.tsx (nový route)
│   └── Závisí na: backendApi.ai.playtest endpoint
│   └── Závisí na: router config
│
├── PlaytestViewport.tsx (nová)
│   └── Závisí na: 3D knihovně (např. Three.js)
│   └── Nutná licensing kontrola
│
├── LuauEditor.tsx (nová)
│   └── Závisí na: Monaco editor@~0.47
│   └── Závisí na: Luau syntax highlighting
│
├── ExplorerPanel.tsx (nová)
│   └── Závisí na: backend project structure endpointech
│
└── OutputConsole.tsx (nová)
    └── Závisí na: realtime websocket spojení
```

---

## Komponentní závislosti mapa

### Kritická komponenta: WorkspaceWorkflowRail.tsx

**Přímé závislosti**:

- `src/components/ui/button.tsx` - Button komponenta
- `src/components/ui/badge.tsx` - Stage status badge
- `src/lib/utils.ts` - cn() funkce pro třídy

**Vnitřní závislosti**:

- `workspaceLogic.ts` - STAGES konstanta, WorkspaceStage typ

**Vliv na jiné komponenty**:

- `projects.$projectId.tsx` - stageStatuses mapování
- `WorkspaceStageCanvas.tsx` - aktivní stage

---

### Kritická komponenta: AppLayout.tsx

**Přímé závislosti**:

- Všechny UI komponenty z `src/components/ui/*`
- `Logo.tsx`, `StatusBadge.tsx`, `EmptyState.tsx`
- `useAuth.ts` hook
- `useProjects.ts` hook

**Vnitřní závislosti**:

- Žádné (je kořenová komponenta)

**Vliv na ostatní**:

- Všechny stránky používající AppLayout

---

## Typové závislosti

### Project typ

**Soubor**: `src/types/index.ts`

```typescript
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
  coverUrl?: string; // ARTIFACT 8 vyžaduje
}
```

**Komponenty používající Project**:

- ProjectCard.tsx
- ChatPanel.tsx
- WorkspaceModules.tsx (všechny backend volání)
- WorkspaceStageCanvas.tsx
- WorkspaceRepairPanel.tsx

---

## API endpointy a jejich spotřeba

| Endpoint               | Použití         | Komponenta             | Caching?             |
| ---------------------- | --------------- | ---------------------- | -------------------- |
| `/projects`            | Seznam projektů | ProjectsContext        | Yes (TanStack Query) |
| `/projects/:id`        | Detail projektu | ProjectCard, Workspace | Yes                  |
| `/projects/export`     | Manifest        | WorkspaceStageCanvas   | Volitelně            |
| `/studio/sync/project` | Snapshot        | Playtest (nové)        | Ne                   |
| `/playtest/run`        | Spieltest       | Playtest (nové)        | Ne                   |
| `/ai/chat`             | Chat            | ChatPanel              | Ne                   |
| `/system/agents`       | Agent registry  | WorkspaceModules       | Yes                  |
| `/analytics/*`         | Dashboard       | Dashboard              | Volitelně            |
| `/repair/*`            | Studio sync     | WorkspaceRepairPanel   | No                   |

---

## Husky (husky) závislosti

### Pro lint/formátování:

- `eslint` - konfigurace v package.json
- `prettier` - formátování
- `typescript` - type checking

### Pro build:

- `vite` - bundler
- `@tanstack/react-router` - routing
- `@tanstack/react-query` - data fetching

### Pro testy:

- `vitest` - unit testy
- `@testing-library/react` - komponentní testy

---

## Nároky na externální knihovny

### Již integrované:

| Knihovna               | Verze  | Použití          |
| ---------------------- | ------ | ---------------- |
| lucide-react           | ~0.324 | Ikony            |
| sonner                 | ~1.2   | Toast notifikace |
| @tanstack/react-router | ~1.0   | Routing          |
| @tanstack/react-query  | ~5.0   | Data fetching    |
| clsx                   | ~2.1   | Třídy klasování  |

### Potenciálně potřebné pro Playtest:

| Knihovna             | Verze  | Použití     | Riziko      |
| -------------------- | ------ | ----------- | ----------- |
| three                | ~0.160 | 3D viewport | Bundle size |
| @monaco-editor/react | ~4.6   | Luau editor | Licensing   |
| @fontsource/monaco   | ~4.4   | Font        | Bundle      |

---

## Backend contract dependencies

### Reality Check - API Contracty

**endpoint**: `GET /projects`

- Očekává: `[{id, name, description, gameType, genre, ...}]`
- Frontend používá: `toFrontendProject()` pro transformaci

**endpoint**: `POST /projects`

- Očekává: `{name, type, genre, description, difficulty, players, targetAudience}`
- Frontend posílá: `gameType` jako `type` (BUG POTENTIAL)

**endpoint**: `POST /projects/:id/generate`

- Očekává: `{userId?}` s `Idempotency-Key` header
- Frontend posílá: `userId` volitelně

---

## Deployment dependencies

### Git hooks (pokud použity)

- `pre-commit` - ESLint + Prettier
- `pre-push` - Typ check

### CI/CD pipeline

- Build příkaz: `npm run build`
- Test příkaz: `npm run test`
- Lint příkaz: `npm run lint`

---

## Priority implementačního order (dle závislostí)

### Fáze 0: Přípravné práce (může běžet paralelně)

1. **AppLayout.tsx** - 60px sidebar
2. **ProjectsContext.tsx** - ověření coverUrl podpory
3. **Constants** - ověření žánrů

### Fáze 1: Layout změny (sledované závislosti)

1. AppLayout.tsx (60px sidebar)
2. projects.$projectId.tsx (3-sloupcový layout)
3. WorkspaceWorkflowRail.tsx (stage mapping preparation)

### Fáze 2: Workflow komponenty

1. Stage mapping funkce
2. ChatPanel.tsx (přehrnout do layoutu)
3. WorkspaceStageCanvas.tsx (upravit pro nový layout)

### Fáze 3: Dashboard/Projecty

1. dashboard.tsx (StudioCapabilities removal)
2. ProjectCard.tsx (coverUrl)
3. projects.new.tsx (prompt-first)

### Fáze 4: Quality Scorecard

1. QualityScorecard.tsx (nová)
2. WorkspaceModules.tsx (validace stage)
3. WorkspaceStageCanvas.tsx (náhrada JSON)

### Fáže 5: Playtest (nezávislé)

1. Playtest komponenty (paralelně)
2. Route registrace
3. Integration testy

---

## Blocking dependencies (co zastaví pokračování)

| Dependence             | Blocking? | Důvod                    | Řešení               |
| ---------------------- | --------- | ------------------------ | -------------------- |
| Backend stage hodnoty  | ANO       | Stage změny mohou selhat | Stage mapping funkce |
| Cover URL kvalita      | NE        | Fallback existuje        | Gradient fallback    |
| 3D knihovna            | NE        | Volitelná pro MVP        | Placeholder + TODO   |
| StudioCapabilities API | NE        | Jen UI komponenta        | Odstranění UI        |

---

## Monitoring po nasazení

### Key metrics to watch:

1. **Console errors** - zejména stage-related
2. **Layout shift** - Core Web Vitals
3. **API response times** - především /projects/:id/export
4. **User feedback** - ztráta funkcí

---

_Zařazeno: 2026-12-03_
