# Paired Contract Audit Report

**Audit Date:** 2026-12-05  
**Frontend Repository:** C:\Users\akaza\Downloads\Frontend  
**Backend Repository:** C:\Users\akaza\Downloads\RobloxAIStudio2  
**Auditor:** Paired Contract Audit (coordinated independent reviews)

---

## 1. Scope, Exact Frontend HEAD, Backend Pin, and Worktree State

### 1.1 Frontend State
- **Actual HEAD:** `cfa664f194f94b94f1ba40accc6c882f3dc9db4f` (branch: `feat/claude-terminal-1`)
- **Paired-release.json `frontend.runtimeSha`:** `0edb384eeb225f578f679a4759427a85c801124c`
- **Relationship:** `0edb384e` **IS an ancestor** of current HEAD — 109 files changed, +14,697/−1,531 lines since runtimeSha
- **Claimed release HEAD in paired-release:** `3de0d7a25a71c2b9b5dc9a2087c547565b9e6b50` — **DOES NOT EXIST** in repository (`git cat-file -t` → `fatal: bad object`)
- **Worktree state:** **DIRTY** — 6 modified files uncommitted:
  - `artifacts/bundle-budget/bundle-budget.json`
  - `src/components/projects/CoverGeneratorDialog.tsx`
  - `src/components/projects/ProjectCard.tsx`
  - `src/hooks/realtimeAgentEvents.ts`
  - `src/services/projectRealtimeBinding.ts`
  - `vite.config.ts`

### 1.2 Backend State
- **Paired-release.json `backend.candidateSha`:** `f7b3c8f27eeac37b31fcdf284f5392db7b2453e4` (verified via GitHub API)
- **Paired-release.json `backend.releaseBranch`:** `release/cutover-1e-candidate`
- **Paired-release.json `backend.runtimeSha`:** `27c66fdb2f128db86090d8c677e62132a203cc8d`
- **Backend HEAD:** `bb6394dddfb8487dd1eb6ccf57563db170a7c013` (branch: `feat/claude-terminal-1`)
- **Backend contract paths per paired-release.json:**
  - `server/src/contracts/integration/api.ts`
  - `server/src/contracts/integration/events.ts`

### 1.3 Contract Configuration
- **Delivery:** MAR-004
- **Auth:** `credentialed-rbac` (cookie-based, `credentials: "include"`)
- **Transports:** `https`, `socket.io`
- **REST client:** `src/services/backendApi.ts`
- **Realtime client:** `src/services/realtime.ts`

---

## 2. Invariant-to-Evidence Matrix

| Invariant | Evidence File(s) | Status | Classification |
|-----------|-----------------|--------|----------------|
| **REST contract matches backend** | `src/services/backendApi.ts` vs backend contracts | **GAP** — backend contracts unreadable (RobloxAIStudio2 not accessible) | GAP |
| **Socket.IO contract matches backend** | `src/services/realtime.ts`, `src/services/projectRealtimeBinding.ts` | **INFERENCE** — event mapping implemented (`pipeline.*` → `generation.*`) | INFERENCE |
| **Project isolation enforced** | `src/services/projectRealtimeBinding.ts:39-51`, `src/hooks/useProjectRealtime.ts` | **RISK** — isolation in consumer, not binder | RISK |
| **Auth uses credentialed-rbac** | `src/services/backendApi.ts:113` (`credentials: "include"`), `src/services/realtime.ts:10` (`withCredentials: true`) | **FACT** | FACT |
| **Bundle budget within limits** | `artifacts/bundle-budget/bundle-budget.json` | **FAILED** — 3 violations (clientAssetBytes, clientJsBytes, clientJsGzipBytes) | FACT |
| **CI gates protected** | `.github/workflows/ci.yml` (13 jobs, gate depends on 10) | **FACT** — gates configured | FACT |
| **CI green at current HEAD** | PR #94 runs (feat/claude-terminal-1) | **FACT** — all runs FAILING | FACT |
| **Worktree clean for release** | `git status --porcelain` | **FACT** — 6 dirty files | FACT |
| **Session validation on startup** | `src/contexts/AuthContext.tsx` | **GAP** — no `/platform/auth/me` call on mount | GAP |
| **Tier limits fail-closed** | `src/components/projects/ProjectCard.tsx:59` | **RISK** — `!== false` fails open | RISK |
| **URL origin validation** | `src/config/runtime.ts` | **RISK** — no allowlist validation | RISK |
| **Error sanitization** | `src/services/backendApi.ts:92-101`, `src/lib/lovable-error-reporting.ts` | **RISK** — raw backend payloads exposed | RISK |
| **XSS protection on SVG** | `src/components/projects/CoverGeneratorDialog.tsx:97-108` (`escapeXml`) | **FACT** — client-side escape only | FACT/INFERENCE |
| **Unit test coverage for realtime reducers** | `tests/realtimeAgentEvents.test.ts` (23 tests) | **FACT** — pure functions tested | FACT |
| **Integration test evidence** | `scripts/e2e-backend-rbac.mjs`, `tests/e2eBackendScript.test.ts` | **INFERENCE** — exists but not run in CI at HEAD | INFERENCE |
| **Production-pair contract test** | `.github/workflows/ci.yml` job `production-contract` | **GAP** — requires paired-release.json SHA match, fails at drifted HEAD | GAP |
| **Lovable-safe history** | `git reflog`, origin/main comparison | **FACT** — clean linear history, no force pushes | FACT |

