# ARCHITECTURE_IMPACT_ANALYSIS.md

## Přehled

Tento dokument analyzuje dopad navržených vizuálních změn z UX/UI Designera na stávající architekturu Frontend projektu Roblox AI Studio.

## Současná architektura (standa))

### Layout a navigace

- **AppLayout.tsx**: Globální layout s 64px šířkou levého sidebaru
- **Workspace**: 4-sloupcové rozložení (levý rail, hlavní obsah, pravý panel)
- **Sidebar**: Desktop variant má fixní šířku 64px

### Komponenty podle fází workspace

1. **Define** (`projects.$projectId.tsx` → `Stage: define`)
2. **Generate** (`projects.$projectId.tsx` → `Stage: generate`)
3. **Validate** (`projects.$projectId.tsx` → `Stage: validate`)
4. **Integrate** (`projects.$projectId.tsx` → `Stage: integrate`)
5. **Operate** (`projects.$projectId.tsx` → `Stage: operate`)

### Klíčové typy a rozhraní

- **`Project`** (types/index.ts): Obsahuje `coverUrl?: string` pro obrazy
- **`WorkspaceStage`**: `"define" | "generate" | "validate" | "integrate" | "operate"`
- **`WorkspaceReadModel`**: Obsahuje manifest, history, readiness informace
- **WorkspaceWorkflowRail.tsx**: 5-krokový stepper (define, generate, validate, integrate, operate)

## Analyzované změny a jejich dopad

### 1. Workspace Layout - 3-zónové IDE (ARTIFACT 1)

**Požadavek**: Reduce 4 columns to 3 zones, narrower left rail (60px)

**Současný stav**:

- `projects.$projectId.tsx` líní `xl:grid-cols-[minmax(0,1fr)_300px]` (2 sloupce)
- Levý sidebar v AppLayout.tsx má fixní `w-64` (256px)
- Pravý panel `WorkspaceContextRail.tsx` je 300px široký

**Dopad**:

- **AppLayout.tsx**: Potřeba změny šířky sidebaru z `w-64` na `w-16` (60px)
- **projects.$projectId.tsx**: Potřeba změny grid layoutu na 3 sloupce
- **WorkspaceWorkflowRail.tsx**: Potřeba změny počtu karet ze 5 na 4 (Define, Build, Validate, Export)

**API změny**: **NE** - pouze vizuální

### 2. Zúžený levý rail (ARTIFACT 2)

**Požadavek**: Left sidebar width 60px

**Současný stav**:

- `AppLayout.tsx` řádek 162: `w-64`
- Mobilní varianty používají stejnou šířku

**Dopad**:

- **AppLayout.tsx**: Změna `w-64` → `w-16` pro desktop
- Mobilní sidebar zůstává nezměněn (slide-in pattern)

**API změny**: **NE** - pouze vizuální

### 3. Horní stepper 1-4 (ARTIFACT 3)

**Požadavek**: Stepper přecházející na 4 fáze Define → Build → Validate → Export

**Současný stav**:

- `WorkspaceWorkflowRail.tsx`: 5 karet (define, generate, validate, integrate, operate)
- Stage názvy: "Define", "Generate", "Validate", "Integrate", "Operate"

**Dopad**:

- **WorkspaceWorkflowRail.tsx**:
  - Úprava `STAGES` pole ze 5 na 4 položky
  - Nové názvy: "Define" → "Define", "Generate" → "Build", "Integrate" → "Export" (Validate zůstává)
  - Ikony: Potřeba aktualizace (části ikony se mohou změnit)
- **projects.$projectId.tsx**: Stage typy a logika

**API změny**: **ČÁSTIČNČ** - backend posílá stage hodnoty, musí se mapovat

### 4. Trvalý AI Co-pilot (ARTIFACT 4)

**Požadavek**: AI Co-pilot always on right side

**Současný stav**:

- `ChatPanel.tsx` je integrovan v `WorkspaceStageCanvas.tsx` jako pravý panel v define fázi
- V dalších fázích se používá `WorkspaceContextRail.tsx`

**Dopad**:

- **ChatPanel.tsx**: Musí být trvale viditelný všude
- **projects.$projectId.tsx**: Layout musí podporovat trvalý pravý panel

**API změny**: **NE** - pouze ukázkové zobrazení

### 5. Quality Scorecard (ARTIFACT 5)

**Požadavek**: Quality Scorecard instead of JSON dumps

