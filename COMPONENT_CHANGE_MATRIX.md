# COMPONENT_CHANGE_MATRIX.md

## Matice změn komponent

Tento dokument mapuje konkrétní komponenty, které potřebují údržbu, a jejich vztahy k požadavkům z UX/UI specifikace.

---

## Klíčové změny podle požadavků

| Požadavek (ID) | Komponenta        | Soubor                    | Typ změny        | API dopad |
| -------------- | ----------------- | ------------------------- | ---------------- | --------- |
| 1              | Workspace Layout  | projects.$projectId.tsx   | vizuální         | NE        |
| 2              | Left Rail         | AppLayout.tsx             | vizuální         | NE        |
| 3              | Stepper           | WorkspaceWorkflowRail.tsx | funkční/vizuální | ČÁSTIČNČ  |
| 4              | AI Co-pilot       | ChatPanel.tsx             | architektonická  | NE        |
| 5              | Quality Scorecard | WorkspaceModuleResult.tsx | vizuální         | NE        |
| 6              | Studio Delivery   | WorkspaceRepairPanel.tsx  | vizuální         | NE        |
| 7              | Dashboard         | dashboard.tsx             | vizuální         | NE        |
| 8              | Project Card      | ProjectCard.tsx           | vizuální         | NE        |
| 9              | New Project       | projects.new.tsx          | vizuální         | NE        |
| 10             | Playtest          | (nový route)              | nový             | NE        |

---

## Podrobná matice komponent

### 1. AppLayout.tsx

| Řádek | Současný kód | Navrhovaná změna | Důvod                         |
| ----- | ------------ | ---------------- | ----------------------------- |
| 162   | `w-64`       | `w-16`           | Zmenšení sidebaru na 60px     |
| 173   | `w-64`       | `w-16`           | Mobilní sidebar synchronizace |

**Závislosti**: Žádné  
**Alternativní řešení**: Použít Tailwind `sidebar` komponentu z `ui/sidebar.tsx`

---

### 2. WorkspaceWorkflowRail.tsx

| Řádek | Současný kód    | Navrhovaná změna     | Důvod                                      |
| ----- | --------------- | -------------------- | ------------------------------------------ |
| 7-13  | 5 stage definic | 4 stage definice     | Redukce na Define, Build, Validate, Export |
| 25-56 | STAGES pole     | Přejmenování + ikony | Stage renaming podle dizajnu               |

**Nové stage mapování**:

```typescript
// Původní
{ id: "define", label: "Define", icon: Blocks }
{ id: "generate", label: "Generate", icon: Activity }
{ id: "validate", label: "Validate", icon: FileCheck2 }
{ id: "integrate", label: "Integrate", icon: PlugZap }
{ id: "operate", label: "Operate", icon: Settings2 }

// Nové (předpoklad)
{ id: "define", label: "Define", icon: Blocks }
{ id: "build", label: "Build", icon: // Build/Planning icon }
{ id: "validate", label: "Validate", icon: FileCheck2 }
{ id: "export", label: "Export", icon: // Download icon }
```

**Backend stage mapping**:

| UI Stage | Backend Stage | Poznámka                                       |
| -------- | ------------- | ---------------------------------------------- |
| define   | define        | Stejné                                         |
| build    | generate      | Přejmenuje se                                  |
| validate | validate      | Stejné                                         |
| export   | integrate     | Přejmenuje se, ale integrovaé funkce zůstávají |

**Závislosti**: `projects.$projectId.tsx` s stage logikou  
**Alternativní řešení**: Stage mapping funkce pro kompatibilitu

---

### 3. projects.$projectId.tsx

| Část           | Současný kód | Navrhovaná změna | Důvod               |
| -------------- | ------------ | ---------------- | ------------------- |
| Layout         | 2 sloupce    | 3 sloupce        | 3-zónové IDE        |
| Stage kontrola | 5 stage      | 4 stage          | Sleduje stage změny |

**Klíčové rozložení**:

```tsx
// PŮVODNÍ
<div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_300px]">

// NOVO
<div className="grid gap-6 xl:grid-cols-[60px_fr_300px]">
```

**Závislosti**: WorkspaceWorkflowRail.tsx stage změny  
**Rizika**: Responsivní chování při úzkých obrazovkách

---

### 4. ChatPanel.tsx

| Část     | Současný kód   | Navrhovaná změna | Důvod                    |
| -------- | -------------- | ---------------- | ------------------------ |
| Umístění | V define stage | Trvale vpravo    | AI co-pilot v každé fázi |

**Implementační tip**: ChatPanel může být přemístěn z WorkspaceStageCanvas do layoutu jako trvale viditelný pravý panel.

---

### 5. ProjectCard.tsx

| Řádek | Současný kód | Navrhovaná změna | Důvod              |
| ----- | ------------ | ---------------- | ------------------ |
| 34-44 | gradient bg  | image bg         | Zobrazení coverUrl |

**Nový kód**:

```tsx
<div
  className="relative h-32 w-full bg-cover bg-center"
  style={{
    backgroundImage: project.coverUrl
      ? `url(${project.coverUrl})`
      : `linear-gradient(135deg, oklch(0.4 0.18 ${project.thumbnailHue}), oklch(0.25 0.08 ${project.thumbnailHue + 40}))`,
  }}
>
```

**Fallback strategie**: Pokud coverUrl chybí, použij gradient.

---

### 6. dashboard.tsx

