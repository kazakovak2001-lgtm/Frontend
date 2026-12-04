# CURRENT_UI_ANALYSIS.md

Stav současného frontendu projektu `Frontend`:

- **Layout:** Používá `AppLayout.tsx`, který definuje globální sidebar a hlavičku. Workspace má 4 sloupce, což vede k vizuálnímu zahlcení.
- **Navigace:** Workspace používá `WorkspaceWorkflowRail.tsx` (5 karet).
- **Styling:** `styles.css` (Tailwind CSS) a komponenty z `components/ui`.
- **Workspace:**
    - `projects.$projectId.tsx`: Hlavní routa pro workspace.
    - `WorkspaceWorkflowRail.tsx`: Současný stepper (5 karet).
    - `WorkspaceContextRail.tsx`: Pravý panel se 4 záložkami.
    - `WorkspaceModuleResult.tsx`: Zobrazuje surové JSON výpisy.
- **Dashboard:**
    - `dashboard.tsx`: Obsahuje marketingové karty `StudioCapabilities`, které je třeba odstranit.
- **Projekty:**
    - `ProjectCard.tsx`: Vykresluje barevný gradient místo obalu projektu (`coverUrl`).
    - `projects.new.tsx`: Formulář pro tvorbu projektu působí jako tabulka.
- **Složení komponent:**
    - Komponenty jsou technicky orientované, chybí orientace na uživatelský pracovní tok (User Workflow).
