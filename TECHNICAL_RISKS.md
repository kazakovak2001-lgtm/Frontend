# TECHNICAL_RISKS.md

## Technické rizika pro implementaci Frontend redesignu

**Analyzováno**: 2026-12-03  
**Status**: Připraveno pro Frontend Enginere

---

## Vysoké riziko (HIGH)

### 1. Stage Renaming - Backend kompatibilita

**Popis**: Redukce 5 fází na 4 a přejmenování (`generate` → `build`, `integrate` → `export`) může vyvolat nesoulad s backend stage hodnotami.

**Současné stage hodnoty** (workspaceLogic.ts):

```typescript
export const WORKSPACE_STAGES = [
  "define",
  "generate",
  "validate",
  "integrate",
  "operate",
] as const;
```

**Backend stage hodnoty** (sledované v backendApi.ts:430-403):

- Backend posílá statusy jako: `"running"`, `"completed"`, `"failed"`, `"queued"`
- Stage mapování je v `stageStatuses` objektu v projects.$projectId.tsx

**Rizika**:

- Realtime snapshot progress může ukazovat nesprávné kroky
- Stage badge kódování může selhat
- Automatické stage přechody mohou být nesprávné

**Mitigační strategie**:

1. Vytvořit stage mapping funkci:

```typescript
const UI_STAGE = {
  define: "define",
  generate: "build",
  validate: "validate",
  integrate: "export",
  operate: "operate", // zůstává
};
```

2. Backend stage hodnoty mapovat na UI stage:

```typescript
function mapBackendStageToUI(stage: WorkspaceStage): WorkspaceStage {
  if (stage === "generate") return "build";
  if (stage === "integrate") return "export";
  return stage;
}
```

3. Použít stage mapping v `stageStatuses` objektu

**Náhradní řešení**: Zachovat originální stage názvy a jen upravit display text

---

### 2. Responsivní layout break - 3 sloupce

**Popis**: Přechod z 2 sloupců na 3 může způsobit problémy na menších obrazovkách a tabletech.

**Současná struktura** (projects.$projectId.tsx:478):

```tsx
<div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_300px]">
```

**Nový layout**:

```tsx
<div className="grid gap-6 xl:grid-cols-[60px_1fr_300px]">
```

**Rizika**:

- Na 1024px šířce může dojít ke kollabu
- Pravý panel (300px) + levý (60px) + střední (1fr) = přes 1360px
- Scroll horizontálně na středních rozlišeních

**Mitigační strategie**:

1. Použít breakpoints:

```tsx
<div className="grid gap-6
  lg:grid-cols-[60px_1fr_300px]
  xl:grid-cols-[60px_1fr_320px]">
```

2. Zmenšit pravý panel na 280px pro menší obrazovky

3. Přidat horizontal scroll kontrolu:

```tsx
<div className="grid gap-6 xl:grid-cols-[60px_1fr_300px] overflow-x-hidden">
```

**Náhradní řešení**: Zachovat 2-sloupcový layout s trvalým co-pilota

---

## Střední rizika (MEDIUM)

### 3. CoverUrl fallback logika

**Popis**: ProjectCard používá gradient podle `thumbnailHue`, ale `coverUrl` může být `undefined`.

**Současný kód** (ProjectCard.tsx:34-44):

```tsx
<div
  className="relative h-32 w-full"
  style={{
    background: `linear-gradient(135deg, oklch(0.4 0.18 ${project.thumbnailHue}), oklch(0.25 0.08 ${project.thumbnailHue + 40}))`,
  }}
>
```

**Rizika**:

- Prázdný nebo špatný URL zobrazí prázdný čtverec
- Chybějící coverUrl vede k gradientu (neintuitivní pro uživatele)

**Mitigační strategie**:

```tsx
const coverStyle = project.coverUrl
  ? {
      backgroundImage: `url(${project.coverUrl})`,
      backgroundSize: "cover",
      backgroundPosition: "center",
    }
  : {
      background: `linear-gradient(135deg, oklch(0.4 0.18 ${project.thumbnailHue}), oklch(0.25 0.08 ${project.thumbnailHue + 40}))`,
    };

<div className="relative h-32 w-full" style={coverStyle}>
  {project.coverUrl && <div className="absolute inset-0 bg-black/20" />}
</div>;
```

---

### 4. ChatPanel trvale viditelnost

**Popis**: ChatPanel má být trvale viditelný vpravo ve všech fázích, ale její původní struktura je v define fázi.

**Současné umístění**: V `WorkspaceStageCanvas.tsx` jako podřádek define fáze.

**Rizika**:

- Duplikace obsahu v různých fázích
- Navícené scrollování
- Memory nároky

**Mitigační strategie**:

1. Přehrnout ChatPanel do layoutu mimo StageCanvas:

```tsx
// projects.$projectId.tsx
<div className="grid gap-6 xl:grid-cols-[60px_1fr_300px]">
  <WorkspaceWorkflowRail />
  <main>{/* StageCanvas */}</main>
  <aside>{/* ChatPanel */} </aside>
</div>
```

2. ChatPanel kontroluje aktuální stage a zobrazuje kontextuální placeholder

