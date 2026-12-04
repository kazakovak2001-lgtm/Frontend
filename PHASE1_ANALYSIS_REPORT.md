# FÁZE 1 — Read-only analýza Roblox AI Studio Frontend

**Datum:** 2026-12-04
**Režim:** READ-ONLY (žádné soubory kromě tohoto reportu nebyly měněny)
**Zdroje:** dva nezávislé průzkumy (produktový inventář + architektonická mapa)

---

## 1. Inventář obrazovek

| Route                           | Soubor                                         | Funkce                                                                               | Stav     |
| ------------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------ | -------- |
| `/`                             | `src/routes/index.tsx`                         | Landing: hero prompt, benefits, pricing (placeholder), FAQ                           | Hotové   |
| `/login`                        | `src/routes/login.tsx`                         | Login s přenosem projektu draftu                                                     | Hotové   |
| `/register`                     | `src/routes/register.tsx`                      | Registrace + terms                                                                   | Hotové   |
| `/forgot-password`              | `src/routes/forgot-password.tsx`               | Reset request; email delivery nekonfigurováno                                        | Částečné |
| `/dashboard`                    | `src/routes/dashboard.tsx`                     | Stats, quick-start, recent projects, activity                                        | Hotové   |
| `/projects`                     | `src/routes/projects.index.tsx`                | Seznam projektů: search, filtry, grid/list, duplikace                                | Hotové   |
| `/projects/new`                 | `src/routes/projects.new.tsx`                  | Vytvoření + auto-start generování                                                    | Hotové   |
| `/projects/$projectId`          | `src/routes/projects.$projectId.tsx`           | Core workspace: stage canvas, workflow rail, side panel, dev dock, realtime pipeline | Hotové   |
| `/projects/$projectId/playtest` | `src/routes/projects_.$projectId.playtest.tsx` | Explorer tree (statický), 3D placeholder, Luau scratchpad                            | Částečné |
| `/agents`                       | `src/routes/agents.tsx`                        | Pipeline diagram, agent karty, live registry                                         | Hotové   |
| `/settings`                     | `src/routes/settings.tsx`                      | Profile, preferences; integrations/billing nekonfigurovány                           | Částečné |
| AppLayout                       | `src/layouts/AppLayout.tsx`                    | Auth-gated shell, sidebar, drawer, realtime badge                                    | Hotové   |
| AuthLayout                      | `src/layouts/AuthLayout.tsx`                   | Auth karta s mode tabs                                                               | Hotové   |

## 2. Chybějící funkce (prioritizace)

### P0 (rozbíjí core flow)

1. **Account deletion backend** — `settings.tsx:301` "not implemented in the backend yet"
2. **Billing / subscription** — `settings.tsx:272-274` žádný Stripe/Paddle
3. **API keys management** — `settings.tsx:247-256` badge "Not configured"
4. **Email delivery pro password reset** — `forgot-password.tsx:36-38` `deliveryConfigured: false`
5. **3D viewport / renderer** — `playtest.tsx:222-224` placeholder only
6. **Explorer z generovaného balíčku** — `playtest.tsx:206-207` "Static outline"

### P1 (významné mezery)

7. Team collaboration — `index.tsx:157-160` v ceníku, bez UI/backend
8. Custom agents — `index.tsx:158` bez builder UI
9. Marketplace — `index.tsx:160` bez route
10. Privacy Policy / Terms of Service texty — `index.tsx:501-502` "pending publication"
11. Watermark vs clean export — `index.tsx:132,145` bez export UI
12. Priority generation queue — `index.tsx:143` bez queue UI

### P2 (nice-to-have)

13. AI chat assistant tier rozlišení — `index.tsx:146`
14. Cover generator discoverability — jen z ProjectCard
15. Project templates / starters — `dashboard.tsx:127-170` jen prompt box

## 3. Open issues

### Broken (5)