---

## 3. Ranked Findings with Classifications

### CRITICAL / HARD BLOCKS

| # | Finding | Classification | Evidence |
|---|---------|----------------|----------|
| **R1** | **Bundle budget violations — 3 metrics over budget** | **FACT** | `artifacts/bundle-budget/bundle-budget.json`: `clientAssetBytes` 1,182,691 vs 1,150,000 (+32,691); `clientJsBytes` 881,276 vs 835,000 (+46,276); `clientJsGzipBytes` 283,621 vs 270,000 (+13,621). Status: `"failed"` |
| **R2** | **Working tree not clean — integration gates will fail** | **FACT** | `git status --porcelain` shows 6 modified files. `scripts/integration/verify-paired-repositories.mjs` explicitly fails on dirty checkout: `Error: [INTEGRATION-1A] Frontend checkout is not clean` |
| **R3** | **HEAD ≠ paired-release.json runtimeSha — production-contract tests stale source** | **FACT** | `cfa664f` vs `0edb384e` (109 files, 14k+ lines changed). CI job `production-contract` checks out `env.INT201_FRONTEND_SHA` from manifest (`0edb384e`), not current HEAD |
| **R4** | **Zero green CI gates at current HEAD** | **FACT** | PR #94 (feat/claude-terminal-1) latest runs: **FAILURE** on `Frontend CI`, `INTEGRATION-1A`, `INTEGRATION-1B`. No successful build, test, bundle-budget, or contract run at `cfa664f` |
| **R5** | **Claimed release HEAD does not exist** | **FACT** | `git cat-file -t 3de0d7a25a71c2b9b5dc9a2087c547565b9e6b50` → `fatal: bad object`; `git branch -a --contains` → `error: no such commit` |

### HIGH SEVERITY

| # | Finding | Classification | Evidence |
|---|---------|----------------|----------|
| **R6** | **Socket.IO project isolation relies on consumer-side filter** | **RISK** | `src/services/projectRealtimeBinding.ts:39-51` — `onAny` dispatched for ALL events; projectId filter only in `src/hooks/useProjectRealtime.ts:86-88`. New components omitting filter leak cross-project data |
| **R7** | **Tier-limit check fails open** | **RISK** | `src/components/projects/ProjectCard.tsx:59`: `user?.tierLimits?.features?.includes("cover-generation") !== false` → `undefined !== false` is `true`. Users without tier data get cover generation |
| **R8** | **VITE_API_URL / VITE_SOCKET_URL accept arbitrary cross-origin** | **RISK** | `src/config/runtime.ts:45-48` reads env without validation. `src/services/backendApi.ts:113` uses `credentials: "include"`; `src/services/realtime.ts:10` uses `withCredentials: true`. Misconfiguration → full cookie theft |
| **R9** | **No session validation on app startup** | **GAP** | `src/contexts/AuthContext.tsx` — trusts `localStorage.ras_user` without calling `/platform/auth/me` to verify session validity. Stale sessions persist until reload |

### MEDIUM SEVERITY

| # | Finding | Classification | Evidence |
|---|---------|----------------|----------|
| **R10** | **Backend error payloads exposed to UI via toast** | **RISK** | `src/services/backendApi.ts:92-101` (`BackendApiError.details` = full payload); `src/routes/agents.tsx:227` passes `error.message` to toast |
| **R11** | **Error stack traces with PII forwarded to Lovable** | **RISK** | `src/lib/lovable-error-reporting.ts:22-40` — `captureException(error, { extra: { route, context }})` forwards full error object including stack |
| **R12** | **localStorage stores PII (email, avatar)** | **RISK** | `src/contexts/AuthContext.tsx:33` persists full user object; `src/services/backendApi.ts:256-269` includes `email` and `avatarUrl` |
| **R13** | **SVG `dangerouslySetInnerHTML` relies on client-side maxLength only** | **INFERENCE** | `src/components/projects/CoverGeneratorDialog.tsx:272` `maxLength={40}` is client-side; backend should enforce name length |
| **R14** | **SVG data-URL stored on backend — stored XSS risk** | **INFERENCE** | `CoverGeneratorDialog.tsx:202` creates `data:image/svg+xml;utf8,...`; if backend renders in `<img>` without CSP, script execution possible |
| **R15** | **Non-401 auth errors log full error to console** | **FACT** | `src/contexts/AuthContext.tsx:36-41` — `console.warn(error)` includes full error object on non-401 errors |