**Současný stav**:

- `WorkspaceModuleResult.tsx`: Zobrazuje `summarizeWorkspaceResult()` v detailech
- `WorkspaceModules.tsx`: Moduly jsou renderované přes `WorkspaceModuleResult`

**Dopad**:

- **WorkspaceModuleResult.tsx**: Nový komponentní vzhled pro quality výsledky
- Potřeba nového Scorecard komponenty pro ekonomiku a bezpečnost

**API změny**: **NE** - stejná data, jiný vzhled

### 6. Sjednocená Roblox Studio karta (ARTIFACT 6)

**Požadavek**: Sjednotit Roblox Studio Delivery do jednoho checklistu

**Současný stav**:

- `WorkspaceRepairPanel.tsx`: Obsahuje deliver funkcionalitu
- `WorkspaceStageCanvas.tsx` integrate fáze: Studio bridge info, manifest, repair panel

**Dopad**:

- **WorkspaceStageCanvas.tsx**: Consolidace UI
- **WorkspaceRepairPanel.tsx**: Případné zjednodušení

**API změny**: **NE** - stejná API endpointy

### 7. Dashboard redesign (ARTIFACT 7)

**Požadavek**: Remove StudioCapabilities, add Quick Start

**Současný stav**:

- `dashboard.tsx`: Obsahuje `StudioCapabilities` komponentu
- `StudioCapabilities.tsx`: Marketingové karty

**Dopad**:

- **dashboard.tsx**: Odstranění `<StudioCapabilities />` (řádek 136-143)
- Přidání Quick Start komponenty

**API změny**: **NE** - čistě vizuální

### 8. Galerie projektů s náhledy (ARTIFACT 8)

**Požadavek**: ProjectCard.texxx zobrazuje coverUrl místo gradientu

**Současný stav**:

- `ProjectCard.tsx`: Vykresluje gradient podle `thumbnailHue`
- `Project` typ má `coverUrl?: string`

**Dopad**:

- **ProjectCard.tsx**: Změna background z gradientu na obrázek

**API změny**: **NE** - coverUrl už existuje v types

### 9. Nový projekt - prompt-first (ARTIFACT 9)

**Požadavek**: Moderní UI pro zadání s žánrovými pilliky (Simulator, Tycoon, Obby, RPG)

**Současný stav**:

- `projects.new.tsx`: Formulář s dropdowny a textarea

**Dopad**:

- **projects.new.tsx**: Přehazování formuláře, přidání pillik pro genre selection

**API změny**: **NE** - stejné parametry odesílání

### 10. Playtest Sandbox (ARTIFACT 10) - **Nový route**

**Požadavek**: Interaktivní režim inspirující se Roblox Studiem

**Analýza**:

- **Nový soubor**: `src/routes/projects.$projectId.playtest.tsx`
- **Závislosti**:
  - `backendApi.ai.playtest()` (už existuje v backendApi.ts)
  - nové komponenty pro 3D viewport, luau editor, explorer, console
- **Technické nároky**:
  - Web-based 3D kamera (Three.js nebo podobně)
  - Luau syntax highlighting a editor
  - Real-time kompilace/script na server

**API změny**: **NE** - backend už má playtest endpoint

## Rozporu mezi UX specifikací a architekturou

| Požadavek              | Současná realizace | Rozdíl                              | Prioritas |
| ---------------------- | ------------------ | ----------------------------------- | --------- |
| 4 fáze stepper         | 5 fází             | Musí být sloučeny nebo přejmenovány | Vysoká    |
| coverUrl v ProjectCard | Gradient podle hue | Musí být změněn na obrázek          | Střední   |
| ChatPanel trvale       | V define fázi      | Musí být rozšířen                   | Střední   |
| Quality Scorecard      | JSON details       | UI změna                            | Nízká     |

## Doporučení pro implementaci

1. **Stage mapping**: Vytvořit mapování backend stage na UI stage
2. **Layout breaking point**: Nové 3-sloupcové rozložení vyžaduje testování na menších obrazovkách
3. **Backward compatibility**: Stage změny mohou ovlivnit realtime statusy

## Závěr

Většina změn je **vizuálního charakteru** a **nepožaduje backend modifikace**. Hlavní výzvy pocházejí ze změny počtu fází workspace a jejich přejmenování, kde je třeba zarovnat s backend stage hodnotami.

---

_Analyzováno: 2026-12-03_
_Analyzér: Claude Code_