- `playtest.tsx:116` — Gamepad ikona: lokální funkce, chybí lucide import
- `playtest.tsx:213` — string místo boolean v className podmínce
- `agents.tsx:295-316` — unknown-status karty bez error boundary
- `dashboard.tsx:67-71` — agents() catch jen warn, bez UI fallback
- `projects.$projectId.tsx:289` — polling catch jen console.warn

### Accessibility (10)

- `playtest.tsx:237` — aria-label bez label elementu
- `WorkspaceModules.tsx:171` — disabled bez aria-busy
- `WorkspaceStageCanvas.tsx:754-759` — aria-label={undefined}
- `projects.new.tsx:175-188` — toggle group bez role="radio"
- `ChatPanel.tsx:298` — send button bez label na inputu
- `AppLayout.tsx:304` — search input bez labelu
- `projects.$projectId.tsx:195-196` — drawer close bez focus restoration
- a další (full list v konverzaci)

### Error handling (5)

- `settings.tsx:92` — preferences catch jen warn, stale prefs
- `useProjectWorkspaceData.ts:44-50` — degraded bez detailu
- `projects.index.tsx:135` — PageLoader bez retry
- `projects.$projectId.tsx:219` — failed bez error details
- `dashboard.tsx:67-71` — viz výše

## 4. Architektura

### Komponenty

- 21 UI primitiv v `ui/`
- 20 workspace komponent
- 3 Contexts: AuthContext, ProjectsContext, WorkspaceContext
- State: čisté useState+useEffect, žádný TanStack Query
- Design tokeny: OKLCH systém v styles.css

### API drift (frontend ↔ backend)

| Endpoint                    | Stav                                                    |
| --------------------------- | ------------------------------------------------------- |
| `/projects/:id/export`      | **Frontend bez backendu**                               |
| `/system/agents`            | **Bez backend rout**                                    |
| `/system/status`            | **Bez backend rout**                                    |
| `/projects/:id/generate`    | Unclear (možná generation-v2)                           |
| `/plan/*`, `/v1/*`, `/v2/*` | Path prefix drift vs `/api/v1/`                         |
| `/platform/registry/agents` | Vyžaduje API key capability, může failovat z prohlížeče |

### Realtime rizika

**KRITICKÉ:** Frontend (`realtimeAgentEvents.ts:88-105`) poslouchá `generation.started/completed/failed`, ale backend `streaming.ts` emituje jen `pipeline.*` a `step.*` → snapshot status zůstává "unknown" pro generování.

## 5. Doporučení před FÁZE 2

1. **TanStack Query v5** — dedupe/refetch pro projects.list (voláno z 3 míst), optimistic updates
2. **Sjednotit API base path** — Vite proxy `/api` → `:5000/api`, nebo upravit runtimeEndpoints
3. **Opravit generation realtime kontrakt** — backend emit `generation.*`, nebo FE mapování `pipeline.*` → `generation.*` v projectRealtimeBinding.ts
4. **Centralizovat error handling** — BackendApiError + isRetryable flag, global toast queue
5. **Design tokeny do tokens.ts** — typovaný theme objekt místo raw CSS vars

## 6. Refactor kandidáti

| Soubor                         | Důvod                                                           |
| ------------------------------ | --------------------------------------------------------------- |
| `backendApi.ts` (903 ř.)       | Split podle domény: authApi, projectsApi, workspaceApi, aiApi   |
| `useProjectRealtime.ts:31-139` | Split na useProjectSocket, useRealtimeSnapshot, useRealtimeLogs |
| `WorkspaceModules.tsx`         | Split na module-specific subkomponenty                          |
| `workspaceLogic.ts`            | Extrahovat pure funkce do services/                             |
| `terminalClient.ts`            | Trackery už jsou v terminalSession.ts, zbývá dedupe             |
| `ProjectsContext.tsx`          | Nahradit useProjectsQuery (TanStack Query)                      |
| `ChatPanel.tsx`                | Přesunout chat API volání do hooku s invalidací                 |
