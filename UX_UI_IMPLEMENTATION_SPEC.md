# UX_UI_IMPLEMENTATION_SPEC.md

Přesná specifikace požadovaných vizuálních změn pro Frontend Engineer:

1. **Workspace Layout (3-zónové IDE):**
   - Úprava `projects.$projectId.tsx` na 3 sloupce/zóny (levý navigátor 60px, hlavní pracovní plátno, trvale připnutý AI Co-pilot vpravo).
   - Horní lišta se stepperem (`1. Define → 2. Build → 3. Validate → 4. Export`).

2. **Dashboard Redesign (`/dashboard`):**
   - Odstranit marketingové karty `StudioCapabilities`.
   - Přidat kompaktní pruh statistik, Quick Start prompt box a aktivní Live Activity stream.

3. **Projects & New Project (`/projects`, `/projects/new`):**
   - V `ProjectCard.tsx` vykreslovat skutečný `coverUrl` namísto statického gradientu.
   - V `projects.new.tsx` implementovat prompt-first UI s žánrovými pilulkami (*Simulator, Tycoon, Obby, RPG*).

4. **Validate & Export (`/projects/:projectId?stage=validate`):**
   - Nahradit surové JSON dumpy (`WorkspaceModuleResult.tsx`) přehledným `Quality Scorecard` (skóre, ekonomika, bezpečnost).
   - Sjednotit Roblox Studio Delivery do jednoho přehledného checklistu.

5. **Playtest & Code Runner (`/projects/:projectId/playtest`):**
   - Vytvořit nový interaktivní režim inspirující se Roblox Studiem (3D Playtest Viewport, Explorer, Luau editor s Hot-Reload, Output Console).
