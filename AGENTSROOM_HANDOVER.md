# AgentsRoom handover: Frontend

Status: product commit `0edb384` and an administrative pin commit on top of it, both local. Nothing here is pushed, merged or opened as a PR. Push and PR need explicit owner approval, separately for this repository and for the Backend.

This is the handover for the Frontend repository only. The Backend has its own handover at `docs/00-project-control/AGENTSROOM_HANDOVER.md` in the Backend repository.

## 1. Release pair

- Frontend: `0edb384eeb225f578f679a4759427a85c801124c` (local commit on `main`, on top of `85f5370`).
- Backend: `27c66fdb2f128db86090d8c677e62132a203cc8d` (local commit on `release/cutover-1e-candidate`, on top of `ca974b5`).
- Recorded in `config/integration/paired-release.json` (`frontend.runtimeSha`, `backend.runtimeSha`, `backend.candidateSha`) and in `FRONTEND_BACKEND_INTEGRATION_STATUS.md` (RELEASE-BASELINE-2).
- Previous pairs are historical: RELEASE-BASELINE-1 (`85f5370` / `ca974b5`) and PAIR-CONTROL-2 (`4ed1b237` / `db2b47d2`). The backend keeps them in `runtimePair.previousRuntimePairs`.
- The pin is the product commit `0edb384`. The administrative commit that records the pin sits on top of it. `scripts/integration/verify-paired-repositories.mjs` checks that the pinned commit exists, that it is an ancestor of HEAD, that both trees are clean, and that the Backend inventory pins the same pair. It does not require HEAD to equal the pin.

## 2. What the Frontend does with the Backend

- REST client: `src/services/backendApi.ts`. The concept flow calls `POST /concept/generate`.
- Realtime client: `src/services/realtime.ts`.
- The Frontend does not have a client for the concept experience lifecycle (pause, resume, cancel, retry, artifact review, audit). It is backend-only in this release. The owner decided not to implement the client now. Do not add it without a new owner decision.
- `GET /health` `llm` and `llmStatus` fields (RELEASE-BASELINE-1, see Backend handover): the Frontend does not read them.

## 3. Verification

Results from this working tree.

- `npm run typecheck`: PASS.
- `npm run lint`: PASS.
- `npm run format:check`: PASS.
- `npm run test:workspace`: 159 of 159 pass.
- `npm run build`: PASS. The generated `src/routeTree.gen.ts` was restored from its backup afterwards.
- `npm run bundle:check`: PASS. Largest JS gzip 139920 of 145000 bytes, CSS 65832 of 105000 bytes.
- `scripts/integration/verify-paired-repositories.mjs`: FAIL, `Frontend checkout is not clean`. The check works after the pin is committed.
- **E2E NOT RUN**: `npm run test:e2e:integration` (`scripts/e2e-backend-rbac.mjs`, which reuses `scripts/e2e-backend.mjs`, 41 checks). These checks start AI generation and need a live Ollama. They have not been run and must not be reported as PASS.

## 4. Product scope (committed in 0edb384)

The changes below were reviewed and committed in `0edb384`. The administrative pin commit added only the pin files and the gate:

- Deleted, unused shadcn components under `src/components/ui/`.
- Deleted `bun.lock` and `bunfig.toml`. The dependency tooling is now npm (`package-lock.json`).
- Modified `.github/workflows/ci.yml`, `package.json`, `package-lock.json`, `prettierignore`, `scripts/e2e-backend-rbac.mjs`, `src/components/workspace/workspaceLogic.ts`, `tests/workspaceLogic.test.ts`, `FRONTEND_BACKEND_INTEGRATION_STATUS.md`, and `config/integration/paired-release.json`.
- Untracked `scripts/ci/check-lockfile-release-age.mjs` and `tests/lockfileReleaseAge.test.ts`.

## 5. Open items

- Release branch names in `paired-release.json` (`frontend.candidateBranch`) are informational and no longer match the pinned commit. Owner must choose the names.
- The concept experience lifecycle is backend-only (section 2).
- Live generation through the Backend is not verified (no Ollama in this environment).

## 6. Safe order for closing

Status of the pair: product commits `0edb384` (Frontend) and `27c66fd` (Backend). The pin update and the gate rule change are committed as administrative commits on top, with owner approval. Nothing is pushed.

1. Owner reviews the working tree and the administrative commit.
2. Run `scripts/integration/verify-paired-repositories.mjs` from the Frontend checkout. Both checkouts must be clean.
3. Push and PR need their own approval.

Resolved circularity: the pin names the product commit, and the gate accepts any HEAD that has it as an ancestor. The administrative pin commit can therefore sit on top without invalidating the pin. Tests for the gate: `node --test tests/pairedReleaseGate.test.mjs` (9 cases, temporary repositories, no network).

## 7. Rules for agents taking over

- No commit, push, merge or PR without explicit owner approval.
- Do not change `cloud/` in the Backend.
- Do not call a live LLM. Do not run the E2E suite that needs Ollama and report it as PASS.
- Do not copy Frontend source into the Backend repository, or the reverse.