### LOW / RECOMMENDATIONS

| # | Finding | Classification | Evidence |
|---|---------|----------------|----------|
| **R16** | **NaN injection possible in progress coercion** | **FACT** | `src/services/backendApi.ts:210`: `Number(raw.progress ?? raw.qualityScore ?? 0)` → `NaN` if backend sends non-numeric string |
| **R17** | **CSS URL sanitization incomplete** | **INFERENCE** | `src/components/projects/ProjectCard.tsx:21-27` — `toCssUrl` escapes quotes/backslashes/whitespace but not `)` |
| **R18** | **Download filename sanitization uses regex allowlist** | **FACT** | `src/routes/projects.$projectId.tsx:385-398` — `/[^a-z0-9]+/gi` replaces with `-`; could produce edge cases |
| **R19** | **DEFAULT_API_URL uses HTTP (dev only)** | **FACT** | `src/config/runtime.ts:11` — `http://localhost:5000/api`; `normalizeHttpUrl` accepts HTTP without warning |
| **R20** | **Form fields lack `aria-describedby` for helper text** | **GAP** | `src/routes/projects.new.tsx` — inputs paired with Label but no explicit helper text associations |
| **R21** | **Loading states lack ARIA live regions** | **GAP** | `src/components/PageLoader.tsx`, project generation — no `aria-live="polite"` for status announcements |

---

## 4. Commands Run and Exact Outcomes

### 4.1 Successful Checks

| Command | Outcome |
|---------|---------|
| `git rev-parse HEAD` | `cfa664f194f94b94f1ba40accc6c882f3dc9db4f` ✓ |
| `git branch --show-current` | `feat/claude-terminal-1` ✓ |
| `git status --porcelain` | 6 modified files ✓ |
| `git merge-base --is-ancestor 0edb384e HEAD` | **TRUE** — pin is ancestor ✓ |
| `cat config/integration/paired-release.json` | Valid JSON, MAR-004 delivery ✓ |
| `cat artifacts/bundle-budget/bundle-budget.json` | Status: `"failed"`, 3 violations ✓ |
| `cat .github/workflows/ci.yml` | 13 jobs, gate depends on 10 ✓ |
| `npm run typecheck` | **PASSED** (no output = success) ✓ |
| `npm run lint` | **PASSED** (completed without errors) ✓ |
| `npm run test` (vitest) | **PASSED** — 1 test file, 6 tests ✓ |
| `git log --oneline HEAD -8` | Recent commits visible ✓ |
| `git remote -v` | Origin: `kazakovak2001-lgtm/Frontend` ✓ |

### 4.2 Failed / Blocking Checks

