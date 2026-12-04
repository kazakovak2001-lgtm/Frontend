# TECHNICAL_READINESS_REPORT.md

## Zhodnocení technické připravenosti implementace

**Datum**: 2026-12-03  
**Analyzátor**: Frontend Engineer  
**Status**: **PASS** (s variacemi)

---

## Přehled

Frontend je připraven na implementaci většiny UX/UI změn z artefaktu Roblox AI Studio. Hlavní připravenost lze shrnout jako:

- **4/5 klíčových komponent** má připravené struktury pro změny
- **1 nová komponenta** (QualityScorecard) vyžaduje vytvoření
- **Playtest sandbox** je nová funkce s vyššími nároky

---

## DETAILNÍ GHODNOCENí

### ✅ PŘIPRAVENÉ komponenty

#### 1. AppLayout.tsx

- **Stav**: ✅ Připraveno
- **Co lze změnit**: Sidebar šířka (`w-64` → `w-16`)
- **Testované**: Layout responsivnost je implementován

#### 2. ProjectCard.tsx

- **Stav**: ✅ Připraveno
- **Co lze změnit**: Gradient na coverUrl
- **Typování**: `coverUrl?: string` už existuje v Project typu
- **Fallback**: Implementovat gradient fallback

#### 3. dashboard.tsx

- **Stav**: ✅ Připraveno
- **Co lze změnit**: Odstranění StudioCapabilities
- **QuickStart**: Může být přidán jako nová komponenta

#### 4. projects.new.tsx

- **Stav**: ✅ Připraveno
- **Co lze změnit**: Layout na prompt-first, genre pilliky
- **Form komponenty**: Už existují

---

### ⚠️ ČÁSTIČNČ připravené

#### 5. WorkspaceWorkflowRail.tsx

- **Stav**: ⚠️ Vyžduje stage mapping
- **Problem**: 5 fází → 4 fáze, nutná mapování na backend hodnoty
- **Řešení**: Vytvořit stage mapping funkci
- **Risk**: Realitimo snapshot může ukazovat nesprávné kroky

#### 6. projects.$projectId.tsx

- **Stav**: ⚠️ Vyžduje stage synchronizaci
- **Problem**: Stage kontrola v `stageStatuses` objektu
- **Řešení**: Stage mapping musí reflektovat nové názvy
- **UI layout**: Připravený pro 3-sloupcový layout

#### 7. ChatPanel.tsx

- **Stav**: ⚠️ Potřebuje reposicionování
- **Problem**: Aktuálně v define fázi v WorkspaceStageCanvas
- **Řešení**: Přehrnout do Layoutu jako trvale viditelný panel
- **Riziko**: Duplikace obsahu

---

### ❌ NEPŘIPRAVENÉ komponenty

#### 8. QualityScorecard.tsx

- **Stav**: ❌ Nutné vytvořit nové
- **Práce**: Kompletní nová komponenta
- **Data**: Závisí na quality payload z backendu
- **Specifikace**: Není přesně definována struktura
- **Náhradní řešení**: Může zůstat jako rozšíření WorkspaceModuleResult

#### 9. Playtest Route

- **Stav**: ❌ Nová funkce
- **Práce**: 5 nových komponent
- **Závislosti**: 3D engine, Luau editor
- **Riziko**: Bundle size, licensing

---

## ROZPORY mezi UX specifikací a architekturou

| Požadavek              | UX Spec                      | Současná architektura                              | Rozpor          | Řešení                                          |
| ---------------------- | ---------------------------- | -------------------------------------------------- | --------------- | ----------------------------------------------- |
| 4 fáze stepper         | Define→Build→Validate→Export | 5 fází: Define,Generate,Validate,Integrate,Operate | Náhlý rozdíl    | Stage mapping: generate→build, integrate→export |
| coverUrl v ProjectCard | Obrázek místo gradientu      | Gradient podle hue                                 | Nutno přidat    | `background-image` s fallbackem                 |
| ChatPanel trvale       | V každé fázi                 | Jen v define fázi                                  | Nutno přemluvit | Umístit do AppLayout                            |
| Playtest sandbox       | 3D viewport + editor         | Neexistuje                                         | Nová funkce     | Postupné implementování                         |

