# VISUAL_CHANGE_CHECKLIST.md

Kontrolní seznam pro Frontend Engineera:

- [ ] **1. Globální layout a navigace**
  - [ ] Zmenšení levého menu na kompaktní 60px rail.
  - [ ] Sjednocení horní lišty a notifikací.
- **2. Dashboard (`/dashboard`)**
  - [ ] Odstranění `StudioCapabilities`.
  - [ ] Přidání Quick Start prompt boxu.
- **3. Galerie projektů a nový projekt (`/projects`, `/projects/new`)**
  - [ ] Vykreslování `coverUrl` v `ProjectCard.tsx`.
  - [ ] Prompt-first formulář s žánrovými předvolbami.
- **4. Workspace ([projects.$projectId.tsx])**
  - [ ] 3-zónové rozložení (navigátor, plátno, trvalý AI Co-pilot).
  - [ ] 4-krokový stepper v hlavičce.
- **5. Validace a Export**
  - [ ] Quality Scorecard místo 14 surových JSON karet.
  - [ ] Sjednocená karta Roblox Studio Delivery.
- **6. Playtest & Code Runner**
  - [ ] Integrovaný 3D Viewport a Luau editor.