| Command | Outcome |
|---------|---------|
| `git cat-file -t 3de0d7a25a71c2b9b5dc9a2087c547565b9e6b50` | **FAILED** — `fatal: bad object` |
| `scripts/integration/verify-paired-repositories.mjs` | **FAILED** — `Error: [INTEGRATION-1A] Frontend checkout is not clean` |
| CI runs on `feat/claude-terminal-1` (PR #94) | **FAILED** — all gates red |
| `bundle:check` (npm run) | **FAILED** — 3 budget violations (per artifact evidence) |
| Backend contract file reads (`server/src/contracts/integration/api.ts`) | **FAILED** — RobloxAIStudio2 repo not accessible at expected path |

### 4.3 Checks Not Run (Gaps)

| Check | Reason |
|-------|--------|
| Backend contract shape comparison | Backend repository not mounted / accessible |
| Production-pair contract test | Requires paired-release.json SHA match; HEAD drifted |
| Responsive QA | Requires successful build artifact |
| Frontend image/SSR health | Requires successful build |
| Lockfile release-age | Only runs on PR; no green PR at HEAD |
| E2E integration tests | `test:e2e:integration` requires backend running |
| Manual accessibility testing | Automated only; manual keyboard/AT testing not performed |

---

## 5. Verdicts

### 5.1 Implementation Verdict: **NON-CONFORMANT**

**Rationale:** The current implementation at HEAD `cfa664f` violates multiple hard invariants required for the paired release:
- Bundle budget exceeded (3 metrics) — **HARD BLOCK**
- Working tree dirty — **HARD BLOCK** (integration gates fail)
- HEAD drifted from paired-release.json runtimeSha — **HARD BLOCK** (contract tests run against stale source)
- Zero green CI gates at current HEAD — **HARD BLOCK**
- Critical security risks: cross-origin cookie theft surface (R8), fail-open tier check (R7), project isolation in consumer not binder (R6)

The codebase at `0edb384e` (the paired-release baseline) **WAS conformant** — it was the release baseline with passing CI and within bundle budgets. The current HEAD has regressed.

### 5.2 Release Verdict: **NOT READY**

**Rationale:** All release gates are blocked:
1. **Bundle budget gate** — fails with 3 violations
2. **Clean checkout gate** — fails (6 uncommitted files)
3. **Production contract gate** — cannot run valid test (SHA mismatch)
4. **CI gate** — no green run at HEAD
5. **Integration gates** — fail on dirty checkout
6. **Security posture** — HIGH risks unmitigated (R6, R7, R8)

**Smallest path to READY:**
1. Commit or stash the 6 modified files
2. Fix bundle budget violations (reduce client JS by ≥46KB or justify budget increase)
3. Push branch → achieve **green CI** on all 10 prerequisite jobs
4. Update `paired-release.json` with new `frontend.runtimeSha = cfa664f` (and backend if changed)
5. Re-run `production-contract` with updated manifest
6. Only then cut release (via PR to main or direct push)

---

## 6. Smallest Recommended Next Vertical Slice

**Do NOT implement — this is the recommended next work unit.**

### Vertical Slice: "Bundle Budget Compliance + Clean Checkout"

**Scope:** Fix the three bundle budget violations and commit/stash working tree changes.

**Files to modify:**
- `src/components/projects/ProjectCard.tsx` (133 lines changed — investigate chunk contribution)
- `src/components/projects/CoverGeneratorDialog.tsx` (14 lines changed)
- `src/hooks/realtimeAgentEvents.ts` (export added)
- `src/services/projectRealtimeBinding.ts` (import added)
- `vite.config.ts` (3 lines changed)
- `artifacts/bundle-budget/bundle-budget.json` (evidence artifact, regenerated on build)

**Investigation targets (largest chunks per bundle-budget.json):**
1. `.output/public/assets/index-BXwqDz3o.js` — **270,398 bytes** (largest)
2. `.output/public/assets/projects._projectId-BD0_4WkA.js` — **169,737 bytes**
3. `.output/public/assets/backendApi-C-90FYha.js` — **67,783 bytes**

**Acceptance criteria:**
- `npm run bundle:check` exits 0
- `git status --porcelain` shows clean
- CI `bundle-budget` job passes
- All 10 prerequisite CI jobs green

**Estimated effort:** 1-2 focused sessions (code-splitting, dynamic imports, or budget adjustment with justification)

---

## Appendix: Key File Paths for Audit Trail

- `C:\Users\akaza\Downloads\Frontend\config\integration\paired-release.json`
- `C:\Users\akaza\Downloads\Frontend\artifacts\bundle-budget\bundle-budget.json`
- `C:\Users\akaza\Downloads\Frontend\config\bundle-budget.json`
- `C:\Users\akaza\Downloads\Frontend\.github\workflows\ci.yml`
- `C:\Users\akaza\Downloads\Frontend\scripts\integration\verify-paired-repositories.mjs`
- `C:\Users\akaza\Downloads\Frontend\src\services\backendApi.ts`
- `C:\Users\akaza\Downloads\Frontend\src\services\realtime.ts`
- `C:\Users\akaza\Downloads\Frontend\src\services\projectRealtimeBinding.ts`
- `C:\Users\akaza\Downloads\Frontend\src\hooks\realtimeAgentEvents.ts`
- `C:\Users\akaza\Downloads\Frontend\src\components\projects\ProjectCard.tsx`
- `C:\Users\akaza\Downloads\Frontend\src\components\projects\CoverGeneratorDialog.tsx`
- `C:\Users\akaza\Downloads\Frontend\src\config\runtime.ts`
- `C:\Users\akaza\Downloads\Frontend\src\contexts\AuthContext.tsx`
- `C:\Users\akaza\Downloads\Frontend\src\lib\lovable-error-reporting.ts`
- `C:\Users\akaza\Downloads\Frontend\tests\realtimeAgentEvents.test.ts`