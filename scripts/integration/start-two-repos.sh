#!/usr/bin/env bash
set -euo pipefail

: "${INTEGRATION_FRONTEND_DIR:?Source integration.env first}"
: "${INTEGRATION_BACKEND_DIR:?Source integration.env first}"
: "${INTEGRATION_FRONTEND_SHA:?Source integration.env first}"
: "${INTEGRATION_BACKEND_SHA:?Source integration.env first}"
export INTEGRATION_FRONTEND_DIR INTEGRATION_BACKEND_DIR
export INTEGRATION_FRONTEND_SHA INTEGRATION_BACKEND_SHA

backend_container="roblox-ai-studio-backend-integration-1a"
frontend_container="roblox-ai-studio-frontend-integration-1a"
backend_image="roblox-ai-studio-backend:integration-1a"
frontend_image="roblox-ai-studio-frontend:integration-1a"
api_url="http://127.0.0.1:5051/api"
socket_url="http://127.0.0.1:5051"
frontend_origin="http://127.0.0.1:4173"
evidence_dir="$INTEGRATION_FRONTEND_DIR/artifacts/integration-1a"
backend_health="$evidence_dir/backend-health.json"
frontend_health="$evidence_dir/frontend-health.json"

mkdir -p "$evidence_dir"
# integration.env holds HEAD SHAs; the verifier expects manifest pins or nothing.
env -u INTEGRATION_FRONTEND_SHA -u INTEGRATION_BACKEND_SHA \
  node "$INTEGRATION_FRONTEND_DIR/scripts/integration/verify-paired-repositories.mjs"

docker rm --force "$frontend_container" "$backend_container" >/dev/null 2>&1 || true

docker build \
  --file "$INTEGRATION_BACKEND_DIR/Dockerfile.backend" \
  --label "org.opencontainers.image.revision=$INTEGRATION_BACKEND_SHA" \
  --tag "$backend_image" \
  "$INTEGRATION_BACKEND_DIR"

bash "$INTEGRATION_FRONTEND_DIR/scripts/integration/start-ollama-test-double.sh" \
  "$INTEGRATION_BACKEND_DIR" "$evidence_dir"
# The double must outlive this launcher: the backend container keeps pointing at
# it for later checks. stop-two-repos.sh stops it. It is only reclaimed here when
# startup fails, so a partial pair does not leave it holding port 11435.
startup_complete=0
cleanup_failed_startup() {
  if [[ "$startup_complete" -ne 1 ]]; then
    kill "$(cat "$evidence_dir/ollama-test-double.pid" 2>/dev/null)" 2>/dev/null || true
  fi
}
trap cleanup_failed_startup EXIT

docker run --detach \
  --name "$backend_container" \
  --add-host host.docker.internal:host-gateway \
  --env OLLAMA_URL=http://host.docker.internal:11435 \
  --env OLLAMA_MODEL=test-double \
  --publish 5051:5000 \
  --env NODE_ENV=production \
  --env PORT=5000 \
  --env STORAGE_PROVIDER=inmemory \
  --env ALLOW_INMEMORY_STORAGE_IN_PRODUCTION=true \
  --env FRONTEND_URL="$frontend_origin" \
  "$backend_image" >/dev/null

for attempt in $(seq 1 30); do
  if curl --fail --silent "$socket_url/health" >"$backend_health" && \
    grep --quiet '"status":"healthy"' "$backend_health"; then
    break
  fi
  if [[ "$attempt" -eq 30 ]]; then
    docker logs "$backend_container" >&2 || true
    exit 1
  fi
  sleep 1
done

docker build \
  --build-arg VITE_API_URL="$api_url" \
  --build-arg VITE_SOCKET_URL="$socket_url" \
  --label "org.opencontainers.image.revision=$INTEGRATION_FRONTEND_SHA" \
  --tag "$frontend_image" \
  "$INTEGRATION_FRONTEND_DIR"

docker run --detach \
  --name "$frontend_container" \
  --publish 4173:3000 \
  --env PORT=3000 \
  --env HOST=0.0.0.0 \
  --env PUBLIC_ORIGIN="$frontend_origin" \
  "$frontend_image" >/dev/null

for attempt in $(seq 1 30); do
  if curl --fail --silent "$frontend_origin/health" >"$frontend_health" && \
    grep --quiet '"status":"healthy"' "$frontend_health"; then
    break
  fi
  if [[ "$attempt" -eq 30 ]]; then
    docker logs "$frontend_container" >&2 || true
    exit 1
  fi
  sleep 1
done

npm --prefix "$INTEGRATION_FRONTEND_DIR" install --no-save --package-lock=false playwright@1.57.0
npm --prefix "$INTEGRATION_FRONTEND_DIR" exec -- playwright install chromium
E2E_API_URL="$api_url" \
E2E_FRONTEND_ORIGIN="$frontend_origin" \
  node "$INTEGRATION_FRONTEND_DIR/scripts/integration/browser-runtime-smoke.mjs" \
  >"$evidence_dir/browser-runtime.json"

E2E_API_URL="$api_url" \
E2E_SOCKET_URL="$socket_url" \
E2E_CONTRACT_MODE=production \
E2E_BACKEND_SHA="$INTEGRATION_BACKEND_SHA" \
E2E_FRONTEND_SHA="$INTEGRATION_FRONTEND_SHA" \
E2E_BACKEND_NODE_ENV=production \
E2E_STORAGE_PROVIDER=inmemory \
E2E_FRONTEND_ORIGIN="$frontend_origin" \
E2E_EVIDENCE_PATH="$evidence_dir/contract.json" \
  npm --prefix "$INTEGRATION_FRONTEND_DIR" run test:e2e:integration

startup_complete=1
printf 'Frontend: %s\nBackend: %s\n' "$frontend_origin" "$socket_url"
