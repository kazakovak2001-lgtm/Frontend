# ARTIFACT_REQUIREMENTS_MAP.md

| ID  | Požadavek z artefaktu                          | Obrázek                                 | Současná komponenta                                    | Poznámka                          |
| :-- | :--------------------------------------------- | :-------------------------------------- | :----------------------------------------------------- | :-------------------------------- |
| 1   | Sjednocení Workspace na 3-zónové IDE rozložení | [05-workspace-build-chat.png]           | `projects.$projectId.tsx`, `WorkspaceWorkflowRail.tsx` | Redukce 4 sloupců na 3            |
| 2   | Zúžený levý rail (60px)                        | [05-workspace-build-chat.png]           | `AppLayout.tsx`                                        | Levý sidebar musí být užší        |
| 3   | Jednotná horní lišta (stepper 1-4)             | [05-workspace-build-chat.png]           | `WorkspaceWorkflowRail.tsx`                            | Přechod na kompaktní stepper      |
| 4   | Trvale připnutý AI Co-pilot v každé fázi       | [05-workspace-build-chat.png]           | `ChatPanel.tsx`                                        | Vždy na pravé straně              |
| 5   | Quality Scorecard místo JSON dumpů             | [06-workspace-validate-export.png]      | `WorkspaceModuleResult.tsx`                            | Srozumitelná vizualizace výsledků |
| 6   | Sjednocená karta Roblox Studio Delivery        | [06-workspace-validate-export.png]      | `WorkspaceRepairPanel.tsx`                             | Checklist pro sync do Studia      |
| 7   | Dashboard bez marketingu, s Quick Start boxem  | [03_dashboard_v2_1796222540881.jpg]     | `dashboard.tsx`                                        | Odstranit `StudioCapabilities`    |
| 8   | Galerie projektů s náhledy (`coverUrl`)        | [04_projects_and_new_1796222507039.jpg] | `ProjectCard.tsx`                                      | Změna z gradientu na `coverUrl`   |
| 9   | Nový projekt: prompt-first AI zadání           | [04_projects_and_new_1796222507039.jpg] | `projects.new.tsx`                                     | Moderní UI pro zadání             |
| 10  | Playtest Sandbox & Code Runner                 | [09-studio-playtest-runner.png]         | (nový route)                                           | Nový herní režim pro otestování   |
