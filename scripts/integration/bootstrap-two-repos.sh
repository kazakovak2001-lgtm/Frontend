#!/usr/bin/env bash
set -euo pipefail

workspace="${1:-$PWD/integration-workspace}"
frontend_ref="${INTEGRATION_FRONTEND_REF:-main}"
frontend_repo="https://github.com/kazakovak2001-lgtm/Frontend.git"
backend_repo="https://github.com/kazakovak2001-lgtm/RobloxAIStudio2.git"

for command in git node npm docker; do
  command -v "$command" >/dev/null 2>&1 || {
    echo "Missing required command: $command" >&2
    exit 1
  }
done

script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
frontend_root="$(cd "$script_dir/../.." && pwd)"
manifest_backend_sha="$(node -e "const fs=require('node:fs'); const pair=JSON.parse(fs.readFileSync(process.argv[1],'utf8')); process.stdout.write(pair.backend.candidateSha)" "$frontend_root/config/integration/paired-release.json")"
backend_sha="${INTEGRATION_BACKEND_SHA:-$manifest_backend_sha}"
# The pinned commit is an ancestor of the checked-out HEAD, never necessarily
# equal to it: a backend checkout at the pin itself cannot contain an inventory
# naming that same commit. Callers may check out a later, exact commit.
backend_ref="${INTEGRATION_BACKEND_REF:-$backend_sha}"
if [[ ! "$backend_ref" =~ ^[0-9a-fA-F]{40}$ ]]; then
  echo "INTEGRATION_BACKEND_REF must be an exact 40-character commit SHA" >&2
  exit 1
fi

if [[ -e "$workspace" ]] && [[ -n "$(find "$workspace" -mindepth 1 -maxdepth 1 -print -quit 2>/dev/null)" ]]; then
  echo "Workspace must be empty: $workspace" >&2
  exit 1
fi

mkdir -p "$workspace"
workspace="$(cd "$workspace" && pwd)"
git clone --no-checkout "$frontend_repo" "$workspace/Frontend"
if [[ "$frontend_ref" =~ ^[0-9a-fA-F]{40}$ ]]; then
  resolved_frontend_ref="$frontend_ref"
else
  resolved_frontend_ref="origin/$frontend_ref"
fi
git -C "$workspace/Frontend" rev-parse --verify "${resolved_frontend_ref}^{commit}" >/dev/null
git -C "$workspace/Frontend" checkout --detach "$resolved_frontend_ref"

git clone --no-checkout "$backend_repo" "$workspace/RobloxAIStudio2"
git -C "$workspace/RobloxAIStudio2" checkout --detach "$backend_ref"

frontend_sha="$(git -C "$workspace/Frontend" rev-parse HEAD)"
actual_backend_sha="$(git -C "$workspace/RobloxAIStudio2" rev-parse HEAD)"
if [[ "$frontend_ref" =~ ^[0-9a-fA-F]{40}$ ]] && [[ "$frontend_sha" != "$frontend_ref" ]]; then
  echo "Frontend checkout mismatch: expected $frontend_ref, received $frontend_sha" >&2
  exit 1
fi
[[ "$actual_backend_sha" == "$backend_ref" ]] || {
  echo "Backend checkout mismatch: expected $backend_ref, received $actual_backend_sha" >&2
  exit 1
}

npm --prefix "$workspace/Frontend" ci
npm --prefix "$workspace/RobloxAIStudio2" ci

{
  printf 'export INTEGRATION_FRONTEND_DIR=%q\n' "$workspace/Frontend"
  printf 'export INTEGRATION_BACKEND_DIR=%q\n' "$workspace/RobloxAIStudio2"
  printf 'export INTEGRATION_FRONTEND_SHA=%q\n' "$frontend_sha"
  printf 'export INTEGRATION_BACKEND_SHA=%q\n' "$actual_backend_sha"
} >"$workspace/integration.env"

# The verifier compares caller expectations with the manifest pins, not with
# HEAD, so pass the pin for the backend and none for the frontend.
INTEGRATION_BACKEND_SHA="$backend_sha" \
INTEGRATION_BACKEND_DIR="$workspace/RobloxAIStudio2" \
  env -u INTEGRATION_FRONTEND_SHA node "$workspace/Frontend/scripts/integration/verify-paired-repositories.mjs"

printf 'Bootstrap complete. Source %s before start/verify commands.\n' "$workspace/integration.env"