---

### 5. Quality Scorecard datová kompatibilita

**Popis**: Nahrazení JSON dumpů za Scorecard vyžaduje transformaci dat.

**Současné data** (WorkspaceModuleResult.tsx):

```typescript
{
  status: "completed",
  qualityScore: 85,
  economyHealth: 78,
  securityIssues: 3,
  // ... další surová data
}
```

**Rizika**:

- Backend může posílat jiný payload
- Chybějící fields způsobí prázdné Scorecard

**Mitigační strategie**:

```typescript
interface QualityData {
  score?: number;
  economy?: { health?: number; savings?: number; issues?: string[] };
  security?: { safe?: boolean; issues?: string[]; score?: number };
}

function toQualityData(raw: unknown): QualityData {
  if (!raw || typeof raw !== "object") return {};
  const data = raw as Record<string, unknown>;

  return {
    score:
      typeof data.qualityScore === "number"
        ? data.qualityScore
        : typeof data.score === "number"
          ? data.score
          : undefined,
    economy:
      typeof data.economyHealth === "number"
        ? { health: data.economyHealth }
        : undefined,
    security:
      typeof data.securityIssues === "number"
        ? { safe: data.securityIssues === 0 }
        : undefined,
  };
}
```

---

## Nízké rizika (LOW)

### 6. StudioCapabilities odstranění

**Popis**: Marketingové karty mají být odstraněny ze dashboardu.

**Rizika**:

- Uživatelé ztrácejí informace o možnostech studio
- Nutnost náhradního komponentu

**Mitigační strategie**: Přidat odkaz na StudioCapabilities do patičky nebo about stránky.

---

### 7. Prompt-first formulář

**Popis**: Formulář pro nový projekt má mítjiný vzhled s žánrovými pilliky.

**Rizika**:

- Menší obrazovky - pilliky se nesvědčí
- Touch zařízení – velikost pilliků

**Mitigační strategie**:

- Použít `flex-wrap` pro pilliky
- Zajištit dostatečnou velikost tlačítek (minimálně 44px pro dotyk)

---

## Backend/Apí rizika (pro pozornost Backend teamu)

### 8. Playtest endpoint

**Požadavek**: Interaktivní playtest sandbox

**Ověřené endpointy** (backendApi.ts:686-689):

```typescript
playtest: async (project: Project) => {
  const input = await projectQualityInput(project);
  return request<JsonRecord>("/playtest/run", json("POST", input));
},
```

**Otázky pro Backend team**:

1. Je endpoint `/playtest/run` generický nebo požaduje specifické parametry?
2. Jaké jsou limity na paralelní playtest běhy?
3. Je k dispozi WebSocket pro live aktualizace?

---

## Nepoužité API endpointy

Pozor! Některé endpointy z backendApi.ts nejsou využívané v aktuálním UI:

| Endpoint                             | Současné použití     | Nápadné chybění |
| ------------------------------------ | -------------------- | --------------- |
| `/ai/chat`                           | ChatPanel            | ✅              |
| `/simulate/game`                     | WorkspaceModules     | ✅              |
| `/economy/analyze`                   | WorkspaceModules     | ✅              |
| `/controller/health`                 | WorkspaceModules     | ✅              |
| `/controller/pre-check`              | WorkspaceModules     | ✅              |
| `/controller/architecture/scan`      | WorkspaceModules     | ✅              |
| `/controller/duplicates/check`       | WorkspaceModules     | ✅              |
| `/concept/generate`                  | WorkspaceModules     | ✅              |
| `/ai/game-architect/generate-design` | WorkspaceModules     | ✅              |
| `/plan/create`                       | WorkspaceModules     | ✅              |
| `/v1/compile`                        | WorkspaceModules     | ✅              |
| `/lua/assemble-experience`           | WorkspaceModules     | ✅              |
| `/world/simulate`                    | WorkspaceModules     | ✅              |
| `/lifecycle/start/tick`              | WorkspaceModules     | ✅              | ✅  |
| `/playtest/run`                      | WorkspaceModules     | ✅              |
| `/evaluation/run`                    | WorkspaceModules     | ✅              |
| `/repair/run`                        | WorkspaceRepairPanel | ✅              |

---

## Doporučené monitoringové body

### Po implementaci sleduj:

1. **Stage změny**:
   - Kontrola, že stage badge ukazují správné statusy
   - Kontrola realtime snapshotu

2. **Layout**:
   - Console chyby na různých rozlišeních
   - Horizontal scroll na mobile/tablet

3. **Performance**:
   - Bundle size (Zejména při přidání Playtest)
   - Memory usage při dlouhodobém použití

4. **API kompatibilita**:
   - 404 chyby na endpointy
   - Timeouty na dlouhé operace

---

## Závěr

Většina rizik lze řešit předimplementačními změnami v kódu. Klíčové body s viskózou:

1. **Stage mapping** - musí být vytvořen pro udržení kompatibility
2. **Responsivní layout** - nutný test na různých zařízeních
3. **Data transformace** - Quality Scorecard potřebuje robustní parser

---

_Zařazeno: 2026-12-03_
