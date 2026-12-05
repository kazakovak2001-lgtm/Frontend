# FRONTEND_IMPLEMENTATION_PLAN.md

## Plánování implementace - Roblox AI Studio Frontend Redesign

**Status**: Připraveno pro Frontend Enginere  
**Datum**: 2026-12-03  
**Cíl**: Převést UX/UI návrhy z artefaktu do provozního kódu

---

## Fáze 1: Global Layout & Navigace (6 úloh)

### Úloha 1.1: Zmenšení levého menu na 60px rail

- **Soubor**: `src/layouts/AppLayout.tsx`
- **Změna**:
  - řádek 162: `w-64` → `w-16` pro desktop (`lg:block`)
  - řádek 173: `w-64` → `w-16` pro mobilní sidebar
- **Závislosti**: Žádné
- **Rizika**: Ikony a text mohou být nesrozumitelné; je potřeba zkontrolovat, zda stačí ikonky
- **Kritéria dokončení**: Levý sidebar má 60px šířku na desktopu
- **Ověření**: Ruční kontrolou v prohlížeči

### Úloha 1.2: Sjednocení horní lišty a notifikací

- **Soubor**: `src/layouts/AppLayout.tsx`
- **Změna**: Kontrola konzistence notifikací a vyhledávání
- **Závislosti**: Úloha 1.1
- **Rizika**: Nízká
- **Kritéria dokončení**: Všechny prvky horní lišty jsou v souladu s dizajnem
- **Ověření**: Kontrola layoutu v různých rozlišeních

---

## Fáze 2: Dashboard Redesign (2 úlohy)

### Úloha 2.1: Odstranění StudioCapabilities

- **Soubor**: `src/routes/dashboard.tsx`
- **Změna**: Odstranění importu a použití `<StudioCapabilities />` (řádky 15, 136-143)
- **Závislosti**: Žádné
- **Rizika**: Ztráta funkčnosti uživateli; náhradní komponenta bude potřeba
- **Kritéria dokončení**: StudioCapabilities komponenta není renderovaná
- **Ověření**: Kontrola dashboardu po odstranění

### Úloha 2.2: Přidání Quick Start prompt boxu

- **Soubor**: `src/routes/dashboard.tsx`
- **Změna**: Přidání nové komponenty QuickStartBox pod headerom nebo nahrazení StudioCapabilities
- **Závislosti**: Úloha 2.1
- **Rizika**: Nutnost nové komponenty
- **Kritéria dokončení**: Quick Start box je viditelný a funkční
- **Ověření**: Kontrola klicku na "New Project" z Quick Start

---

## Fáze 3: Projects & New Project (3 úlohy)

### Úloha 3.1: Vykreslování coverUrl v ProjectCard

- **Soubor**: `src/components/projects/ProjectCard.tsx`
- **Změna**:
  - řádek 34-44: Nahradit `linear-gradient` za `background-image: url(${project.coverUrl})`
  - Přidat fallback na gradient při chybě coverUrl
- **Závislosti**: Project musí mít `coverUrl` (už typováno v types/index.ts)
- **Rizika**: Chybějící coverUrl - potřeba fallback logiky
- **Kritéria dokončení**: Projekty zobrazují coverUrl obrázek místo gradientu
- **Ověření**: Kontrola galerie projektů s různými coverUrl hodnotami

### Úloha 3.2: Prompt-first formulář s žánrovými pilliky

- **Soubor**: `src/routes/projects.new.tsx`
- **Změna**:
  - Přeházení layoutu na vertikální s částí ze strany
  - Nahrazení dropdownu genre za pilliky (Simulator, Tycoon, Obby, RPG)
- **Závislosti**: Žádné
- **Rizika**: Uživatelé používající ostatní žánry
- **Kritéria dokončení**: Formulář má nowý prompt-first layout s pilliky
- **Ověření**: Kontrola formuláře a výběru žánru

### Úloha 3.3: Aktualizace genre constantů

- **Soubor**: `src/constants/index.ts`
- **Změna**: Ověření že GENRES obsahuje všechny potřebné žánry
- **Závislosti**: Úloha 3.2
- **Rizika**: Chybějící žánry v dropdownu/pillikách
- **Kritéria dokončení**: Všechny žánry z dizajnu jsou k dispozici
- **Ověření**: Kontrola výčtu žánrů

---

## Fáze 4: Workspace Layout Redesign (8 úloh)

### Úloha 4.1: Změna na 3-zónové rozložení

- **Soubor**: `src/routes/projects.$projectId.tsx`
- **Změna**:
  - řádek 478: `xl:grid-cols-[minmax(0,1fr)_300px]` → nové rozložení 3 sloupců
- **Závislosti**: Úloha 4.2, 4.3
- **Rizika**: Breaking point na menších obrazovkách
- **Kritéria dokončení**: Layout má 3 viditelné sloupce
- **Ověření**: Responsivní testování

### Úloha 4.2: Úprava levého railu na 60px

- **Soubor**: `src/routes/projects.$projectId.tsx` (nebo samostatný komponent)
- **Změna**: Zmenšení/workflow rail komponenty
- **Závislosti**: Úloha 4.1
- **Rizika**: Nepoužitelnost textu v railu
- **Kritéria dokončení**: Levý rail je 60px široký
- **Ověření**: Kontrola velikosti v prohlížeči

### Úloha 4.3: 4-krokový stepper (Define, Build, Validate, Export)

