# DESIGN_ACCEPTANCE_CRITERIA.md

Ověřitelná kritéria dokončení pro Frontend redesign:

1. **Workspace Layout:**
   - [ ] Levý sidebar má šířku 60px a nezahlcuje obrazovku.
   - [ ] AI Co-pilot je trvale přístupný na pravé straně v každé fázi projektu.
   - [ ] Horní stepper obsahuje přesně 4 fáze (_Define, Build, Validate, Export_).

2. **Dashboard:**
   - [ ] Komponenta `StudioCapabilities` je zcela odstraněna.
   - [ ] Quick Start prompt box je plně funkční a umožňuje okamžité spuštění generování.

3. **Projects:**
   - [ ] Karty projektů (`ProjectCard.tsx`) správně zobrazují `coverUrl` obrázek.
   - [ ] Průvodce novým projektem používá prompt-first rozvržení s žánrovými pilulkami.

4. **Validate & Export:**
   - [ ] Žádné surové JSON výpisy nejsou zobrazeny ve výchozím stavu (jsou schované pod tlačítkem "View Manifest JSON").
   - [ ] `Quality Scorecard` přehledně zobrazuje skóre a stav ekonomiky/bezpečnosti.

5. **Playtest Sandbox:**
   - [ ] Nový režim Playtest & Code Runner umožňuje spuštění 3D náhledu a úpravu Luau skriptů.
