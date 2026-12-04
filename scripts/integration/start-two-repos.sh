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
# Verifier expectations must equal the manifest pins; the exported
# INTEGRATION_FRONTEND_SHA is the checked-out HEAD, used only for image labels.
manifest_frontend_sha="$(node -e "const fs=require('node:fs'); const pair=JSON.parse(fs.readFileSync(process.argv[1],'utf8')); process.stdout.write(pair.frontend.runtimeSha)" "$INTEGRATION_FRONTEND_DIR/config/integration/paired-release.json")"
INTEGRATION_FRONTEND_SHA="$manifest_frontend_sha" \
  node "$INTEGRATION_FRONTEND_DIR/scripts/integration/verify-paired-repositories.mjs"

docker rm --force "$frontend_container" "$backend_container" >/dev/null 2>&1 || true

docker build \
  --file "$INTEGRATION_BACKEND_DIR/Dockerfile.backend" \
  --label "org.opencontainers.image.revision=$INTEGRATION_BACKEND_SHA" \
  --tag "$backend_image" \
  "$INTEGRATION_BACKEND_DIR"

# Ollama is the only permitted LLM provider and the chat/concept routes answer
# 503 without one. Run the backend's Ollama-protocol test double from the pinned
# backend checkout. It proves the HTTP contract and persistence plumbing only;
# it is not a model and says nothing about generated content quality.
ollama_double_log="$evidence_dir/ollama-test-double.log"
# A double left over from an earlier start would pass the readiness probe below
# while stop-two-repos.sh only knows the new PID. Refuse to start on top of it.
if curl --fail --silent http://127.0.0.1:11435/api/tags >/dev/null; then
  printf 'Port 11435 already serves an Ollama endpoint; run stop-two-repos.sh first.\n' >&2
  exit 1
fi
nohup env PORT=11435 HOST=0.0.0.0 node "$INTEGRATION_BACKEND_DIR/scripts/ci/ollama-test-double.mjs" \
  >"$ollama_double_log" 2>&1 &
echo "$!" >/tmp/integration-1a-ollama-double.pid
for attempt in $(seq 1 15); do
  if curl --fail --silent http://127.0.0.1:11435/api/tags >/dev/null; then
    break
  fi
  if [[ "$attempt" -eq 15 ]]; then
    cat "$ollama_double_log" || true
    exit 1
  fi
  sleep 1
done

docker run --detach \
  --name "$backend_container" \
  --publish 5051:5000 \
  --add-host host.docker.internal:host-gateway \
  --env NODE_ENV=production \
  --env PORT=5000 \
  --env STORAGE_PROVIDER=inmemory \
  --env ALLOW_INMEMORY_STORAGE_IN_PRODUCTION=true \
  --env FRONTEND_URL="$frontend_origin" \
  --env OLLAMA_URL=http://host.docker.internal:11435 \
  --env OLLAMA_MODEL=test-double \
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

printf 'Frontend: %s\nBackend: %s\n' "$frontend_origin" "$socket_url"