| Řádek   | Současný kód              | Navrhovaná změna     | Důvod                         |
| ------- | ------------------------- | -------------------- | ----------------------------- |
| 15      | import StudioCapabilities | Odstranění           | Odstranění marketingové sekce |
| 136-143 | <StudioCapabilities />    | Nahrazení QuickStart | Dashboard redesign            |

**Nová struktura**:

```tsx
{
  /* Quick Start / Hero section */
}
<div className="mt-8">
  <QuickStartBox />
</div>;

{
  /* Stat cards */
}
<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
  {/* ... stat cards ... */}
</div>;
```

---

### 7. projects.new.tsx

| Část        | Současný kód    | Navrhovaná změna           | Důvod           |
| ----------- | --------------- | -------------------------- | --------------- |
| Layout      | 3 sloupce       | 2 sloupce (form + sidebar) | Prompt-first UI |
| Genre výběr | Select dropdown | Pill group                 | Žánrové pilliky |

**Nový genre výběr**:

```tsx
<div className="space-y-2">
  <Label>Genre</Label>
  <div className="flex flex-wrap gap-2">
    {["Simulator", "Tycoon", "Obby", "RPG"].map((g) => (
      <button
        key={g}
        className={`px-3 py-1 rounded-full text-sm ${
          genre === g
            ? "bg-primary/10 text-primary"
            : "bg-accent text-muted-foreground hover:bg-accent/80"
        }`}
        onClick={() => setGenre(g as GameGenre)}
      >
        {g}
      </button>
    ))}
  </div>
</div>
```

---

### 8. WorkspaceModuleResult.tsx → QualityScorecard.tsx (NOVÉ)

**Původní struktura**:

```tsx
<div className="space-y-3">
  <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
    {highlights.map(...)}
  </div>
  <details>...JSON...</details>
</div>
```

**Nová struktura (QualityScorecard)**:

```tsx
interface QualityScorecardProps {
  quality?: {
    score: number;
    economy?: { health: number; issues: string[] };
    security?: { safe: boolean; issues: string[] };
  };
}

export function QualityScorecard({ quality }: QualityScorecardProps) {
  return (
    <div className="space-y-4">
      <ScoreCard title="Quality Score" value={quality?.score ?? 0} max={100} />
      <div className="grid gap-4 sm:grid-cols-2">
        <EconomicHealthCard />
        <SecurityStatusCard />
      </div>
    </div>
  );
}
```

---

### 9. WorkspaceStageCanvas.tsx

| Fáze      | Současný obsah               | Navrhovaná změna                    |
| --------- | ---------------------------- | ----------------------------------- |
| validate  | WorkspaceModuleResult        | QualityScorecard                    |
| integrate | JSON manifest + Studio panel | Sjednocený checklist + Studio panel |

---

### 10. Playtest Route (NOVÉ SOUBORY)

**Nové soubory**:

1. `src/routes/projects.$projectId.playtest.tsx` - Route definice
2. `src/components/playtest/PlaytestViewport.tsx` - 3D viewport
3. `src/components/playtest/LuauEditor.tsx` - Code editor
4. `src/components/playtest/ExplorerPanel.tsx` - Object tree
5. `src/components/playtest/OutputConsole.tsx` - Konzola

**API endpointy**:

```typescript
// backendApi.ts (už existuje)
workspace.playtest(project);
workspace.ai.playtest(project); // pokud existuje
```

---

## Cross-komponent závislosti

```mermaid
graph TD
    A[AppLayout.tsx] --> B[Sidebar 60px]
    A --> C[Header]
    D[projects.$projectId.tsx] --> E[WorkspaceLayout]
    D --> F[WorkspaceWorkflowRail 4-stage]
    D --> G[ChatPanel - trvale]
    H[WorkspaceStageCanvas] --> I[Define Stage]
    H --> J[Generate Stage]
    H --> K[Validate Stage - QualityScorecard]
    H --> L[Integrate Stage - Studio Checklist]
    H --> M[Operate Stage]
    N[ProjectCard.tsx] --> O[coverUrl image]
    P[dashboard.tsx] --> Q[StudioCapabilities removed]
    P --> R[QuickStart added]
    S[projects.new.tsx] --> T[prompt-first layout]
    U[playtest.tsx] --> V[3D Viewport]
    U --> W[Luau Editor]
```

---

## Stav buferování změn

| Komponenta                | Stav           | Poznámka                      |
| ------------------------- | -------------- | ----------------------------- |
| AppLayout.tsx             | ✅ Připraveno  | 60px sidebar                  |
| WorkspaceWorkflowRail.tsx | ⏳ v plánování | Stage renaming                |
| projects.$projectId.tsx   | ⏳ v plánování | 3-sloupcový layout            |
| ChatPanel.tsx             | ⏳ v plánování | Trvalé umístění               |
| ProjectCard.tsx           | ✅ Připraveno  | coverUrl podpora              |
| dashboard.tsx             | ✅ Připraveno  | StudioCapabilities odstranění |
| projects.new.tsx          | ⏳ v plánování | Prompt-first redesign         |
| QualityScorecard.tsx      | ❌ Neexistuje  | Nutné vytvořit                |
| playtest.tsx              | ❌ Neexistuje  | Nový route                    |

---

## Doporučené poředí implementace

1. **Nejprve** - Global layout změny (AppLayout, projects.$projectId)
2. **Pak** - Kompatibilita stage změn (WorkspaceWorkflowRail, stage mapping)
3. **Potom** - Dashboard a ProjectCard změny (nezávislé)
4. ** Nakonec** - Playtest sandbox (nová funkce)

---

_Poslední aktualizace: 2026-12-03_
