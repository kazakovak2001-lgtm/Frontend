# AgentsRoom handover: Frontend

Status: UNCOMMITTED WORKING TREE. Nothing here is committed, pushed, merged or opened as a PR. Commit and push need explicit owner approval, separately for this repository and for the Backend.

This is the handover for the Frontend repository only. The Backend has its own handover at `docs/00-project-control/AGENTSROOM_HANDOVER.md` in the Backend repository.

## 1. Release pair

- Frontend: `85f5370489aeac4b3c28e9547b5186de9139a64b` (HEAD of the detached working tree).
- Backend: `ca974b53931e71535036924cd2ac1b68a55c31c6`.
- Recorded in `config/integration/paired-release.json` (`frontend.runtimeSha`, `backend.runtimeSha`, `backend.candidateSha`) and in `FRONTEND_BACKEND_INTEGRATION_STATUS.md` (RELEASE-BASELINE-1).
- The previous pair `4ed1b237` / `db2b47d2` is historical.
- The pin is valid only after both working trees are committed. `scripts/integration/verify-paired-repositories.mjs` requires clean checkouts, so it cannot pass before that.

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

## 4. Working tree state (not the owner's to lose)

The working tree has uncommitted changes that must be reviewed before commit:

- Deleted, unused shadcn components under `src/components/ui/`.
- Deleted `bun.lock` and `bunfig.toml`. The dependency tooling is now npm (`package-lock.json`).
- Modified `.github/workflows/ci.yml`, `package.json`, `package-lock.json`, `prettierignore`, `scripts/e2e-backend-rbac.mjs`, `src/components/workspace/workspaceLogic.ts`, `tests/workspaceLogic.test.ts`, `FRONTEND_BACKEND_INTEGRATION_STATUS.md`, and `config/integration/paired-release.json`.
- Untracked `scripts/ci/check-lockfile-release-age.mjs` and `tests/lockfileReleaseAge.test.ts`.

## 5. Open items

- Release branch names in `paired-release.json` (`frontend.candidateBranch`) are informational and no longer match the pinned commit. Owner must choose the names.
- The concept experience lifecycle is backend-only (section 2).
- Live generation through the Backend is not verified (no Ollama in this environment).

## 6. Safe order for closing

1. Owner reviews the working tree (section 4) and approves commit for this repository.
2. Stage only the reviewed paths.
3. Commit with explicit approval. Push and PR need their own approval.
4. Run `scripts/integration/verify-paired-repositories.mjs` with `INTEGRATION_FRONTEND_SHA` and `INTEGRATION_BACKEND_SHA` set to the committed SHAs.

## 7. Rules for agents taking over

- No commit, push, merge or PR without explicit owner approval.
- Do not change `cloud/` in the Backend.
- Do not call a live LLM. Do not run the E2E suite that needs Ollama and report it as PASS.
- Do not copy Frontend source into the Backend repository, or the reverse.