- **Soubor**: `src/components/workspace/WorkspaceWorkflowRail.tsx`
- **Změna**:
  - Úprava `STAGES` pole ze 5 na 4 položky
  - Přejmenování: "generate" → "build", "integrate" → "export"
  - Aktualizace ikon (pro "build" použít Build icon, pro "export" použít Download/Export icon)
- **Závislosti**: Backend stage hodnoty
- **Rizika**: Nekonzistence s backend stage hodnotami
- **Kritéria dokončení**: Stepper má 4 karty se správnými názvy
- **Ověření**: Kontrola textu a ikон

### Úloha 4.4: Trvale připnutý AI Co-pilot vpravo

- **Soubor**: `src/routes/projects.$projectId.tsx`, `src/components/workspace/WorkspaceStageCanvas.tsx`
- **Změna**: ChatPanel má být všdy viditelný na pravé straně
- **Závislosti**: Nové 3-zónové rozložení
- **Rizika**: Přehnané šíření pravého panelu
- **Kritéria dokončení**: ChatPanel je viditelný ve všech fázích
- **Ověření**: Kontrola všech stage fázích

### Úloha 4.5: Quality Scorecard komponenta

- **Soubor**: NOVÝ soubor `src/components/workspace/QualityScorecard.tsx`
- **Změna**: Vytvoření nové komponenty pro zobrazení quality skóre, ekonomiky, bezpečnosti
- **Závislosti**: Úloha 4.6
- **Rizika**: Nutnost nového komponenty
- **Kritéria dokončení**: Scorecard je komplexní a vizuálně atraktivní
- **Ověření**: Kontrola UI s mock daty

### Úloha 4.6: Nahrazení JSON dumpů za Scorecard

- **Soubor**: `src/components/workspace/WorkspaceStageCanvas.tsx` (validate stage)
- **Změna**: Nahrazení `WorkspaceModuleResult` za `QualityScorecard` ve validate fázi
- **Závislosti**: Úloha 4.5
- **Rizika**: Data z Backendu nesouhlásí s Očekáváním Scorecardu
- **Kritéria dokončení**: Žádné surové JSONy nejsou viditelné
- **Ověření**: Kontrola validate stage

### Úloha 4.7: Sjednocená Roblox Studio Delivery checklistu

- **Soubor**: `src/components/workspace/WorkspaceStageCanvas.tsx` (integrate stage)
- **Změna**: Consolidace studio bridge informací a repair panelu
- **Závislosti**: Úloha 4.1
- **Rizika**: Ztráta informací
- **Kritéria dokončení**: Checklist je srozumitelný
- **Ověření**: Kontrola integrate stage

---

## Fáze 5: Playtest Sandbox (nový route) (3 úlohy)

### Úloha 5.1: Vytvoření nového route souboru

- **Soubor**: NOVÝ soubor `src/routes/projects.$projectId.playtest.tsx`
- **Změna**: Vytvoření route `/projects/:projectId/playtest`
- **Závislosti**: backendApi.ai.playtest endpoint
- **Rizika**: Chybějící backend endpoint
- **Kritéria dokončení**: Route existuje a má správný layout
- **Ověření**: Načtení stránky v prohlížeči

### Úloha 5.2: Implementace 3D Playtest Viewport

- **Soubor**: `src/routes/projects.$projectId.playtest.tsx` (nový komponentní podmnožin)
- **Změna**: Vytvoření komponenty pro zobrazení 3D obsahu
- **Závislosti**: Web-based 3D knihovna (např. Three.js)
- **Rizika**: Velikost bundle, kompatibilita
- **Kritéria dokončení**: Viewport zobrazuje placeholder nebo aktuální obsah
- **Ověření**: Kontrola načtení 3D scény

### Úloha 5.3: Luau editor s Hot-Reload

- **Soubor**: `src/routes/projects.$projectId.playtest.tsx` (nový komponentní podmnožin)
- **Změna**: Editor pro Luau skripty
- **Závislosti**: Monaco editor nebo podobná knihovna
- **Rizika**: Značný příspěvek do bundle
- **Kritéria dokončení**: Editor umožňuje psát a údržbu skriptů
- **Ověření**: Syntax highlighting a zachycení errorů

---

## Náhradní rizika a řešení

| Riziko                   | Pravděpodobnost | Náhladné řešení                 |
| ------------------------ | --------------- | ------------------------------- |
| Stage nárazy s backendem | Střední         | Použít stage mapping funkci     |
| Responsivní layout break | Vysoká          | Testovat na mobile tabletech    |
| Chybějící coverUrl       | Vysoká          | Implementovat fallback gradient |
| Velikost bundle          | Střední         | Code splitting pro Playtest     |

---

## Priority implementace

1. **Critikální** (musí být před PR):
   - Úloha 4.1 - 3-zónové rozložení
   - Úloha 4.3 - 4-krokový stepper

2. **Důležité** (měly by být dělané):
   - Úloha 4.2 - 60px rail
   - Úloha 3.1 - coverUrl v ProjectCard
   - Úloha 2.1 - Odstranění StudioCapabilities

3. **Nice-to-have**:
   - Úloha 5.1-5.3 - Playtest Sandbox (nová funkce)
   - Quality Scorecard (může ponechat JSON v detailu)

---

## Checklist dokončení

- [ ] Všechny úlohy mají definované kritéria dokončení
- [ ] Všechny závislosti jsou splněny před startem úlohy
- [ ] Všechna rizika mají plán náhradního řešení
- [ ] Komponenty prošly testováním v různých rozlišeních
- [ ] Kód splňuje ESLint/TS lintovací pravidla

---

_Zařazeno: 2026-12-03_
_Plánování: Frontend Engineer_