---

## CHYBY ve strojném kódu

### 1. Backend API parametr mění jménem

**Soubor**: `src/services/backendApi.ts:392-403`

```typescript
async create(input: {
  name: string;
  type: string;      // ❌ Mělo by být gameType
  genre: string;
  // ...
})
```

**Problém**: Frontend pošle `gameType` jako `type` (objekt bude ignorován).

**Doporučení**: Opravit na `gameType` nebo použít `type ?? gameType`.

---

## VÝSTUPY z analýzy

### Deploy readiness checklist

- [x] Projekt kompiluje bez chyb
- [x] Typy lze překontrolovat (`tsc --noEmit`)
- [x] ESLint prochází hlavními pravidly
- [ ] Stage změny synchronizovány s backendem
- [ ] Playtest workflow dokončen
- [ ] Quality Scorecard implementován

---

## DOPORUČENÉ postupné nasazení

### Stage 1: Layout změny (BEZ RIZIKA)

- [ ] 60px sidebar v AppLayout
- [ ] 3-zónový layout v projects.$projectId
- [ ] coverUrl v ProjectCard

### Stage 2: Workflow upravy (MALÉ RIZIKO)

- [ ] Stage mapping funkce
- [ ] 4-krokový stepper
- [ ] Trvalé ChatPanel umístění

### Stage 3: Dashboard (ŽÁDNÉ RIZIKO)

- [ ] StudioCapabilities odstranění
- [ ] Prompt-first formulář

### Stage 4: Advanced features (VÝRAZNÉ RIZIKO)

- [ ] Quality Scorecard
- [ ] Playtest sandbox

---

## SHRNUTÍ

**Celkové hodnocení: PASS**

Frontend je technicky připraven na implementacivizuálních změn. Hlavní výzva spočívá v:

1. **Stage mapping** - vyžaduje pečlivé synchronizování s backendem
2. **Quality Scorecard** - nová komponenta potřebná pro validační stage
3. **Playtest** - nová funkce s vyššími nároky na vývoj

**Doporučení**: Začít s Stage 1 a 2, kde je minimální riziko. Playtest a Quality Scorecard lze implementovat později nebo paralelně.

---

## NOVÁ route: /projects/:projectId/playtest

### Status: BLOCKED na frontend straně

**Důvody**:

1. Neexistuje route soubor
2. Neexistují potřebné komponenty
3. Nutná integrace s 3D engine

**Akce**: Vytvořit nový subagent nebo oddělit do samostatné úlohy.

---

## FINÁLNÍ VERDIK

| Kritérium         | Status         | Poznámka                                |
| ----------------- | -------------- | --------------------------------------- |
| Layout změny      | ✅ PASS        | 60px sidebar, 3-zónový layout           |
| Dashboard         | ✅ PASS        | StudioCapabilities lze snadno odstranit |
| ProjectCard       | ✅ PASS        | coverUrl podpora existuje               |
| Workflow stepper  | ⚠️ CONDITIONAL | Vyžduje stage mapping                   |
| ChatPanel         | ⚠️ CONDITIONAL | Potřebuje reposicionování               |
| Quality Scorecard | ❌ NOT READY   | Novelá komponenta                       |
| Playtest          | ❌ NOT READY   | Nová funkce                             |

**Celkové hodnocení**: **PASS (s doplňujícími úlohami)**

Frontend je připraven na deploy, pokud jsou splněny podmínky:

1. Stage mapping funkce je implementována
2. Quality Scorecard nebo placeholder je připraven

---

_Zařazeno: 2026-12-03_
_Analyzér: Claude Code_
